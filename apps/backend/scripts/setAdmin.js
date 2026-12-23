// Sets the ONE account that can use the admin website. Run it in a terminal:
//
//   npm run admin:set
//
// It asks for a name, email and password (the password is not shown, saved or
// logged; only its hash goes to the database), shows what will change, and
// changes nothing until you type yes. Every other admin becomes an ordinary
// customer and keeps their orders. An account that still has the password older
// versions of prisma/seed.js published on GitHub is switched off.
//
// Run it again to choose another admin or to set a new password.

const readline = require("readline");
const bcrypt = require("bcryptjs");
const { registerSchema } = require("../src/middleware/validators/auth.validators");

const PUBLISHED_PASSWORD = "Admin@12345";
const BCRYPT_ROUNDS = 12;
const { email: emailRule, password: passwordRule } = registerSchema.innerType().shape;

const valid = (rule, value) => {
  const result = rule.safeParse(value);
  if (!result.success) throw new Error(result.error.issues[0].message);
  return result.data;
};

const checkEmail = (value) => valid(emailRule, value);

function checkPassword(value) {
  valid(passwordRule, value);
  if (value.length < 12) throw new Error("Use at least 12 characters: this account controls the shop");
  if (value === PUBLISHED_PASSWORD) throw new Error("That password is public. Choose another");
  return value;
}

/** What would change, without changing it. */
async function plan(prisma, email) {
  const select = { id: true, email: true, isActive: true, passwordHash: true };
  const [existing, others] = await Promise.all([
    prisma.user.findUnique({ where: { email }, select }),
    prisma.user.findMany({ where: { role: "ADMIN", email: { not: email } }, select }),
  ]);
  const published = await Promise.all(others.map((user) => bcrypt.compare(PUBLISHED_PASSWORD, user.passwordHash)));
  return {
    existing,
    demote: others.filter((_, i) => !published[i]),
    switchOff: others.filter((_, i) => published[i]),
  };
}

async function apply(prisma, { email, fullName, password }, { existing, demote, switchOff }) {
  const data = {
    fullName,
    passwordHash: await bcrypt.hash(password, BCRYPT_ROUNDS),
    role: "ADMIN",
    isActive: true,
    emailVerifiedAt: new Date(),
  };
  const ids = (users) => users.map((user) => user.id);
  const signOut = [...ids(demote), ...ids(switchOff), ...(existing ? [existing.id] : [])];

  // All or nothing: the shop must never be left without an admin.
  await prisma.$transaction([
    prisma.user.upsert({ where: { email }, update: { ...data, deletedAt: null }, create: { email, ...data } }),
    prisma.user.updateMany({ where: { id: { in: ids(demote) } }, data: { role: "CUSTOMER" } }),
    prisma.user.updateMany({ where: { id: { in: ids(switchOff) } }, data: { role: "CUSTOMER", isActive: false } }),
    prisma.refreshToken.updateMany({ where: { userId: { in: signOut }, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
}

function ask(question, { hidden = false } = {}) {
  return new Promise((resolve, reject) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true, historySize: 0 });
    let answered = false;
    rl.question(question, (answer) => {
      answered = true;
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer);
    });
    // Everything readline would echo after the question itself is dropped.
    if (hidden) rl._writeToOutput = () => {};
    rl.on("close", () => {
      if (!answered) reject(new Error("Stopped. Nothing was changed"));
    });
  });
}

async function askUntilValid(question, check, options) {
  for (;;) {
    const answer = await ask(question, options);
    try {
      return check(answer);
    } catch (error) {
      console.log(`  ${error.message}.`);
    }
  }
}

async function main() {
  if (!process.stdin.isTTY) throw new Error("Run this in a terminal, so that you can type the password");
  const prisma = require("../src/lib/prisma");
  try {
    console.log("\nSet the only admin of the eco shop.\n");
    const fullName = await askUntilValid("Admin's name: ", (value) => {
      const name = value.trim();
      if (name.length < 2 || name.length > 100) throw new Error("Enter 2 to 100 characters");
      return name;
    });
    const email = await askUntilValid("Email to sign in with: ", checkEmail);
    const password = await askUntilValid("Password (not shown while you type): ", checkPassword, { hidden: true });
    if ((await ask("Password again: ", { hidden: true })) !== password) {
      throw new Error("The two passwords are different. Nothing was changed");
    }

    console.log("\nChecking the database…");
    const changes = await plan(prisma, email);
    console.log(`\nThis will change the database that apps/backend/.env points to:`);
    console.log(
      changes.existing
        ? `  - ${email} already has an account: it becomes the admin, with this name and password`
        : `  - ${email}: new admin account`,
    );
    for (const user of changes.demote) console.log(`  - ${user.email}: no longer an admin, still a customer`);
    for (const user of changes.switchOff) console.log(`  - ${user.email}: switched off, its password is public`);

    if ((await ask("\nType yes to do this: ")).trim().toLowerCase() !== "yes") {
      console.log("Nothing was changed.");
      return;
    }
    await apply(prisma, { email, fullName, password }, changes);
    console.log(`\nDone. ${email} is now the only admin.`);
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`\n${error.message}.`);
    process.exitCode = 1;
  });
}

module.exports = { apply, checkEmail, checkPassword, plan };
