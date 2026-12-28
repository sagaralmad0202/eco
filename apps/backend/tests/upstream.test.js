const { callUpstream, circuitStates, FAILURES_IN_A_ROW, PAUSE_MS } = require("../src/utils/upstream");
const ApiError = require("../src/utils/ApiError");

const works = async () => "answer";
const isDown = async () => {
  throw Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" });
};
const refuses = async () => {
  throw { statusCode: 400, error: { code: "BAD_REQUEST_ERROR" } };
};
const call = (fn, options) => callUpstream("Razorpay", fn, options);
const failTimes = async (times, fn = isDown) => {
  for (let i = 0; i < times; i += 1) await call(fn).catch(() => {});
};

afterEach(() => jest.useRealTimers());

test("a service that keeps failing is left alone, then tried once and used again", async () => {
  jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate"] });
  await failTimes(FAILURES_IN_A_ROW);
  expect(circuitStates()).toEqual({ Razorpay: "open" });

  // Nobody waits for it, and it is not asked.
  const service = jest.fn(works);
  await expect(call(service)).rejects.toMatchObject({
    statusCode: 503,
    code: "UPSTREAM_UNAVAILABLE",
    retryAfter: PAUSE_MS / 1000,
  });
  expect(service).not.toHaveBeenCalled();

  jest.advanceTimersByTime(PAUSE_MS);
  expect(circuitStates()).toEqual({ Razorpay: "half-open" });
  // Many visitors at once: one of them tries, the others are not kept waiting.
  let answer;
  const slow = jest.fn(() => new Promise((resolve) => (answer = resolve)));
  const first = call(slow);
  await expect(call(slow)).rejects.toMatchObject({ statusCode: 503 });
  answer("answer");
  await expect(first).resolves.toBe("answer");
  expect(slow).toHaveBeenCalledTimes(1);

  expect(circuitStates()).toEqual({ Razorpay: "closed" });
  await expect(call(works)).resolves.toBe("answer");
});

test("when the one try fails too, it is left alone again", async () => {
  jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate"] });
  await failTimes(FAILURES_IN_A_ROW);
  jest.advanceTimersByTime(PAUSE_MS);
  await failTimes(1);
  expect(circuitStates()).toEqual({ Razorpay: "open" });
});

test("a refusal says nothing about the health of the service, and arrives as it came", async () => {
  await failTimes(FAILURES_IN_A_ROW - 1);
  await expect(call(refuses)).rejects.toEqual({ statusCode: 400, error: { code: "BAD_REQUEST_ERROR" } });
  // It answered, so the failures before it no longer count.
  await failTimes(FAILURES_IN_A_ROW - 1);
  expect(circuitStates()).toEqual({ Razorpay: "closed" });

  await failTimes(20, refuses);
  expect(circuitStates()).toEqual({ Razorpay: "closed" });
});

test.each([
  ["an error of the server", () => Promise.reject({ statusCode: 503 })],
  ["too many requests", () => Promise.reject({ $metadata: { httpStatusCode: 429 } })],
  ["fetch with a 502", async () => new Response("", { status: 502 })],
  ["a mail server that is closing", () => Promise.reject({ responseCode: 421 })],
])("counts as a failure: %s", async (_, fn) => {
  await failTimes(FAILURES_IN_A_ROW, fn);
  expect(circuitStates()).toEqual({ Razorpay: "open" });
});

test("a full mailbox does not stop the mail of everyone else", async () => {
  await failTimes(20, () => Promise.reject(Object.assign(new Error("Mailbox full"), { responseCode: 552 })));
  expect(circuitStates()).toEqual({ Razorpay: "closed" });
});

test("gives up after its time, tells the service to stop, and counts it", async () => {
  let told;
  const hangs = (signal) => new Promise(() => signal.addEventListener("abort", () => (told = true)));
  await expect(call(hangs, { timeoutMs: 10 })).rejects.toMatchObject({ statusCode: 503, retryAfter: 5 });
  expect(told).toBe(true);
  for (let i = 1; i < FAILURES_IN_A_ROW; i += 1) await call(hangs, { timeoutMs: 1 }).catch(() => {});
  expect(circuitStates()).toEqual({ Razorpay: "open" });
});

test("a visitor who leaves is no failure of the service", async () => {
  for (let i = 0; i < 20; i += 1) {
    const visitor = new AbortController();
    const waiting = call(() => new Promise(() => {}), { signal: visitor.signal });
    visitor.abort();
    await expect(waiting).rejects.toMatchObject({ statusCode: 503 });
  }
  expect(circuitStates()).toEqual({ Razorpay: "closed" });
});

test("an error of our own goes through unchanged, and one service does not stop another", async () => {
  const own = ApiError.serviceUnavailable("Payments are not configured");
  await expect(call(() => Promise.reject(own))).rejects.toBe(own);
  await failTimes(FAILURES_IN_A_ROW);
  await expect(callUpstream("File storage", works)).resolves.toBe("answer");
  await expect(callUpstream("Razorpay", works, { circuit: "Razorpay refunds" })).resolves.toBe("answer");
});

test("the provider's own words stay on the server", async () => {
  const secret = async () => {
    throw new Error("401 for key rzp_test_abc");
  };
  const err = await call(secret).catch((e) => e);
  expect(err.message).toBe("Razorpay is temporarily unavailable. Please try again shortly.");
  expect(err.cause.message).toContain("rzp_test_abc");
});
