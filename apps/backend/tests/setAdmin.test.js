const bcrypt = require("bcryptjs");
const { verifyPassword } = require("../src/utils/password");
const { apply, checkEmail, checkPassword, plan } = require("../scripts/setAdmin");

const hash = (text) => bcrypt.hashSync(text, 4);

function fakePrisma({ existing = null, others = [] } = {}) {
  return {
    user: {
      findUnique: jest.fn().mockResolvedValue(existing),
      findMany: jest.fn().mockResolvedValue(others),
      upsert: jest.fn((args) => args),
      updateMany: jest.fn((args) => args),
    },
    refreshToken: { updateMany: jest.fn((args) => args) },
    $transaction: jest.fn().mockResolvedValue([]),
  };
}

test("one admin is left: the rest are demoted, and one with the published password is switched off", async () => {
  const others = [
    { id: "u1", email: "a@example.test", passwordHash: hash("Something-else-1") },
    { id: "u2", email: "admin@shop.local", passwordHash: hash("Admin@12345") },
  ];
  const prisma = fakePrisma({ others });
  const changes = await plan(prisma, "boss@example.test");
  expect(changes.demote.map((u) => u.id)).toEqual(["u1"]);
  expect(changes.switchOff.map((u) => u.id)).toEqual(["u2"]);

  await apply(prisma, { email: "boss@example.test", fullName: "Boss", password: "correct-horse-9" }, changes);
  const { create } = prisma.user.upsert.mock.calls[0][0];
  expect(create).toMatchObject({ email: "boss@example.test", role: "ADMIN", isActive: true });
  expect(await verifyPassword("correct-horse-9", create.passwordHash)).toBe(true);
  expect(JSON.stringify(prisma.user.upsert.mock.calls)).not.toContain("correct-horse-9");
  expect(prisma.user.updateMany.mock.calls.map(([args]) => args)).toEqual([
    { where: { id: { in: ["u1"] } }, data: { role: "CUSTOMER" } },
    { where: { id: { in: ["u2"] } }, data: { role: "CUSTOMER", isActive: false } },
  ]);
  expect(prisma.refreshToken.updateMany.mock.calls[0][0].where.userId.in).toEqual(["u1", "u2"]);
  expect(prisma.$transaction).toHaveBeenCalledTimes(1);
}, 15000);

test("an existing account that becomes the admin is signed out everywhere", async () => {
  const prisma = fakePrisma({ existing: { id: "u9" } });
  await apply(
    prisma,
    { email: "boss@example.test", fullName: "Boss", password: "correct-horse-9" },
    await plan(prisma, "boss@example.test"),
  );
  expect(prisma.refreshToken.updateMany.mock.calls[0][0].where.userId.in).toEqual(["u9"]);
}, 15000);

test("weak and published passwords are refused, and the email is tidied", () => {
  expect(() => checkPassword("short-1")).toThrow();
  expect(() => checkPassword("Admin@12345")).toThrow();
  expect(() => checkPassword("onlyletterslong")).toThrow(/number/);
  expect(checkPassword("correct-horse-9")).toBe("correct-horse-9");
  expect(() => checkEmail("not an email")).toThrow();
  expect(checkEmail("Boss@Example.com")).toBe("boss@example.com");
});
