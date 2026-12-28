// Jobs that failed every time, such as emails while the mail account was refused.
//
//   npm run jobs:failed               lists them
//   npm run jobs:failed -- --retry    puts them back into their queue
//
// Uses the database of DATABASE_URL. The list never shows whom an email was for.
const env = require("../src/config/env");
const { enqueue, failedQueue, startQueue, stopQueue } = require("../src/lib/jobQueue");
const { durationMs } = require("../src/utils/duration");
const prisma = require("../src/lib/prisma");

const QUEUES = ["send-email"];
// An email with a link that no longer works only confuses.
const LINK_WORKS_FOR = {
  "password-reset": env.PASSWORD_RESET_EXPIRES_IN,
  verification: env.EMAIL_VERIFICATION_EXPIRES_IN,
};
const isOver = ({ data, createdOn }) =>
  data?.type in LINK_WORKS_FOR && Date.now() - createdOn > durationMs(LINK_WORKS_FOR[data.type]);

async function list(name) {
  const jobs = await prisma.$queryRaw`
    SELECT created_on AS "createdOn", data->>'type' AS "type", output->>'message' AS "reason"
    FROM pgboss.job WHERE name = ${failedQueue(name)} AND state = 'created' ORDER BY created_on DESC LIMIT 100`;
  console.log(`${name}: ${jobs.length || "no"} given up`);
  for (const { createdOn, type, reason } of jobs) {
    // The mail server's words can contain the address.
    const why = (reason ?? "").replace(/\S+@\S+/g, "<address>").slice(0, 120);
    console.log(`  ${createdOn.toISOString()}  ${type ?? "-"}  ${why}`);
  }
}

async function retry(boss, name) {
  let again = 0;
  let dropped = 0;
  for (;;) {
    const jobs = await boss.fetch(failedQueue(name), { batchSize: 50, includeMetadata: true });
    if (!jobs.length) break;
    for (const job of jobs) {
      if (isOver(job)) dropped += 1;
      else {
        await enqueue(name, job.data);
        again += 1;
      }
      await boss.complete(failedQueue(name), job.id);
    }
  }
  console.log(`${name}: ${again} put back${dropped ? `, ${dropped} dropped because their link has expired` : ""}`);
}

async function main() {
  const boss = await startQueue();
  for (const name of QUEUES) await (process.argv.includes("--retry") ? retry(boss, name) : list(name));
}

main()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => Promise.allSettled([stopQueue(), prisma.$disconnect()]))
  .finally(() => process.exit());
