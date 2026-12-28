const bcrypt = require("bcryptjs");
const env = require("../src/config/env");
const { hashPassword, verifyPassword, needsRehash, pretendToVerify } = require("../src/utils/password");

const PASSWORD = "correct horse 9 बैटरी";
const kind = env.PASSWORD_HASHING;
afterEach(() => {
  env.PASSWORD_HASHING = kind;
});

test("a new password is stored with Argon2id at the recommended strength", async () => {
  const stored = await hashPassword(PASSWORD);
  expect(stored).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$[A-Za-z0-9+/]{22}\$[A-Za-z0-9+/]{43}$/);
  expect(stored).not.toContain(PASSWORD);
  expect(await verifyPassword(PASSWORD, stored)).toBe(true);
  expect(await verifyPassword(`${PASSWORD} `, stored)).toBe(false);
  expect(needsRehash(stored)).toBe(false);
});

test("the same password never looks the same twice", async () => {
  expect(await hashPassword(PASSWORD)).not.toBe(await hashPassword(PASSWORD));
});

test("a hash made by the reference implementation is understood", async () => {
  // $ printf password | argon2 somesalt -id -v 13 -t 2 -k 65536 -p 1 -l 32 (test vector of the Argon2 project)
  const stored = "$argon2id$v=19$m=65536,t=2,p=1$c29tZXNhbHQ$CTFhFdXPJO1aFaMaO6Mm5c8y7cJHAph8ArZWb2GRPPc";
  expect(await verifyPassword("password", stored)).toBe(true);
  expect(await verifyPassword("Password", stored)).toBe(false);
  // Valid, but not today's settings.
  expect(needsRehash(stored)).toBe(true);
});

test("old bcrypt passwords stay valid and are due for renewal", async () => {
  const stored = await bcrypt.hash(PASSWORD, 4);
  expect(await verifyPassword(PASSWORD, stored)).toBe(true);
  expect(await verifyPassword("something else", stored)).toBe(false);
  expect(needsRehash(stored)).toBe(true);
});

test("PASSWORD_HASHING=bcrypt writes bcrypt, still reads Argon2id and renews nothing", async () => {
  const modern = await hashPassword(PASSWORD);
  env.PASSWORD_HASHING = "bcrypt";
  const stored = await hashPassword(PASSWORD);
  expect(stored).toMatch(/^\$2[ab]\$12\$/);
  expect(await verifyPassword(PASSWORD, stored)).toBe(true);
  expect(await verifyPassword(PASSWORD, modern)).toBe(true);
  expect(needsRehash(stored)).toBe(false);
  expect(needsRehash(modern)).toBe(false);
});

test.each([undefined, null, "", "plain text", "$argon2id$v=19$m=1$x$y", "$argon2i$v=19$m=65536,t=2,p=1$c29tZXNhbHQ$AAAA"])(
  "a broken stored value (%s) never lets anybody in",
  async (stored) => {
    expect(await verifyPassword(PASSWORD, stored)).toBe(false);
    expect(await verifyPassword("", stored)).toBe(false);
  },
);

test("an address without an account is refused after real work", async () => {
  const check = jest.spyOn(bcrypt, "compare");
  const calculate = jest.spyOn(bcrypt, "hash");
  const times = [];
  for (let i = 0; i < 12; i += 1) {
    const started = performance.now();
    expect(await pretendToVerify(PASSWORD, `nobody${i}@example.test`)).toBe(false);
    times.push(performance.now() - started);
  }
  expect(Math.min(...times)).toBeGreaterThan(5);
  // Some look like an old account, some like a new one. Each costs one calculation, as
  // a real check does, the first one too.
  expect(check.mock.calls.length).toBeGreaterThan(0);
  expect(check.mock.calls.length).toBeLessThan(12);
  expect(calculate).toHaveBeenCalledTimes(check.mock.calls.length);
});
