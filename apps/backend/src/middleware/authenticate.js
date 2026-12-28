const prisma = require("../lib/prisma");
const requestContext = require("../lib/requestContext");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const { verifyAccessToken } = require("../utils/jwt");

const publicMediaUrl = require("../utils/publicMediaUrl");
const { ACCESS_COOKIE, REFRESH_COOKIE, setAuthCookies } = require("../utils/cookies");

// Never from the address (?token=…): addresses end up in logs and in the
// browser's history.
function extractAccessToken(req) {
  const header = req.headers?.authorization || "";
  if (header.startsWith("Bearer ")) {
    return header.slice(7).trim();
  }
  return req.cookies?.[ACCESS_COOKIE] || null;
}

/**
 * The access token is gone but the refresh cookie is still there: a new token,
 * or null when that one is invalid, expired or revoked. A database that does not
 * answer says nothing about it, and is no reason to sign anybody out.
 */
async function renewSession(req, res) {
  const authService = require("../services/auth.service");
  try {
    const tokens = await authService.refresh(req.cookies[REFRESH_COOKIE]);
    setAuthCookies(res, tokens);
    res.setHeader("x-access-token", tokens.accessToken);
    return tokens.accessToken;
  } catch (err) {
    if (err instanceof ApiError && err.statusCode < 500) return null;
    throw err;
  }
}

/**
 * Re-read on every request. A token issued before an account was banned must
 * stop working immediately, not when the token expires.
 */
async function signedInUser({ sub }) {
  const user = await prisma.user.findUnique({
    where: { id: sub },
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      isActive: true,
      emailVerifiedAt: true,
      avatarUrl: true,
      address: true,
    },
  });

  if (!user || !user.isActive) {
    throw ApiError.unauthorized("Account is no longer active");
  }

  user.avatarUrl = publicMediaUrl(user.avatarUrl);
  requestContext.add({ userId: user.id });
  return user;
}

// Requires a valid access token (via HttpOnly cookie or Bearer header). Attaches req.user.
const authenticate = asyncHandler(async (req, res, next) => {
  let token = extractAccessToken(req);
  let payload;

  if (token) {
    try {
      payload = verifyAccessToken(token);
    } catch (err) {
      if (err.name !== "TokenExpiredError") {
        throw ApiError.unauthorized("Invalid access token");
      }
      token = null;
    }
  }

  // If access token is missing or expired, but client has a valid HttpOnly refreshToken cookie:
  if (!token && req.cookies?.[REFRESH_COOKIE]) {
    token = await renewSession(req, res);
    if (token) payload = verifyAccessToken(token);
  }

  if (!token) {
    throw ApiError.unauthorized("Missing access token");
  }

  if (!payload) {
    throw ApiError.unauthorized("Access token expired");
  }

  req.user = await signedInUser(payload);
  req.token = token;
  next();
});

// Use AFTER authenticate:  router.post("/", authenticate, requireRole("ADMIN"), handler)
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!roles.includes(req.user.role)) {
      return next(
        ApiError.forbidden("You do not have access to this resource"),
      );
    }
    next();
  };
}

// Attaches req.user when a valid token is present (cookie or Bearer header),
// and carries on quietly only when no token was sent.
const optionalAuth = asyncHandler(async (req, res, next) => {
  let token = extractAccessToken(req);

  if (!token) {
    if (!req.cookies?.[REFRESH_COOKIE]) return next();
    token = await renewSession(req, res);
    if (!token) return next();
  }

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      throw ApiError.unauthorized("Access token expired");
    }
    throw ApiError.unauthorized("Invalid access token");
  }

  req.user = await signedInUser(payload);
  req.token = token;
  next();
});

// Use AFTER authenticate. Gates operations that require a verified email
// (e.g. placing orders, making payments). A user who has not yet verified
// can still browse, manage their cart, and resend the verification email.
function requireVerifiedEmail(req, res, next) {
  if (!req.user) return next(ApiError.unauthorized());
  if (!req.user.emailVerifiedAt) {
    return next(
      ApiError.forbidden(
        "Please verify your email address before continuing. " +
          "Check your inbox or request a new verification link.",
      ),
    );
  }
  next();
}

module.exports = {
  authenticate,
  requireRole,
  requireVerifiedEmail,
  optionalAuth,
  extractAccessToken,
};
