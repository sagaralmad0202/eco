/**
 * Where sign-in is required, and how a shopper gets back to what they were doing.
 *
 * Shopping is public: home, shop, product pages, the bag and contact work without
 * an account (the backend keeps a guest bag in a cookie and merges it into the
 * account at sign-in). Only pages that show or change a shopper's own data need a
 * session. Keep this list in step with the <ProtectedRoute> routes in App.jsx.
 */
export const PROTECTED_PATH_PREFIXES = [
  "/checkout",
  "/account", // also /account-wishlists, /account-password, /account-billing, /account-notifications
  "/wishlist",
  "/orders",
  "/order-successful",
  "/admin",
];

/** Pages a shopper should never be sent back to after signing in. */
const AUTH_PAGES = ["/login", "/signup", "/forgot-password", "/reset-password", "/oauth/callback"];

const RETURN_KEY = "eco:returnTo";

export function isProtectedPath(pathname = "") {
  return PROTECTED_PATH_PREFIXES.some(
    (prefix) =>
      pathname === prefix ||
      pathname.startsWith(`${prefix}/`) ||
      pathname.startsWith(`${prefix}-`),
  );
}

/** A router location (or a path string) as "/path?query#hash". */
export function toPath(target) {
  if (!target) return null;
  if (typeof target === "string") return target;
  return `${target.pathname || ""}${target.search || ""}${target.hash || ""}`;
}

/**
 * Only paths on this site are allowed back: "/shop?size=m" is fine, while
 * "//evil.example" and "https://…" are not (no open redirects). Sign-in pages
 * themselves are never a destination.
 */
export function safeReturnPath(value) {
  if (typeof value !== "string" || !value.startsWith("/")) return null;
  if (value.startsWith("//") || value.startsWith("/\\")) return null;
  const pathname = value.split(/[?#]/)[0];
  if (AUTH_PAGES.some((page) => pathname === page || pathname.startsWith(`${page}/`))) return null;
  return value;
}

/** The sign-in page, remembering where to come back to. */
export function loginPathFor(returnPath) {
  const safe = safeReturnPath(returnPath);
  return safe ? `/login?next=${encodeURIComponent(safe)}` : "/login";
}

/** Where to go after signing in: router state first, then the ?next= parameter. */
export function resolveReturnPath(location, searchParams) {
  return (
    safeReturnPath(toPath(location?.state?.from)) ||
    safeReturnPath(searchParams?.get("next") ?? null) ||
    null
  );
}

/**
 * Google sign-in leaves the site and comes back to /oauth/callback, which drops
 * router state, so the return path is kept in sessionStorage for that round trip.
 */
export function rememberReturnPath(path) {
  try {
    const safe = safeReturnPath(path);
    if (safe) sessionStorage.setItem(RETURN_KEY, safe);
    else sessionStorage.removeItem(RETURN_KEY);
  } catch {
    // Storage can be unavailable (private mode); the shopper lands on Home instead.
  }
}

export function consumeReturnPath() {
  try {
    const value = sessionStorage.getItem(RETURN_KEY);
    sessionStorage.removeItem(RETURN_KEY);
    return safeReturnPath(value);
  } catch {
    return null;
  }
}
