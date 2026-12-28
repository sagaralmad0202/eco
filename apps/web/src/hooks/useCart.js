import { useCallback, useMemo } from "react";
import toast from "react-hot-toast";
import { useAppDispatch, useAppSelector } from "../redux/hooks";
import {
  fetchCart,
  addItemToCart,
  updateCartItem,
  removeCartItem,
  clearCartOnServer,
  setCartOpen,
  toggleCart as toggleCartAction,
  dismissCartError,
  setItemQuantityOptimistic,
  selectCartItems,
  selectCartCount,
  selectCartSubtotal,
  selectCartSubtotalString,
  selectCartDiscountString,
  selectCartOffer,
  selectCartDelivery,
  selectCartShippingFeeString,
  selectCartTaxString,
  selectCartTotalString,
  selectCartStatus,
  selectCartIsMutating,
  selectCartError,
  selectCartIssues,
  selectIsCartOpen,
} from "../redux/slices/cartSlice";

export const QUANTITY_DEBOUNCE_MS = 300;

// Quantity sync, per cart line, shared by every component (drawer, bag page,
// checkout) because it lives at module scope:
//   desired  — the latest quantity the shopper chose (what the UI shows)
//   timer    — debounce: only the final value after 300ms of quiet is sent
//   inFlight — at most ONE PATCH per line at a time. If the shopper keeps
//              clicking while it is out, the next PATCH carries the newest
//              value once it returns. Responses therefore can't arrive out
//              of order and leave a stale quantity on screen.
//   waiters  — callers awaiting the line to settle
const lineSync = new Map();

// Variants with an add-to-cart request in flight. POST /cart/items adds to
// the line (it is not idempotent), so a second click must not send again.
const addsInFlight = new Set();

function syncFor(itemId) {
  if (!lineSync.has(itemId)) {
    lineSync.set(itemId, { desired: null, timer: null, inFlight: false, waiters: [] });
  }
  return lineSync.get(itemId);
}

// Picks which variant a bare "add to bag" or detail page click means.
function resolveVariantId(product, selectedSize) {
  if (!product) return null;
  if (product.variantId) return product.variantId;

  const variants = Array.isArray(product.variants) ? product.variants : [];
  if (variants.length > 0) {
    if (selectedSize) {
      const wanted = String(selectedSize).trim().toLowerCase();
      const match = variants.find((variant) => {
        const parts = String(variant.title ?? "").split("/");
        const size = parts[parts.length - 1].trim().toLowerCase();
        return size === wanted;
      });
      if (match?.id) return match.id;
    }

    const sellable = variants.filter(
      (variant) => (variant.inStock ?? variant.stock > 0) && variant.isActive !== false,
    );
    const pool = sellable.length ? sellable : variants;

    const chosen = pool.reduce(
      (cheapest, variant) =>
        Number(variant.price) < Number(cheapest.price) ? variant : cheapest,
      pool[0],
    );
    if (chosen?.id) return chosen.id;
  }

  return null;
}

/**
 * Custom hook to interact directly with Redux cart state & actions.
 * Replaces the old CartContext layer with direct, optimized Redux integration.
 */
export function useCart() {
  const dispatch = useAppDispatch();
  const items = useAppSelector(selectCartItems);
  const cartCount = useAppSelector(selectCartCount);
  const subtotal = useAppSelector(selectCartSubtotal);
  const subtotalString = useAppSelector(selectCartSubtotalString);
  const shippingFeeString = useAppSelector(selectCartShippingFeeString);
  const taxString = useAppSelector(selectCartTaxString);
  const totalString = useAppSelector(selectCartTotalString);
  const discountString = useAppSelector(selectCartDiscountString);
  const offer = useAppSelector(selectCartOffer);
  const delivery = useAppSelector(selectCartDelivery);
  const isCartOpen = useAppSelector(selectIsCartOpen);
  const status = useAppSelector(selectCartStatus);
  const isMutating = useAppSelector(selectCartIsMutating);
  const error = useAppSelector(selectCartError);
  const issues = useAppSelector(selectCartIssues);

  const addToCart = useCallback(
    async (
      product,
      quantity = 1,
      _selectedColor,
      selectedSize,
      shouldOpenCart = false,
    ) => {
      const variantId = resolveVariantId(product, selectedSize);

      if (!variantId) {
        return { ok: false, error: "No available variant found for this product." };
      }

      // Double-click on any add button: the second click is a no-op, not a
      // second unit in the bag. Callers ignore { skipped: true }.
      if (addsInFlight.has(variantId)) {
        return { ok: false, skipped: true };
      }
      addsInFlight.add(variantId);
      let action;
      try {
        action = await dispatch(addItemToCart({ variantId, quantity }));
      } finally {
        addsInFlight.delete(variantId);
      }

      if (addItemToCart.rejected.match(action)) {
        return { ok: false, error: action.payload };
      }

      if (shouldOpenCart) {
        dispatch(setCartOpen(true));
      }

      const line = action.payload?.items?.find(
        (item) => item.variant?.id === variantId,
      );

      return {
        ok: true,
        cartId: line?.id ?? null,
        totalQuantity: line?.quantity ?? quantity,
        variantId,
      };
    },
    [dispatch],
  );

  /** Send the line's desired quantity, one request at a time. */
  const sendLine = useCallback(
    async (itemId) => {
      const sync = syncFor(itemId);
      if (sync.inFlight) return; // the running request sends the newest value when it returns
      sync.inFlight = true;
      const quantity = sync.desired;
      let result;
      try {
        result = await dispatch(updateCartItem({ itemId, quantity }));
      } finally {
        sync.inFlight = false;
      }

      // More clicks are still debouncing: their flush will send.
      if (sync.timer) return;
      // The shopper changed it while this was out: send the newest value.
      if (sync.desired !== quantity) {
        sendLine(itemId);
        return;
      }

      lineSync.delete(itemId);
      if (updateCartItem.rejected.match(result)) {
        // One toast per line, however many clicks led here. The reducer has
        // already rolled this line back to the server's quantity.
        toast.error(result.payload || "Could not update quantity.", { id: `cart-qty-${itemId}` });
      }
      sync.waiters.forEach((resolve) => resolve(result));
    },
    [dispatch],
  );

  /** Sends every quantity still waiting, and resolves once the server has answered them all. */
  const flushPendingUpdates = useCallback(() => {
    const answers = [];
    for (const [itemId, sync] of lineSync.entries()) {
      answers.push(new Promise((resolve) => sync.waiters.push(resolve)));
      if (sync.timer) {
        clearTimeout(sync.timer);
        sync.timer = null;
        sendLine(itemId);
      }
    }
    return Promise.all(answers);
  }, [sendLine]);

  const removeFromCart = useCallback(
    (itemId) => {
      const sync = lineSync.get(itemId);
      if (sync) {
        // A pending quantity change for a line being removed is moot.
        clearTimeout(sync.timer);
        sync.waiters.forEach((resolve) => resolve({ cancelled: true }));
        lineSync.delete(itemId);
      }
      return dispatch(removeCartItem(itemId));
    },
    [dispatch],
  );

  /**
   * Set a line's quantity. Shows it at once (optimistic), sends only the
   * final value after 300ms of quiet, rolls back with a toast on failure.
   * Resolves with the settled thunk result.
   */
  const updateQuantity = useCallback(
    (itemId, newQuantity) => {
      if (!Number.isFinite(newQuantity) || newQuantity < 1) return Promise.resolve(undefined);

      dispatch(setItemQuantityOptimistic({ itemId, quantity: newQuantity }));
      const sync = syncFor(itemId);
      sync.desired = newQuantity;
      clearTimeout(sync.timer);
      sync.timer = setTimeout(() => {
        sync.timer = null;
        sendLine(itemId);
      }, QUANTITY_DEBOUNCE_MS);

      return new Promise((resolve) => sync.waiters.push(resolve));
    },
    [dispatch, sendLine],
  );

  /**
   * +1 / -1 buttons. The delta is applied to the latest INTENDED quantity,
   * not to `item.quantity` from the click's render: three clicks inside one
   * frame give +3, not +1.
   */
  const changeQuantity = useCallback(
    (itemId, delta) => {
      const current =
        lineSync.get(itemId)?.desired ??
        dispatch((_, getState) => getState().cart.items.find((item) => item.id === itemId)?.quantity);
      if (current === undefined || current === null) return Promise.resolve(undefined);
      return updateQuantity(itemId, Math.max(1, current + delta));
    },
    [dispatch, updateQuantity],
  );

  const getItemQuantity = useCallback(
    (productId) =>
      items
        .filter((item) => item.productId === productId)
        .reduce((total, item) => total + item.quantity, 0),
    [items],
  );

  const getVariantQuantity = useCallback(
    (variantId) =>
      items.find((item) => item.variantId === variantId)?.quantity ?? 0,
    [items],
  );

  const clearCart = useCallback(
    () => dispatch(clearCartOnServer()),
    [dispatch],
  );

  const openCart = useCallback(() => dispatch(setCartOpen(true)), [dispatch]);
  const closeCart = useCallback(() => dispatch(setCartOpen(false)), [dispatch]);
  const clearError = useCallback(
    () => dispatch(dismissCartError()),
    [dispatch],
  );
  const toggleCart = useCallback(
    () => dispatch(toggleCartAction()),
    [dispatch],
  );

  return useMemo(
    () => ({
      items,
      addToCart,
      removeFromCart,
      updateQuantity,
      changeQuantity,
      getItemQuantity,
      getVariantQuantity,
      clearCart,
      cartCount,
      subtotal,
      subtotalString,
      shippingFeeString,
      taxString,
      totalString,
      discountString,
      offer,
      delivery,
      isCartOpen,
      openCart,
      closeCart,
      toggleCart,
      isLoading: status === "loading",
      // Nothing known about the bag yet: neither its lines nor that it is empty.
      isComing: items.length === 0 && (status === "idle" || status === "loading"),
      hasFailed: items.length === 0 && status === "failed",
      isMutating,
      error,
      clearError,
      issues,
      flushPendingUpdates,
      refreshCart: () => dispatch(fetchCart()),
    }),
    [
      items,
      addToCart,
      removeFromCart,
      updateQuantity,
      changeQuantity,
      getItemQuantity,
      getVariantQuantity,
      clearCart,
      cartCount,
      subtotal,
      subtotalString,
      shippingFeeString,
      taxString,
      totalString,
      discountString,
      offer,
      delivery,
      isCartOpen,
      status,
      isMutating,
      error,
      clearError,
      issues,
      flushPendingUpdates,
      openCart,
      closeCart,
      toggleCart,
      dispatch,
    ],
  );
}

export default useCart;
