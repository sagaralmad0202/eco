const { emptyDatabase, closeConnections } = require("./helpers/app");
const { createUser, PASSWORD } = require("./helpers/data");
const { startServer, startMailServer, startTraceReceiver, killAll } = require("./helpers/server");

let receiver;
let mail;
let server;
beforeAll(async () => {
  await emptyDatabase();
  [receiver, mail] = await Promise.all([startTraceReceiver(), startMailServer()]);
  server = await startServer({ ...receiver.env, ...mail.env });
});
afterAll(async () => {
  killAll();
  receiver.close();
  mail.close();
  await closeConnections();
});

const BROWSER = "Asha's browser";
const VISITOR = "203.0.113.77";
const ask = (path, body) =>
  fetch(server.url + path, {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json", "user-agent": BROWSER, "x-forwarded-for": VISITOR },
    body: body && JSON.stringify(body),
  });

test("one trace leads from the request over its queries to the email, without private data", async () => {
  const user = await createUser({ fullName: "Asha Rao" });
  expect((await ask("/api/health")).status).toBe(200);
  expect((await ask("/api/auth/verify-email?token=secret-of-the-link")).status).toBeGreaterThanOrEqual(400);
  expect((await ask("/api/auth/login", { email: user.email, password: PASSWORD })).status).toBe(200);
  expect((await ask("/api/auth/forgot-password", { email: user.email })).status).toBe(200);
  await server.logged("Email sent successfully");
  // Whatever was not sent yet goes out now.
  expect(await server.stop()).toBe(0);

  const { spans, text } = receiver;
  const byId = new Map(spans.map((span) => [span.spanId, span]));
  const wayUp = (span) => (span ? [span.name, ...wayUp(byId.get(span.parentSpanId))] : []);
  const named = (name) => spans.find((span) => span.name === name);

  const request = named("POST /api/auth/forgot-password");
  expect(request.attributes).toMatchObject({ "http.route": "/api/auth/forgot-password", "http.response.status_code": 200 });
  expect(request.resource).toMatchObject({ "service.name": "eco-api", "deployment.environment.name": "test" });
  // The email was sent by a job that this request left behind.
  expect(named("Email").traceId).toBe(request.traceId);
  expect(wayUp(named("Email"))).toEqual(["Email", "job send-email", "POST /api/auth/forgot-password"]);
  // Its queries are there, with their SQL.
  const queries = spans.filter((span) => span.traceId === request.traceId && span.attributes["db.query.text"]);
  expect(queries.length).toBeGreaterThan(1);
  for (const query of queries) expect(wayUp(query)).toContain("POST /api/auth/forgot-password");

  // Work by the clock has a name too, and health checks leave no trace.
  expect(named("release expired reservations")).toBeDefined();
  expect(spans.filter(({ name, attributes }) => /health/.test(name + attributes["url.path"]))).toEqual([]);

  const [link] = mail.mails[0].match(/token=3D([\w=\n-]+)/) ?? mail.mails[0].match(/token=[\w-]+/);
  expect(link).toBeTruthy();
  for (const secret of [user.email, PASSWORD, "Asha", BROWSER, VISITOR, "secret-of-the-link", "passwordHash:"]) {
    expect(text).not.toContain(secret);
  }

  // From a line in the log to its trace.
  expect(server.lines.find((line) => line.route === "/api/auth/forgot-password").traceId).toBe(request.traceId);
});

test("a receiver that is away disturbs nobody", async () => {
  const other = await startServer({ OTEL_EXPORTER_OTLP_ENDPOINT: "http://127.0.0.1:9", OTEL_EXPORTER_OTLP_TIMEOUT: "500" });
  expect((await fetch(`${other.url}/api/products`)).status).toBe(200);
  expect(await other.stop()).toBe(0);
  expect(other.lines.filter(({ msg }) => msg === "Traces do not arrive")).toHaveLength(1);

  // Nor when it takes the usual ten seconds to give up.
  const patient = await startServer({ OTEL_EXPORTER_OTLP_ENDPOINT: "http://127.0.0.1:9" });
  const asked = Date.now();
  expect(await patient.stop()).toBe(0);
  expect(Date.now() - asked).toBeLessThan(5000);
});
