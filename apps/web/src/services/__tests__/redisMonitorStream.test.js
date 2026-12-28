import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { setAccessToken } from "../api";
import { redisMonitorApi } from "../redisMonitorApi";

const encoder = new TextEncoder();
let send;
const stream = () => new Response(new ReadableStream({ start: (controller) => (send = controller) }));
const push = (text) => send.enqueue(encoder.encode(text));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  setAccessToken("secret-token");
  vi.stubGlobal("fetch", vi.fn(async () => stream()));
});
afterEach(() => {
  setAccessToken(null);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("the token travels in a header, never in the address", async () => {
  const stop = redisMonitorApi.subscribeToLiveEvents(vi.fn());
  const [url, options] = fetch.mock.calls[0];
  expect(url).toMatch(/\/admin\/redis\/events$/);
  expect(options.headers.Authorization).toBe("Bearer secret-token");
  stop();
  expect(options.signal.aborted).toBe(true);
});

test("messages arrive whole, also when the network splits them; the greeting and pings are skipped", async () => {
  const events = vi.fn();
  const states = [];
  const stop = redisMonitorApi.subscribeToLiveEvents(events, (state) => states.push(state));
  await vi.waitFor(() => expect(states).toEqual(["connecting", "open"]));

  push('event: connected\ndata: {"message":"hello"}\n\n: ping\n\ndata: {"key":"cache:');
  push('product:1"}\n');
  push('\ndata: {"key":"cache:product:2"}\n\n');
  await vi.waitFor(() => expect(events).toHaveBeenCalledTimes(2));
  expect(events.mock.calls).toEqual([[{ key: "cache:product:1" }], [{ key: "cache:product:2" }]]);

  stop();
  expect(states.at(-1)).toBe("closed");
});

test("a refused or lost connection is tried again after three seconds, until the page is left", async () => {
  fetch.mockResolvedValueOnce(new Response("", { status: 401 }));
  const states = [];
  const stop = redisMonitorApi.subscribeToLiveEvents(vi.fn(), (state) => states.push(state));
  await vi.waitFor(() => expect(states).toEqual(["connecting", "error"]));
  await vi.advanceTimersByTimeAsync(3000);
  await vi.waitFor(() => expect(states.at(-1)).toBe("open"));

  send.close();
  await vi.waitFor(() => expect(states.at(-1)).toBe("error"));
  stop();
  await vi.advanceTimersByTimeAsync(10_000);
  expect(fetch).toHaveBeenCalledTimes(2);
});
