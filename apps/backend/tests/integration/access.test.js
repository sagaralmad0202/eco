const path = require("path");
const YAML = require("yamljs");
const { app, as, prisma, emptyDatabase, closeConnections } = require("./helpers/app");
const { createUser, createAddress, createProduct, fillCart } = require("./helpers/data");

// Every route of the app, read from the app itself. So a route that is added
// later is checked too, and has to be written down here when it is for everyone.
const FOR_EVERYONE = [
  "get /api/health",
  "get /api/health/live",
  "get /api/health/ready",
  "get /openapi.yaml",
  // Not there without METRICS_TOKEN
  "get /api/metrics",
  // Signing in
  "post /api/auth/register",
  "post /api/auth/login",
  "post /api/auth/refresh",
  "post /api/auth/logout",
  "get /api/auth/verify-email",
  "post /api/auth/forgot-password",
  "post /api/auth/reset-password",
  "get /api/auth/oauth/:provider",
  "get /api/auth/oauth/:provider/url",
  "get /api/auth/oauth/:provider/callback",
  "get /auth/google/callback",
  "post /api/auth/oauth/exchange",
  "post /api/auth/oauth/google/native",
  // The shop
  "get /api/products",
  "get /api/products/facets",
  "get /api/products/suggestions",
  "get /api/products/categories",
  "get /api/products/categories/:slug",
  "get /api/products/:slug",
  "get /api/products/:productId/reviews",
  "get /api/products/:productId/reviews/summary",
  "get /api/reviews/:reviewId",
  "get /api/offers/best",
  "post /api/contact",
  // A cart belongs to the visitor's own cookie
  "get /api/cart",
  "post /api/cart/items",
  "patch /api/cart/items/:id",
  "delete /api/cart/items/:id",
  "post /api/cart/validate",
  "delete /api/cart",
  // Signed by Razorpay
  "post /api/payments/webhook",
];
const FOR_ADMINS = /^\w+ \/api\/admin(\/|$)|^post \/api\/(products|upload|upload\/image)$/;

function routesOf(stack, base = "") {
  return stack.flatMap((layer) => {
    if (layer.route) {
      const path = `${base}${layer.route.path === "/" ? "" : layer.route.path}`;
      return Object.keys(layer.route.methods).map((method) => `${method} ${path}`);
    }
    if (!layer.handle.stack) return [];
    // Express 4 keeps the path of a router as a pattern: ^\/api\/orders\/?(?=\/|$)
    let mount = layer.regexp.source.replace("^", "").replace("\\/?(?=\\/|$)", "").replaceAll("\\/", "/");
    for (const { name } of layer.keys) mount = mount.replace("(?:/([^/]+?))", `/:${name}`);
    return routesOf(layer.handle.stack, base + mount);
  });
}
const routes = [...new Set(routesOf(app._router.stack))];
const ID = "7b0c6f0e-6f0a-4c1e-9f2f-0d5a3c1b2a10";
const ask = (route, user) => {
  const [method, path] = route.split(" ");
  return as(user)[method](path.replace(/^\/api/, "").replace(/:\w+/g, ID));
};

beforeAll(emptyDatabase);
afterAll(closeConnections);

test("knows the routes of the app", () => {
  expect(routes.length).toBeGreaterThan(100);
  expect(FOR_EVERYONE.filter((route) => !routes.includes(route))).toEqual([]);
});

test("the description of the API (/docs) names nothing that is not there", () => {
  const { paths } = YAML.load(path.join(__dirname, "../../src/docs/openapi.yaml"));
  const described = Object.entries(paths).flatMap(([address, methods]) =>
    Object.keys(methods).map((method) => `${method} /api${address.replace(/\{(\w+)\}/g, ":")}`),
  );
  const known = routes.map((route) => route.replace(/:\w+/g, ":"));
  expect(described.length).toBeGreaterThan(30);
  expect(described.filter((route) => !known.includes(route))).toEqual([]);
});

test("a visitor only gets what is for everyone", async () => {
  const open = [];
  for (const route of routes.filter((name) => !FOR_EVERYONE.includes(name))) {
    const { status } = await ask(route);
    if (status !== 401) open.push(`${route}: ${status}`);
  }
  expect(open).toEqual([]);
});

test("a customer gets nothing that is for admins", async () => {
  const customer = await createUser();
  const forAdmins = routes.filter((route) => FOR_ADMINS.test(route));
  expect(forAdmins.length).toBeGreaterThan(40);

  const open = [];
  for (const route of forAdmins) {
    const { status } = await ask(route, customer);
    if (status !== 403) open.push(`${route}: ${status}`);
  }
  expect(open).toEqual([]);
});

test("a customer may change the own picture through the address for product photos", async () => {
  const { status, body } = await as(await createUser()).post("/upload?type=avatar");
  expect([status, body.message]).toEqual([400, expect.stringContaining("No file was uploaded")]);
});

test("an account whose email is not confirmed cannot buy", async () => {
  const user = await createUser({ emailVerifiedAt: null });
  expect((await as(user).post("/orders").send({ addressId: ID })).status).toBe(403);
  expect((await as(user).post("/payments/razorpay/create-order").send({ orderId: ID })).status).toBe(403);
  expect((await as(user).get("/payments/saved-cards")).status).toBe(403);
});

test("a customer cannot read or change what belongs to another", async () => {
  const [asha, ravi] = [await createUser(), await createUser()];
  const address = await createAddress(asha);
  const { variants, id: productId } = await createProduct();
  await fillCart(asha, [[variants[0], 1]]);
  const item = await prisma.cartItem.findFirst();
  const review = await prisma.review.create({ data: { userId: asha.id, productId, rating: 5 } });
  const notification = await prisma.notification.create({
    data: { userId: asha.id, event: "TEST", type: "INFO", category: "ORDER", title: "Hello", message: "For Asha" },
  });

  const attempts = [
    ["get", `/addresses/${address.id}`],
    ["patch", `/addresses/${address.id}`, { city: "Mysuru" }],
    ["delete", `/addresses/${address.id}`],
    ["patch", `/cart/items/${item.id}`, { quantity: 9 }],
    ["delete", `/cart/items/${item.id}`],
    ["patch", `/reviews/${review.id}`, { rating: 1 }],
    ["delete", `/reviews/${review.id}`],
    ["get", `/notifications/${notification.id}`],
    ["patch", `/notifications/${notification.id}/read`],
    ["delete", `/notifications/${notification.id}`],
  ];
  const answers = [];
  for (const [method, path, body] of attempts) answers.push((await as(ravi)[method](path).send(body)).status);

  expect(answers.filter((status) => ![403, 404].includes(status))).toEqual([]);
  expect(await prisma.address.findUnique({ where: { id: address.id } })).toMatchObject({ city: "Bengaluru" });
  expect(await prisma.cartItem.findUnique({ where: { id: item.id } })).toMatchObject({ quantity: 1 });
  expect(await prisma.review.findUnique({ where: { id: review.id } })).toMatchObject({ rating: 5 });
  expect(await prisma.notification.findUnique({ where: { id: notification.id } })).toMatchObject({ readAt: null });
});

test("nobody becomes an admin by asking for it", async () => {
  const user = await createUser();
  const answer = await as(user).patch("/users/me/profile").send({ fullName: "Asha R", role: "ADMIN", isActive: true });
  expect(answer.status).toBe(200);
  expect(await prisma.user.findUnique({ where: { id: user.id } })).toMatchObject({ role: "CUSTOMER", fullName: "Asha R" });
});
