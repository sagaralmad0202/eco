import {
  createSlice,
  createSelector,
  createAsyncThunk,
} from "@reduxjs/toolkit";
import cartApi from "../../services/cartApi";

// The cart now lives on the server. This slice is a cache of the last response,
// not a source of truth — every mutation returns the whole cart and we replace
// what we hold with it.
//
// Nothing is persisted to localStorage any more. Guests are identified by the
// httpOnly `cart_session` cookie the backend mints, so the basket already
// survives a refresh without our help. Keeping a second copy in localStorage
// would let the two disagree, and the stale one would win on first paint.

// The API returns money as two-decimal STRINGS and describes a line as
// { variant, product }, while every component here was written against a flat
// item with a NUMBER price. Rather than rewrite six components, the shape is
// translated once, on the way in.
//
// Number() is applied only at this boundary, for display arithmetic. Anything
// that must be exact — what the customer is actually charged — uses the
// server's string, which is why priceString and subtotal are both kept.
function toUiItem(item) {
  // Variant titles read "Indigo / M". The cart drawer shows colour and size in
  // separate columns, so split rather than print the raw title.
  const [colour, size] = String(item.variant.title ?? "")
    .split("/")
    .map((part) => part.trim());

  return {
    // The CART ITEM id. Every mutation is keyed by this, not by the variant or
    // a composed string, because that is what the API takes.
    id: item.id,
    variantId: item.variant.id,
    productId: item.product.id,

    name: item.product.name,
    slug: item.product.slug,
    brand: item.product.brand,
    image: item.product.image,

    color: colour || "Default",
    size: size || "One Size",
    sku: item.variant.sku,

    quantity: item.quantity,
    price: Number(item.variant.price),
    priceString: item.variant.price,
    // The MRP, so bag lines show the same price block as the product page.
    compareAtPrice: item.variant.compareAtPrice ?? null,
    lineTotal: item.lineTotal,

    // Surfaced so the drawer can grey a line out and explain, rather than
    // letting the customer reach checkout and be told there.
    stock: item.variant.stock,
    unavailable: item.unavailable,
    exceedsStock: item.exceedsStock,
  };
}

function recalculateTotals(state) {
  // An estimate while a change is in flight, using the rates from the server's
  // last quote (one shipping charge per order, tax as a share of the goods).
  // The next quote brings back exact totals and the automatic offer. Never use
  // fixed rates here, or the bag shows a total that checkout does not charge.
  const lastGoods = (Number(state.subtotal) || 0) - (Number(state.discount) || 0);
  const lastTaxRate = lastGoods > 0 ? (Number(state.tax) || 0) / lastGoods : 0;
  const lastShipping = Number(state.shippingFee) || 0;
  state.discount = "0.00";
  state.offer = null;
  if (!state.items || state.items.length === 0) {
    state.totalQuantity = 0;
    state.subtotal = "0.00";
    state.shippingFee = "0.00";
    state.tax = "0.00";
    state.total = "0.00";
    return;
  }
  const subtotalNum = state.items.reduce(
    (sum, item) => sum + (Number(item.price) || 0) * (item.quantity || 1),
    0,
  );
  const totalQty = state.items.reduce(
    (sum, item) => sum + (item.quantity || 1),
    0,
  );
  const shippingNum = subtotalNum > 0 ? lastShipping : 0;
  const taxNum = Number((subtotalNum * lastTaxRate).toFixed(2));
  state.totalQuantity = totalQty;
  state.subtotal = subtotalNum.toFixed(2);
  state.shippingFee = shippingNum.toFixed(2);
  state.tax = taxNum.toFixed(2);
  state.total = (subtotalNum + shippingNum + taxNum).toFixed(2);
}

function snapshotPreviousCart(state) {
  if (!state.previousCart) {
    state.previousCart = {
      items: state.items.map((it) => ({ ...it })),
      totalQuantity: state.totalQuantity,
      subtotal: state.subtotal,
      shippingFee: state.shippingFee,
      tax: state.tax,
      total: state.total,
      discount: state.discount,
      offer: state.offer,
    };
  }
}

function rollbackPreviousCart(state) {
  if (state.previousCart) {
    state.items = state.previousCart.items;
    state.totalQuantity = state.previousCart.totalQuantity;
    state.subtotal = state.previousCart.subtotal;
    state.shippingFee = state.previousCart.shippingFee;
    state.tax = state.previousCart.tax;
    state.total = state.previousCart.total;
    state.discount = state.previousCart.discount;
    state.offer = state.previousCart.offer;
    state.previousCart = null;
  }
}

// Put one line back to what the server last confirmed. Used when a quantity
// change fails: only THAT line rolls back. (A whole-cart snapshot would also
// undo another line's change that succeeded in the meantime.)
function revertItemToServer(state, itemId) {
  if (state.optimisticQuantities) delete state.optimisticQuantities[itemId];
  const confirmed = state.serverQuantities?.[itemId];
  const item = state.items.find((i) => i.id === itemId);
  if (item && confirmed !== undefined) {
    item.quantity = confirmed;
    item.lineTotal = (Number(item.price) * confirmed).toFixed(2);
    item.exceedsStock = item.stock ? confirmed > item.stock : false;
  }
  recalculateTotals(state);
}

function applyCart(state, cart) {
  state.id = cart?.id ?? null;
  const rawItems = (cart?.items ?? []).map(toUiItem);
  // What the server says, before local optimistic values are laid on top.
  state.serverQuantities = Object.fromEntries(rawItems.map((item) => [item.id, item.quantity]));
  const pendingIds = state.pendingRemoveIds || [];
  const optQuantities = state.optimisticQuantities || {};

  state.items = rawItems
    .filter((item) => !pendingIds.includes(item.id))
    .map((item) => {
      if (optQuantities[item.id] !== undefined) {
        const qty = optQuantities[item.id];
        return {
          ...item,
          quantity: qty,
          lineTotal: (Number(item.price) * qty).toFixed(2),
          exceedsStock: item.stock ? qty > item.stock : item.exceedsStock,
        };
      }
      return item;
    });

  state.delivery = cart?.delivery ?? null;
  state.includedTax = cart?.includedTax ?? "0.00";
  state.taxes = cart?.taxes ?? [];
  const hasOptimisticUpdates = Object.keys(optQuantities).length > 0;
  if (state.items.length === 0) {
    state.totalQuantity = 0;
    state.subtotal = "0.00";
    state.shippingFee = "0.00";
    state.tax = "0.00";
    state.total = "0.00";
    state.discount = "0.00";
    state.offer = null;
  } else if (pendingIds.length > 0 || hasOptimisticUpdates) {
    recalculateTotals(state);
  } else {
    state.totalQuantity = cart?.totalQuantity ?? 0;
    state.subtotal = cart?.subtotal ?? "0.00";
    state.shippingFee = cart?.shippingFee ?? "0.00";
    state.tax = cart?.tax ?? "0.00";
    state.total = cart?.total ?? "0.00";
    // Present only when the store's automatic offer applies to this cart.
    state.discount = cart?.discount ?? "0.00";
    state.offer = cart?.offer ?? null;
  }
  state.error = null;
}

export const fetchCart = createAsyncThunk(
  "cart/fetch",
  async (_, { rejectWithValue }) => {
    try {
      const response = await cartApi.getCart();
      return response.data;
    } catch (err) {
      return rejectWithValue(err.message);
    }
  },
);

export const addItemToCart = createAsyncThunk(
  "cart/addItem",
  async ({ variantId, quantity = 1 }, { rejectWithValue }) => {
    if (!variantId) {
      // A product with no variant has no price and no stock, so there is
      // nothing to add. Failing here with a readable reason beats sending
      // `undefined` and reading a 400 back.
      return rejectWithValue("This product has no size available to add.");
    }

    try {
      const response = await cartApi.addItem({ variantId, quantity });
      return response.data;
    } catch (err) {
      return rejectWithValue(err.message);
    }
  },
);

export const updateCartItem = createAsyncThunk(
  "cart/updateItem",
  async ({ itemId, quantity }, { rejectWithValue }) => {
    try {
      const response = await cartApi.updateItem(itemId, quantity);
      return response.data;
    } catch (err) {
      return rejectWithValue(err.message);
    }
  },
);

export const removeCartItem = createAsyncThunk(
  "cart/removeItem",
  async (itemId, { rejectWithValue }) => {
    try {
      const response = await cartApi.removeItem(itemId);
      return response.data;
    } catch (err) {
      return rejectWithValue(err.message);
    }
  },
  {
    condition: (itemId, { getState }) => {
      const { cart } = getState();
      if (cart.pendingRemoveIds?.includes(itemId)) {
        return false;
      }
      return true;
    },
  },
);

export const clearCartOnServer = createAsyncThunk(
  "cart/clear",
  async (_, { rejectWithValue }) => {
    try {
      const response = await cartApi.clearCart();
      return response.data;
    } catch (err) {
      return rejectWithValue(err.message);
    }
  },
);

const initialState = {
  id: null,
  items: [],
  totalQuantity: 0,
  // String, matching the server. Converted to a number only in the selector
  // that feeds display.
  subtotal: "0.00",
  shippingFee: "0.00",
  // GST is inside the prices: `includedTax`, and `taxes` says what it is on. Only
  // a server from before January 2027 adds `tax` to them.
  tax: "0.00",
  includedTax: "0.00",
  taxes: [],
  total: "0.00",
  // The automatic offer ("₹250 off applied for you") checkout will apply when
  // no code is typed, and how much it takes off.
  discount: "0.00",
  offer: null,
  // { from, to }: when an order placed today is expected.
  delivery: null,
  isOpen: false,
  // Distinguishes "still loading" from "loaded and empty". Without it the
  // drawer flashes "Your cart is empty" on every page load before the first
  // response lands.
  status: "idle",
  // Set only while a mutation is in flight, so the badge and the drawer do not
  // blank out during an add.
  isMutating: false,
  pendingRemoveIds: [],
  optimisticQuantities: {},
  inFlightUpdateCount: {},
  previousCart: null,
  error: null,
};

export const cartSlice = createSlice({
  name: "cart",
  initialState,
  reducers: {
    setCartOpen: (state, action) => {
      state.isOpen = Boolean(action.payload);
    },
    toggleCart: (state) => {
      state.isOpen = !state.isOpen;
    },
    dismissCartError: (state) => {
      state.error = null;
    },
    setItemQuantityOptimistic: (state, action) => {
      const { itemId, quantity } = action.payload;
      if (!state.optimisticQuantities) state.optimisticQuantities = {};
      state.optimisticQuantities[itemId] = quantity;
      const item = state.items.find((i) => i.id === itemId);
      if (item) {
        item.quantity = quantity;
        item.lineTotal = (Number(item.price) * quantity).toFixed(2);
        item.exceedsStock = item.stock ? quantity > item.stock : false;
      }
      recalculateTotals(state);
    },
    rollbackOptimisticQuantity: (state, action) => {
      const { itemId } = action.payload || {};
      if (itemId) revertItemToServer(state, itemId);
    },
    // Called on logout. The server cart is untouched — it belongs to the
    // account and should still be there at the next sign-in — this only drops
    // the local copy so the next visitor does not see the last one's basket.
    resetCartState: () => ({ ...initialState }),
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchCart.pending, (state) => {
        state.status = "loading";
      })
      .addCase(fetchCart.fulfilled, (state, action) => {
        state.status = "succeeded";
        applyCart(state, action.payload);
      })
      .addCase(fetchCart.rejected, (state, action) => {
        state.status = "failed";
        state.error = action.payload ?? "Could not load your cart.";
      });

    // Mutations other than remove and updateCartItem
    [addItemToCart, clearCartOnServer].forEach((thunk) => {
      builder
        .addCase(thunk.pending, (state) => {
          state.isMutating = true;
          state.error = null;
        })
        .addCase(thunk.fulfilled, (state, action) => {
          state.isMutating = false;
          state.status = "succeeded";
          applyCart(state, action.payload);
        })
        .addCase(thunk.rejected, (state, action) => {
          state.isMutating = false;
          state.error = action.payload ?? "Could not update your cart.";
        });
    });

    // Optimistic item update
    builder
      .addCase(updateCartItem.pending, (state, action) => {
        state.isMutating = true;
        state.error = null;
        const { itemId, quantity } = action.meta.arg;
        if (!state.optimisticQuantities) state.optimisticQuantities = {};
        if (!state.inFlightUpdateCount) state.inFlightUpdateCount = {};

        state.optimisticQuantities[itemId] = quantity;
        state.inFlightUpdateCount[itemId] =
          (state.inFlightUpdateCount[itemId] || 0) + 1;

        const item = state.items.find((i) => i.id === itemId);
        if (item) {
          item.quantity = quantity;
          item.lineTotal = (Number(item.price) * quantity).toFixed(2);
          item.exceedsStock = item.stock ? quantity > item.stock : false;
        }
        recalculateTotals(state);
      })
      .addCase(updateCartItem.fulfilled, (state, action) => {
        const { itemId, quantity } = action.meta.arg;
        if (state.inFlightUpdateCount && state.inFlightUpdateCount[itemId]) {
          state.inFlightUpdateCount[itemId] -= 1;
          if (state.inFlightUpdateCount[itemId] <= 0) {
            delete state.inFlightUpdateCount[itemId];
          }
        }
        // Drop the optimistic value only if it is the one the server just
        // confirmed. If the shopper clicked again meanwhile, the newer value
        // stays on screen (its own request follows) instead of flickering
        // back to this older one.
        if (state.optimisticQuantities?.[itemId] === quantity) {
          delete state.optimisticQuantities[itemId];
        }

        const hasInFlight =
          (state.pendingRemoveIds?.length > 0) ||
          (state.inFlightUpdateCount &&
            Object.keys(state.inFlightUpdateCount).length > 0);

        state.isMutating = hasInFlight;
        state.status = "succeeded";

        if (!hasInFlight) {
          state.previousCart = null;
        }

        applyCart(state, action.payload);
      })
      .addCase(updateCartItem.rejected, (state, action) => {
        const { itemId, quantity } = action.meta.arg;
        if (state.inFlightUpdateCount && state.inFlightUpdateCount[itemId]) {
          state.inFlightUpdateCount[itemId] -= 1;
          if (state.inFlightUpdateCount[itemId] <= 0) {
            delete state.inFlightUpdateCount[itemId];
          }
        }

        const hasInFlight =
          (state.pendingRemoveIds?.length > 0) ||
          (state.inFlightUpdateCount &&
            Object.keys(state.inFlightUpdateCount).length > 0);

        state.isMutating = hasInFlight;

        // Roll back this line only, and only if no newer value was chosen
        // while the request was out (that one is still on its way).
        if (state.optimisticQuantities?.[itemId] === quantity) {
          revertItemToServer(state, itemId);
        }

        state.error = action.payload ?? "Could not update quantity.";
      });

    // Optimistic removal with rollback on failure
    builder
      .addCase(removeCartItem.pending, (state, action) => {
        state.isMutating = true;
        state.error = null;
        const itemId = action.meta.arg;
        if (!state.pendingRemoveIds.includes(itemId)) {
          state.pendingRemoveIds.push(itemId);
        }

        // Cancel any optimistic quantity tracking for this removed item
        if (state.optimisticQuantities) {
          delete state.optimisticQuantities[itemId];
        }

        snapshotPreviousCart(state);

        state.items = state.items.filter((item) => item.id !== itemId);
        recalculateTotals(state);
      })
      .addCase(removeCartItem.fulfilled, (state, action) => {
        const itemId = action.meta.arg;
        state.pendingRemoveIds = state.pendingRemoveIds.filter(
          (id) => id !== itemId,
        );
        const hasInFlight =
          (state.pendingRemoveIds?.length > 0) ||
          (state.inFlightUpdateCount &&
            Object.keys(state.inFlightUpdateCount).length > 0);
        state.isMutating = hasInFlight;
        state.status = "succeeded";
        if (!hasInFlight) {
          state.previousCart = null;
        }
        applyCart(state, action.payload);
      })
      .addCase(removeCartItem.rejected, (state, action) => {
        const itemId = action.meta.arg;
        state.pendingRemoveIds = state.pendingRemoveIds.filter(
          (id) => id !== itemId,
        );
        const hasInFlight =
          (state.pendingRemoveIds?.length > 0) ||
          (state.inFlightUpdateCount &&
            Object.keys(state.inFlightUpdateCount).length > 0);
        state.isMutating = hasInFlight;
        if (!hasInFlight) {
          rollbackPreviousCart(state);
        }
        state.error = action.payload ?? "Could not remove item from cart.";
      });
  },
});

export const {
  setCartOpen,
  toggleCart,
  dismissCartError,
  setItemQuantityOptimistic,
  rollbackOptimisticQuantity,
  resetCartState,
} = cartSlice.actions;

// Selectors
export const selectCartItems = (state) => state.cart.items;
export const selectIsCartOpen = (state) => state.cart.isOpen;
export const selectCartStatus = (state) => state.cart.status;
export const selectCartIsMutating = (state) => state.cart.isMutating;
export const selectCartError = (state) => state.cart.error;

// Counts units, not lines — a badge reading "1" for three of the same t-shirt
// looks wrong to the customer who added three. Taken from the server rather
// than recomputed, so the badge cannot disagree with the drawer.
export const selectCartCount = (state) => state.cart.totalQuantity;

// A number, because the pages that show it add shipping and tax to it. The
// exact string stays available for anywhere the charged amount is shown.
export const selectCartSubtotal = (state) => Number(state.cart.subtotal);
export const selectCartSubtotalString = (state) => state.cart.subtotal;

/** What the bag costs, for the price box (components/cart/PriceDetails). */
export const selectCartAmounts = createSelector([(state) => state.cart], (cart) => {
  const listingPrice = cart.items
    .filter((item) => !item.unavailable)
    .reduce((sum, item) => sum + Math.max(item.price, Number(item.compareAtPrice)) * item.quantity, 0);
  return {
    listingPrice: listingPrice.toFixed(2),
    subtotal: cart.subtotal,
    discount: cart.discount,
    couponCode: cart.offer?.code,
    shippingFee: cart.shippingFee,
    tax: cart.tax,
    includedTax: cart.includedTax,
    taxes: cart.taxes,
    total: cart.total,
    // The bag was changed here and the server has not priced it again yet.
    isEstimate: Object.keys(cart.optimisticQuantities).length > 0 || cart.pendingRemoveIds.length > 0,
  };
});
export const selectCartDelivery = (state) => state.cart.delivery;

// Any line the server flagged. Checkout should refuse to proceed while this is
// non-empty rather than let the order fail on submit.
export const selectCartIssues = createSelector([selectCartItems], (items) =>
  items.filter((item) => item.unavailable || item.exceedsStock),
);

// Quantity of a given variant currently in the cart. Keyed by variant, not by
// the old `${id}-${color}-${size}` string — that string was invented on the
// client and had no counterpart on the server.
export const selectVariantQuantity = (variantId) => (state) => {
  if (!variantId) return 0;
  const found = state.cart.items.find((item) => item.variantId === variantId);
  return found ? found.quantity : 0;
};

// How many units of a product are in the cart, across all of its sizes. What a
// product card actually wants to know, since it does not pick a size.
export const selectProductQuantity = (productId) => (state) => {
  if (!productId) return 0;
  return state.cart.items
    .filter((item) => item.productId === productId)
    .reduce((total, item) => total + item.quantity, 0);
};

export default cartSlice.reducer;
