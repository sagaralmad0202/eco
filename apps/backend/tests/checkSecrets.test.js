const { findSecrets } = require("../scripts/checkSecrets");

const kinds = (file, text) => findSecrets(file, text).map(({ kind }) => kind);
// Put together here, so that this file contains no key itself.
const some = (count) => "aB3dE5fG7h".repeat(10).slice(0, count);

test.each([
  ["private key", ["-----BEGIN RSA", "PRIVATE KEY-----"].join(" ")],
  ["AWS access key", `AKIA${"A1B2C3D4".repeat(2)}`],
  ["Google API key", `AIza${some(35)}`],
  ["Google OAuth secret", `GOCSPX-${some(28)}`],
  ["Razorpay live key", `rzp_live_${some(14)}`],
  ["Stripe secret key", `sk_live_${some(24)}`],
  ["Neon password", `npg_${some(12)}`],
  ["Brevo key", `xsmtpsib-${"0a1b2c3d".repeat(8)}-${some(16)}`],
  ["Render API key", `rnd_${some(28)}`],
  ["GitHub token", `ghp_${some(36)}`],
  ["Cloudinary URL", `cloudinary://123456789012345:${some(27)}@demo`],
])("finds a %s anywhere", (kind, secret) => {
  expect(findSecrets("src/a.js", `const a = 1;\nconst key = "${secret}";`)).toEqual([{ line: 2, kind }]);
});

test("finds a database password, but not the placeholders of the documentation", () => {
  const url = (password, host) => `DATABASE_URL="postgresql://${["owner", password].join(":")}@${host}/shop"`;
  expect(kinds("README.md", url(some(12), "ep-1.neon.tech"))).toEqual(["connection string with a password"]);
  expect(kinds("a.yml", `redis://${["default", some(12)].join(":")}@cache.internal.net:6379`)).toHaveLength(1);
  for (const harmless of [
    url("PASSWORD", "ep-xxxx.neon.tech"),
    url("<password>", "ep-1.neon.tech"),
    url("${PASS}", "ep-1.neon.tech"),
    url(some(12), "localhost"),
    url(some(12), "127.0.0.1"),
    url(some(12), "db.example.test"),
    "postgresql://ep-1.neon.tech/shop",
  ]) {
    expect(kinds("README.md", harmless)).toEqual([]);
  }
});

test("finds a filled-in private setting in an .env file", () => {
  expect(kinds("apps/backend/.env.example", `PORT=5000\nJWT_ACCESS_SECRET="${some(40)}"`)).toEqual(["value for JWT_ACCESS_SECRET"]);
  expect(kinds("apps/web/.env", `SMTP_PASS=${some(16)}`)).toEqual(["value for SMTP_PASS"]);
  expect(
    kinds(".env.example", 'JWT_ACCESS_SECRET="replace-with-a-long-random-string"\nSMTP_PASS=""\nGEMINI_API_KEY=\nVITE_GOOGLE_CLIENT_ID=123.apps'),
  ).toEqual([]);
  // The names of settings appear all over the code.
  expect(kinds("src/config/env.js", "JWT_ACCESS_SECRET=whatever")).toEqual([]);
});

test("reports where, never what", () => {
  const secret = `AIza${some(35)}`;
  expect(JSON.stringify(findSecrets("a.js", secret))).not.toContain(secret);
});
