const { as, emptyDatabase, closeConnections } = require("./helpers/app");
const { createUser, createProduct } = require("./helpers/data");
const { startServer, startMailServer, killAll } = require("./helpers/server");

const TOKEN = "only-for-this-test-".repeat(2);
let post;
beforeAll(async () => {
  await emptyDatabase();
  post = await startMailServer();
});
afterAll(async () => {
  killAll();
  post.close();
  await closeConnections();
});

test("Prometheus gets the numbers, everybody else finds nothing", async () => {
  await createProduct();
  const server = await startServer({ ...post.env, METRICS_TOKEN: TOKEN });
  const ask = (path, headers) => fetch(server.url + path, { headers });
  await server.logged("Worker registered"); // only then its queue is there
  expect((await ask("/api/products")).status).toBe(200);
  expect((await ask("/api/products/no-such-thing")).status).toBe(404);

  expect((await ask("/api/metrics")).status).toBe(404);
  expect((await ask("/api/metrics", { authorization: `Bearer ${TOKEN}x` })).status).toBe(404);
  const answer = await ask("/api/metrics", { authorization: `Bearer ${TOKEN}` });
  expect(answer.status).toBe(200);
  const text = await answer.text();
  expect(text).toContain('eco_request_duration_seconds_count{method="GET",route="/api/products",status="200"} 1');
  expect(text).toContain('eco_request_duration_seconds_count{method="GET",route="/api/products/:slug",status="404"} 1');
  expect(text).toMatch(/^eco_database_up 1$/m);
  expect(text).toMatch(/^eco_jobs_waiting\{queue="send-email-failed"\} 0$/m);
  expect(text).toMatch(/^nodejs_eventloop_lag_p99_seconds /m);
  expect(text).not.toContain("no-such-thing");
  expect(await server.stop()).toBe(0);
});

test("without a token there is no such page, and admins see how fast the server is", async () => {
  expect((await as().get("/metrics").set("Authorization", "Bearer undefined")).status).toBe(404);
  const admin = await createUser({ role: "ADMIN" });
  await as().get("/products");
  const { status, body } = await as(admin).get("/admin/performance?minutes=360");
  expect(status).toBe(200);
  expect(body.data).toMatchObject({ minutes: 360, server: { rateLimiter: expect.any(String), jobsGivenUp: 0 } });
  expect(body.data.points).toHaveLength(12);
  expect(body.data.routes.find(({ route }) => route === "/api/products")).toMatchObject({ requests: 1, target: 700 });
  expect((await as(admin).get("/admin/performance?minutes=5")).status).toBe(422);
});
