const bcrypt = require("bcryptjs");

jest.mock("../src/lib/prisma", () => ({
  user: { findUnique: jest.fn(), updateMany: jest.fn() },
  refreshToken: { create: jest.fn() },
}));

const prisma = require("../src/lib/prisma");
const { login } = require("../src/services/auth.service");
const { hashPassword, verifyPassword } = require("../src/utils/password");

const PASSWORD = "correct-horse-9";
const account = async (passwordHash) => ({
  id: "8c04efed-21f2-4389-9782-e4ec3aacd702",
  email: "a@example.test",
  role: "CUSTOMER",
  isActive: true,
  passwordHash,
});

beforeEach(() => jest.clearAllMocks());

test("signing in replaces an old bcrypt hash, unless the password was changed meanwhile", async () => {
  const user = await account(await bcrypt.hash(PASSWORD, 4));
  prisma.user.findUnique.mockResolvedValue(user);

  const result = await login({ email: user.email, password: PASSWORD });
  expect(result.accessToken).toEqual(expect.any(String));
  expect(JSON.stringify(result)).not.toContain("passwordHash");

  const [{ where, data }] = prisma.user.updateMany.mock.calls[0];
  // Only while the stored hash is still the one that was just checked.
  expect(where).toEqual({ id: user.id, passwordHash: user.passwordHash });
  expect(data.passwordHash).toMatch(/^\$argon2id\$/);
  expect(await verifyPassword(PASSWORD, data.passwordHash)).toBe(true);
});

test("a wrong password replaces nothing, and a current hash is left alone", async () => {
  prisma.user.findUnique.mockResolvedValue(await account(await bcrypt.hash(PASSWORD, 4)));
  await expect(login({ email: "a@example.test", password: "wrong" })).rejects.toMatchObject({ statusCode: 401 });
  prisma.user.findUnique.mockResolvedValue(await account(await hashPassword(PASSWORD)));
  await login({ email: "a@example.test", password: PASSWORD });
  expect(prisma.user.updateMany).not.toHaveBeenCalled();
});

test("a failed replacement does not stop the sign-in", async () => {
  prisma.user.findUnique.mockResolvedValue(await account(await bcrypt.hash(PASSWORD, 4)));
  prisma.user.updateMany.mockRejectedValue(new Error("database is gone"));
  expect((await login({ email: "a@example.test", password: PASSWORD })).accessToken).toEqual(expect.any(String));
});
