const crypto = require("crypto");
const prisma = require("../lib/prisma");
const ApiError = require("../utils/ApiError");
const { signupConsents } = require("../config/privacy.constants");
const env = require("../config/env");
const logger = require("../lib/logger");
const { enqueue } = require("../lib/jobQueue");
const live = require("../lib/live");
const events = require("./notifications/events");
const {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
  expiryDateFrom,
} = require("../utils/jwt");
const { hashPassword, verifyPassword, needsRehash, pretendToVerify } = require("../utils/password");

// Never return passwordHash. Defining the shape once prevents it leaking
// from a route someone adds later.
const PUBLIC_USER_FIELDS = {
  id: true,
  email: true,
  fullName: true,
  dateOfBirth: true,
  gender: true,
  aboutYou: true,
  avatarUrl: true,
  role: true,
  emailVerifiedAt: true,
  createdAt: true,
};

// Login reads the whole row (it needs passwordHash to compare), so it cannot
// use a Prisma `select`. This projects that full row down to the same shape
// PUBLIC_USER_FIELDS produces, so /register, /login and /me never drift apart
// and passwordHash cannot ride along by accident.
//
// Null values are stripped so the response only contains fields that are
// actually set — cleaner for the frontend and smaller over the wire.
function toPublicUser(user) {
  return Object.fromEntries(
    Object.keys(PUBLIC_USER_FIELDS)
      .filter((key) => user[key] !== null && user[key] !== undefined)
      .map((key) => [key, user[key]]),
  );
}

async function issueTokens(user) {
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      expiresAt: expiryDateFrom(env.JWT_REFRESH_EXPIRES_IN),
    },
  });

  return { accessToken, refreshToken };
}

// ----------------------- EMAIL VERIFICATION -----------------------

function generateVerificationToken() {
  return crypto.randomBytes(32).toString("hex");
}

function verificationUrlFor(rawToken) {
  const base = env.CLIENT_ORIGIN.split(",")[0].trim().replace(/\/$/, "");
  return `${base}/verify-email?token=${rawToken}`;
}

// Fire-and-forget: a failure must not fail registration. Same reasoning as
// forgotPassword — the user can resend later.
async function sendVerification(user) {
  const rawToken = generateVerificationToken();

  // Invalidate any earlier unused tokens for this user.
  await prisma.$transaction([
    prisma.emailVerificationToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    }),
    prisma.emailVerificationToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(rawToken),
        expiresAt: expiryDateFrom(env.EMAIL_VERIFICATION_EXPIRES_IN),
      },
    }),
  ]);

  // Enqueue for background delivery — the worker handles retries and errors.
  // A queue failure must not fail registration; the user can resend later.
  try {
    await enqueue("send-email", {
      type: "verification",
      to: user.email,
      fullName: user.fullName,
      verifyUrl: verificationUrlFor(rawToken),
      expiresInLabel: humanizeDuration(env.EMAIL_VERIFICATION_EXPIRES_IN),
    });
  } catch (err) {
    logger.error({ err, email: "verification" }, "Could not queue an email");
  }
}

async function register({ email, password, fullName, marketingOptIn = false }) {
  const nameToUse =
    fullName && fullName.trim() ? fullName.trim() : email.split("@")[0];
  const passwordHash = await hashPassword(password);
  const now = new Date();

  // The validator has already required the privacy notice and the 18+
  // confirmation. Both are stored with the account in one write, so an account
  // can never exist without a record of what its owner agreed to.
  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      fullName: nameToUse,
      ageConfirmedAt: now,
      consents: {
        create: signupConsents({
          marketing: marketingOptIn,
          source: "signup",
          at: now,
        }),
      },
    },
    select: PUBLIC_USER_FIELDS,
  });

  // Send verification email — does not block registration on failure.
  await sendVerification({ id: user.id, email, fullName: nameToUse });

  const tokens = await issueTokens({ id: user.id, role: user.role });
  return { user: toPublicUser(user), ...tokens };
}

/**
 * Replaces an older kind of hash. Only possible while signing in, the one moment
 * the password is known. Never in the way: the customer is already signed in, and
 * a password that was changed in the same moment is left alone.
 */
async function storeAgain(user, password) {
  try {
    await prisma.user.updateMany({
      where: { id: user.id, passwordHash: user.passwordHash },
      data: { passwordHash: await hashPassword(password) },
    });
  } catch (err) {
    logger.warn({ err, userId: user.id }, "Could not renew a password hash");
  }
}

async function login({ email, password }) {
  const user = await prisma.user.findUnique({ where: { email } });

  // A wrong email must not answer faster than a wrong password: the difference
  // would tell which emails are registered.
  const passwordMatches = user
    ? await verifyPassword(password, user.passwordHash)
    : await pretendToVerify(password, email);

  // One vague message for both cases, on purpose — never confirm that an
  // email exists to someone who cannot log in.
  if (!user || !passwordMatches) {
    throw ApiError.unauthorized("Incorrect email or password");
  }

  if (!user.isActive) {
    throw ApiError.forbidden("This account has been deactivated");
  }

  const tokens = await issueTokens(user);
  if (needsRehash(user.passwordHash)) await storeAgain(user, password);

  return {
    user: toPublicUser(user),
    ...tokens,
  };
}

// Rotation: every refresh revokes the old token and issues a new one. If a
// stolen token is used, the legitimate user's next refresh fails and the
// theft becomes visible instead of granting silent permanent access.
async function refresh(rawToken) {
  let payload;
  try {
    payload = verifyRefreshToken(rawToken);
  } catch {
    throw ApiError.unauthorized("Invalid or expired refresh token");
  }

  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    include: { user: true },
  });

  if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
    throw ApiError.unauthorized("Refresh token is no longer valid");
  }

  if (stored.userId !== payload.sub) {
    throw ApiError.unauthorized("Refresh token does not match its user");
  }

  if (!stored.user.isActive) {
    throw ApiError.forbidden("This account has been deactivated");
  }

  await prisma.refreshToken.update({
    where: { id: stored.id },
    data: { revokedAt: new Date() },
  });

  return issueTokens(stored.user);
}

// Idempotent by design: logging out twice, or with a token that was already
// revoked, is not an error worth surfacing to the client.
//
// Revoking the presented refresh token is the whole job. The access token is
// left alone because a stateless JWT cannot be un-issued — it simply dies at
// its own expiry, which is why the access lifetime is kept short. What matters
// is that the session can no longer be *extended*.
//
// userId is the fallback for a client that has lost its refresh token but still
// holds a valid access token. There is no way to tell which stored row belonged
// to that device, so every live session for the user is revoked. Signing out of
// more than you asked for is the safe direction to err in; leaving a session
// alive because the client mislaid a string is not.
async function logout({ refreshToken, userId }) {
  if (refreshToken) {
    await prisma.refreshToken.updateMany({
      where: { tokenHash: hashToken(refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return;
  }

  if (userId) await logoutAllDevices(userId);
}

async function logoutAllDevices(userId) {
  await prisma.refreshToken.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  live.disconnectUser(userId);
}

// ------------------------- PASSWORD RESET -------------------------

// 32 random bytes, not a JWT. A reset token carries no claims worth reading
// and must be revocable the instant it is used — a stateless JWT cannot be
// un-issued, so the database row is the source of truth.
function generateResetToken() {
  return crypto.randomBytes(32).toString("hex");
}

// "30m" -> "30 minutes", for the email body.
function humanizeDuration(duration) {
  const match = /^(\d+)([smhd])$/.exec(duration);
  if (!match) return duration;

  const value = Number(match[1]);
  const unit = { s: "second", m: "minute", h: "hour", d: "day" }[match[2]];

  return `${value} ${unit}${value === 1 ? "" : "s"}`;
}

// CLIENT_ORIGIN may hold several comma-separated origins for CORS. The email
// needs exactly one, so the first is treated as the canonical site.
function resetUrlFor(rawToken) {
  const base = env.CLIENT_ORIGIN.split(",")[0].trim().replace(/\/$/, "");
  return `${base}/reset-password?token=${rawToken}`;
}

// Always resolves the same way whether or not the email is registered.
//
// Returning "no account with that email" here would turn this endpoint into
// a free membership check: an attacker could submit a breached email list and
// learn exactly which of your customers to target.
async function forgotPassword({ email }) {
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, fullName: true, isActive: true },
  });

  // Deactivated accounts are treated as non-existent — a reset link must not
  // be a way back into a banned account.
  if (!user || !user.isActive) return;

  const rawToken = generateResetToken();

  // Invalidate any earlier unused links for this user in the same transaction
  // that creates the new one. Otherwise requesting a second reset leaves the
  // first link live, widening the window an intercepted email is useful for.
  await prisma.$transaction([
    prisma.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    }),
    prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(rawToken),
        expiresAt: expiryDateFrom(env.PASSWORD_RESET_EXPIRES_IN),
      },
    }),
  ]);

  // Enqueue for background delivery. The worker retries on SMTP failure.
  // A queue failure must not surface as a 500 here — the controller's reply
  // is identical either way, preventing the account-existence leak.
  try {
    await enqueue("send-email", {
      type: "password-reset",
      to: user.email,
      fullName: user.fullName,
      resetUrl: resetUrlFor(rawToken),
      expiresInLabel: humanizeDuration(env.PASSWORD_RESET_EXPIRES_IN),
    });
  } catch (err) {
    logger.error({ err, email: "password-reset" }, "Could not queue an email");
  }
}

// The emailed token is the ONLY accepted proof here.
//
// Do not add a path that looks the account up by email instead. Possession of
// the token is what proves the caller can read that inbox; an email address is
// public information, so accepting one would let anybody overwrite anybody's
// password by knowing their address. If a caller has no token, the answer is
// to send them back to forgotPassword, not to trust what they typed.
async function resetPassword({ token, password }) {
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });

  // One message for unknown, already-used and expired tokens. Distinguishing
  // them would tell someone holding an intercepted link whether it is still
  // live, and whether the address it belongs to has an account at all.
  const invalid = ApiError.badRequest(
    "This reset link is invalid or has expired. Please request a new one.",
  );

  if (!record || record.usedAt || record.expiresAt < new Date()) throw invalid;

  // Same treatment as forgotPassword: a reset link must not be a way back into
  // a deactivated account, even if the link itself is still valid.
  if (!record.user.isActive) throw invalid;

  const passwordHash = await hashPassword(password);

  // One transaction for all three writes. If consuming the token failed after
  // the password was already written, the link would stay usable — and a reset
  // link that works twice is a reset link an attacker can replay.
  await prisma.$transaction([
    prisma.user.update({
      where: { id: record.userId },
      data: { passwordHash },
    }),
    prisma.refreshToken.updateMany({
      where: { userId: record.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
    prisma.passwordResetToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    }),
  ]);
  live.disconnectUser(record.userId);
  events.passwordChanged(record.userId);
}

// For users who know their password and are already logged in.
async function changePassword({ userId, currentPassword, newPassword }) {
  const user = await prisma.user.findUnique({ where: { id: userId } });

  if (!user) throw ApiError.unauthorized("Account not found");

  const matches = await verifyPassword(currentPassword, user.passwordHash);
  // The session is fine here. The code of its own tells the apps not to renew
  // it and send the same wrong password a second time.
  if (!matches) throw new ApiError(401, "Your current password is incorrect", undefined, "WRONG_PASSWORD");

  const passwordHash = await hashPassword(newPassword);

  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
    prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);

  live.disconnectUser(userId);
  events.passwordChanged(userId);

  // Every session was just revoked, including this one. Issue a fresh pair so
  // the device that made the change stays logged in and only the *other*
  // sessions are signed out.
  return issueTokens({ id: user.id, role: user.role });
}

async function verifyEmail({ token }) {
  const record = await prisma.emailVerificationToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });

  const invalid = ApiError.badRequest(
    "This verification link is invalid or has expired. Please request a new one.",
  );

  if (!record || record.usedAt || record.expiresAt < new Date()) throw invalid;
  if (!record.user.isActive) throw invalid;

  // Already verified — idempotent success.
  if (record.user.emailVerifiedAt) {
    // Still consume the token so it cannot be replayed.
    await prisma.emailVerificationToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    });
    return;
  }

  await prisma.$transaction([
    prisma.user.update({
      where: { id: record.userId },
      data: { emailVerifiedAt: new Date() },
    }),
    prisma.emailVerificationToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    }),
  ]);
  events.customerJoined({ id: record.userId });
}

async function resendVerification({ userId }) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      fullName: true,
      isActive: true,
      emailVerifiedAt: true,
    },
  });

  if (!user || !user.isActive) {
    throw ApiError.notFound("Account not found");
  }

  if (user.emailVerifiedAt) {
    throw ApiError.badRequest("Email is already verified");
  }

  await sendVerification(user);
}

module.exports = {
  register,
  login,
  refresh,
  logout,
  logoutAllDevices,
  forgotPassword,
  resetPassword,
  changePassword,
  verifyEmail,
  resendVerification,
  PUBLIC_USER_FIELDS,
  // Shared with the OAuth login path so both mint sessions and shape user
  // responses identically — one definition, no drift.
  issueTokens,
  issueTokensFor: issueTokens,
  toPublicUserFromRow: toPublicUser,
};
