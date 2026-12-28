// Real processes of this backend, as in production, instead of the app inside the test.
const { spawn } = require("node:child_process");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");
const readline = require("node:readline");

const running = new Set();

const freePort = () =>
  new Promise((resolve, reject) => {
    const probe = net.createServer().once("error", reject);
    probe.listen(0, () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });

/** Starts src/<file>. `logged(words)` resolves with the first log line that has them. */
function startProcess(file, env = {}) {
  const child = spawn(process.execPath, [path.join(__dirname, "../../../src", file)], {
    env: {
      ...process.env,
      LOG_LEVEL: "info",
      // Without a real Redis every process works alone; the stand-in lives inside one process.
      USE_REDIS_MOCK: "false",
      REDIS_URL: process.env.TEST_REDIS_URL ?? "",
      ...env,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const lines = [];
  const waiting = new Set();
  let errors = "";
  child.stderr.on("data", (text) => (errors += text));
  readline.createInterface({ input: child.stdout }).on("line", (text) => {
    lines.push(JSON.parse(text));
    waiting.forEach((look) => look());
  });
  // "close", not "exit": its last lines can still be on their way when it has ended.
  let ended = false;
  const exited = new Promise((resolve) =>
    child.once("close", (code) => {
      ended = true;
      running.delete(child);
      waiting.forEach((look) => look());
      resolve(code);
    }),
  );
  running.add(child);

  const logged = (words, timeoutMs = 15_000) =>
    new Promise((resolve, reject) => {
      const done = (settle, value) => {
        clearTimeout(timer);
        waiting.delete(look);
        settle(value);
      };
      const fail = (why) =>
        done(reject, new Error(`${file} ${why} "${words}"\n${errors}\n${lines.map((l) => JSON.stringify(l)).join("\n")}`));
      const timer = setTimeout(() => fail("did not log"), timeoutMs);
      const look = () => {
        const line = lines.find(({ msg }) => msg.includes(words));
        if (line) done(resolve, line);
        else if (ended) fail("ended before it logged");
      };
      waiting.add(look);
      look();
    });

  return {
    lines,
    logged,
    exited,
    stop() {
      child.kill("SIGTERM");
      return exited;
    },
  };
}

async function startServer(env) {
  const port = await freePort();
  const server = startProcess("server.js", { PORT: String(port), ...env });
  await server.logged("Server listening");
  return { ...server, url: `http://127.0.0.1:${port}` };
}

/** For afterAll: a failed test must not leave a process behind. */
const killAll = () => running.forEach((child) => child.kill("SIGKILL"));

/** A mail server that takes every email and keeps it: `mails` has their text. */
async function startMailServer() {
  const mails = [];
  const server = net.createServer((socket) => {
    let letter = null;
    socket.on("error", () => {});
    socket.write("220 test\r\n");
    readline.createInterface({ input: socket }).on("line", (line) => {
      if (letter) {
        if (line !== ".") return letter.push(line);
        mails.push(letter.join("\n"));
        letter = null;
        return socket.write("250 taken\r\n");
      }
      if (/^DATA/i.test(line)) {
        letter = [];
        return socket.write("354 go on\r\n");
      }
      if (/^EHLO/i.test(line)) return socket.write("250-test\r\n250 AUTH PLAIN\r\n");
      if (/^AUTH/i.test(line)) return socket.write("235 welcome\r\n");
      return socket.write(/^QUIT/i.test(line) ? "221 bye\r\n" : "250 fine\r\n");
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    mails,
    env: {
      SMTP_HOST: "127.0.0.1",
      SMTP_PORT: String(server.address().port),
      SMTP_USER: "test",
      SMTP_PASS: "test",
      MAIL_FROM: "eco <shop@example.test>",
    },
    close: () => server.close(),
  };
}

/** Takes traces as an OpenTelemetry collector would: `spans` has them, `text` all that was sent. */
async function startTraceReceiver() {
  const received = { spans: [], text: "" };
  const plain = (attributes) => Object.fromEntries(attributes.map(({ key, value }) => [key, Object.values(value)[0]]));
  const server = http.createServer(async (req, res) => {
    const text = Buffer.concat(await req.toArray()).toString();
    received.text += text;
    for (const { resource, scopeSpans } of JSON.parse(text).resourceSpans) {
      for (const span of scopeSpans.flatMap(({ spans }) => spans)) {
        received.spans.push({ ...span, attributes: plain(span.attributes), resource: plain(resource.attributes) });
      }
    }
    res.end("{}");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  received.env = { OTEL_EXPORTER_OTLP_ENDPOINT: `http://127.0.0.1:${server.address().port}` };
  received.close = () => server.close();
  return received;
}

module.exports = { startServer, startProcess, startMailServer, startTraceReceiver, killAll };
