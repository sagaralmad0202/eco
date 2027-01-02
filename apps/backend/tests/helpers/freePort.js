const net = require("node:net");

/** The port when it could be opened (0: any port), else null. */
const tryPort = (port, host) =>
  new Promise((resolve) => {
    const probe = net.createServer().once("error", () => resolve(null));
    probe.listen(port, host, () => {
      const opened = probe.address().port;
      probe.close(() => resolve(opened));
    });
  });

/**
 * A port for a server that runs in a process of its own. It opens every address and is
 * asked on 127.0.0.1, so the port must be free on both: macOS also gives out ports that
 * another program holds on 127.0.0.1.
 */
async function freePort() {
  for (let i = 0; i < 20; i += 1) {
    const port = await tryPort(0);
    if (port && (await tryPort(port, "127.0.0.1"))) return port;
  }
  throw new Error("No free port");
}

module.exports = { freePort };
