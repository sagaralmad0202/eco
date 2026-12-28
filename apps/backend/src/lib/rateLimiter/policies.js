const env = require("../../config/env");

// Only declared route patterns enter here, never request URLs.
function canonicalOperation(method, route) {
  method = method.toUpperCase();
  if (method === "HEAD") method = "GET";
  route = route.replace(/\/+$/, "") || "/";
  route = route.replace(/^\/api\/account(?=\/|$)/, "/api/users");
  if (route === "/api/users/me/profile") route = "/api/users";
  if (route === "/api/users/me/avatar") route = "/api/users/avatar";
  if (route === "/api/upload/image") route = "/api/upload";
  if (route === "/api/orders/history" && method === "GET")
    route = "/api/orders";
  if (route === "/auth/google/callback")
    route = "/api/auth/oauth/:provider/callback";
  // PUT and PATCH are aliases for this particular profile operation.
  if (route === "/api/users" && method === "PUT") method = "PATCH";
  return { method, route };
}
// Preserve longer auth budgets as additional layers. OAuth start/callback share
// one budget across providers and aliases, as in the original implementation.
const AUTH_BUDGETS = {
  "POST:/api/auth/login": ["login-ip", 10, 15 * 60000],
  "POST:/api/auth/register": ["register-ip", 20, 60 * 60000],
  "POST:/api/auth/forgot-password": ["forgot-password-ip", 5, 60 * 60000],
  "POST:/api/auth/reset-password": ["reset-password-ip", 10, 15 * 60000],
  "POST:/api/auth/resend-verification": [
    "resend-verification-ip",
    5,
    60 * 60000,
  ],
  "GET:/api/auth/oauth/:provider": ["oauth-ip", 30, 15 * 60000],
  "GET:/api/auth/oauth/:provider/url": ["oauth-ip", 30, 15 * 60000],
  "GET:/api/auth/oauth/:provider/callback": ["oauth-ip", 30, 15 * 60000],
  "POST:/api/auth/oauth/exchange": ["oauth-exchange-ip", 20, 15 * 60000],
  "POST:/api/auth/oauth/google/native": ["oauth-exchange-ip", 20, 15 * 60000],
};
const AUTH_OPERATIONS = new Set([
  "POST:/api/auth/login",
  "POST:/api/auth/register",
  "POST:/api/auth/forgot-password",
  "POST:/api/auth/reset-password",
  "GET:/api/auth/verify-email",
  "POST:/api/auth/resend-verification",
  "POST:/api/auth/change-password",
  // Checks a password, so it gets the same tight, fail-closed budget.
  "DELETE:/api/users/me",
]);
const EXPENSIVE_OPERATIONS = new Set([
  "POST:/api/orders",
  "POST:/api/payments/razorpay/create-order",
  "POST:/api/payments/razorpay/verify",
  "POST:/api/users/avatar",
  // Reads every table that holds the customer's data.
  "GET:/api/users/me/export",
]);
// What one sender rightly does many times in a minute. Like the operations above,
// they are refused while Redis is down.
const BUSY_OPERATIONS = {
  // Up to 20 photos for one product.
  "POST:/api/upload": "write",
  // Several messages for one payment, all from Razorpay's few addresses.
  "POST:/api/payments/webhook": "general",
  // Once for every page a visitor opens, and visitors may share an address.
  "POST:/api/auth/refresh": "general",
};
const PUBLIC_AUTH = new Set([
  "POST:/api/auth/login",
  "POST:/api/auth/register",
  "POST:/api/auth/forgot-password",
  "POST:/api/auth/reset-password",
  "GET:/api/auth/verify-email",
  "POST:/api/auth/refresh",
  "GET:/api/auth/oauth/:provider",
  "GET:/api/auth/oauth/:provider/url",
  "GET:/api/auth/oauth/:provider/callback",
  "POST:/api/auth/oauth/exchange",
  "POST:/api/auth/oauth/google/native",
]);
function resolvePolicies(method, route) {
  const canonical = canonicalOperation(method, route);
  const operation = `${canonical.method}:${canonical.route}`;
  const write = ["POST", "PUT", "PATCH", "DELETE"].includes(canonical.method);
  let category = BUSY_OPERATIONS[operation] || (write ? "write" : "general");
  if (AUTH_OPERATIONS.has(operation)) category = "auth";
  if (EXPENSIVE_OPERATIONS.has(operation)) category = "expensive";
  const sensitive =
    category === "auth" ||
    category === "expensive" ||
    operation in BUSY_OPERATIONS ||
    canonical.route.startsWith("/api/auth/") ||
    (write && canonical.route.startsWith("/api/users"));
  const primary = {
    id: `${category}:${operation}`,
    ...canonical,
    category,
    limit: env[`RATE_LIMIT_${category.toUpperCase()}_MAX_REQUESTS`],
    windowMs: env.RATE_LIMIT_WINDOW_SECONDS * 1000,
    identity:
      PUBLIC_AUTH.has(operation) || route === "unmatched" ? "ip" : "user-or-ip",
    failOpen: sensitive ? false : env.RATE_LIMIT_FAIL_OPEN,
  };
  const budget = AUTH_BUDGETS[operation];
  return budget
    ? [
        primary,
        {
          id: budget[0],
          ...canonical,
          category: "auth",
          limit: budget[1],
          windowMs: budget[2],
          identity: "ip",
          failOpen: false,
        },
      ]
    : [primary];
}
module.exports = { canonicalOperation, resolvePolicies };
