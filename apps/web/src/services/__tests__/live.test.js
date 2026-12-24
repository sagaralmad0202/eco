import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { connectLive } from "../live";

let sockets;
let getTicket;
let onMessage;
let onChange;
let stop;

class FakeSocket {
  constructor(address) {
    this.address = address;
    this.sent = [];
    this.closed = false;
    sockets.push(this);
  }
  send(text) {
    this.sent.push(JSON.parse(text));
  }
  close() {
    this.closed = true;
  }
  says(message) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
}

const settle = () => vi.advanceTimersByTimeAsync(0);
const last = () => sockets.at(-1);
const start = async () => {
  stop = connectLive({ getTicket, address: "ws://shop.test/live", onMessage, onChange });
  await settle();
};
const signIn = () => {
  last().onopen();
  last().says({ type: "ready" });
};

beforeEach(() => {
  vi.useFakeTimers();
  sockets = [];
  let n = 0;
  getTicket = vi.fn(async () => ({ ticket: `ticket ${(n += 1)}`, url: null }));
  onMessage = vi.fn();
  onChange = vi.fn();
  vi.stubGlobal("WebSocket", FakeSocket);
});
afterEach(() => {
  stop?.();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("signs in with a ticket that is not in the address, then passes on the news", async () => {
  await start();
  expect(last().address).toBe("ws://shop.test/live");
  signIn();
  expect(last().sent).toEqual([{ type: "auth", ticket: "ticket 1" }]);
  last().says({ type: "ping" });
  last().says({ type: "notification", unread: 1 });
  expect(onChange.mock.calls).toEqual([[true]]);
  expect(onMessage.mock.calls).toEqual([[{ type: "notification", unread: 1 }]]);
});

it("connects again after a loss, with a new ticket", async () => {
  await start();
  signIn();
  last().onclose();
  expect(onChange).toHaveBeenLastCalledWith(false);
  await vi.advanceTimersByTimeAsync(1000);
  expect(sockets).toHaveLength(2);
  signIn();
  expect(last().sent[0].ticket).toBe("ticket 2");
  expect(onChange).toHaveBeenLastCalledWith(true);
});

it("waits longer each time the server stays away, but never more than a minute", async () => {
  getTicket.mockRejectedValue(new Error("away"));
  await start();
  await vi.advanceTimersByTimeAsync(10_000);
  const early = getTicket.mock.calls.length;
  expect(early).toBeGreaterThanOrEqual(4);
  expect(early).toBeLessThanOrEqual(6);
  await vi.advanceTimersByTimeAsync(10 * 60_000);
  const before = getTicket.mock.calls.length;
  await vi.advanceTimersByTimeAsync(60_000);
  expect(getTicket.mock.calls.length - before).toBeGreaterThanOrEqual(1);
  expect(getTicket.mock.calls.length - before).toBeLessThanOrEqual(2);
});

it("notices a connection that went silent", async () => {
  await start();
  signIn();
  await vi.advanceTimersByTimeAsync(60_000);
  last().says({ type: "ping" });
  await vi.advanceTimersByTimeAsync(60_000);
  expect(sockets).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(12_000);
  expect(sockets[0].closed).toBe(true);
  expect(sockets).toHaveLength(2);
});

it("connects at once when the network is back, and only once", async () => {
  getTicket.mockRejectedValueOnce(new Error("offline"));
  await start();
  expect(sockets).toHaveLength(0);
  window.dispatchEvent(new Event("online"));
  document.dispatchEvent(new Event("visibilitychange"));
  await settle();
  expect(sockets).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(5000);
  expect(sockets).toHaveLength(1);
});

it("stays away after stop", async () => {
  await start();
  signIn();
  stop();
  expect(last().closed).toBe(true);
  await vi.advanceTimersByTimeAsync(120_000);
  expect(sockets).toHaveLength(1);
});
