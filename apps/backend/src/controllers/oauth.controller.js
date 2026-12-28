const env = require("../config/env");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const oauthService = require("../services/oauth.service");
const authService = require("../services/auth.service");
const { askProvider } = require("../lib/oauth.providers");
const { absorbGuestCart } = require("./auth.controller");
const { setAuthCookies } = require("../utils/cookies");
const { allowedReturnUrl, defaultReturnUrl } = require("../utils/returnUrl");

const PROVIDERS = ["google", "facebook", "twitter"];

// The page the browser lands on after the provider callback. It reads
// ?code= / ?error= and finishes the login with a POST to /oauth/exchange.
// `returnUrl` is one that allowedReturnUrl() accepted, or null.
function frontendCallbackUrl(params, returnUrl) {
  const url = new URL(returnUrl ?? defaultReturnUrl());
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return url.toString();
}

// Redirects always carry a 303. A 302/307 can turn the browser's re-POST of
// the callback into a duplicated code exchange on some clients; nobody should
// be re-POSTing here, and 303 says so.
function redirectToFrontend(res, params, returnUrl) {
  res.redirect(303, frontendCallbackUrl(params, returnUrl));
}

// An address that is not on the list is dropped, not followed: the sign-in then
// ends on the shop's own page.
function requestedReturnUrl(req) {
  const requested = req.query.return_url || req.query.redirect_uri;
  const returnUrl = allowedReturnUrl(requested);
  if (requested && !returnUrl) req.log?.warn({ provider: req.oauthProvider }, "OAuth return address refused");
  return returnUrl;
}

// createState() puts the address behind the random part of the state. Checked
// again here, because anybody can call the callback with a state of their own.
function returnUrlFromState(state) {
  const encoded = typeof state === "string" ? state.split(".")[1] : null;
  return encoded ? allowedReturnUrl(Buffer.from(encoded, "base64url").toString("utf8")) : null;
}

// Validates :provider against a fixed list BEFORE it reaches anything that
// builds URLs or queries the database from it.
/**
 * Which Google redirect URI this request belongs with. Sign-ins started on this
 * machine (simulator, web on localhost) keep the configured localhost URI. When
 * the dev tunnel is on, anything else — a phone calling the Mac's LAN address,
 * or Google's callback arriving through the tunnel — uses the tunnel's URI,
 * because a phone can't follow a redirect to "localhost". The callback is matched
 * the same way, so the token exchange always repeats the URI Google saw.
 */
function redirectUriFor(req, provider) {
  const configured = env.OAUTH_PROVIDERS[provider]?.redirectUri;
  if (provider !== "google" || !env.DEV_TUNNEL_ORIGIN) return configured;
  const host = String(req.get("x-forwarded-host") || req.get("host") || "")
    .split(",")[0]
    .trim()
    .toLowerCase()
    .replace(/:\d+$/, "");
  const local = ["localhost", "127.0.0.1", "[::1]", "::1"].includes(host);
  return local ? configured : `${env.DEV_TUNNEL_ORIGIN}/auth/google/callback`;
}

function parseProvider(req, res, next) {
  const { provider } = req.params;
  if (!PROVIDERS.includes(provider)) {
    return redirectToFrontend(res, {
      error: "This login provider is not supported.",
    });
  }
  req.oauthProvider = provider;
  next();
}

// GET /api/auth/oauth/:provider — the browser is sent to the provider.
const start = asyncHandler(async (req, res) => {
  const authUrl = await oauthService.createState(
    req.oauthProvider,
    requestedReturnUrl(req),
    redirectUriFor(req, req.oauthProvider),
  );
  // Fire-and-forget cleanup of expired state rows; see the service.
  oauthService.pruneExpiredStates();
  res.redirect(302, authUrl);
});

// GET /api/auth/oauth/:provider/url — native clients ask for the provider URL
// and open it themselves. Same state/PKCE creation as the redirecting start
// route, but the in-app browser starts on accounts.google.com rather than on
// the API's localhost origin.
const startUrl = asyncHandler(async (req, res) => {
  const authUrl = await oauthService.createState(
    req.oauthProvider,
    requestedReturnUrl(req),
    redirectUriFor(req, req.oauthProvider),
  );
  oauthService.pruneExpiredStates();
  res.json({ success: true, url: authUrl });
});

// GET /api/auth/oauth/:provider/callback — the provider returns the browser
// here. On success: session created (refresh cookie + one-time exchange code
// for the SPA), user redirected. On failure: redirected with a GENERIC
// message — the provider's error details stay in the server logs.
const callback = asyncHandler(async (req, res) => {
  const provider = req.oauthProvider;
  const returnUrl = returnUrlFromState(req.query.state);

  try {
    const user = await oauthService.handleCallback(provider, {
      code: req.query.code,
      state: req.query.state,
      redirectUri: redirectUriFor(req, provider),
    });

    // Absorb the guest cart while the request still has session cookies.
    await absorbGuestCart(req, res, user.id);

    // Issue a short-lived, single-use exchange code. The SPA lands on
    // /oauth/callback?code=... and immediately POSTs it to /oauth/exchange,
    // which mints the real session tokens. This keeps JWTs out of URLs
    // (browser history, Referer headers, proxy logs).
    const exchangeCode = await oauthService.issueExchangeCode(user.id);

    redirectToFrontend(res, { code: exchangeCode }, returnUrl);
  } catch (err) {
    req.log?.warn(
      { provider, err: { message: err.message } },
      "OAuth callback rejected",
    );
    const errorMsg =
      err.statusCode && err.statusCode < 500
        ? err.message
        : "Social login failed. Please try again or use email and password.";
    redirectToFrontend(res, { error: errorMsg }, returnUrl);
  }
});

// POST /api/auth/oauth/exchange — the SPA swaps its one-time code for the
// app's session. Sets httpOnly cookies for both access and refresh tokens.
const exchange = asyncHandler(async (req, res) => {
  const result = await oauthService.consumeExchangeCode(req.body.code, {
    issueTokens: (user) => authService.issueTokens(user),
  });

  setAuthCookies(res, {
    accessToken: result.accessToken,
    refreshToken: result.refreshToken,
  });
  await absorbGuestCart(req, res, result.user.id);

  res.json({
    success: true,
    data: {
      user: authService.toPublicUserFromRow(result.user),
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    },
  });
});

// POST /api/auth/oauth/google/native — Native Google Sign-In ID token exchange.
// The native SDK obtains a signed Google ID token on the device; no browser
// redirect or client secret is involved. Verify the token's signature claims
// with Google, then issue the same local session as password/Google web login.
const nativeGoogle = asyncHandler(async (req, res) => {
  const idToken = req.body?.idToken;

  if (!idToken || typeof idToken !== "string") {
    throw ApiError.badRequest("A Google ID token is required");
  }

  const allowedAudiences = [env.GOOGLE_CLIENT_ID, env.GOOGLE_IOS_CLIENT_ID].filter(
    Boolean,
  );
  if (allowedAudiences.length === 0) {
    throw ApiError.serviceUnavailable("Google sign-in is not configured");
  }

  const tokenInfoRes = await askProvider(
    "google",
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
  );
  if (tokenInfoRes.status >= 500) {
    throw ApiError.badGateway("Google could not check this sign-in. Please try again.");
  }
  if (!tokenInfoRes.ok) {
    throw ApiError.unauthorized("This Google sign-in could not be verified. Please try again.");
  }

  const profile = await tokenInfoRes.json();
  const email = String(profile.email || "").trim().toLowerCase();
  const issuer = profile.iss;
  const emailVerified = profile.email_verified === true || profile.email_verified === "true";

  const isAudienceValid =
    allowedAudiences.includes(profile.aud) ||
    (profile.azp && allowedAudiences.includes(profile.azp));

  if (
    !isAudienceValid ||
    (issuer !== "https://accounts.google.com" && issuer !== "accounts.google.com")
  ) {
    throw ApiError.unauthorized("This Google sign-in token was issued for another app.");
  }

  if (!email || !emailVerified) {
    throw ApiError.unauthorized("Google did not return a verified email address.");
  }

  if (!profile.exp || Number(profile.exp) * 1000 <= Date.now()) {
    throw ApiError.unauthorized("This Google sign-in has expired. Please try again.");
  }

  const user = await oauthService.resolveOAuthUser({
    provider: "google",
    profile: {
      providerUserId: String(profile.sub || `google_${email}`),
      email,
      emailVerified: true,
      fullName: profile.name || email.split("@")[0] || "Google User",
      avatarUrl: profile.picture || null,
    },
  });

  await absorbGuestCart(req, res, user.id);

  const tokens = await authService.issueTokens(user);

  setAuthCookies(res, {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
  });

  res.json({
    success: true,
    data: {
      user: authService.toPublicUserFromRow(user),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    },
  });
});

module.exports = { parseProvider, start, startUrl, callback, exchange, nativeGoogle };
