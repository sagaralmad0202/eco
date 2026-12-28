// Starting and ending a session, with the real store, API client and
// interceptors. Only the network is replaced.

import { afterEach, beforeEach, expect, it, vi } from "vitest";
import axios from "axios";
import MockAdapter from "axios-mock-adapter";
import { setTransport } from "../../services/http/dedupe";
import { getAccessToken, setAccessToken } from "../../services/api";
import { store } from "../store";
import { initializeAuth, loginSuccess, logoutUser } from "../slices/authSlice";

let network;
let complaints;

beforeEach(() => {
  const host = axios.create();
  network = new MockAdapter(host);
  setTransport(host.defaults.adapter);
  complaints = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  setAccessToken(null);
});

afterEach(() => setTransport());

it("a visitor without a session is simply not signed in: nothing goes wrong in the console", async () => {
  network.onAny().reply(401, { success: false, error: { code: "UNAUTHORIZED", message: "Sign in" } });

  await store.dispatch(initializeAuth());

  expect(store.getState().auth).toMatchObject({ isInitialized: true, isAuthenticated: false, user: null });
  expect(complaints).not.toHaveBeenCalled();
});

it("a server that is still waking up signs nobody out", async () => {
  vi.useFakeTimers();
  for (let i = 0; i < 5; i += 1) network.onGet(/auth\/me/).replyOnce(503);
  network.onGet(/auth\/me/).reply(200, { success: true, data: { user: { id: "u1" }, accessToken: "secret" } });

  const start = store.dispatch(initializeAuth());
  await vi.advanceTimersByTimeAsync(30_000);
  await start;
  vi.useRealTimers();

  expect(store.getState().auth).toMatchObject({ isInitialized: true, isAuthenticated: true, user: { id: "u1" } });
});

it.each([
  ["accepted", 200],
  ["refused", 500],
])("signing out throws the token away, whether the server %s it or not", async (_, status) => {
  network.onPost(/auth\/logout/).reply(status, { success: status === 200 });
  store.dispatch(loginSuccess({ user: { id: "u1" }, accessToken: "secret" }));
  expect(getAccessToken()).toBe("secret");

  await store.dispatch(logoutUser());

  expect(getAccessToken()).toBeNull();
  expect(store.getState().auth).toMatchObject({ isAuthenticated: false, user: null, accessToken: null });
  expect(complaints.mock.calls.flat().join(" ")).not.toContain("Listener error");
});
