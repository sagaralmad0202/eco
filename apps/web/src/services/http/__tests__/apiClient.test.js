// End-to-end tests of the API client pipeline: interceptors, retry, refresh,
// dedupe and error mapping all run for real; only the network (the transport
// under the adapter) is replaced.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import axios, { AxiosError, CanceledError } from "axios";
import MockAdapter from "axios-mock-adapter";
import api, { setAccessToken, getAccessToken, onAuthChange } from "../../api";
import authApi from "../../authApi";
import { setTransport } from "../dedupe";
import { ErrorType, fieldErrorMap, parseRetryAfter, SERVER_STARTING } from "../errors";
import { backoffDelay, RETRY_DEFAULTS } from "../retry";

let mock;
let calls;

function setOnline(value) {
  Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => value });
  window.dispatchEvent(new Event(value ? "online" : "offline"));
}

/** Use axios-mock-adapter as the network under our adapter, counting calls. */
function useMockNetwork() {
  const host = axios.create();
  mock = new MockAdapter(host);
  const adapter = host.defaults.adapter;
  calls = [];
  setTransport((config) => {
    calls.push(`${config.method.toUpperCase()} ${config.url}`);
    return adapter(config);
  });
}

/** A network that never answers until the request is aborted, like a hung server. */
function hangingThen(...outcomes) {
  calls = [];
  setTransport((config) => {
    calls.push(`${config.method.toUpperCase()} ${config.url}`);
    const next = outcomes.shift();
    if (next) return Promise.resolve({ data: next, status: 200, statusText: "OK", headers: {}, config });
    return new Promise((_, reject) => {
      config.signal.addEventListener("abort", () =>
        reject(new CanceledError("canceled", config)),
      );
    });
  });
}

const fastRetry = { retry: { baseDelayMs: 1, maxDelayMs: 4 } };

beforeEach(() => {
  setOnline(true);
  setAccessToken(null);
  useMockNetwork();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  setTransport();
});

describe("offline", () => {
  it("blocks the request before it is sent and reports OFFLINE", async () => {
    setOnline(false);
    mock.onGet("/products").reply(200, { items: [] });

    const error = await api.get("/products").catch((e) => e);

    expect(calls).toHaveLength(0); // never hit the network
    expect(error.type).toBe(ErrorType.OFFLINE);
    expect(error.retryable).toBe(true);
    expect(error.userMessage).toMatch(/offline/i);
  });

  it("lets the same request through once the browser is back online", async () => {
    setOnline(false);
    mock.onGet("/products").reply(200, { items: [1] });
    await api.get("/products").catch(() => {});

    setOnline(true);
    const res = await api.get("/products");
    expect(res.data.items).toEqual([1]);
  });

  it("is not auto-retried (the user retries from the banner)", async () => {
    setOnline(false);
    await api.get("/cart", fastRetry).catch(() => {});
    expect(calls).toHaveLength(0);
  });
});

describe("timeout", () => {
  it("aborts a hung request at its deadline and reports TIMEOUT, not CANCELLED", async () => {
    hangingThen();
    const error = await api.get("/slow", { timeout: 30, retry: false }).catch((e) => e);

    expect(error.type).toBe(ErrorType.TIMEOUT);
    expect(error.retryable).toBe(true); // the page shows a Retry button
    expect(error.userMessage).toMatch(/taking too long/i);
  });

  it("auto-retries a timed-out GET and succeeds on the next attempt", async () => {
    hangingThen(null, { ok: true }); // 1st hangs, 2nd answers
    const res = await api.get("/slow", { timeout: 30, ...fastRetry });

    expect(res.data).toEqual({ ok: true });
    expect(calls).toEqual(["GET /slow", "GET /slow"]);
  });

  it("reports CANCELLED when the caller aborts, and does not retry", async () => {
    hangingThen();
    const controller = new AbortController();
    const pending = api.get("/slow", { signal: controller.signal, ...fastRetry }).catch((e) => e);
    await vi.waitFor(() => expect(calls).toHaveLength(1)); // in flight
    controller.abort();
    const error = await pending;

    expect(error.type).toBe(ErrorType.CANCELLED);
    expect(calls).toHaveLength(1);
  });
});

describe("a server that was asleep", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  // Render's words for it, as plain text and without Retry-After.
  const refused = [429, "Too Many Requests\n", { "content-type": "text/plain; charset=utf-8" }];

  it("is asked again after a pause, a sign-in too, instead of blaming the visitor", async () => {
    mock.onGet("/products").replyOnce(...refused).onGet("/products").reply(200, { items: ["ok"] });
    mock.onPost("/auth/login").replyOnce(...refused).onPost("/auth/login").reply(200, { success: true });

    const answers = Promise.all([api.get("/products"), api.post("/auth/login", {})]);
    await vi.advanceTimersByTimeAsync(4_000);
    expect(calls).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(2_000);

    expect((await answers).map(({ status }) => status)).toEqual([200, 200]);
    expect(calls).toHaveLength(4);
  });

  it("is given up after a good minute, with words that fit", async () => {
    mock.onGet("/products").reply(...refused);

    const answer = api.get("/products").catch((e) => e);
    await vi.advanceTimersByTimeAsync(69_000);
    expect(calls).toHaveLength(5);
    await vi.advanceTimersByTimeAsync(2_000);

    const error = await answer;
    expect(calls).toHaveLength(6);
    expect(error).toMatchObject({ type: ErrorType.SERVER, code: SERVER_STARTING, status: 429, retryable: true });
    expect(error.userMessage).toBe("The shop is just starting up. Please try again in a minute.");
  });

  // As seen on the live site: refused at first, which starts nothing. The next request starts
  // the server, and whoever waits is answered when it is awake. Netlify waits 26 seconds.
  function serverThatStartsIn(ms, { refusals = 0 } = {}) {
    let awake = 0;
    calls = [];
    setTransport((config) => {
      calls.push(config.url);
      if (calls.length <= refusals) {
        const [status, data, headers] = refused;
        return Promise.reject(new AxiosError("refused", "ERR_BAD_REQUEST", config, {}, { status, data, headers, config }));
      }
      awake ||= Date.now() + ms;
      return new Promise((resolve, reject) => {
        const netlify = setTimeout(
          () => reject(new AxiosError("late", "ERR_BAD_RESPONSE", config, {}, { status: 504, data: "<HTML>", headers: {}, config })),
          26_000,
        );
        const timer = setTimeout(
          () => resolve({ data: { ok: true }, status: 200, statusText: "OK", headers: {}, config }),
          Math.max(0, awake - Date.now()),
        );
        config.signal.addEventListener("abort", () => {
          clearTimeout(timer);
          clearTimeout(netlify);
          reject(new CanceledError("canceled", config));
        });
      });
    });
  }

  it("is asked with patience until it answers, and not too often", async () => {
    serverThatStartsIn(50_000, { refusals: 2 });
    const answer = api.get("/products");
    await vi.advanceTimersByTimeAsync(15_000 + 50_000);
    expect((await answer).data).toEqual({ ok: true });
    expect(calls).toHaveLength(4);
  });

  // Seen as well: awake only after 3 minutes and 22 seconds.
  it("can need minutes: the question who is signed in waits that long, a list does not", async () => {
    serverThatStartsIn(202_000);
    const session = authApi.getMe();
    const products = api.get("/products").catch((e) => e);
    await vi.advanceTimersByTimeAsync(100_000);
    expect(await products).toMatchObject({ retryable: true });
    await vi.advanceTimersByTimeAsync(105_000);
    expect(await session).toEqual({ ok: true });
  });

  it("that never answers is given up after a while", async () => {
    calls = [];
    setTransport((config) => {
      calls.push(config.url);
      return new Promise((_, reject) => {
        config.signal.addEventListener("abort", () => reject(new CanceledError("canceled", config)));
      });
    });

    const answer = api.get("/products").catch((e) => e);
    await vi.advanceTimersByTimeAsync(65_000);
    expect((await answer).type).toBe(ErrorType.TIMEOUT);
    expect(calls).toHaveLength(3);
  });
});

describe("404", () => {
  it("maps to NOT_FOUND, keeps the server's shopper-facing message, never retries", async () => {
    mock.onGet("/products/ghost").reply(404, {
      success: false,
      error: { code: "PRODUCT_NOT_FOUND", message: "Product not found" },
    });

    const error = await api.get("/products/ghost", fastRetry).catch((e) => e);

    expect(error).toMatchObject({
      type: ErrorType.NOT_FOUND,
      status: 404,
      code: "PRODUCT_NOT_FOUND",
      userMessage: "Product not found",
      message: "Product not found",
      retryable: false,
    });
    expect(calls).toHaveLength(1);
  });
});

describe("422 validation", () => {
  it("maps field errors (new envelope) onto form inputs and never retries", async () => {
    mock.onPost("/contact").reply(422, {
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Validation failed",
        details: [
          { field: "email", message: "Invalid email" },
          { field: "message", message: "Required" },
        ],
      },
    });

    const error = await api.post("/contact", {}).catch((e) => e);

    expect(error.type).toBe(ErrorType.VALIDATION);
    expect(fieldErrorMap(error)).toEqual({ email: "Invalid email", message: "Required" });
    expect(calls).toHaveLength(1);
  });

  it("still reads the legacy top-level `details` from an older backend", async () => {
    mock.onPost("/contact").reply(400, {
      success: false,
      message: "Validation failed",
      details: [{ field: "fullName", message: "Required" }],
    });
    const error = await api.post("/contact", {}).catch((e) => e);
    expect(fieldErrorMap(error)).toEqual({ fullName: "Required" });
    // Old callers that read err.fieldErrors (Checkout, Account) keep working.
    expect(error.fieldErrors).toEqual([{ field: "fullName", message: "Required" }]);
  });
});

describe("429 rate limited", () => {
  it("waits for Retry-After, then retries a GET and succeeds", async () => {
    mock
      .onGet("/products")
      .replyOnce(429, { success: false, retryAfter: 1 }, { "retry-after": "1" })
      .onGet("/products")
      .replyOnce(200, { items: ["ok"] });

    const started = Date.now();
    const res = await api.get("/products");

    expect(res.data.items).toEqual(["ok"]);
    expect(Date.now() - started).toBeGreaterThanOrEqual(950);
    expect(calls).toHaveLength(2);
  });

  it("surfaces a long Retry-After to the user instead of hanging", async () => {
    mock.onGet("/products").reply(429, { success: false }, { "retry-after": "30" });

    const error = await api.get("/products").catch((e) => e);

    expect(error.type).toBe(ErrorType.RATE_LIMITED);
    expect(error.retryAfter).toBe(30);
    expect(error.userMessage).toBe("Too many requests, please wait 30 seconds.");
    expect(calls).toHaveLength(1);
  });

  it("never auto-retries a login POST (not idempotent)", async () => {
    mock.onPost("/auth/login").reply(429, {}, { "retry-after": "1" });
    const error = await api.post("/auth/login", {}).catch((e) => e);
    expect(error.type).toBe(ErrorType.RATE_LIMITED);
    expect(calls).toHaveLength(1);
  });

  it("parses Retry-After as seconds or as an HTTP date", () => {
    const now = Date.parse("2026-12-21T10:00:00Z");
    expect(parseRetryAfter("12", now)).toBe(12);
    expect(parseRetryAfter("Mon, 21 Dec 2026 10:00:05 GMT", now)).toBe(5);
    expect(parseRetryAfter("garbage", now)).toBeNull();
  });
});

describe("5xx and automatic retry", () => {
  it("does NOT auto-retry a 500 (likely a bug), but marks it retryable for the Retry button", async () => {
    mock.onGet("/orders").reply(500, {
      success: false,
      message: "TypeError: Cannot read properties of undefined at /srv/app/order.js:88:12",
    });

    const error = await api.get("/orders", fastRetry).catch((e) => e);

    expect(calls).toHaveLength(1);
    expect(error.type).toBe(ErrorType.SERVER);
    expect(error.retryable).toBe(true);
    // Raw server text never reaches the UI.
    expect(error.userMessage).toBe("Something went wrong on our side. Please try again in a moment.");
    expect(error.message).not.toMatch(/TypeError|srv/);
  });

  it("retries 503s with backoff and succeeds", async () => {
    mock
      .onGet("/cart").replyOnce(503)
      .onGet("/cart").replyOnce(503)
      .onGet("/cart").replyOnce(200, { items: [] });

    const res = await api.get("/cart", fastRetry);
    expect(res.status).toBe(200);
    expect(calls).toHaveLength(3);
  });

  it("gives up after 3 retries (4 attempts in total)", async () => {
    mock.onGet("/cart").reply(502);
    const error = await api.get("/cart", fastRetry).catch((e) => e);
    expect(error.status).toBe(502);
    expect(calls).toHaveLength(1 + RETRY_DEFAULTS.retries);
  });

  it("retries a POST only when it carries an Idempotency-Key", async () => {
    mock.onPost("/orders").replyOnce(503).onPost("/orders").replyOnce(201, { id: "o1" });
    const res = await api.post("/orders", {}, { headers: { "Idempotency-Key": "k-1" }, ...fastRetry });
    expect(res.data.id).toBe("o1");
    expect(calls).toHaveLength(2);

    useMockNetwork();
    mock.onPost("/contact").replyOnce(503).onPost("/contact").replyOnce(201);
    const error = await api.post("/contact", {}, fastRetry).catch((e) => e);
    expect(error.status).toBe(503);
    expect(calls).toHaveLength(1);
  });

  it("backoff grows 500ms → 1s → 2s with ±20% jitter", () => {
    expect(backoffDelay(0, RETRY_DEFAULTS, () => 0.5)).toBe(500);
    expect(backoffDelay(1, RETRY_DEFAULTS, () => 0.5)).toBe(1000);
    expect(backoffDelay(2, RETRY_DEFAULTS, () => 0.5)).toBe(2000);
    expect(backoffDelay(0, RETRY_DEFAULTS, () => 0)).toBe(400);
    expect(backoffDelay(0, RETRY_DEFAULTS, () => 1)).toBe(600);
  });
});

describe("401 silent refresh", () => {
  function bearer(config) {
    return config.headers?.get?.("Authorization") ?? config.headers?.Authorization;
  }

  it("refreshes once for concurrent 401s, then replays every queued request", async () => {
    setAccessToken("old");
    let refreshCalls = 0;
    mock.onPost(/\/auth\/refresh$/).reply(() => {
      refreshCalls += 1;
      return [200, { data: { accessToken: "new" } }];
    });
    const guarded = (config) =>
      bearer(config) === "Bearer new" ? [200, { url: config.url }] : [401, { message: "jwt expired" }];
    mock.onGet("/auth/me").reply(guarded);
    mock.onGet("/wishlist").reply(guarded);
    mock.onGet("/orders/history").reply(guarded);

    const results = await Promise.all([
      api.get("/auth/me"),
      api.get("/wishlist"),
      api.get("/orders/history"),
    ]);

    expect(refreshCalls).toBe(1);
    expect(results.map((r) => r.data.url)).toEqual(["/auth/me", "/wishlist", "/orders/history"]);
    expect(getAccessToken()).toBe("new");
  });

  it("logs out when the refresh itself is rejected", async () => {
    setAccessToken("old");
    const authEvents = [];
    const unsubscribe = onAuthChange((state) => authEvents.push(state));
    mock.onPost(/\/auth\/refresh$/).reply(401, { message: "refresh token revoked" });
    mock.onGet("/auth/me").reply(401, { message: "jwt expired" });

    const error = await api.get("/auth/me").catch((e) => e);
    unsubscribe();

    expect(error.type).toBe(ErrorType.UNAUTHORIZED);
    expect(error.userMessage).toMatch(/session has ended/i);
    expect(getAccessToken()).toBeNull();
    expect(authEvents).toContain(null); // Redux store dispatches logout() on this
  });

  it("keeps the session when the refresh fails for a network reason", async () => {
    setAccessToken("old");
    mock.onPost(/\/auth\/refresh$/).networkError();
    mock.onGet("/auth/me").reply(401);

    const error = await api.get("/auth/me", { retry: false }).catch((e) => e);
    expect(error.type).toBe(ErrorType.NETWORK);
    expect(getAccessToken()).toBe("old");
  });
});

describe("request de-duplication and tracing", () => {
  it("shares one network call between identical in-flight GETs", async () => {
    mock.onGet("/products/categories").reply(200, { tree: [] });
    const [a, b, c] = await Promise.all([
      api.get("/products/categories"),
      api.get("/products/categories"),
      api.get("/products/categories"),
    ]);
    expect(calls).toHaveLength(1);
    expect([a.data, b.data, c.data]).toEqual([{ tree: [] }, { tree: [] }, { tree: [] }]);
  });

  it("does not share requests that have different params", async () => {
    mock.onGet("/products").reply(200, {});
    await Promise.all([
      api.get("/products", { params: { page: 1 } }),
      api.get("/products", { params: { page: 2 } }),
    ]);
    expect(calls).toHaveLength(2);
  });

  it("sends an X-Request-Id and puts it on the error for support", async () => {
    let sent;
    mock.onGet("/boom").reply((config) => {
      sent = config.headers.get?.("X-Request-Id") ?? config.headers["X-Request-Id"];
      return [500, {}];
    });
    const error = await api.get("/boom").catch((e) => e);
    expect(sent).toMatch(/[\w-]{8,}/);
    expect(error.requestId).toBe(sent);
  });

  it("produces a plain, serializable error for Redux (raw kept off the record)", async () => {
    mock.onGet("/x").reply(404, {});
    const error = await api.get("/x").catch((e) => e);
    expect(Object.getPrototypeOf(error)).toBe(Object.prototype);
    expect(Object.keys(error)).not.toContain("raw");
    expect(() => JSON.stringify(error)).not.toThrow();
  });
});
