import { afterEach, beforeEach, expect, it, vi } from "vitest";

const scripts = () => [...document.querySelectorAll('script[src*="razorpay"]')];
const Razorpay = function Razorpay() {};
let loadRazorpayCheckout;

beforeEach(async () => {
  vi.resetModules();
  ({ loadRazorpayCheckout } = await import("../razorpayCheckout"));
});
afterEach(() => {
  vi.useRealTimers();
  delete window.Razorpay;
  scripts().forEach((script) => script.remove());
});

const answer = (type) => {
  if (type === "load") window.Razorpay = Razorpay;
  scripts()[0].dispatchEvent(new Event(type));
};
const nextScript = () => vi.waitFor(() => expect(scripts()).toHaveLength(1));

it("loads the script once for several calls", async () => {
  const both = Promise.all([loadRazorpayCheckout(), loadRazorpayCheckout()]);
  expect(scripts()).toHaveLength(1);
  answer("load");
  expect(await both).toEqual([Razorpay, Razorpay]);
});

it("tries again by itself when the connection dropped", async () => {
  const loading = loadRazorpayCheckout();
  answer("error");
  await nextScript();
  answer("load");
  expect(await loading).toBe(Razorpay);
});

it("loads with the next click after it failed, instead of waiting for ever", async () => {
  const first = loadRazorpayCheckout();
  const failed = expect(first).rejects.toThrow("could not be loaded");
  answer("error");
  await nextScript();
  answer("error");
  await failed;

  const second = loadRazorpayCheckout();
  answer("load");
  expect(await second).toBe(Razorpay);
});

it("gives up on a script that never answers", async () => {
  vi.useFakeTimers();
  const failed = expect(loadRazorpayCheckout()).rejects.toThrow("could not be loaded");
  await vi.advanceTimersByTimeAsync(40_000);
  await failed;
});
