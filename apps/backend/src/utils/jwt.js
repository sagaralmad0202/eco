const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const env = require("../config/env");
const { durationMs } = require("./duration");

// Two different secrets on purpose. If the access secret ever leaks, an
// attacker still cannot mint refresh tokens and keep the session alive.

function signAccessToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN,
  });
}

// With an id of its own (jti): a token only holds the user and the time in
// seconds, so two sessions opened in the same second had the same token. Only
// one of them could be stored, and the other person's sign-in failed.
function signRefreshToken(user) {
  return jwt.sign(
    { sub: user.id, type: "refresh", jti: crypto.randomUUID() },
    env.JWT_REFRESH_SECRET,
    { expiresIn: env.JWT_REFRESH_EXPIRES_IN },
  );
}

function verifyAccessToken(token) {
  return jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ["HS256"] });
}

function verifyRefreshToken(token) {
  return jwt.verify(token, env.JWT_REFRESH_SECRET, { algorithms: ["HS256"] });
}

// Refresh tokens are stored in the database as SHA-256 hashes, never raw —
// the same reasoning as password hashing. A stolen database dump then
// contains nothing an attacker can replay.
//
// SHA-256 (not bcrypt) is correct here: the token is already 200+ bits of
// randomness, so it needs no slow hashing, and lookups must be fast.
function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

// Turns "7d" / "15m" / "30s" into a future Date, for the DB expiry column.
function expiryDateFrom(duration) {
  return new Date(Date.now() + durationMs(duration));
}

module.exports = {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  hashToken,
  expiryDateFrom,
};
