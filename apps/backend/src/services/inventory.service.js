const { clearCatalogueCaches, clearProductPages } = require("./product.service");

// The stock of all sizes in an order changes in one statement, not in one per
// size: the database is far away, and the rows stay locked for the next buyer
// until the order is saved.

/** How many pieces of each size these order lines hold. Lines of a deleted size have no variantId. */
function piecesPerSize(items) {
  const pieces = new Map();
  for (const { variantId, quantity } of items ?? []) {
    if (variantId) pieces.set(variantId, (pieces.get(variantId) ?? 0) + quantity);
  }
  return pieces;
}

/**
 * Adds the amounts to the stock. A negative amount takes pieces, and only from
 * a size that is for sale and has enough of them. That is checked in the same
 * statement, so two buyers can never both get the last piece.
 *
 * The rows are locked in the order of their ids. Without a fixed order, two
 * orders for the same two sizes could each hold one and wait for the other.
 */
async function changeStock(tx, pieces, sign) {
  if (!pieces.size) return [];
  const ids = [...pieces.keys()];
  const amounts = ids.map((id) => sign * pieces.get(id));
  return tx.$queryRaw`
    WITH change AS (
      SELECT * FROM unnest(${ids}::uuid[], ${amounts}::int[]) AS c ("id", "amount")
    ), locked AS (
      SELECT v."id" FROM "product_variants" v
      JOIN change ON change."id" = v."id"
      ORDER BY v."id"
      FOR UPDATE OF v
    )
    UPDATE "product_variants" v
    SET "stock" = v."stock" + change."amount", "updatedAt" = timezone('UTC', now())
    FROM change, locked, "products" p
    WHERE v."id" = change."id" AND locked."id" = v."id" AND p."id" = v."productId"
      AND (change."amount" > 0 OR (v."isActive" AND p."isActive" AND v."stock" + change."amount" >= 0))
    RETURNING v."id" AS "variantId", v."stock", v."stock" - change."amount" AS "before", p."id", p."slug"`;
}

/**
 * Reserves the pieces of an order.
 * @returns {Promise<{ changes: object[], missing: object | null }>} `missing` is the first line
 *   that cannot be sold; the caller must then undo the transaction
 */
async function takeStock(tx, items) {
  const pieces = piecesPerSize(items);
  const changes = await changeStock(tx, pieces, -1);
  const taken = new Set(changes.map((change) => change.variantId));
  return { changes, missing: items.find((item) => !taken.has(item.variantId)) ?? null };
}

/** Gives the pieces of an order back, also to a size that is no longer for sale. */
const returnStock = (tx, items) => changeStock(tx, piecesPerSize(items), 1);

/**
 * Lets the shop show the new stock. Call it after the transaction, with what
 * takeStock or returnStock returned. Product pages show how many are left;
 * lists and menus only whether there is something to buy.
 */
async function showStock(changes) {
  if (!changes.length) return;
  const availabilityChanged = changes.some(({ before, stock }) => before > 0 !== stock > 0);
  await Promise.all([clearProductPages(changes), availabilityChanged && clearCatalogueCaches()]);
}

module.exports = { takeStock, returnStock, showStock };
