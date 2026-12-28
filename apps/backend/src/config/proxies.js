// Which addresses may say who the visitor is (Express: "trust proxy").
//
// Every proxy adds the address it saw to X-Forwarded-For, and a visitor can send
// that header too. Express reads it from the right and takes the first address
// that is not a trusted proxy. So "trusted" must mean our own proxies and
// nobody else: whoever counts as one can claim any address.
const ipaddr = require("ipaddr.js");
const env = require("./env");

const ranges = (list) => list.map((range) => ipaddr.parseCIDR(range));

// The first group that fits decides.
const KNOWN = {
  // Cloudflare Workers call other sites from here, and anybody can run one.
  // https://developers.cloudflare.com/fundamentals/reference/http-headers/
  workers: ranges(["2a06:98c0:3600::/48"]),
  proxy: ranges([
    // Not reachable from the internet: the way from the hosting's own proxy to us.
    "127.0.0.0/8",
    "10.0.0.0/8",
    "172.16.0.0/12",
    "192.168.0.0/16",
    "169.254.0.0/16",
    "100.64.0.0/10",
    "::1/128",
    "fc00::/7",
    "fe80::/10",
    // Cloudflare, which stands in front of every Render service.
    // https://www.cloudflare.com/ips-v4 and /ips-v6, read on 25 December 2026.
    "173.245.48.0/20",
    "103.21.244.0/22",
    "103.22.200.0/22",
    "103.31.4.0/22",
    "141.101.64.0/18",
    "108.162.192.0/18",
    "190.93.240.0/20",
    "188.114.96.0/20",
    "197.234.240.0/22",
    "198.41.128.0/17",
    "162.158.0.0/15",
    "104.16.0.0/13",
    "104.24.0.0/14",
    "172.64.0.0/13",
    "131.0.72.0/22",
    "2400:cb00::/32",
    "2606:4700::/32",
    "2803:f800::/32",
    "2405:b500::/32",
    "2405:8100::/32",
    "2a06:98c0::/29",
    "2c0f:f248::/32",
  ]),
};

/** Whether an address belongs to a proxy or an inner network, never to a shopper. */
function isProxyAddress(address) {
  try {
    return ipaddr.subnetMatch(ipaddr.process(address), KNOWN, "visitor") === "proxy";
  } catch {
    return false;
  }
}

/** The value for Express's "trust proxy" setting. */
function trustedProxies(setting = env.TRUST_PROXY) {
  if (setting === "false") return false;
  if (setting === "cloudflare") return isProxyAddress;
  return setting.split(",").map((entry) => entry.trim());
}

module.exports = { isProxyAddress, trustedProxies };
