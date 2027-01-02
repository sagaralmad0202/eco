const { spawn } = require("child_process");
const http = require("http");
const path = require("path");
const request = require("supertest");
const { freePort } = require("./helpers/freePort");

// The proxy library is an ES module, which Jest cannot load. The gateway runs in
// a process of its own here, as it does in production.
let gatewayApp;
let upstreamPort;

async function startGateway() {
  const port = await freePort();
  gatewayApp = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [path.resolve(__dirname, "../src/gateway/gateway.server.js")], {
    env: {
      ...process.env,
      GATEWAY_PORT: String(port),
      UPSTREAM_CORE_URL: `http://127.0.0.1:${upstreamPort}`,
      // Tracing is on, but nobody takes the traces.
      OTEL_EXPORTER_OTLP_ENDPOINT: "http://127.0.0.1:9",
    },
    stdio: ["ignore", "ignore", "pipe"],
  });
  let output = "";
  child.stderr.on("data", (data) => {
    output += data;
  });
  for (let i = 0; i < 100; i += 1) {
    if (child.exitCode !== null) throw new Error(`The gateway did not start: ${output}`);
    try {
      await fetch(`${gatewayApp}/gateway/routes`);
      return child;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  child.kill("SIGKILL");
  throw new Error("The gateway did not answer in 10 seconds");
}

describe("API Gateway", () => {
  let gateway;
  let mockUpstreamServer;
  let receivedUpstreamHeaders = {};
  let receivedUpstreamBody = null;

  beforeAll(async () => {
    // Start a mock upstream server representing the Core Backend
    mockUpstreamServer = http.createServer((req, res) => {
      receivedUpstreamHeaders = req.headers;

      if (req.url === "/api/health") {
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ status: "healthy", database: "connected" }));
      }

      if (req.url === "/api/echo") {
        let body = "";
        req.on("data", (chunk) => {
          body += chunk;
        });
        req.on("end", () => {
          receivedUpstreamBody = body ? JSON.parse(body) : null;
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ echoed: true, body: receivedUpstreamBody }));
        });
        return;
      }

      if (req.url === "/api/test") {
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ success: true, message: "from upstream" }));
      }

      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "not found" }));
    });

    await new Promise((resolve) => mockUpstreamServer.listen(0, "127.0.0.1", resolve));
    upstreamPort = mockUpstreamServer.address().port;
    gateway = await startGateway();
  }, 15_000);

  afterAll(async () => {
    const stopped = new Promise((resolve) => gateway?.once("exit", resolve));
    gateway?.kill("SIGTERM");
    if (gateway) await stopped;
    mockUpstreamServer.closeAllConnections();
    await new Promise((resolve) => mockUpstreamServer.close(resolve));
  });

  describe("Gateway Route Catalog & Health", () => {
    it("GET /gateway/routes returns configured gateway routes", async () => {
      const res = await request(gatewayApp).get("/gateway/routes");
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.routes)).toBe(true);
      expect(res.body.upstreamUrl).toContain(String(upstreamPort));
    });

    it("GET /gateway/health returns 200 healthy when upstream is reachable", async () => {
      const res = await request(gatewayApp).get("/gateway/health");
      expect(res.status).toBe(200);
      expect(res.body.status).toBe("healthy");
      expect(res.body.upstream.reachable).toBe(true);
      expect(res.body.upstream.status).toBe("healthy");
      expect(res.body.info).toHaveProperty("uptimeSeconds");
    });
  });

  describe("Gateway Proxy & Header Propagation", () => {
    it("proxies /api/test to upstream and injects telemetry headers", async () => {
      const res = await request(gatewayApp)
        .get("/api/test")
        .set("X-Request-Id", "client-trace-12345");

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ success: true, message: "from upstream" });

      // Verify Gateway added telemetry headers to response
      expect(res.headers).toHaveProperty("x-gateway-response-time");
      expect(res.headers["x-request-id"]).toBe("client-trace-12345");

      // Verify Gateway forwarded headers to upstream
      expect(receivedUpstreamHeaders["x-request-id"]).toBe("client-trace-12345");
      expect(receivedUpstreamHeaders).toHaveProperty("x-gateway-timestamp");
      // The API continues the trace of the gateway.
      expect(receivedUpstreamHeaders.traceparent).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/);
    });

    it("proxies POST requests with body payloads intact", async () => {
      const payload = { testItem: "shoes", quantity: 2 };
      const res = await request(gatewayApp)
        .post("/api/echo")
        .send(payload)
        .set("Content-Type", "application/json");

      expect(res.status).toBe(200);
      expect(res.body.echoed).toBe(true);
      expect(res.body.body).toEqual(payload);
    });
  });

  describe("Gateway Error Handling", () => {
    it("returns 404 with standard JSON format for unmatched routes", async () => {
      const res = await request(gatewayApp).get("/unregistered-endpoint");
      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe("ROUTE_NOT_FOUND");
    });

    it("returns 502 Bad Gateway when upstream service is unreachable", async () => {
      // Temporarily close upstream to simulate downtime
      mockUpstreamServer.closeAllConnections?.();
      await new Promise((resolve) => mockUpstreamServer.close(resolve));

      const res = await request(gatewayApp).get("/api/test");
      expect(res.status).toBe(502);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe("BAD_GATEWAY");

      // Restart upstream for clean teardown
      await new Promise((resolve) => mockUpstreamServer.listen(upstreamPort, "127.0.0.1", resolve));
    });
  });
});
