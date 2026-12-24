// The shopper's notifications: real store, real components, real API client;
// mocked network and live connection.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { configureStore } from "@reduxjs/toolkit";
import axios from "axios";
import MockAdapter from "axios-mock-adapter";
import toast, { Toaster } from "react-hot-toast";
import { Provider } from "react-redux";
import { MemoryRouter, useLocation } from "react-router-dom";
import NotificationBell from "../../components/notifications/NotificationBell";
import NotificationCenter from "../../components/notifications/NotificationCenter";
import NotificationPreferences from "../../components/notifications/NotificationPreferences";
import notificationsReducer from "../../redux/slices/notificationsSlice";
import { setTransport } from "../../services/http/dedupe";
import { connectLive } from "../../services/live";
import { useLiveNotifications } from "../useLiveNotifications";

vi.mock("../../services/live", () => ({ connectLive: vi.fn() }));

let mock;
let items;
let down;
let store;
let stopped;
const make = (id, changes) => ({
  id,
  type: "INFO",
  category: "orders",
  app: "shop",
  title: `Order ${id} shipped`,
  message: "It is on its way.",
  actionUrl: `/orders/${id}`,
  entity: { type: "order", id },
  actor: null,
  isRead: false,
  createdAt: new Date().toISOString(),
  ...changes,
});
const unread = () => items.filter((n) => !n.isRead).length;
const ok = (data) => [200, { success: true, data }];

beforeEach(() => {
  Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => true });
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  window.matchMedia ??= () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  items = [make("1"), make("2", { isRead: true }), make("3")];
  down = false;
  stopped = vi.fn();
  connectLive.mockReset().mockReturnValue(stopped);
  store = configureStore({ reducer: { notifications: notificationsReducer } });
  const host = axios.create();
  mock = new MockAdapter(host);
  setTransport(host.defaults.adapter);
  mock.onGet("/notifications/unread-count").reply(() => ok({ unread: unread() }));
  mock.onGet("/notifications").reply(({ params }) => {
    const found = items.filter((n) => !params?.status || n.isRead === (params.status === "read"));
    return ok({
      items: found,
      unread: unread(),
      pagination: { page: 1, limit: 20, total: found.length, totalPages: 1, hasNext: false, hasPrev: false },
    });
  });
  mock.onPatch("/notifications/read-all").reply(() => {
    items = items.map((n) => ({ ...n, isRead: true }));
    return ok({ unread: 0 });
  });
  mock.onPatch(/\/notifications\/\d\/(un)?read/).reply(({ url }) => {
    if (down) return [409, { error: { message: "No" } }];
    const [, id, un] = /(\d)\/(un)?read/.exec(url);
    items = items.map((n) => (n.id === id ? { ...n, isRead: !un } : n));
    return ok({ unread: unread() });
  });
  mock.onDelete("/notifications").reply(() => {
    items = [];
    return ok({ unread: 0 });
  });
  mock.onDelete(/\/notifications\/\d/).reply(({ url }) => {
    items = items.filter((n) => !url.endsWith(n.id));
    return ok({ unread: unread() });
  });
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  act(() => toast.remove());
  cleanup();
  setTransport();
});

const Where = () => <p data-testid="where">{useLocation().pathname}</p>;
function Live({ signedIn }) {
  useLiveNotifications(signedIn);
  return null;
}
const page = (element, at) => (
  <Provider store={store}>
    <MemoryRouter initialEntries={[at]}>
      <Toaster />
      <Where />
      {element}
    </MemoryRouter>
  </Provider>
);
const show = (element, at = "/") => render(page(element, at));
const bell = (name) => screen.findByRole("button", { name });
const server = () => connectLive.mock.calls[0][0];
const choose = async (title, action) => {
  fireEvent.click(await screen.findByRole("button", { name: `Options: ${title}` }));
  fireEvent.click(await screen.findByRole("menuitem", { name: action }));
};

it("shows a new one at once: on the bell and as one message", async () => {
  show(
    <>
      <Live signedIn />
      <NotificationBell />
    </>,
  );
  await bell("Notifications: 2 unread");
  const fresh = make("4", { title: "Your order was delivered" });
  items = [fresh, ...items];
  act(() => server().onMessage({ type: "notification", unread: 3, notification: fresh }));
  await screen.findByText("Your order was delivered");
  expect(screen.getByText("See details").getAttribute("href")).toBe("/orders/4");
  fireEvent.click(await bell("Notifications: 3 unread"));
  const panel = await screen.findByRole("dialog", { name: "Notifications" });
  await within(panel).findByText("Your order was delivered");
  // The open bell shows the next one: no message on top of it.
  const next = make("5", { title: "Money returned" });
  items = [next, ...items];
  act(() => server().onMessage({ type: "notification", unread: 4, notification: next }));
  await within(panel).findByText("Money returned");
  expect(screen.getAllByText("Money returned")).toHaveLength(1);
  expect(store.getState().notifications.news.id).toBe("5");
});

it("leaves the shop's own work to the admin", async () => {
  show(<Live signedIn />);
  const work = make("4", { app: "admin", title: "New order: ₹5,998" });
  act(() => server().onMessage({ type: "notification", unread: 9, unreadIn: { shop: 2, admin: 7 }, notification: work }));
  expect(store.getState().notifications.unread).toBe(2);
  expect(store.getState().notifications.news).toBeNull();
  expect(screen.queryByText("New order: ₹5,998")).toBeNull();
  expect(mock.history.get.every(({ params }) => params.app === "shop")).toBe(true);
});

it("puts today's apart from earlier ones", async () => {
  items = [make("1"), make("2", { createdAt: "2026-01-05T08:00:00Z" })];
  show(<NotificationCenter />);
  const today = await screen.findByRole("region", { name: "Today" });
  expect(within(today).queryByText("Order 2 shipped")).toBeNull();
  within(screen.getByRole("region", { name: "Earlier" })).getByText("Order 2 shipped");
});

it("does not interrupt somebody who is paying", async () => {
  show(<Live signedIn />, "/checkout");
  act(() => server().onMessage({ type: "notification", unread: 3, notification: make("4") }));
  expect(store.getState().notifications.unread).toBe(3);
  expect(screen.queryByText("Order 4 shipped")).toBeNull();
});

it("catches up when the connection is back", async () => {
  show(<Live signedIn />);
  await waitFor(() => expect(store.getState().notifications.unread).toBe(2));
  act(() => server().onChange(false));
  items = [make("5"), ...items];
  act(() => server().onChange(true));
  await waitFor(() => expect(store.getState().notifications.unread).toBe(3));
});

it("stops and forgets everything at sign-out, and never starts for a guest", async () => {
  const view = show(<Live signedIn={false} />);
  expect(connectLive).not.toHaveBeenCalled();
  view.rerender(page(<Live signedIn />, "/"));
  await waitFor(() => expect(store.getState().notifications.unread).toBe(2));
  view.rerender(page(<Live signedIn={false} />, "/"));
  expect(stopped).toHaveBeenCalledTimes(1);
  expect(store.getState().notifications.unread).toBe(0);
});

it("opens the order from the bell and marks it as read", async () => {
  show(
    <>
      <Live signedIn />
      <NotificationBell />
    </>,
  );
  fireEvent.click(await bell("Notifications: 2 unread"));
  fireEvent.click(await screen.findByText("Order 1 shipped"));
  expect(screen.getByTestId("where").textContent).toBe("/orders/1");
  await waitFor(() => expect(unread()).toBe(1));
  await bell("Notifications: 1 unread");
});

it("marks as unread, marks all as read and deletes one", async () => {
  show(<NotificationCenter />);
  await choose("Order 2 shipped", "Mark as unread");
  await waitFor(() => expect(unread()).toBe(3));
  fireEvent.click(screen.getByRole("button", { name: "Mark all as read" }));
  await waitFor(() => expect(unread()).toBe(0));
  await choose("Order 1 shipped", "Delete");
  await waitFor(() => expect(items).toHaveLength(2));
  expect(screen.queryByText("Order 1 shipped")).toBeNull();
});

it("takes a change back when the server refuses it", async () => {
  down = true;
  show(<NotificationCenter />);
  await choose("Order 1 shipped", "Mark as read");
  await screen.findByText("Couldn’t change the notification. Try again.");
  expect(screen.getByRole("link", { name: "Unread: Order 1 shipped" })).toBeTruthy();
  expect(store.getState().notifications.unread).toBe(2);
});

it("clears only after asking", async () => {
  show(<NotificationCenter />);
  await screen.findByText("Order 1 shipped");
  fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
  const dialog = await screen.findByRole("dialog");
  expect(dialog.textContent).toContain("including 2 you haven’t read");
  expect(items).toHaveLength(3);
  fireEvent.click(within(dialog).getByRole("button", { name: "Clear all" }));
  await screen.findByText("No notifications yet");
});

it("saves a preference, and puts it back when that fails", async () => {
  const saved = {
    inApp: true,
    email: true,
    emailVerified: true,
    categories: [
      { id: "orders", label: "Orders", hint: "", locked: false, inApp: true, email: true },
      { id: "account", label: "Account", hint: "", locked: true, inApp: true, email: true },
    ],
  };
  mock.onGet("/notifications/preferences").reply(() => ok(saved));
  mock.onPatch("/notifications/preferences").reply(409, { error: { message: "No" } });
  show(<NotificationPreferences />);
  const box = await screen.findByLabelText("Orders: by email");
  expect(screen.getByLabelText("Account: by email").disabled).toBe(true);
  fireEvent.click(box);
  await screen.findByText("Couldn’t save your settings. Try again.");
  expect(screen.getByLabelText("Orders: by email").checked).toBe(true);
  expect(JSON.parse(mock.history.patch[0].data)).toEqual({ categories: [{ id: "orders", email: false }] });
});
