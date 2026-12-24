// Email worker — processes "send-email" jobs from the pg-boss queue.
//
// The worker reuses the existing mailer.js transport so there is exactly one
// SMTP connection pool regardless of whether emails are sent synchronously
// (dev/fallback) or through the queue (production pattern).
//
// Job data shape:
//   { type: "password-reset" | "verification", to, fullName, resetUrl?, verifyUrl?, expiresInLabel }
//   { type: "notification", notificationId, userId, mail }  (services/notifications)
//
// Retries are handled by pg-boss (3 attempts, exponential backoff configured
// in jobQueue.js). After all retries fail, the job lands in the dead-letter
// archive and is logged here.

const {
  sendPasswordResetEmail,
  sendVerificationEmail,
  sendNotificationEmail,
} = require("../lib/mailer");
const logger = require("../lib/logger");
const env = require("../config/env");
const prisma = require("../lib/prisma");

/**
 * The address is looked up now, not when the job was made: the account may
 * have been deleted, switched off or given another address since.
 */
async function sendNotification({ notificationId, userId, mail }) {
  const [user, notification] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, fullName: true, isActive: true, emailVerifiedAt: true },
    }),
    prisma.notification.findUnique({ where: { id: notificationId }, select: { emailedAt: true } }),
  ]);
  if (!user?.isActive || !user.emailVerifiedAt) return "no verified address";
  // A retry after the mail server had already taken it.
  if (notification?.emailedAt) return "already sent";

  const { delivered } = await sendNotificationEmail({ ...mail, to: user.email, fullName: user.fullName });
  // Only printed in the log, so it must not count as sent.
  if (!delivered) return "no mail account on this server";
  // Deleted from the list in the meantime: nothing to mark. A failure here must
  // not repeat an email that is on its way.
  await prisma.notification
    .updateMany({ where: { id: notificationId }, data: { emailedAt: new Date() } })
    .catch((err) => logger.warn({ err, notificationId }, "[email-worker] Could not mark as sent"));
  return null;
}

/**
 * Processes a single email job.
 *
 * @param {object} job - pg-boss job object. `job.data` holds the email payload.
 */
async function handleEmailJob(job) {
  const { type, to, fullName, resetUrl, verifyUrl, expiresInLabel } = job.data;

  logger.info(
    { jobId: job.id, type },
    "[email-worker] Processing send-email job",
  );

  switch (type) {
    case "password-reset":
      await sendPasswordResetEmail({ to, fullName, resetUrl, expiresInLabel });
      break;

    case "verification":
      await sendVerificationEmail({ to, fullName, verifyUrl, expiresInLabel });
      break;

    case "notification": {
      const skipped = await sendNotification(job.data);
      if (skipped) {
        logger.info({ jobId: job.id, type, reason: skipped }, "[email-worker] Email not needed");
        return;
      }
      break;
    }

    default:
      // Unknown type — log and don't retry (throwing would retry forever on
      // a payload that will never become valid).
      logger.error(
        { jobId: job.id, type },
        "[email-worker] Unknown email job type — skipping",
      );
      return;
  }

  logger.info(
    { jobId: job.id, type },
    "[email-worker] Email sent successfully",
  );
}

/**
 * Called once at server startup after `startQueue()`.
 *
 * Several servers can share one database, and so one queue. One without a mail
 * account only prints emails, so it must not take jobs another could send.
 */
async function registerEmailWorker({ registerWorker, runLocally }) {
  if (env.MAIL_ENABLED) await registerWorker("send-email", handleEmailJob);
  else runLocally("send-email", handleEmailJob);
}

module.exports = { registerEmailWorker, handleEmailJob };
