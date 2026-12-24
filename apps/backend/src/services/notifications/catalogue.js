// Every notification the shop knows, in one place. To add one, add it to
// EVENTS here and write its words in events.js. The database stores plain
// text, so neither a new event nor a new type or category needs a migration.

// What kind of message it is. The apps choose the icon and colour from this.
const TYPES = {
  INFO: "INFO", // good to know
  SUCCESS: "SUCCESS", // something went well
  WARNING: "WARNING", // look at this soon
  ERROR: "ERROR", // something failed
  SYSTEM: "SYSTEM", // about the account or its security
  TASK: "TASK", // work to do
  USER: "USER", // about a person
  APPROVAL: "APPROVAL", // waiting for a decision
  REMINDER: "REMINDER", // something not done yet
};

// What a person can switch on and off. `role` says whose list it is in, and
// `app` which app its links belong to (null: both have the page).
// `locked` ones are always sent: a changed password must never go unnoticed.
const CATEGORIES = {
  orders: {
    role: "CUSTOMER",
    app: "shop",
    label: "Orders and delivery",
    hint: "Confirmed, packed, shipped and delivered, and new delivery dates",
  },
  payments: {
    role: "CUSTOMER",
    app: "shop",
    label: "Payments and refunds",
    hint: "Payments that did not go through, and refunds",
  },
  "shop-orders": { role: "ADMIN", app: "admin", label: "New orders", hint: "Paid orders that are ready to pack" },
  "shop-payments": {
    role: "ADMIN",
    app: "admin",
    label: "Refunds to check",
    hint: "Cancelled or returned orders the customer has paid for",
  },
  stock: { role: "ADMIN", app: "admin", label: "Stock", hint: "Sizes that are running low or have sold out" },
  messages: { role: "ADMIN", app: "admin", label: "Messages", hint: "What people send through the contact page" },
  reviews: { role: "ADMIN", app: "admin", label: "Reviews", hint: "New product reviews" },
  customers: { role: "ADMIN", app: "admin", label: "New customers", hint: "People who created an account", email: false },
  account: {
    app: null,
    locked: true,
    label: "Account and security",
    hint: "Password changes and other news about your account. Always on.",
  },
};

const EVENTS = {
  "order.confirmed": { type: TYPES.SUCCESS, category: "orders" },
  "order.packed": { type: TYPES.INFO, category: "orders" },
  "order.shipped": { type: TYPES.INFO, category: "orders" },
  "order.delivered": { type: TYPES.SUCCESS, category: "orders" },
  "order.cancelled": { type: TYPES.WARNING, category: "orders" },
  "order.returned": { type: TYPES.INFO, category: "orders" },
  "order.delivery_changed": { type: TYPES.INFO, category: "orders" },
  "payment.failed": { type: TYPES.WARNING, category: "payments" },
  "payment.refund_due": { type: TYPES.ERROR, category: "payments" },
  "account.welcome": { type: TYPES.INFO, category: "account" },
  "account.password_changed": { type: TYPES.SYSTEM, category: "account" },
  "shop.order_new": { type: TYPES.TASK, category: "shop-orders" },
  "shop.refund_check": { type: TYPES.APPROVAL, category: "shop-payments" },
  "shop.stock_low": { type: TYPES.WARNING, category: "stock" },
  "shop.stock_out": { type: TYPES.ERROR, category: "stock" },
  "shop.message_new": { type: TYPES.TASK, category: "messages" },
  "shop.review_new": { type: TYPES.INFO, category: "reviews" },
  "shop.customer_new": { type: TYPES.USER, category: "customers" },
};

/** The switches a person with this role sees, in order. */
const categoriesFor = (role) =>
  Object.entries(CATEGORIES)
    .filter(([, category]) => !category.role || category.role === role)
    .map(([id, category]) => ({ id, ...category }));

module.exports = { TYPES, CATEGORIES, EVENTS, categoriesFor };
