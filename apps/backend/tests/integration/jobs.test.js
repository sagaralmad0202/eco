const { execFileSync } = require("node:child_process");
const path = require("node:path");
const { prisma, emptyDatabase, closeConnections } = require("./helpers/app");
const queue = require("../../src/lib/jobQueue");

const AT_ONCE = { retryDelay: 0, retryBackoff: false };
const jobsIn = (name) => prisma.$queryRaw`SELECT data, state::text FROM pgboss.job WHERE name = ${name}`;
const until = async (condition) => {
  for (const end = Date.now() + 10_000; Date.now() < end; await new Promise((resolve) => setTimeout(resolve, 100))) {
    if (await condition()) return;
  }
  throw new Error("It did not happen in 10 seconds");
};

let boss;
beforeAll(async () => {
  await emptyDatabase();
  boss = await queue.startQueue();
});
afterAll(async () => {
  await queue.stopQueue();
  await closeConnections();
});

test("a failing job is tried again, and kept when nothing helps", async () => {
  const tries = [];
  await queue.registerWorker(
    "test-jobs",
    async ({ data }) => {
      tries.push(data.n);
      if (data.n === "never" || tries.filter((n) => n === data.n).length < 2) throw new Error("not now");
    },
    { pollingIntervalSeconds: 0.5 },
  );
  await queue.enqueue("test-jobs", { n: "second try" }, { ...AT_ONCE, retryLimit: 1 });
  await queue.enqueue("test-jobs", { n: "never" }, { ...AT_ONCE, retryLimit: 1 });
  await until(async () => (await jobsIn("test-jobs-failed")).length > 0);
  expect(tries.sort()).toEqual(["never", "never", "second try", "second try"]);
  expect(await jobsIn("test-jobs-failed")).toEqual([{ data: { n: "never" }, state: "created" }]);
});

test("a queue from before gets its second queue too", async () => {
  await boss.createQueue("old-queue");
  expect((await boss.getQueue("old-queue")).deadLetter).toBeNull();
  await queue.enqueue("old-queue", {});
  expect((await boss.getQueue("old-queue")).deadLetter).toBe("old-queue-failed");
});

test("npm run jobs:failed lists them without addresses, and puts back what still makes sense", async () => {
  const script = (...args) =>
    execFileSync(process.execPath, [path.join(__dirname, "../../scripts/failedJobs.js"), ...args], {
      env: { ...process.env, LOG_LEVEL: "silent", USE_REDIS_MOCK: "false", REDIS_URL: "" },
      encoding: "utf8",
    });
  await queue.enqueue("send-email", { type: "notification" }); // creates both queues
  const failed = "send-email-failed";
  await boss.send(failed, { type: "notification", notificationId: "1" });
  await boss.send(failed, { type: "verification", to: "asha@example.test" });
  const old = await boss.send(failed, { type: "password-reset", to: "asha@example.test" });
  await prisma.$executeRaw`
    UPDATE pgboss.job SET created_on = now() - interval '2 hours', output = '{"message":"550 no asha@example.test here"}'
    WHERE id = ${old}::uuid`;

  const list = script();
  expect(list).toContain("send-email: 3 given up");
  expect(list).toContain("password-reset  550 no <address> here");
  expect(list).not.toContain("asha@");

  expect(script("--retry")).toContain("send-email: 2 put back, 1 dropped because their link has expired");
  expect((await jobsIn(failed)).filter(({ state }) => state === "created")).toEqual([]);
  expect((await jobsIn("send-email")).map(({ data }) => data.type).sort()).toEqual([
    "notification",
    "notification",
    "verification",
  ]);
});
