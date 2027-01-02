// The queue between "something happened" and the mail server. pg-boss is a
// stand-in that behaves like version 10: a job for a queue that was never
// created is dropped without an error, and work arrives as a list.
const mockQueues = new Map();
jest.mock("pg-boss", () =>
  jest.fn(() => ({
    on: jest.fn(),
    start: jest.fn(),
    stop: jest.fn(),
    createQueue: jest.fn(async (name) => {
      if (!mockQueues.has(name)) mockQueues.set(name, { jobs: [], handler: null });
    }),
    updateQueue: jest.fn(),
    send: jest.fn(async (name, data) => {
      const queue = mockQueues.get(name);
      if (!queue) return null;
      const job = { id: `job-${queue.jobs.length + 1}`, name, data };
      queue.jobs.push(job);
      return job.id;
    }),
    work: jest.fn(async (name, _options, handler) => {
      if (!mockQueues.has(name)) throw new Error(`Queue ${name} does not exist`);
      mockQueues.get(name).handler = handler;
    }),
  })),
);
const mockStore = require("./helpers/notificationStore")();
jest.mock("../src/lib/prisma", () => mockStore.prisma);
const mockSend = jest.fn().mockResolvedValue({ messageId: "1" });
jest.mock("nodemailer", () => ({ createTransport: () => ({ sendMail: mockSend, verify: jest.fn() }) }));
jest.mock("../src/config/env", () => ({
  ...jest.requireActual("../src/config/env"),
  MAIL_ENABLED: true,
  MAIL_FROM: "eco <shop@example.com>",
  SMTP_HOST: "mail.example.com",
}));

const env = require("../src/config/env");
const logger = require("../src/lib/logger");
const requestContext = require("../src/lib/requestContext");
const queue = require("../src/lib/jobQueue");
const { registerEmailWorker, handleEmailJob } = require("../src/workers/emailWorker");
const { buildEmail } = require("../src/lib/emailTemplate");

const mail = { heading: "Order shipped", subject: "Order shipped", paragraphs: ["On its way."] };
let user;
let job;
beforeEach(async () => {
  jest.clearAllMocks();
  mockStore.reset();
  user = mockStore.addUser({ email: "asha@example.com", fullName: "Asha <b>Rao</b>" });
  const [row] = await mockStore.prisma.notification.createManyAndReturn({ data: [{ userId: user.id, title: "x" }] });
  job = { id: "1", data: { type: "notification", notificationId: row.id, userId: user.id, mail } };
});

it("creates the queue before the first job, so no email is dropped", async () => {
  await queue.startQueue();
  expect(await queue.enqueue("send-email", job.data)).toBe("job-1");
});

it("hands the worker one job at a time", async () => {
  await registerEmailWorker(queue);
  const { jobs, handler } = mockQueues.get("send-email");
  await handler(jobs);
  expect(mockSend).toHaveBeenCalledTimes(0); // the job above was for a person who is gone
  await handler([job]);
  expect(mockSend).toHaveBeenCalledTimes(1);
});

it("remembers which request a job comes from, for the log", async () => {
  await requestContext.run({ requestId: "request-7", userId: "user-1" }, () => queue.enqueue("send-email", job.data));
  let context;
  const work = async () => (context = requestContext.current());
  await queue.registerWorker("send-email", work);
  const { jobs, handler } = mockQueues.get("send-email");
  await handler(jobs.slice(-1));
  expect(context).toEqual({ jobId: jobs.at(-1).id, requestId: "request-7" });
  // The same for a job this server does itself.
  queue.runLocally("on-this-server", work);
  await requestContext.run({ requestId: "request-8" }, () => queue.enqueue("on-this-server", {}));
  await new Promise((resolve) => setImmediate(resolve));
  expect(context).toEqual({ jobId: expect.any(String), requestId: "request-8" });
});

it("sends to today's address, once, and remembers it", async () => {
  user.email = "new@example.com";
  await handleEmailJob(job);
  await handleEmailJob(job);
  expect(mockSend).toHaveBeenCalledTimes(1);
  expect(mockSend.mock.calls[0][0]).toMatchObject({ to: "new@example.com", subject: "Order shipped" });
  expect(mockStore.db.notifications[0].emailedAt).toBeInstanceOf(Date);
});

it("does not write to an account that is switched off or not confirmed", async () => {
  user.isActive = false;
  await handleEmailJob(job);
  Object.assign(user, { isActive: true, emailVerifiedAt: null });
  await handleEmailJob(job);
  expect(mockSend).not.toHaveBeenCalled();
});

it("adds the delivery address of the person's own order, and of nobody else's", async () => {
  const order = {
    userId: user.id,
    shippingName: "Asha Rao",
    shippingLine1: "12 Lake Road",
    shippingLine2: null,
    shippingCity: "Pune",
    shippingState: "Maharashtra",
    shippingPostalCode: "411001",
  };
  job.data.mail = { ...mail, orderId: "order-1" };
  mockStore.prisma.order.findUnique.mockResolvedValueOnce({ ...order, userId: "somebody-else" });
  await handleEmailJob(job);
  expect(mockSend.mock.calls[0][0].text).not.toContain("12 Lake Road");
  mockStore.db.notifications[0].emailedAt = null;
  mockStore.prisma.order.findUnique.mockResolvedValueOnce(order);
  await handleEmailJob(job);
  expect(mockSend.mock.calls[1][0].text).toContain("12 Lake Road\nPune, Maharashtra 411001");
  expect(mockSend.mock.calls[1][0].html).toContain("12 Lake Road");
});

it("shows what was bought, with small pictures and only ones a mail program can load", () => {
  const item = { name: "Top <i>", variant: "Charcoal / XS", quantity: 3, price: "₹723" };
  const { html, text } = buildEmail({
    ...mail,
    delivery: "6 to 9 January",
    items: [
      { ...item, imageUrl: "https://res.cloudinary.com/x/image/upload/v1/top.png" },
      { ...item, imageUrl: "http://localhost:5050/top.png" },
    ],
  });
  expect(html).toContain("/image/upload/c_fill,w_144,h_180,f_jpg,q_auto/v1/top.png");
  expect(html).not.toContain("localhost");
  expect(html).toContain("Top &lt;i&gt;");
  expect(text).toContain("Top <i>, Charcoal / XS × 3: ₹723");
  expect(text).toContain("Estimated delivery: 6 to 9 January");
});

it("fails the job when the mail server is away, so it is tried again", async () => {
  mockSend.mockRejectedValueOnce(new Error("connection refused"));
  await expect(handleEmailJob(job)).rejects.toMatchObject({
    code: "UPSTREAM_UNAVAILABLE",
    cause: { message: "connection refused" },
  });
  expect(mockStore.db.notifications[0].emailedAt).toBeNull();
  await handleEmailJob(job);
  expect(mockSend).toHaveBeenCalledTimes(2);
});

it("a server without a mail account leaves the shared queue alone", async () => {
  env.MAIL_ENABLED = false;
  const registerWorker = jest.fn();
  const runLocally = jest.fn();
  await registerEmailWorker({ registerWorker, runLocally });
  expect(registerWorker).not.toHaveBeenCalled();
  expect(runLocally).toHaveBeenCalledWith("send-email", handleEmailJob);
  env.MAIL_ENABLED = true;
});

it.each([
  ["a developer's machine prints it", true],
  ["the log of a server never contains it", false],
])("without a mail account an email does not count as sent, and %s", async (_, localDev) => {
  const printed = jest.spyOn(console, "log").mockImplementation(() => {});
  const warned = jest.spyOn(logger, "warn").mockImplementation(() => {});
  Object.assign(env, { MAIL_ENABLED: false, LOCAL_DEV: localDev });
  await handleEmailJob(job);
  Object.assign(env, { MAIL_ENABLED: true, LOCAL_DEV: false });
  expect(mockSend).not.toHaveBeenCalled();
  expect(mockStore.db.notifications[0].emailedAt).toBeNull();
  const output = JSON.stringify([printed.mock.calls, warned.mock.calls]);
  expect(output.includes("On its way.")).toBe(localDev);
  expect(output.includes("asha@example.com")).toBe(localDev);
  printed.mockRestore();
  warned.mockRestore();
});

it("writes names as text, in both versions of the email", () => {
  const { html, text } = buildEmail({
    ...mail,
    fullName: user.fullName,
    steps: { names: ["Confirmed", "Packed"], reached: 0 },
    rows: [["Total", "₹5,998"]],
    button: { label: "Track your order", url: "https://eco.example/orders/1?a=1&b=2" },
  });
  expect(html).not.toContain("<b>Rao");
  expect(html).toContain("Asha &lt;b&gt;Rao");
  expect(html).toContain('href="https://eco.example/orders/1?a=1&amp;b=2"');
  expect(text).toContain("[x] Confirmed\n[ ] Packed");
  expect(text).toContain("https://eco.example/orders/1?a=1&b=2");
});
