const http = require("http");
const { once } = require("events");
const WebSocket = require("ws");

const mockStore = require("./helpers/notificationStore")();
jest.mock("../src/lib/prisma", () => mockStore.prisma);
jest.mock("../src/lib/jobQueue", () => ({ enqueue: jest.fn().mockResolvedValue("job") }));

const env = require("../src/config/env");
const live = require("../src/lib/live");
const { signAccessToken, verifyAccessToken } = require("../src/utils/jwt");
const service = require("../src/services/notifications/notification.service");

const SHOP = env.CLIENT_ORIGIN.split(",")[0];
let server;
let address;
let asha;
let ravi;
const open = [];

beforeEach(async () => {
  mockStore.reset();
  asha = mockStore.addUser();
  ravi = mockStore.addUser();
  server = http.createServer((req, res) => res.end("ok"));
  live.start(server);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  address = `127.0.0.1:${server.address().port}`;
});
afterEach(async () => {
  open.splice(0).forEach((socket) => socket.terminate());
  live.stop();
  await new Promise((resolve) => server.close(resolve));
});

/** A browser tab: collects its messages and why it was closed. */
function tab({ origin = SHOP, path = live.PATH } = {}) {
  const socket = new WebSocket(`ws://${address}${path}`, { origin });
  open.push(socket);
  const messages = [];
  const waiting = [];
  socket.on("message", (data) => {
    const message = JSON.parse(data);
    if (message.type === "ping") return;
    if (waiting.length) waiting.shift()(message);
    else messages.push(message);
  });
  socket.on("error", () => {});
  return {
    socket,
    messages,
    next: () => (messages.length ? Promise.resolve(messages.shift()) : new Promise((resolve) => waiting.push(resolve))),
    closed: once(socket, "close").then(([code]) => code),
    refused: new Promise((resolve) =>
      socket.on("unexpected-response", (req, res) => {
        open.splice(open.indexOf(socket), 1);
        req.destroy();
        resolve(res.statusCode);
      }),
    ),
  };
}
async function signedIn(user) {
  const t = tab();
  await once(t.socket, "open");
  t.socket.send(JSON.stringify({ type: "auth", ticket: live.issueTicket(user.id).ticket }));
  expect(await t.next()).toEqual({ type: "ready" });
  return t;
}
const tell = (user, title = "Order packed") =>
  service.create("order.packed", { userId: user.id }, { title, message: "Soon." });

it("shows a new notification at once in every tab of that person, and in nobody else's", async () => {
  const [one, two, other] = [await signedIn(asha), await signedIn(asha), await signedIn(ravi)];
  await tell(asha);
  for (const t of [one, two]) {
    expect(await t.next()).toMatchObject({ type: "notification", unread: 1, notification: { title: "Order packed" } });
  }
  await tell(ravi, "For Ravi");
  // The first thing the other person hears is their own.
  expect(await other.next()).toMatchObject({ notification: { title: "For Ravi" }, unread: 1 });
});

it("keeps the count the same in all tabs", async () => {
  await tell(asha);
  const t = await signedIn(asha);
  await service.markAllRead(asha.id);
  expect(await t.next()).toEqual({ type: "changed", unread: 0, unreadIn: { shop: 0, admin: 0 } });
});

it("lets a tab connect again after a lost connection, with a new ticket", async () => {
  const first = await signedIn(asha);
  first.socket.terminate();
  await first.closed;
  await tell(asha, "Missed"); // nobody is listening: it waits in the database
  const second = await signedIn(asha);
  expect((await service.list(asha.id, { page: 1, limit: 20, status: "unread" })).items).toHaveLength(1);
  await tell(asha, "Seen");
  expect(await second.next()).toMatchObject({ notification: { title: "Seen" }, unread: 2 });
});

it("refuses a wrong, used or borrowed ticket", async () => {
  const { ticket } = live.issueTicket(asha.id);
  const attempt = async (message) => {
    const t = tab();
    await once(t.socket, "open");
    t.socket.send(message);
    return t.closed;
  };
  expect(await attempt("hello")).toBe(4401);
  expect(await attempt(JSON.stringify({ type: "auth", ticket: "nonsense" }))).toBe(4401);
  // An access token is not a ticket, and a ticket is not an access token.
  expect(await attempt(JSON.stringify({ type: "auth", ticket: signAccessToken(asha) }))).toBe(4401);
  expect(() => verifyAccessToken(ticket)).toThrow();

  const t = tab();
  await once(t.socket, "open");
  t.socket.send(JSON.stringify({ type: "auth", ticket }));
  expect(await t.next()).toEqual({ type: "ready" });
  expect(await attempt(JSON.stringify({ type: "auth", ticket }))).toBe(4401);
});

it("ignores a request to listen to somebody else", async () => {
  const t = await signedIn(ravi);
  t.socket.send(JSON.stringify({ type: "subscribe", userId: asha.id }));
  t.socket.send(JSON.stringify({ type: "auth", ticket: live.issueTicket(asha.id).ticket }));
  await tell(asha);
  await tell(ravi, "For Ravi");
  expect(await t.next()).toMatchObject({ notification: { title: "For Ravi" } });
});

it("refuses other websites, other paths and switched-off accounts", async () => {
  expect(await tab({ origin: "https://evil.example" }).refused).toBe(403);
  expect(await tab({ path: "/api/else" }).refused).toBe(404);
  asha.isActive = false;
  const t = tab();
  await once(t.socket, "open");
  t.socket.send(JSON.stringify({ type: "auth", ticket: live.issueTicket(asha.id).ticket }));
  expect(await t.closed).toBe(4401);
});

it("ends every connection of a person who is signed out everywhere", async () => {
  const [one, two, other] = [await signedIn(asha), await signedIn(asha), await signedIn(ravi)];
  live.disconnectUser(asha.id);
  expect(await Promise.all([one.closed, two.closed])).toEqual([4403, 4403]);
  expect(other.socket.readyState).toBe(WebSocket.OPEN);
});
