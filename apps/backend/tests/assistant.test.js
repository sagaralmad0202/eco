// Mira, with Google's answers played back. No request leaves this computer.
jest.mock("../src/config/env", () => ({
  ...jest.requireActual("../src/config/env"),
  GEMINI_API_KEY: "test-key",
  GEMINI_MODEL: "first",
  GEMINI_FALLBACK_MODEL: "second",
  ASSISTANT_REAL_DATA: true,
}));
jest.mock("../src/lib/prisma", () => ({}));
jest.mock("../src/lib/adminReads", () => ({}));
jest.mock("../src/services/admin/assistant/liveShop", () => ({
  listOrders: jest.fn(),
  getOrder: jest.fn(),
  listStock: jest.fn(),
  listProducts: jest.fn(),
  listCoupons: jest.fn(),
}));

const env = require("../src/config/env");
const shop = require("../src/services/admin/assistant/liveShop");
const { ask, status } = require("../src/services/admin/assistant.service");
const { askAssistant } = require("../src/middleware/validators/admin.validators");

const order = {
  id: "7b0c6f0e-6f0a-4c1e-9f2f-0d5a3c1b2a10",
  orderNumber: "ORD-2026-AB12",
  status: "CONFIRMED",
  total: "1299.00",
  placedAt: "2026-12-20T10:00:00Z",
  shippingName: "Secret Name",
  shippingPhone: "9876543210",
  shippingLine1: "12 Secret Street",
  shippingState: "Kerala",
  user: { email: "secret@example.test" },
  items: [{ productName: "Shirt", quantity: 1, size: "M" }],
  paymentStatus: "PAID",
  nextStatuses: ["PACKED", "CANCELLED"],
};
const orders = (...items) => shop.listOrders.mockResolvedValue({ items, pagination: { total: items.length } });

const reply = (code, body) => new Response(JSON.stringify(body), { status: code });
const says = (...parts) => reply(200, { candidates: [{ content: { role: "model", parts }, finishReason: "STOP" }] });
const text = (words) => says({ text: words });
const call = (name, args, more) => ({ functionCall: { name, args, id: `${name}-1` }, ...more });
const question = (words, page) => ask("admin", { messages: [{ role: "user", text: words }], page });
const sent = (n) => JSON.parse(fetch.mock.calls[n][1].body);
const toolAnswers = (n) => sent(n).contents.at(-1).parts.map((p) => p.functionResponse.response);

beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = jest.fn();
  env.GEMINI_API_KEY = "test-key";
  env.ASSISTANT_REAL_DATA = true;
});

it("shows customer names on the screen, but sends no customer details to Google", async () => {
  orders(order);
  fetch.mockResolvedValueOnce(says(call("find_orders", { status: ["CONFIRMED"] }))).mockResolvedValueOnce(text("One order."));
  const answer = await question("What is there to pack?");
  expect(answer).toMatchObject({ reply: "One order.", open: null, action: null });
  expect(answer.cards).toEqual([
    { title: "ORD-2026-AB12", detail: "Secret Name · To pack · ₹1,299", to: `/orders/${order.id}` },
  ]);
  const everything = fetch.mock.calls.map(([, options]) => options.body).join();
  expect(everything).toContain("ORD-2026-AB12");
  expect(everything).not.toMatch(/secret/i);
  expect(everything).not.toContain("9876543210");
});

it("keeps the key out of the address and sends the model's own words back unchanged", async () => {
  orders(order);
  const first = call("find_orders", {}, { thoughtSignature: "abc" });
  fetch.mockResolvedValueOnce(says(first)).mockResolvedValueOnce(text("Fine."));
  await question("Orders?");
  expect(fetch.mock.calls[0][0]).not.toContain("test-key");
  expect(sent(1).contents.at(-2).parts[0]).toEqual(first);
});

it("only prepares a change", async () => {
  orders(order);
  fetch
    .mockResolvedValueOnce(says(call("change_order_status", { orderNumber: "ab12", to: "PACKED" })))
    .mockResolvedValueOnce(text("Press Confirm."));
  const { action } = await question("Pack AB12");
  expect(action).toMatchObject({
    method: "patch",
    path: `/admin/orders/${order.id}/status`,
    body: { from: "CONFIRMED", to: "PACKED" },
    sample: false,
  });
  expect(toolAnswers(1)[0].result).toMatchObject({ prepared: true, saved: false });
});

it("refuses a step the order cannot take, and a second change at once", async () => {
  orders(order);
  fetch
    .mockResolvedValueOnce(
      says(
        call("change_order_status", { orderNumber: "AB12", to: "RETURNED" }),
        call("change_order_status", { orderNumber: "AB12", to: "PACKED" }),
        call("change_order_status", { orderNumber: "AB12", to: "CANCELLED" }),
      ),
    )
    .mockResolvedValueOnce(text("Press Confirm."));
  const { action } = await question("Do everything");
  expect(action.body.to).toBe("PACKED");
  const [impossible, prepared, second] = toolAnswers(1);
  expect(impossible.error).toContain("can only move to");
  expect(prepared.result.prepared).toBe(true);
  expect(second.error).toContain("Only one change at a time");
});

it("asks which one when several records match", async () => {
  orders(order, { ...order, id: "2", orderNumber: "ORD-2026-AB13" });
  fetch
    .mockResolvedValueOnce(says(call("change_order_status", { orderNumber: "AB1", to: "PACKED" })))
    .mockResolvedValueOnce(text("Which one?"));
  const { action } = await question("Pack AB1");
  expect(action).toBeNull();
  expect(toolAnswers(1)[0].error).toContain("ORD-2026-AB13");
});

it("puts the stock it saw on the card, so a sale meanwhile is noticed", async () => {
  shop.listStock.mockResolvedValue({ items: [{ id: "v1", sku: "S-1", stock: 3, size: "M", product: { name: "Shirt" } }] });
  fetch.mockResolvedValueOnce(says(call("set_stock", { sku: "s-1", stock: 20 }))).mockResolvedValueOnce(text("Press Confirm."));
  expect((await question("Set S-1 to 20")).action.body).toEqual({ stock: 20, previousStock: 3 });
});

it("answers unknown tools and wrong input instead of failing", async () => {
  fetch
    .mockResolvedValueOnce(says(call("constructor", {}), call("get_sales", { from: "yesterday", to: "today" })))
    .mockResolvedValueOnce(text("Sorry."));
  await question("?");
  const [unknown, wrong] = toolAnswers(1);
  expect(unknown.error).toBe("There is no such tool");
  expect(wrong.error).toContain("Use a date like");
});

it("opens only pages of the admin", async () => {
  fetch
    .mockResolvedValueOnce(says(call("open_page", { page: "https://evil.test" }), call("open_page", { page: "orders", search: "a&b" })))
    .mockResolvedValueOnce(text("Opened."));
  expect((await question("Open")).open).toBe("/orders?q=a%26b");
  expect(toolAnswers(1)[0].error).toBe("There is no such page");
});

it("tells the model which order is on the screen", async () => {
  shop.getOrder.mockResolvedValue(order);
  fetch.mockResolvedValueOnce(text("Yes."));
  await question("Is this paid?", `/orders/${order.id}`);
  expect(sent(0).systemInstruction.parts[0].text).toContain("order ORD-2026-AB12 open");
  expect(sent(0).systemInstruction.parts[0].text).not.toContain("sample shop");
});

it("never touches the real shop in sample mode", async () => {
  env.ASSISTANT_REAL_DATA = false;
  fetch
    .mockResolvedValueOnce(says(call("find_orders", {}), call("change_order_status", { orderNumber: "1006", to: "PACKED" })))
    .mockResolvedValueOnce(text("Press Confirm."));
  const { action } = await question("Pack 1006", `/orders/${order.id}`);
  expect(action.sample).toBe(true);
  expect(sent(0).systemInstruction.parts[0].text).toContain("In the sample shop");
  for (const lookup of Object.values(shop)) expect(lookup).not.toHaveBeenCalled();
});

it("moves to the second model when the first one's limit is used up", async () => {
  fetch.mockResolvedValueOnce(reply(429, {})).mockResolvedValueOnce(text("Hello."));
  expect((await question("Hi")).reply).toBe("Hello.");
  expect(fetch.mock.calls.map(([url]) => url.split("/").at(-1))).toEqual(["first:generateContent", "second:generateContent"]);
});

it("moves to the second model when the first one gives no answer at all", async () => {
  fetch.mockRejectedValueOnce(new TypeError("fetch failed")).mockResolvedValueOnce(text("Hello."));
  await expect(question("Hi")).resolves.toMatchObject({ reply: "Hello." });
  expect(fetch.mock.calls.map(([url]) => url.split("/").at(-1))).toEqual(["first:generateContent", "second:generateContent"]);
});

it("leaves a model alone that keeps failing, and says so when both are down", async () => {
  fetch.mockImplementation(async (url) => {
    if (url.includes("/first:")) throw new TypeError("fetch failed");
    return text("Hello.");
  });
  for (let i = 0; i < 6; i += 1) await question("Hi");
  // Five failures in a row, then only the second one is asked.
  expect(fetch.mock.calls.filter(([url]) => url.includes("/first:"))).toHaveLength(5);
  fetch.mockRejectedValue(new TypeError("fetch failed"));
  await expect(question("Hi")).rejects.toMatchObject({ statusCode: 503 });
});

it("explains a used up limit and a refused key in plain words", async () => {
  fetch.mockImplementation(async () => reply(429, {}));
  await expect(question("Hi")).rejects.toMatchObject({ statusCode: 429 });
  fetch.mockImplementation(async () => reply(403, { error: { message: "secret detail" } }));
  await expect(question("Hi")).rejects.toMatchObject({ statusCode: 502, message: expect.stringContaining("GEMINI_API_KEY") });
});

it("stops a model that keeps looking things up", async () => {
  orders();
  fetch.mockImplementation(async () => says(call("find_orders", {})));
  await expect(question("Loop")).rejects.toMatchObject({ statusCode: 502 });
  expect(fetch).toHaveBeenCalledTimes(6);
});

it("is off without a key", async () => {
  env.GEMINI_API_KEY = undefined;
  expect(status().ready).toBe(false);
  await expect(question("Hi")).rejects.toMatchObject({ statusCode: 503 });
  expect(fetch).not.toHaveBeenCalled();
});

it("accepts only a short conversation that ends with a question", () => {
  const m = (role) => ({ role, text: "x" });
  expect(askAssistant.safeParse({ messages: [m("user")] }).success).toBe(true);
  expect(askAssistant.safeParse({ messages: [m("user"), m("assistant")] }).success).toBe(false);
  expect(askAssistant.safeParse({ messages: [{ role: "system", text: "x" }] }).success).toBe(false);
  expect(askAssistant.safeParse({ messages: Array(21).fill(m("user")) }).success).toBe(false);
});
