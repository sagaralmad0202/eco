// Outgoing email.
//
// Two modes, chosen automatically:
//   SMTP configured  -> real email is sent
//   SMTP blank       -> on a developer's machine the message is printed to the
//                       console; anywhere else the log only says it was not sent
//
// The console fallback is deliberate. A developer cloning this repo can test
// the whole forgot-password flow before they own a mail server. On a server the
// log is no place for it: whoever reads it could use the link.

const nodemailer = require("nodemailer");
const env = require("../config/env");
const logger = require("./logger");
const { buildEmail } = require("./emailTemplate");
const { callUpstream } = require("../utils/upstream");

// One transport for the process, not one per email. Nodemailer pools TCP
// connections; building a transport per send would open a new SMTP handshake
// every time and hit provider rate limits under load.
let transport = null;

function getTransport() {
  if (!env.MAIL_ENABLED) return null;

  if (!transport) {
    transport = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      // Port 465 is implicit TLS. Everything else (587, 25) starts plaintext
      // and upgrades via STARTTLS. Getting this backwards is the classic
      // "connection timed out" when wiring up Gmail.
      secure: env.SMTP_PORT === 465,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
      pool: true,
      maxConnections: 3,
      // Nodemailer would wait minutes for a mail server that does not answer.
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 30_000,
    });
  }

  return transport;
}

function logToConsole({ to, subject, text }) {
  console.log(
    "\n" +
      "──────────── EMAIL (not sent — SMTP not configured) ────────────\n" +
      `To:      ${to}\n` +
      `Subject: ${subject}\n\n` +
      `${text}\n` +
      "────────────────────────────────────────────────────────────────\n",
  );
}

async function sendMail({ to, subject, text, html }) {
  const mailer = getTransport();

  if (!mailer) {
    if (env.LOCAL_DEV) logToConsole({ to, subject, text });
    else logger.warn({ subject }, "Email not sent: this server has no SMTP settings");
    return { delivered: false, reason: "smtp-not-configured" };
  }

  await callUpstream("Email", () => mailer.sendMail({ from: env.MAIL_FROM, to, subject, text, html }), {
    timeoutMs: 60_000,
  });
  return { delivered: true };
}

async function sendPasswordResetEmail({ to, fullName, resetUrl, expiresInLabel }) {
  return sendMail({
    to,
    subject: "Reset your eco password",
    ...buildEmail({
      heading: "Reset your password",
      fullName,
      paragraphs: [
        "We received a request to reset your eco password. Use the button below to choose a new one.",
      ],
      button: { label: "Choose a new password", url: resetUrl },
      notes: [
        `This link expires in ${expiresInLabel} and can only be used once.`,
        "If you did not ask for this, you can ignore this email. Your password will not change.",
      ],
    }),
  });
}

async function sendVerificationEmail({ to, fullName, verifyUrl, expiresInLabel }) {
  return sendMail({
    to,
    subject: "Verify your eco email address",
    ...buildEmail({
      heading: "Verify your email",
      fullName,
      paragraphs: ["Confirm that this is your email address, and you can start ordering."],
      button: { label: "Verify email address", url: verifyUrl },
      notes: [
        `This link expires in ${expiresInLabel} and can only be used once.`,
        "If you did not create an eco account, you can ignore this email.",
      ],
    }),
  });
}

/** `mail` is what buildEmail takes; its heading is also the subject unless one is given. */
async function sendNotificationEmail({ to, subject, ...mail }) {
  return sendMail({ to, subject: subject ?? mail.heading, ...buildEmail(mail) });
}

module.exports = {
  sendMail,
  sendPasswordResetEmail,
  sendVerificationEmail,
  sendNotificationEmail,
};
