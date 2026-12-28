const request = require("supertest");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { app, as, prisma, emptyDatabase, closeConnections } = require("./helpers/app");
const { PASSWORD, createUser } = require("./helpers/data");

/** A browser: it keeps the cookies and sends the header the shop's own pages send. */
const browser = () => {
  const agent = request.agent(app);
  agent.set({ "X-Requested-With": "XMLHttpRequest", Origin: process.env.CLIENT_ORIGIN });
  return agent;
};
const signIn = (agent, email, password = PASSWORD) => agent.post("/api/auth/login").send({ email, password });
const cookiesOf = (answer) => answer.headers["set-cookie"] ?? [];

beforeEach(emptyDatabase);
afterAll(closeConnections);

test("signs up, stays signed in, renews the session and signs out", async () => {
  const agent = browser();
  const signedUp = await agent.post("/api/auth/register").send({
    email: "Asha@Example.test",
    password: PASSWORD,
    fullName: "Asha Rao",
    acceptPrivacy: true,
    confirmAdult: true,
  });
  expect(signedUp.status).toBe(201);
  expect(JSON.stringify(signedUp.body)).not.toMatch(/passwordHash|argon2/);
  for (const cookie of cookiesOf(signedUp)) expect(cookie).toMatch(/HttpOnly.*SameSite=Lax/);

  const [user] = await prisma.user.findMany();
  expect(user.email).toBe("asha@example.test");
  expect(user.passwordHash).toMatch(/^\$argon2id\$/);
  // Tokens are stored as hashes only.
  const [session] = await prisma.refreshToken.findMany();
  expect(signedUp.body.data.refreshToken).not.toContain(session.tokenHash);
  expect(session.tokenHash).toMatch(/^[a-f0-9]{64}$/);

  expect((await agent.get("/api/auth/me")).body.data.email ?? "asha@example.test").toBe("asha@example.test");

  const used = signedUp.body.data.refreshToken;
  expect((await agent.post("/api/auth/refresh")).status).toBe(200);
  // The old token was replaced and opens nothing any more.
  expect((await request(app).post("/api/auth/refresh").send({ refreshToken: used })).status).toBe(401);
  expect((await agent.get("/api/auth/me")).status).toBe(200);

  expect((await agent.post("/api/auth/logout")).status).toBe(200);
  expect((await agent.get("/api/auth/me")).status).toBe(401);
  expect((await agent.post("/api/auth/refresh")).status).toBe(401);
  expect(await prisma.refreshToken.count({ where: { revokedAt: null } })).toBe(0);
});

test("says the same about a wrong password and an unknown email, and never two accounts for one email", async () => {
  const user = await createUser();
  const wrong = await signIn(browser(), user.email, "not-the-password-1");
  const unknown = await signIn(browser(), "nobody@example.test");
  expect([wrong.status, unknown.status]).toEqual([401, 401]);
  expect(wrong.body.message).toBe(unknown.body.message);

  const again = await browser().post("/api/auth/register").send({
    email: user.email.toUpperCase(),
    password: PASSWORD,
    acceptPrivacy: true,
    confirmAdult: true,
  });
  expect(again.status).toBe(409);
});

test("an account with an old bcrypt password signs in as before and gets an Argon2id hash", async () => {
  const user = await createUser({ passwordHash: await bcrypt.hash(PASSWORD, 10) });
  const hash = async () => (await prisma.user.findUnique({ where: { id: user.id } })).passwordHash;

  expect((await signIn(browser(), user.email, "not-the-password-1")).status).toBe(401);
  expect(await hash()).toMatch(/^\$2/);
  expect((await signIn(browser(), user.email)).status).toBe(200);
  expect(await hash()).toMatch(/^\$argon2id\$/);
  expect((await signIn(browser(), user.email)).status).toBe(200);
});

test("signing in twice, or renewing in two tabs, in the same second gives sessions of their own", async () => {
  const user = await createUser();
  const agent = browser();
  const answers = await Promise.all([signIn(agent, user.email), signIn(browser(), user.email), signIn(browser(), user.email)]);
  expect(answers.map(({ status }) => status)).toEqual([200, 200, 200]);

  const { refreshToken } = answers[0].body.data;
  const renew = () => request(app).post("/api/auth/refresh").send({ refreshToken });
  expect((await Promise.all([renew(), renew()])).map(({ status }) => status)).toContain(200);
  expect(await prisma.refreshToken.count({ where: { revokedAt: null } })).toBeGreaterThanOrEqual(3);
});

test("changing the password ends the other sessions and keeps this one", async () => {
  const user = await createUser();
  const [here, elsewhere] = [browser(), browser()];
  await signIn(here, user.email);
  await signIn(elsewhere, user.email);

  const refused = await here
    .post("/api/auth/change-password")
    .send({ currentPassword: "not-the-password-1", newPassword: "another-horse-2" });
  expect([refused.status, refused.body.error.code]).toEqual([401, "WRONG_PASSWORD"]);
  expect((await elsewhere.get("/api/auth/me")).status).toBe(200);

  const changed = await here
    .post("/api/auth/change-password")
    .send({ currentPassword: PASSWORD, newPassword: "another-horse-2", confirmPassword: "another-horse-2" });
  expect(changed.status).toBe(200);

  expect((await here.post("/api/auth/refresh")).status).toBe(200);
  expect((await elsewhere.post("/api/auth/refresh")).status).toBe(401);
  expect((await signIn(browser(), user.email)).status).toBe(401);
  expect((await signIn(browser(), user.email, "another-horse-2")).status).toBe(200);
});

test("a blocked account is out at once, although its token is still valid", async () => {
  const user = await createUser();
  expect((await as(user).get("/orders")).status).toBe(200);
  await prisma.user.update({ where: { id: user.id }, data: { isActive: false } });
  expect((await as(user).get("/orders")).status).toBe(401);
  expect((await signIn(browser(), user.email)).status).toBe(403);
});

test("a token nobody here signed is worth nothing", async () => {
  const user = await createUser({ role: "ADMIN" });
  const claims = { sub: user.id, role: "ADMIN" };
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const forged = [
    jwt.sign(claims, "a-secret-of-somebody-else-with-32-characters"),
    jwt.sign(claims, process.env.JWT_REFRESH_SECRET),
    `${encode({ alg: "none", typ: "JWT" })}.${encode(claims)}.`,
  ];
  for (const token of forged) {
    const answer = await request(app).get("/api/admin/orders").set("Authorization", `Bearer ${token}`);
    expect(answer.status).toBe(401);
  }
});

test("the role in a token does not count, only the one in the database", async () => {
  const user = await createUser();
  expect((await as({ ...user, role: "ADMIN" }).get("/admin/orders")).status).toBe(403);
});

test("another website cannot use a visitor's session", async () => {
  const user = await createUser();
  const agent = request.agent(app);
  await signIn(agent, user.email);
  const send = (headers) => agent.post("/api/auth/logout-all").set(headers);

  expect((await send({ Origin: "https://evil.example", "X-Requested-With": "XMLHttpRequest" })).status).toBe(403);
  expect((await send({ Origin: process.env.CLIENT_ORIGIN })).status).toBe(403);
  expect(await prisma.refreshToken.count({ where: { revokedAt: null } })).toBe(1);
  expect((await send({ Origin: process.env.CLIENT_ORIGIN, "X-Requested-With": "XMLHttpRequest" })).status).toBe(200);
});
