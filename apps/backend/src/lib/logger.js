// Structured JSON logging.
//
// console.log is fine until the day you need to answer "what happened to
// order ORD-2026-000148?" across a week of logs. JSON lines are greppable by
// field and ingestible by Datadog/Loki/CloudWatch without a custom parser.
//
// Every line says when (time), how serious (level), which server (service,
// version, instance) and, during a request or job, for which one (requestId,
// userId, jobId, and traceId while tracing is on).
//
// On a developer's machine the output is piped through pino-pretty for human
// eyes; on a server it stays raw JSON so the log shipper can index it.

const pino = require("pino");
const env = require("../config/env");
const requestContext = require("./requestContext");
const { traceIds } = require("./tracing");

// Anything with one of these names is replaced with [Redacted] before it is
// written. Passwords and tokens end up in log lines by accident far more often
// than anyone expects — usually via a whole-request-body dump added while
// debugging and never removed.
const SECRET = [
  "password",
  "newPassword",
  "currentPassword",
  "confirmPassword",
  "passwordHash",
  "token",
  "idToken",
  "refreshToken",
  "accessToken",
  "tokenHash",
  "secret",
  "apiKey",
  "signature",
  "razorpaySignature",
  "razorpay_signature",
  "authorization",
  "cookie",
  "resetUrl",
  "verifyUrl",
];

// Prisma's message about a wrong query repeats the whole query with its values
// before it says what is wrong with it.
const withoutQuery = (text) => text.replace(/\n?Invalid (`[^`]+`) invocation:\n\n(?:\{[^]*?\n\}\n)?\n/g, "$1: ");

function errorForLog(err) {
  const details = pino.stdSerializers.err(err);
  if (!(err instanceof Error)) return details;
  details.message = withoutQuery(details.message);
  details.stack = withoutQuery(details.stack);
  return details;
}

// Email addresses get into the log on ways nobody thinks of: a mail server, for
// example, repeats them when it refuses a message. Reads the line word by word,
// because "\n" in front of an address must stay in one piece.
const WORD = /\\(?:u.{4}|.)|[\w.+%-]+(@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,})?/gi;
const withoutAddresses = (line) =>
  /@|%40/.test(line)
    ? line.replace(WORD, (word, domain) => (domain || word.includes("%40") ? "[address]" : word))
    : line;

const options = {
  level: env.LOG_LEVEL,
  base: { service: env.SERVICE_NAME, version: env.APP_VERSION, instance: env.INSTANCE_ID },
  timestamp: pino.stdTimeFunctions.isoTime,
  formatters: { level: (level) => ({ level }) },
  mixin: () => ({ ...requestContext.current(), ...traceIds() }),

  redact: {
    // On the line itself, and up to two levels further down (req.body.password).
    paths: [
      ...SECRET.flatMap((name) => [name, `*.${name}`, `*.*.${name}`]),
      'req.headers["x-razorpay-signature"]',
      'res.headers["set-cookie"]',
    ],
    censor: "[Redacted]",
  },
};

function forServers() {
  const output = pino.destination(1);
  return pino(
    { ...options, serializers: { err: errorForLog } },
    { write: (line) => output.write(withoutAddresses(line)) },
  );
}

const forDevelopers = () =>
  pino({
    ...options,
    transport: {
      target: "pino-pretty",
      options: {
        colorize: true,
        singleLine: true,
        translateTime: "HH:MM:ss",
        ignore: "service,version,instance",
      },
    },
  });

module.exports = env.LOCAL_DEV ? forDevelopers() : forServers();
