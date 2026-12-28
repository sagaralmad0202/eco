// Hearts change at once and are taken back when the server refuses. The real
// slice and API client run; the test decides when and how the server answers.

import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { configureStore } from "@reduxjs/toolkit";
import { setTransport } from "../../services/http/dedupe";
import reducer, {
  fetchWishlist,
  removeWishlistItem,
  selectIsInWishlist,
  selectIsWishlistPending,
  selectWishlistCount,
  selectWishlistItems,
  toggleWishlistItem,
} from "../slices/wishlistSlice";

const row = (id) => ({ addedAt: "2026-12-25T00:00:00Z", product: { id, name: id, slug: id, variants: [], images: [] } });
const JACKET = "jacket";
const SHIRT = "shirt";

let store;
let waiting;
const flush = () => new Promise((resolve) => setTimeout(resolve));
const answer = async (index, status, data) => {
  const { config, resolve, reject } = waiting[index];
  const response = { status, data, headers: {}, config };
  if (status < 400) resolve(response);
  else reject(Object.assign(new Error("failed"), { isAxiosError: true, config, response, request: {} }));
  await flush();
};
const liked = (id) => selectIsInWishlist(id)(store.getState());
const names = () => selectWishlistItems(store.getState()).map((item) => item.productId);

beforeEach(async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  waiting = [];
  setTransport((config) => new Promise((resolve, reject) => waiting.push({ config, resolve, reject })));
  store = configureStore({ reducer: { wishlist: reducer } });
  store.dispatch(fetchWishlist());
  await flush();
  await answer(0, 200, { success: true, data: [row(JACKET), row(SHIRT)] });
  waiting = [];
});

afterEach(() => setTransport());

it("a heart is filled before the server answers", async () => {
  store.dispatch(toggleWishlistItem("bag"));
  expect(liked("bag")).toBe(true);
  expect(selectIsWishlistPending("bag")(store.getState())).toBe(true);
  await flush();
  await answer(0, 200, { success: true, saved: true, data: [row("bag"), row(JACKET), row(SHIRT)] });
  expect(liked("bag")).toBe(true);
  expect(selectIsWishlistPending("bag")(store.getState())).toBe(false);
  expect(names()).toEqual(["bag", JACKET, SHIRT]);
});

it("a product taken out disappears at once and comes back to its place when the server refuses", async () => {
  store.dispatch(toggleWishlistItem(JACKET));
  expect(names()).toEqual([SHIRT]);
  expect(selectWishlistCount(store.getState())).toBe(1);
  await flush();
  await answer(0, 409, { success: false, message: "Try again" });
  expect(names()).toEqual([JACKET, SHIRT]);
  expect(liked(JACKET)).toBe(true);
});

it("a refused change takes back only itself, not another one that worked meanwhile", async () => {
  store.dispatch(removeWishlistItem(JACKET));
  store.dispatch(toggleWishlistItem(SHIRT));
  expect(names()).toEqual([]);
  await flush();
  await answer(1, 200, { success: true, saved: false, data: [row(JACKET)] });
  expect(names()).toEqual([]); // the jacket is still on its way out
  await answer(0, 409, { success: false, message: "Try again" });
  expect(names()).toEqual([JACKET]);
});

it("a list that could not be loaded is an error, not an empty wishlist", async () => {
  store.dispatch(fetchWishlist());
  await flush();
  await answer(0, 400, { success: false, message: "No" });
  expect(store.getState().wishlist.status).toBe("failed");
  expect(names()).toEqual([JACKET, SHIRT]);
});

it("a visitor who is not signed in has an empty wishlist and no error", async () => {
  store.dispatch(fetchWishlist());
  await flush();
  await answer(0, 401, { success: false, message: "Sign in" });
  await answer(1, 401, { success: false, message: "Sign in" }); // the silent sign-in refresh
  expect(store.getState().wishlist).toMatchObject({ status: "succeeded", error: null, requiresAuth: true });
  expect(names()).toEqual([]);
});
