// Loads .env and validates it BEFORE the app starts.
//
// Why: a missing JWT secret should crash the process on startup with a clear
// message, not silently sign tokens with "undefined" and fail at 2am.

const path = require("path");

// Resolve the backend env file independently of the shell's working directory.
// This keeps payment configuration available whether the API is launched from
// backend/ directly or from the repository root (for example by an IDE task).
//
// Tests never read it: they must give the same result on every machine, and a
// test run must never hold the keys to a real database.
if (process.env.NODE_ENV !== "test") {
  require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });
}

const { z } = require("zod");

// Render sets RENDER=true on everything it runs. NODE_ENV alone cannot tell a
// developer's machine from a public server: a server started there with
// NODE_ENV=development is still public.
const HOSTED = process.env.RENDER === "true";
const PUBLIC_SERVER = HOSTED || process.env.NODE_ENV === "production";

// An unset variable in .env is often an empty string rather than undefined
// (e.g. SMTP_HOST=""). Without this, .default() never fires and z.coerce
// turns "" into 0. Treat blank as "not provided".
const blankToUndefined = (schema) =>
  z.preprocess((v) => (v === "" ? undefined : v), schema);

// "15m", "7d", "30s" — must match the parser in utils/jwt.js exactly,
// otherwise a typo here fails at token-signing time instead of at boot.
const duration = z
  .string()
  .regex(/^\d+[smhd]$/, "Use a duration like 30m, 24h or 7d");

// Rates stay STRINGS all the way to Decimal rather than going through
// z.coerce.number(). Same reason as rule 1 in utils/money.js: the moment a rate
// becomes a float it can no longer be multiplied by a subtotal exactly, and a
// tax line that is off by a paise is a tax line someone reconciles by hand.
const rate = (label) =>
  z.string().regex(/^\d+(\.\d{1,2})?$/, `Use a plain ${label} like 5 or 49.50`);

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),

  PORT: z.coerce.number().int().positive().default(5000),
  GATEWAY_PORT: z.coerce.number().int().positive().default(5000),
  CORE_PORT: z.coerce.number().int().positive().default(5001),
  UPSTREAM_CORE_URL: blankToUndefined(
    z.string().url().default("http://127.0.0.1:5001"),
  ),
  // Trust only configured proxy IPs/CIDRs, never arbitrary forwarded headers
  // or a hop count that also trusts direct internet connections. "cloudflare"
  // stands for Cloudflare's published ranges plus private networks, which is
  // what sits in front of a Render service (see config/proxies.js).
  TRUST_PROXY: blankToUndefined(
    z
      .string()
      .refine(
        (v) =>
          v === "false" ||
          (!/^(true|\d+)$/i.test(v) &&
            v.split(",").every((part) => part.trim())),
        "Use false, cloudflare, or a comma-separated list of trusted proxy addresses/CIDRs",
      )
      .default(HOSTED ? "cloudflare" : "false"),
  ),

  // Set where Netlify passes /api on to this server: tells its visitors apart
  // (see src/utils/visitorAddress.js).
  NETLIFY_PROXY_SECRET: blankToUndefined(
    z.string().min(32, "NETLIFY_PROXY_SECRET needs at least 32 characters").optional(),
  ),

  DATABASE_URL: z.string().min(1, "DATABASE_URL is missing from .env"),
  DIRECT_URL: z.string().min(1, "DIRECT_URL is missing from .env"),

  JWT_ACCESS_SECRET: z
    .string()
    .min(32, "JWT_ACCESS_SECRET must be at least 32 characters"),
  JWT_REFRESH_SECRET: z
    .string()
    .min(32, "JWT_REFRESH_SECRET must be at least 32 characters"),
  JWT_ACCESS_EXPIRES_IN: blankToUndefined(duration.default("15m")),
  JWT_REFRESH_EXPIRES_IN: blankToUndefined(duration.default("7d")),

  EMAIL_VERIFICATION_EXPIRES_IN: blankToUndefined(duration.default("24h")),

  CLIENT_ORIGIN: blankToUndefined(
    z.string().min(1).default("http://localhost:3000"),
  ),
  // Where the admin site runs. Only for the buttons in emails to admins;
  // without it those emails have no button.
  ADMIN_ORIGIN: blankToUndefined(z.string().url().optional()),
  PUBLIC_API_ORIGIN: blankToUndefined(
    z.string().url().default("http://localhost:5000"),
  ),

  // How this process calls itself in the log. The gateway sets its own.
  SERVICE_NAME: blankToUndefined(z.string().max(40).default("eco-api")),

  // Whether this server also does the background work (lib/backgroundWork.js).
  // "false" only on API servers with a worker next to them: npm run worker.
  RUN_JOBS: blankToUndefined(
    z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .default("true"),
  ),

  // How long a server that was told to stop keeps answering, so a load balancer
  // has time to notice that /api/health/ready says no. Render needs none: it
  // takes a server out before telling it to stop.
  SHUTDOWN_DELAY_SECONDS: blankToUndefined(z.coerce.number().int().min(0).max(60).default(0)),

  // Where to send traces, for example http://localhost:4318. Empty: no tracing.
  // The exporter reads this and the other OTEL_EXPORTER_OTLP_* names by itself
  // (see src/telemetry.js).
  OTEL_EXPORTER_OTLP_ENDPOINT: blankToUndefined(z.string().url().optional()),
  // The share of requests that is traced: 1 is all of them, 0.1 every tenth.
  OTEL_TRACES_SAMPLER_ARG: blankToUndefined(z.coerce.number().min(0).max(1).default(1)),

  // Lets Prometheus read GET /api/metrics. Without it there is no such page.
  METRICS_TOKEN: blankToUndefined(z.string().min(32, "METRICS_TOKEN needs at least 32 characters").optional()),

  // "warn" in production keeps the noise down; "debug" while developing.
  LOG_LEVEL: blankToUndefined(
    z
      .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
      .default("info"),
  ),

  // Set true only when the API is served over HTTPS. A Secure cookie is
  // silently dropped by the browser over plain http, which would break login
  // on localhost with no visible error.
  COOKIE_SECURE: blankToUndefined(
    z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .default(PUBLIC_SERVER ? "true" : "false"),
  ),

  // How new passwords are stored. Old hashes of the other kind stay valid either
  // way (utils/password.js). Left empty, a developer's machine that is connected
  // to a shared database keeps writing bcrypt, so it can never store a hash that
  // the deployed server does not know yet. Everywhere else it is argon2id.
  PASSWORD_HASHING: blankToUndefined(z.enum(["argon2id", "bcrypt"]).optional()),

  // Razorpay. Optional in development so the API boots without an account,
  // but checked below and required in production — see the guard further down.
  // This application is intentionally TEST-MODE ONLY. Refusing a live-key
  // prefix at boot is safer than relying on a dashboard toggle or memory.
  RAZORPAY_KEY_ID: blankToUndefined(
    z
      .string()
      .startsWith("rzp_test_", "Only Razorpay TEST MODE keys are allowed")
      .optional(),
  ),
  RAZORPAY_KEY_SECRET: blankToUndefined(z.string().optional()),
  RAZORPAY_WEBHOOK_SECRET: blankToUndefined(z.string().optional()),

  // Mira, the admin's assistant (Google Gemini). Without a key it is simply off.
  // On Gemini's free tier Google may use what it is sent to improve its products,
  // so it answers from a made-up shop until ASSISTANT_REAL_DATA is "true". Turn
  // that on only after billing is on for the key's project.
  GEMINI_API_KEY: blankToUndefined(z.string().optional()),
  GEMINI_MODEL: blankToUndefined(z.string().default("gemini-3.8-flash")),
  GEMINI_FALLBACK_MODEL: blankToUndefined(z.string().default("gemini-3.5-flash-lite")),
  ASSISTANT_REAL_DATA: blankToUndefined(
    z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .default("false"),
  ),
  ASSISTANT_REQUEST_TIMEOUT_MS: blankToUndefined(z.coerce.number().int().min(0).default(45000)),

  // Email is optional on purpose. With no SMTP_HOST the app still runs and
  // password reset links are logged to the console — a fresher cloning this
  // repo should not need a mail server before they can log in.
  SMTP_HOST: blankToUndefined(z.string().optional()),
  SMTP_PORT: blankToUndefined(z.coerce.number().int().positive().default(587)),
  SMTP_USER: blankToUndefined(z.string().optional()),
  SMTP_PASS: blankToUndefined(z.string().optional()),
  MAIL_FROM: blankToUndefined(
    z.string().default("eco <no-reply@eco.local>"),
  ),

  PASSWORD_RESET_EXPIRES_IN: blankToUndefined(duration.default("30m")),

  // ---------------------- SOCIAL LOGIN (OAuth) ----------------------
  //
  // Per-provider credentials from the provider's developer console. All
  // optional: with none configured the OAuth endpoints answer 503 instead of
  // redirecting to a provider that would only reject the request.
  //
  // Redirect URIs default to `${PUBLIC_API_ORIGIN}/api/auth/oauth/<provider>/callback`
  // — override only if the backend is reachable on a different public URL.
  GOOGLE_CLIENT_ID: blankToUndefined(z.string().optional()),
  GOOGLE_IOS_CLIENT_ID: blankToUndefined(z.string().optional()),
  GOOGLE_CLIENT_SECRET: blankToUndefined(z.string().optional()),
  GOOGLE_REDIRECT_URI: blankToUndefined(z.string().url().optional()),

  // Development only: a fixed public HTTPS tunnel (ngrok free static domain) so
  // Google sign-in works on a physical phone. Google only redirects to
  // localhost or public https URLs, and on a phone "localhost" is the phone.
  // When both are set, `npm start` opens the tunnel and sign-ins started from
  // a phone (any non-localhost host) are redirected back through it. Register
  // https://<NGROK_DOMAIN>/auth/google/callback in Google Cloud Console too.
  NGROK_AUTHTOKEN: blankToUndefined(z.string().optional()),
  NGROK_DOMAIN: blankToUndefined(
    z
      .string()
      .regex(/^[a-z0-9.-]+$/i, "NGROK_DOMAIN is a bare hostname, e.g. my-app.ngrok-free.app")
      .optional(),
  ),

  FACEBOOK_CLIENT_ID: blankToUndefined(z.string().optional()),
  FACEBOOK_CLIENT_SECRET: blankToUndefined(z.string().optional()),
  FACEBOOK_REDIRECT_URI: blankToUndefined(z.string().url().optional()),

  TWITTER_CLIENT_ID: blankToUndefined(z.string().optional()),
  TWITTER_CLIENT_SECRET: blankToUndefined(z.string().optional()),
  TWITTER_REDIRECT_URI: blankToUndefined(z.string().url().optional()),

  // Lifetime of the one-time code the frontend swaps for app tokens after the
  // provider callback, and of the CSRF state row. Short: both only need to
  // survive the redirect round-trip.
  OAUTH_CODE_EXPIRES_IN: blankToUndefined(duration.default("2m")),
  OAUTH_STATE_EXPIRES_IN: blankToUndefined(duration.default("10m")),

  // ---------------------- LOGIN THROTTLE ----------------------
  //
  // Per-account brute-force protection, independent of IP. An attacker
  // rotating through a botnet bypasses IP-based rate limiting; these limits
  // track by normalised email instead.
  //
  // After LOGIN_MAX_ATTEMPTS failures within LOGIN_WINDOW_MS, the account is
  // temporarily blocked for LOGIN_BLOCK_DURATION_MS. Denied requests never
  // extend this cooldown; account-targeted temporary denial remains possible.
  LOGIN_MAX_ATTEMPTS: blankToUndefined(
    z.coerce.number().int().positive().default(5),
  ),
  LOGIN_ATTEMPT_LEASE_MS: blankToUndefined(
    z.coerce.number().int().min(1000).max(300000).default(30000),
  ),
  LOGIN_WINDOW_MS: blankToUndefined(
    z.coerce
      .number()
      .int()
      .positive()
      .default(15 * 60 * 1000), // 15 min
  ),
  LOGIN_BLOCK_DURATION_MS: blankToUndefined(
    z.coerce
      .number()
      .int()
      .positive()
      .default(15 * 60 * 1000), // 15 min
  ),

  // ---------------------- CART TOTALS ----------------------
  //
  // Flat rates, deliberately. Real carrier pricing and real tax jurisdictions
  // both need a destination, and the cart has no address until checkout
  // collects one — so anything cleverer here would be guessing. These live in
  // env rather than in code so changing the shipping fee is not a deploy of
  // cart.service.js.
  //
  // The cart's job is to show the customer a total that matches what they will
  // be charged. When an orders module lands it must reuse the same numbers,
  // otherwise the cart and the invoice disagree.
  SHIPPING_FLAT_FEE: blankToUndefined(rate("amount").default("5.00")),

  // Optional. Unset means shipping is always charged; set it to the subtotal
  // at which delivery becomes free.
  FREE_SHIPPING_ABOVE: blankToUndefined(rate("amount").optional()),

  // Percentage applied to the subtotal. 18 is GST, matching the INR default on
  // the Order model.
  TAX_PERCENT: blankToUndefined(rate("percentage").default("18")),

  // ---------------------- REDIS & DISTRIBUTED RATE LIMITING ----------------------
  //
  // Distributed Sliding Window Rate Limiting powered by Redis.
  // When running multiple backend instances behind a load balancer,
  // request state is shared in Redis Sorted Sets (ZSET) atomically evaluated
  // via a Lua script.
  REDIS_URL: blankToUndefined(
    z
      .string()
      .url()
      .regex(/^rediss?:\/\//, "Use redis:// or rediss://")
      .optional(),
  ),
  REDIS_CONNECT_TIMEOUT_MS: blankToUndefined(
    z.coerce.number().int().min(100).max(30000).default(2000),
  ),
  REDIS_COMMAND_TIMEOUT_MS: blankToUndefined(
    z.coerce.number().int().min(50).max(5000).default(1000),
  ),
  // Application-level request deadline (middleware/requestTimeout.js). Kept
  // just under the web client's 10s timeout so it sees a clean 503. 0 = off.
  REQUEST_TIMEOUT_MS: blankToUndefined(z.coerce.number().int().min(0).default(9000)),
  UPLOAD_REQUEST_TIMEOUT_MS: blankToUndefined(z.coerce.number().int().min(0).default(55000)),
  // Placing an order and talking to Razorpay can legitimately take longer
  // (stock reservation transaction + a provider round trip).
  PAYMENT_REQUEST_TIMEOUT_MS: blankToUndefined(z.coerce.number().int().min(0).default(25000)),
  // The cache in front of the catalogue. In Redis when REDIS_URL is set,
  // otherwise in this process's memory (short-lived and limited in size).
  CACHE_ENABLED: blankToUndefined(
    z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .default("true"),
  ),
  RATE_LIMIT_NAMESPACE: blankToUndefined(
    z
      .string()
      .regex(/^[a-zA-Z0-9_-]{1,64}$/)
      .default("ecommerce"),
  ),
  RATE_LIMIT_KEY_SECRET: blankToUndefined(z.string().min(32).optional()),
  RATE_LIMIT_ENABLED: blankToUndefined(
    z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .default(
        PUBLIC_SERVER || process.env.REDIS_URL
          ? "true"
          : "false",
      ),
  ),
  // Applies to ordinary traffic. Authentication, payment, checkout, uploads,
  // and account-security policies always fail closed with a controlled 503.
  RATE_LIMIT_FAIL_OPEN: blankToUndefined(
    z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .default("true"),
  ),
  RATE_LIMIT_WINDOW_SECONDS: blankToUndefined(
    z.coerce.number().int().positive().default(60),
  ),
  RATE_LIMIT_GENERAL_MAX_REQUESTS: blankToUndefined(
    z.coerce.number().int().positive().default(100),
  ),
  RATE_LIMIT_AUTH_MAX_REQUESTS: blankToUndefined(
    z.coerce.number().int().positive().default(5),
  ),
  RATE_LIMIT_WRITE_MAX_REQUESTS: blankToUndefined(
    z.coerce.number().int().positive().default(30),
  ),
  RATE_LIMIT_EXPENSIVE_MAX_REQUESTS: blankToUndefined(
    z.coerce.number().int().positive().default(5),
  ),

  // ---------------------- OBJECT STORAGE (S3 / NEON) ----------------------
  //
  // S3-compatible cloud object storage for product images, gallery photos,
  // and customer avatars.
  STORAGE_PROVIDER: blankToUndefined(z.enum(["s3", "local"]).default("s3")),
  STORAGE_ENDPOINT: blankToUndefined(
    z
      .string()
      .default(process.env.AWS_ENDPOINT_URL_S3 || "https://storage.neon.tech"),
  ),
  STORAGE_REGION: blankToUndefined(
    z.string().default(process.env.AWS_REGION || "us-east-2"),
  ),
  STORAGE_BUCKET: blankToUndefined(
    z.string().default(process.env.STORAGE_BUCKET || "images"),
  ),
  STORAGE_ACCESS_KEY: blankToUndefined(
    z.string().default(process.env.AWS_ACCESS_KEY_ID || ""),
  ),
  STORAGE_SECRET_KEY: blankToUndefined(
    z.string().default(process.env.AWS_SECRET_ACCESS_KEY || ""),
  ),
  STORAGE_PUBLIC_URL: blankToUndefined(z.string().optional()),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("\nInvalid environment configuration:\n");
  for (const issue of parsed.error.issues) {
    console.error(`  ${issue.path.join(".")}: ${issue.message}`);
  }
  console.error("\nCheck your .env file against .env.example.\n");
  process.exit(1);
}

// Catch the most common first-run mistake: .env still has the placeholder
// text. Prisma's own error for this is cryptic, so fail here with a clear one.
if (parsed.data.DATABASE_URL.includes("PASTE HERE")) {
  console.error(
    "\nDATABASE_URL is still the placeholder.\n" +
      "Open .env and paste your Neon connection strings.\n" +
      "See DATABASE_SETUP.md step 2.\n",
  );
  process.exit(1);
}

if (!parsed.data.DATABASE_URL.startsWith("postgres")) {
  console.error(
    "\nDATABASE_URL does not look like a PostgreSQL connection string.\n" +
      "It should begin with postgresql://\n",
  );
  process.exit(1);
}

// Refuse to boot production with the placeholder secrets from .env.example.
if (
  parsed.data.NODE_ENV === "production" &&
  parsed.data.JWT_ACCESS_SECRET.includes("replace-with")
) {
  console.error("Refusing to start: JWT secrets are still placeholders.");
  process.exit(1);
}

// Derived once here so no other module has to re-check three variables to
// answer "can we send email?".
const MAIL_ENABLED = Boolean(
  parsed.data.SMTP_HOST && parsed.data.SMTP_USER && parsed.data.SMTP_PASS,
);

// In production, silently logging reset links to a console nobody reads means
// password reset is quietly broken for every user. Fail loudly at boot.
if (parsed.data.NODE_ENV === "production" && !MAIL_ENABLED) {
  console.error(
    "\nRefusing to start: SMTP_HOST, SMTP_USER and SMTP_PASS are required in\n" +
      "production, otherwise password reset emails cannot be delivered.\n",
  );
  process.exit(1);
}

if (parsed.data.NODE_ENV === "development" && !MAIL_ENABLED) {
  console.warn(
    "[mail] SMTP not configured — password reset links will be printed here.",
  );
}

// Same pattern as MAIL_ENABLED: answer "can we take payments?" in one place
// rather than re-checking two variables at every call site.
const PAYMENTS_ENABLED = Boolean(
  parsed.data.RAZORPAY_KEY_ID && parsed.data.RAZORPAY_KEY_SECRET,
);

// A production storefront that cannot take money is not a storefront. Fail at
// boot rather than at a customer's checkout.
if (parsed.data.NODE_ENV === "production" && !PAYMENTS_ENABLED) {
  console.error(
    "\nRefusing to start: RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are required\n" +
      "in production, otherwise checkout cannot create payment orders.\n",
  );
  process.exit(1);
}

if (
  parsed.data.NODE_ENV === "production" &&
  PAYMENTS_ENABLED &&
  !parsed.data.RAZORPAY_WEBHOOK_SECRET
) {
  console.error(
    "\nRefusing to start: RAZORPAY_WEBHOOK_SECRET is required when payments are enabled\n" +
      "in production so captured payments can be reconciled server-to-server.\n",
  );
  process.exit(1);
}

if (parsed.data.NODE_ENV !== "production" && !PAYMENTS_ENABLED) {
  console.warn(
    "[payments] Razorpay TEST MODE is disabled until test credentials are configured.",
  );
}

// Cookies sent cross-site (Vercel frontend -> Render API) need SameSite=None,
// and browsers reject SameSite=None without Secure. Catch that combination at
// boot instead of debugging "login works locally but not in production".
if (parsed.data.NODE_ENV === "production" && !parsed.data.COOKIE_SECURE) {
  console.error(
    "\nRefusing to start: COOKIE_SECURE must be true in production, otherwise\n" +
      "the refresh-token cookie is sent over plaintext HTTP.\n",
  );
  process.exit(1);
}

// Same pattern as MAIL_ENABLED: a provider is "configured" only when BOTH its
// id and secret exist. Answered in one place so the OAuth routes can refuse
// cleanly instead of sending the user to a provider with empty credentials.
const OAUTH_PROVIDERS = {
  google: {
    enabled: Boolean(
      parsed.data.GOOGLE_CLIENT_ID && parsed.data.GOOGLE_CLIENT_SECRET,
    ),
    redirectUri:
      parsed.data.GOOGLE_REDIRECT_URI ||
      `${parsed.data.PUBLIC_API_ORIGIN}/api/auth/oauth/google/callback`,
  },
  facebook: {
    enabled: Boolean(
      parsed.data.FACEBOOK_CLIENT_ID && parsed.data.FACEBOOK_CLIENT_SECRET,
    ),
    redirectUri:
      parsed.data.FACEBOOK_REDIRECT_URI ||
      `${parsed.data.PUBLIC_API_ORIGIN}/api/auth/oauth/facebook/callback`,
  },
  twitter: {
    enabled: Boolean(
      parsed.data.TWITTER_CLIENT_ID && parsed.data.TWITTER_CLIENT_SECRET,
    ),
    redirectUri:
      parsed.data.TWITTER_REDIRECT_URI ||
      `${parsed.data.PUBLIC_API_ORIGIN}/api/auth/oauth/twitter/callback`,
  },
};

// "development" on a hosted server is a mistake in its settings, not a
// developer's machine. Whatever only a developer should see asks for this.
const LOCAL_DEV = parsed.data.NODE_ENV === "development" && !HOSTED;

const isLocalAddress = (url) => {
  try {
    return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname);
  } catch {
    return false;
  }
};

const PASSWORD_HASHING =
  parsed.data.PASSWORD_HASHING ??
  (LOCAL_DEV && !isLocalAddress(parsed.data.DATABASE_URL) ? "bcrypt" : "argon2id");

// Things that work with one server and go wrong quietly with two or more.
// server.js puts them into the log at every start.
const SINGLE_SERVER_ONLY = [];
if (PUBLIC_SERVER && !parsed.data.REDIS_URL) {
  SINGLE_SERVER_ONLY.push(
    "REDIS_URL is not set: rate limits, the cache and live notifications work per server",
  );
}
if (PUBLIC_SERVER && !(parsed.data.STORAGE_ACCESS_KEY && parsed.data.STORAGE_SECRET_KEY)) {
  SINGLE_SERVER_ONLY.push(
    "STORAGE_ACCESS_KEY is not set: uploaded pictures go to this server's own disk",
  );
}

// The dev tunnel is never used in production, whatever the env file says.
const DEV_TUNNEL_ORIGIN =
  parsed.data.NODE_ENV !== "production" && parsed.data.NGROK_AUTHTOKEN && parsed.data.NGROK_DOMAIN
    ? `https://${parsed.data.NGROK_DOMAIN}`
    : null;

// Which server wrote a log line. Render sets the two RENDER_ values itself.
const APP_VERSION = (process.env.RENDER_GIT_COMMIT || process.env.GIT_COMMIT || "dev").slice(0, 7);
const INSTANCE_ID = process.env.RENDER_INSTANCE_ID || require("node:os").hostname();

module.exports = {
  ...parsed.data,
  APP_VERSION,
  INSTANCE_ID,
  PUBLIC_SERVER,
  LOCAL_DEV,
  PASSWORD_HASHING,
  SINGLE_SERVER_ONLY,
  MAIL_ENABLED,
  PAYMENTS_ENABLED,
  OAUTH_PROVIDERS,
  DEV_TUNNEL_ORIGIN,
};
