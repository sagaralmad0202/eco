const http = require("node:http");
const zlib = require("node:zlib");

jest.mock("../src/services/product.service", () => ({
  listProducts: async () => ({ items: Array.from({ length: 200 }, (_, id) => ({ id, name: "A shirt" })), pagination: {} }),
}));
const app = require("../src/app");

let server;
beforeAll((done) => {
  server = app.listen(0, "127.0.0.1", done);
});
afterAll(() => new Promise((resolve) => server.close(resolve)));

/** The bytes as they arrive, without a client that unpacks them. */
const get = (path, accepted) =>
  new Promise((resolve, reject) => {
    const headers = accepted ? { "Accept-Encoding": accepted } : {};
    http
      .get({ port: server.address().port, host: "127.0.0.1", path, headers }, (res) => {
        const parts = [];
        res.on("data", (part) => parts.push(part));
        res.on("end", () => resolve({ encoding: res.headers["content-encoding"], vary: res.headers.vary, body: Buffer.concat(parts) }));
      })
      .on("error", reject);
  });

test("answers in Brotli, in gzip for clients without it, and plain for the rest", async () => {
  const [brotli, gzip, plain] = [
    await get("/api/products", "gzip, deflate, br"),
    await get("/api/products", "gzip, deflate"),
    await get("/api/products"),
  ];
  expect([brotli.encoding, gzip.encoding, plain.encoding]).toEqual(["br", "gzip", undefined]);
  expect(brotli.vary).toMatch(/Accept-Encoding/);

  const text = plain.body.toString();
  expect(zlib.brotliDecompressSync(brotli.body).toString()).toBe(text);
  expect(zlib.gunzipSync(gzip.body).toString()).toBe(text);
  expect(brotli.body.length).toBeLessThan(plain.body.length / 5);
});

test("leaves small answers alone", async () => {
  expect((await get("/api/nothing-here", "br")).encoding).toBeUndefined();
});
