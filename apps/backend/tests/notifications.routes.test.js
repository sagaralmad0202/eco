const express = require("express");
const request = require("supertest");

const mockStore = require("./helpers/notificationStore")();
jest.mock("../src/lib/prisma", () => mockStore.prisma);
jest.mock("../src/lib/live", () => ({
  publish: jest.fn(),
  disconnectUser: jest.fn(),
  issueTicket: jest.fn((id) => ({ ticket: `for ${id}`, url: null })),
}));
jest.mock("../src/lib/jobQueue", () => ({ enqueue: jest.fn().mockResolvedValue("job") }));

const { signAccessToken } = require("../src/utils/jwt");
const errorHandler = require("../src/middleware/errorHandler");
const service = require("../src/services/notifications/notification.service");
const routes = require("../src/routes/notification.routes");

const app = express();
app.use(express.json());
app.use("/api/notifications", routes);
app.use(errorHandler.errorHandler ?? errorHandler);

let asha;
let ravi;
const as = (user) => {
  const call = (method) => (path, body) =>
    request(app)[method](`/api/notifications${path}`).set("Authorization", `Bearer ${signAccessToken(user)}`).send(body);
  return { get: call("get"), post: call("post"), patch: call("patch"), delete: call("delete") };
};

beforeEach(async () => {
  mockStore.reset();
  asha = mockStore.addUser();
  ravi = mockStore.addUser();
  for (const user of [asha, asha, ravi]) {
    await service.create("order.packed", { userId: user.id }, { title: "Order packed", message: "Soon.", actionUrl: "/orders/1" });
  }
});
const firstOf = (user) => mockStore.db.notifications.find((n) => n.userId === user.id);

it("asks for a sign-in on every path", async () => {
  const { id } = firstOf(asha);
  for (const [method, path] of [
    ["get", ""], ["delete", ""], ["get", "/unread-count"], ["patch", "/read-all"], ["get", "/preferences"],
    ["patch", "/preferences"], ["post", "/live-ticket"], ["get", `/${id}`], ["patch", `/${id}/read`],
    ["patch", `/${id}/unread`], ["delete", `/${id}`],
  ]) {
    expect((await request(app)[method](`/api/notifications${path}`)).status).toBe(401);
  }
});

it("lists only your own, whatever user id is asked for", async () => {
  const { body } = await as(ravi).get(`?userId=${asha.id}`);
  expect(body.data.items).toHaveLength(1);
  expect(body.data).toMatchObject({ unread: 1, pagination: { total: 1 } });
  expect(body.data.items[0]).not.toHaveProperty("userId");
});

it("reads, marks and deletes one, and answers with the new count", async () => {
  const { id } = firstOf(asha);
  expect((await as(asha).get("/unread-count")).body.data).toEqual({ unread: 2 });
  expect((await as(asha).patch(`/${id}/read`)).body.data).toMatchObject({ unread: 1, notification: { id, isRead: true } });
  expect((await as(asha).patch(`/${id}/unread`)).body.data).toMatchObject({ unread: 2 });
  expect((await as(asha).get(`/${id}`)).body.data).toMatchObject({ id, title: "Order packed" });
  expect((await as(asha).delete(`/${id}`)).body.data).toEqual({ unread: 1 });
  expect((await as(asha).get(`/${id}`)).status).toBe(404);
});

it("does not touch another person's notifications", async () => {
  const { id } = firstOf(asha);
  expect((await as(ravi).get(`/${id}`)).status).toBe(404);
  expect((await as(ravi).patch(`/${id}/read`)).status).toBe(404);
  expect((await as(ravi).delete(`/${id}`)).status).toBe(404);
  await as(ravi).patch("/read-all", { userId: asha.id });
  await as(ravi).delete("", { userId: asha.id });
  expect((await as(asha).get("/unread-count")).body.data).toEqual({ unread: 2 });
});

it("marks all as read and clears", async () => {
  expect((await as(asha).patch("/read-all")).body.data).toEqual({ updated: 2, unread: 0 });
  expect((await as(asha).delete("")).body.data).toEqual({ deleted: 2, unread: 0 });
  expect((await as(asha).get("")).body.data.items).toEqual([]);
});

it("checks what is asked for", async () => {
  for (const query of ["?page=0", "?limit=51", "?status=new", "?type=LOUD", "?category=nothing", "?sort=title", "?app=mobile"]) {
    expect((await as(asha).get(query)).status).toBe(422);
  }
  expect((await as(asha).get("/not-an-id")).status).toBe(422);
  for (const body of [{}, { inApp: "yes" }, { categories: [] }, { categories: [{ id: "orders" }] }, { categories: [{ id: "x", email: true }] }]) {
    expect((await as(asha).patch("/preferences", body)).status).toBe(422);
  }
});

it("saves preferences and gives a ticket for the live connection to yourself", async () => {
  const { body } = await as(asha).patch("/preferences", { email: false, categories: [{ id: "payments", inApp: false }] });
  expect(body.data).toMatchObject({ inApp: true, email: false });
  expect(body.data.categories.find((c) => c.id === "payments")).toMatchObject({ inApp: false, email: true });
  expect((await as(ravi).get("/preferences")).body.data.email).toBe(true);
  expect((await as(asha).post("/live-ticket", { userId: ravi.id })).body.data.ticket).toBe(`for ${asha.id}`);
});
