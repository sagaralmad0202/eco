const crypto = require("crypto");
const { CART_COOKIE, setCartCookie, clearCartCookie } = require("../utils/cookies");

/**
 * Gives every visitor a cart identity.
 *
 * Signed-in customers already have one: their user id. Guests get an opaque
 * random id in an httpOnly cookie, minted on first contact with a cart route.
 *
 * The id is issued by the server and never read from the request body. If a
 * client could name its own session, guessing someone else's string would hand
 * over their basket — and with it their browsing history and, at checkout,
 * anything they had entered.
 */
function cartSession(req, res, next) {
  // A signed-in customer needs no guest id. Minting one anyway would leave a
  // second, orphaned cart behind on every visit.
  if (req.user) {
    req.cartOwner = { userId: req.user.id };
    return next();
  }

  let sessionId = req.cookies?.[CART_COOKIE];

  // Length check, not just presence: a truncated or hand-edited cookie should
  // be replaced rather than trusted.
  if (typeof sessionId !== "string" || sessionId.length !== 64) {
    sessionId = crypto.randomBytes(32).toString("hex");
    setCartCookie(res, sessionId);
  }

  req.cartOwner = { sessionId };
  next();
}

// Used after login and signup to fold the guest cart into the real one, then
// retire the cookie so the merge cannot run twice.
const clearCartSession = clearCartCookie;

module.exports = {
  cartSession,
  clearCartSession,
  CART_SESSION_COOKIE: CART_COOKIE,
};
