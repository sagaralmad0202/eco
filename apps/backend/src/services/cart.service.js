const prisma = require("../lib/prisma");
const { usualDelivery } = require("../utils/delivery");
const ApiError = require("../utils/ApiError");
const { calculateTotals, serialiseTaxes } = require("../utils/checkoutTotals");
const publicMediaUrl = require("../utils/publicMediaUrl");
const variantPhoto = require("../utils/variantPhoto");
const { toMoneyString, multiply } = require("../utils/money");
const { chooseDiscount, serialiseOffer } = require("./offer.service");

// A cart belongs to EITHER a signed-in user or an anonymous session, never
// both — the schema enforces that with two separate unique columns. Every
// function here takes the same { userId, sessionId } owner object so the
// guest and member paths cannot drift apart.
//
// userId wins when both are present: a customer who signs in mid-visit should
// land on their real cart, not the throwaway one their browser was carrying.
function ownerWhere({ userId, sessionId }) {
  if (userId) return { userId };
  if (sessionId) return { sessionId };

  // Neither means the request arrived with no session cookie and no token.
  // That is a client bug, not a customer with an empty cart, so say so rather
  // than quietly handing back an empty array that hides the mistake.
  throw ApiError.badRequest("No cart session. Send a session id or sign in.");
}

// The shape every cart endpoint returns. Kept in one place because the
// frontend badge, the drawer and the checkout summary all read it, and a
// PATCH that returned a differently-shaped cart than GET would break them.
const cartInclude = {
  items: {
    orderBy: { createdAt: "asc" },
    include: {
      variant: {
        include: {
          product: {
            select: {
              id: true,
              name: true,
              slug: true,
              brand: true,
              image: true,
              isActive: true,
              category: { select: { slug: true } }, // decides the GST rate
              images: { orderBy: { position: "asc" }, select: { url: true, colorName: true } },
            },
          },
        },
      },
    },
  },
};

const isUnavailable = ({ variant }) =>
  !variant.isActive || !variant.product.isActive || variant.stock === 0;

// Unavailable lines are left out, so the total matches what would actually be
// charged.
function totalsOf(cart, discount) {
  const sold = (cart?.items ?? []).filter((item) => !isUnavailable(item));
  const { subtotal, shippingFee, taxes, tax, total } = calculateTotals(sold, discount);
  return {
    subtotal: toMoneyString(subtotal),
    shippingFee: toMoneyString(shippingFee),
    // The GST inside the prices, and what it is on. It is part of the total, not
    // added to it.
    includedTax: toMoneyString(tax),
    taxes: serialiseTaxes(taxes),
    total: toMoneyString(total),
  };
}

// Prices are read fresh on every request and never stored on the cart item.
// If a price changed since the item was added, the customer sees the new one
// here — the amount is only frozen when the order is placed.
function serialiseItem(item) {
  const { variant } = item;
  const lineTotal = multiply(variant.price, item.quantity);

  return {
    id: item.id,
    quantity: item.quantity,
    variant: {
      id: variant.id,
      sku: variant.sku,
      title: variant.title,
      price: toMoneyString(variant.price),
      compareAtPrice: variant.compareAtPrice
        ? toMoneyString(variant.compareAtPrice)
        : null,
      stock: variant.stock,
      inStock: variant.stock > 0,
    },
    product: {
      id: variant.product.id,
      name: variant.product.name,
      slug: variant.product.slug,
      brand: variant.product.brand,
      image: publicMediaUrl(variantPhoto(variant)),
    },
    lineTotal: toMoneyString(lineTotal),
    // Flagged rather than hidden. Silently dropping a line the customer put
    // there is confusing; the drawer can grey it out and block checkout while
    // still showing what happened.
    unavailable: isUnavailable(item),
    // The customer asked for more than is left. Checkout will need to clamp,
    // and the drawer should warn before they get that far.
    exceedsStock: item.quantity > variant.stock,
  };
}

function serialiseCart(cart) {
  const items = (cart?.items ?? []).map(serialiseItem);

  return {
    id: cart?.id ?? null,
    items,
    // Counts units, not lines: a badge reading "1" for three of the same
    // t-shirt looks wrong to a customer who added three.
    //
    // Accumulator is `count`, not `total` — `total` is the order total three
    // lines down, and shadowing it here reads like a bug even though it is not.
    totalQuantity: items.reduce((count, item) => count + item.quantity, 0),
    // Added alongside each other rather than nested under a `totals` key, so
    // existing clients that only read `subtotal` keep working untouched.
    //
    // No discount here: quoteCart adds one only when an automatic offer
    // applies, because a field that is permanently "0.00" invites someone to
    // start summing it.
    ...totalsOf(cart),
    // The dates an order placed today is expected on.
    delivery: usualDelivery(),
  };
}

/**
 * The cart as checkout will charge it: the typed code, or else the store's
 * best automatic offer, comes off the goods before shipping, exactly as
 * createOrder computes it.
 */
async function quoteCart(cart, { couponCode } = {}) {
  const quote = serialiseCart(cart);
  const offer = await chooseDiscount(quote.subtotal, { couponCode });
  if (!offer) return quote;

  return {
    ...quote,
    discount: toMoneyString(offer.discount),
    offer: serialiseOffer(offer),
    ...totalsOf(cart, offer.discount),
  };
}

async function getCart(owner) {
  const cart = await prisma.cart.findFirst({
    where: ownerWhere(owner),
    include: cartInclude,
  });

  // No row yet is the normal state for a first-time visitor. Returning an
  // empty cart rather than creating one keeps GET side-effect free — and
  // stops every crawler that hits the homepage from leaving a row behind.
  return quoteCart(cart);
}

/**
 * What an order placed now would cost with this code. Checkout shows it when
 * the shopper presses Apply. Nothing is saved and the code is not used up: the
 * order itself checks the code again.
 */
async function quoteWithCode(owner, couponCode) {
  const cart = await prisma.cart.findFirst({
    where: ownerWhere(owner),
    include: cartInclude,
  });
  if (!cart || cart.items.length === 0) throw ApiError.badRequest("Cart is empty");

  const quote = await quoteCart(cart, { couponCode });
  return {
    // The automatic offer's code when that one takes off more.
    couponCode: quote.offer?.code ?? couponCode,
    subtotal: quote.subtotal,
    discount: quote.discount ?? "0.00",
    shippingFee: quote.shippingFee,
    includedTax: quote.includedTax,
    taxes: quote.taxes,
    total: quote.total,
  };
}

// Created lazily, on first add rather than on first look.
//
// The find-then-create is not atomic, so two adds firing at once can both find
// nothing and both try to create. userId and sessionId are unique, so the
// loser gets P2002 rather than a duplicate cart — at which point the winner's
// row exists and re-reading it is the right answer. Letting that bubble up
// would fail an add for no reason the customer could understand.
async function getOrCreateCart(owner) {
  const where = ownerWhere(owner);

  const existing = await prisma.cart.findFirst({ where });
  if (existing) return existing;

  try {
    return await prisma.cart.create({ data: where });
  } catch (err) {
    if (err.code !== "P2002") throw err;
    return prisma.cart.findFirstOrThrow({ where });
  }
}

async function addItem(owner, { variantId, quantity }) {
  const variant = await prisma.productVariant.findUnique({
    where: { id: variantId },
    include: { product: { select: { isActive: true } } },
  });

  // Same reasoning as getProductBySlug: an inactive variant is treated as
  // missing, because "this exists but is disabled" is not the caller's
  // business.
  if (!variant || !variant.isActive || !variant.product.isActive) {
    throw ApiError.notFound("Product not found");
  }

  if (variant.stock === 0) {
    throw ApiError.badRequest("This item is out of stock");
  }

  const cart = await getOrCreateCart(owner);

  const existing = await prisma.cartItem.findUnique({
    where: { cartId_variantId: { cartId: cart.id, variantId } },
  });

  // Adding the same variant again means "make it more", not "list it twice".
  const nextQuantity = (existing?.quantity ?? 0) + quantity;

  // Checked against the total, not the increment. Otherwise ten separate
  // "add 1" calls would walk past the stock the increment check was
  // protecting.
  if (nextQuantity > variant.stock) {
    throw ApiError.badRequest(`Only ${variant.stock} left in stock`);
  }

  await prisma.cartItem.upsert({
    where: { cartId_variantId: { cartId: cart.id, variantId } },
    create: { cartId: cart.id, variantId, quantity: nextQuantity },
    update: { quantity: nextQuantity },
  });

  return getCart(owner);
}

// Ownership is part of the WHERE clause rather than an if-statement after a
// lookup by id, for the same reason as the address module: it is how one
// customer ends up editing another's cart by guessing a uuid.
async function findOwnedItem(owner, itemId) {
  const item = await prisma.cartItem.findFirst({
    where: { id: itemId, cart: ownerWhere(owner) },
    include: { variant: { select: { stock: true } } },
  });

  if (!item) throw ApiError.notFound("Cart item not found");

  return item;
}

async function updateItem(owner, itemId, { quantity }) {
  const item = await findOwnedItem(owner, itemId);

  if (quantity > item.variant.stock) {
    throw ApiError.badRequest(`Only ${item.variant.stock} left in stock`);
  }

  await prisma.cartItem.update({ where: { id: item.id }, data: { quantity } });

  return getCart(owner);
}

async function removeItem(owner, itemId) {
  const item = await findOwnedItem(owner, itemId);

  await prisma.cartItem.delete({ where: { id: item.id } });

  return getCart(owner);
}

async function clearCart(owner) {
  const cart = await prisma.cart.findFirst({ where: ownerWhere(owner) });

  // Nothing to clear is a success, not a 404 — the caller wanted an empty
  // cart and an empty cart is what they have.
  if (cart) {
    await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
  }

  return getCart(owner);
}

/**
 * Brings the cart in line with what can actually be bought right now, and
 * reports every change it made.
 *
 * The other endpoints FLAG problems (`unavailable`, `exceedsStock`) and leave
 * the rows alone, which is right while the customer is still shopping — quietly
 * deleting something they put there is worse than showing it greyed out. This
 * one is the opposite: it is meant to run immediately before payment, where a
 * line that cannot be fulfilled has to be gone rather than merely marked.
 *
 * Stock can change between this call and the order being placed, so this is a
 * courtesy pass, not a reservation. The authoritative check is the stock
 * decrement inside the order transaction; without that, two customers can both
 * validate successfully and both buy the last unit.
 *
 * Adjustments are returned rather than thrown so the caller can say what
 * changed. A bare 409 tells the customer their cart is wrong but not which line
 * or by how much.
 */
async function validateCart(owner) {
  const cart = await prisma.cart.findFirst({
    where: ownerWhere(owner),
    include: cartInclude,
  });

  if (!cart || cart.items.length === 0) {
    return { ...(await quoteCart(cart)), adjustments: [] };
  }

  const adjustments = [];
  const writes = [];

  for (const item of cart.items) {
    const { variant } = item;
    const sellable =
      variant.isActive && variant.product.isActive && variant.stock > 0;

    if (!sellable) {
      adjustments.push({
        itemId: item.id,
        variantId: variant.id,
        name: variant.product.name,
        title: variant.title,
        action: "removed",
        // Distinguished because the two read very differently to a customer:
        // one might come back tomorrow, the other never will.
        reason: variant.stock === 0 ? "out_of_stock" : "unavailable",
        previousQuantity: item.quantity,
        quantity: 0,
      });

      writes.push(prisma.cartItem.delete({ where: { id: item.id } }));
      continue;
    }

    if (item.quantity > variant.stock) {
      adjustments.push({
        itemId: item.id,
        variantId: variant.id,
        name: variant.product.name,
        title: variant.title,
        action: "clamped",
        reason: "insufficient_stock",
        previousQuantity: item.quantity,
        quantity: variant.stock,
      });

      writes.push(
        prisma.cartItem.update({
          where: { id: item.id },
          data: { quantity: variant.stock },
        }),
      );
    }
  }

  if (writes.length === 0) {
    // Nothing to change, and the cart is already loaded — re-reading it would
    // buy nothing but another round trip.
    return { ...(await quoteCart(cart)), adjustments };
  }

  // Array form rather than the callback form, for the same reason as
  // mergeGuestCart: every write is known up front, so there is no need to hold
  // a connection open across awaits under a 5s timeout.
  await prisma.$transaction(writes);

  return { ...(await getCart(owner)), adjustments };
}

/**
 * Folds a guest cart into the signed-in customer's cart.
 *
 * Called after login and after signup, when the browser still holds the
 * session id it was shopping under. Without this step, signing in silently
 * empties the basket the customer just filled — one of the most reliable ways
 * to lose a sale.
 *
 * Quantities are summed and then clamped to stock, and the guest cart is
 * deleted so the same items cannot be merged twice.
 */
async function mergeGuestCart({ userId, sessionId }) {
  if (!userId || !sessionId) return;

  const guestCart = await prisma.cart.findUnique({
    where: { sessionId },
    select: { id: true, _count: { select: { items: true } } },
  });

  if (!guestCart) return;

  // Nothing to move, but the empty shell still holds the sessionId, which is
  // unique — leaving it behind would collide the next time that cookie value
  // came round.
  if (guestCart._count.items === 0) {
    await prisma.cart.delete({ where: { id: guestCart.id } });
    return;
  }

  const userCart = await getOrCreateCart({ userId });

  // One statement for all items, however many there are: this runs on the
  // login path. An item whose stock ran out while the guest was browsing is
  // left behind rather than failing the whole login. The time an item was
  // added goes with it, so the basket keeps its order.
  //
  // Deleting the guest cart cascades to its items, and it goes in the same
  // transaction: a merge that half-applied would leave the same items in two
  // carts with no way to tell which was authoritative.
  //
  // The array form of $transaction matters here rather than the callback form:
  // an interactive transaction would hold a connection open between the two
  // with a 5s timeout hanging over it. A cold Neon connection can miss that
  // window, and the merge failing is exactly the lost basket it exists to
  // prevent.
  await prisma.$transaction([
    prisma.$executeRaw`
      INSERT INTO "cart_items" ("id", "cartId", "variantId", "quantity", "createdAt", "updatedAt")
      SELECT gen_random_uuid(), ${userCart.id}::uuid, guest."variantId",
             LEAST(guest."quantity" + COALESCE(own."quantity", 0), v."stock"),
             guest."createdAt", timezone('UTC', now())
      FROM "cart_items" guest
      JOIN "product_variants" v ON v."id" = guest."variantId"
      LEFT JOIN "cart_items" own ON own."cartId" = ${userCart.id}::uuid AND own."variantId" = guest."variantId"
      WHERE guest."cartId" = ${guestCart.id}::uuid AND v."stock" > 0
      ON CONFLICT ("cartId", "variantId")
      DO UPDATE SET "quantity" = EXCLUDED."quantity", "updatedAt" = EXCLUDED."updatedAt"`,
    prisma.cart.delete({ where: { id: guestCart.id } }),
  ]);
}

module.exports = {
  getCart,
  quoteWithCode,
  addItem,
  updateItem,
  removeItem,
  clearCart,
  validateCart,
  mergeGuestCart,
};
