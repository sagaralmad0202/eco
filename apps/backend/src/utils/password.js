// The one place that knows how passwords are stored.
//
// New passwords are hashed with Argon2id, using the settings OWASP recommends
// (19 MiB of memory, 2 passes, 1 lane). The work runs outside the event loop.
// Accounts from before that have bcrypt hashes. They stay valid, and signing in
// replaces them (see needsRehash).
//
// Hashes are stored in the standard text form, so any Argon2 library can check them:
//   $argon2id$v=19$m=19456,t=2,p=1$<salt>$<hash>
const crypto = require("crypto");
const { promisify } = require("util");
const bcrypt = require("bcryptjs");

const env = require("../config/env");
const logger = require("../lib/logger");

const MEMORY_KIB = 19456;
const PASSES = 2;
const LANES = 1;
const HASH_BYTES = 32;
const SALT_BYTES = 16;
const BCRYPT_ROUNDS = 12;

// Part of Node since 24.7. An older Node keeps writing bcrypt.
const argon2 = crypto.argon2 && promisify(crypto.argon2);
const PHC = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/;

const base64 = (bytes) => bytes.toString("base64").replace(/=+$/, "");
const argon2Text = (salt, hash) => `$argon2id$v=19$m=${MEMORY_KIB},t=${PASSES},p=${LANES}$${base64(salt)}$${base64(hash)}`;

if (!argon2 && env.PASSWORD_HASHING === "argon2id") {
  logger.warn({ node: process.version }, "This Node.js has no Argon2 (24.7 or newer is needed): passwords stay on bcrypt");
}

const useArgon2 = () => Boolean(argon2) && env.PASSWORD_HASHING === "argon2id";

async function hashPassword(password) {
  if (!useArgon2()) return bcrypt.hash(password, BCRYPT_ROUNDS);
  const nonce = crypto.randomBytes(SALT_BYTES);
  const hash = await argon2("argon2id", {
    message: password,
    nonce,
    memory: MEMORY_KIB,
    passes: PASSES,
    parallelism: LANES,
    tagLength: HASH_BYTES,
  });
  return argon2Text(nonce, hash);
}

async function verifyPassword(password, stored) {
  if (typeof stored !== "string") return false;
  if (!stored.startsWith("$argon2")) return bcrypt.compare(password, stored);

  const parts = PHC.exec(stored);
  if (!parts) return false;
  // Not "wrong password": the customer typed the right one, this server cannot tell.
  if (!argon2) throw new Error("This Node.js cannot check Argon2 passwords; use version 24.7 or newer");
  const [, memory, passes, lanes, salt, hash] = parts;
  const expected = Buffer.from(hash, "base64");
  const actual = await argon2("argon2id", {
    message: password,
    nonce: Buffer.from(salt, "base64"),
    memory: Number(memory),
    passes: Number(passes),
    parallelism: Number(lanes),
    tagLength: expected.length,
  });
  return crypto.timingSafeEqual(actual, expected);
}

/** Whether a password that was just checked should be stored again, in today's form. */
function needsRehash(stored) {
  if (!useArgon2()) return false;
  const parts = PHC.exec(stored);
  return !parts || Number(parts[1]) !== MEMORY_KIB || Number(parts[2]) !== PASSES || Number(parts[3]) !== LANES;
}

// ------------------------ sign-in without an account ------------------------

// Made-up hashes that no password fits. Checking one is as much work as a real one.
const madeUp = {
  bcrypt: bcrypt.genSaltSync(BCRYPT_ROUNDS) + crypto.randomBytes(16).toString("hex").slice(1),
  argon2id: argon2Text(crypto.randomBytes(SALT_BYTES), crypto.randomBytes(HASH_BYTES)),
};

/**
 * Takes as long as checking a real password, for an address that has no account.
 * Answering at once would tell which addresses are registered. Real accounts have
 * either kind of hash, so an address without one gets either kind too: always
 * the same one for the same address.
 */
async function pretendToVerify(password, email) {
  const looksOld = crypto.createHmac("sha256", env.JWT_ACCESS_SECRET).update(String(email)).digest()[0] % 2 === 0;
  await verifyPassword(password, looksOld || !useArgon2() ? madeUp.bcrypt : madeUp.argon2id);
  return false;
}

module.exports = { hashPassword, verifyPassword, needsRehash, pretendToVerify };
