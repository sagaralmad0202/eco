// Looks for real keys and passwords in the files that are, or could be, committed.
//
//   npm run check:secrets
//
// The repository is public, so a key in it is a key everybody has. CI runs this
// for every push. A finding is printed as file, line and kind, never as the
// secret itself. A key that was pushed once must be replaced at its provider:
// deleting the line does not take it out of the history.
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const KEYS = [
  ["private key", /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/],
  ["AWS access key", /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
  ["Google API key", /\bAIza[0-9A-Za-z_-]{35}/],
  ["Google OAuth secret", /\bGOCSPX-[0-9A-Za-z_-]{20,}/],
  ["Razorpay live key", /\brzp_live_[0-9A-Za-z]{10,}/],
  ["Stripe secret key", /\b[rs]k_live_[0-9A-Za-z]{20,}/],
  ["Neon password", /\bnpg_[0-9A-Za-z]{10,}/],
  ["Brevo key", /\bx(?:smtp|key)sib-[0-9a-f]{40,}/],
  ["Render API key", /\brnd_[0-9A-Za-z]{20,}/],
  ["Netlify token", /\bnfp_[0-9A-Za-z]{30,}/],
  ["GitHub token", /\b(?:gh[oprsu]_[0-9A-Za-z]{36,}|github_pat_[0-9A-Za-z_]{60,})/],
  ["Slack token", /\bxox[abeoprs]-[0-9A-Za-z-]{20,}/],
  ["Cloudinary URL", /\bcloudinary:\/\/\d+:[0-9A-Za-z_-]{10,}@/],
];

// scheme://user:password@host, for a database, Redis or a queue.
const CONNECTION = /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|rediss?|amqps?):\/\/[^\s:@/"'`]*:([^\s@/"'`]+)@([^\s/"'`:?]+)/g;
const LOCAL_HOST = /^(?:localhost|127\.0\.0\.1|\[::1\]|[a-z]+|.*\.(?:example|test|local)|(?:.*\.)?example\.(?:com|org|net|test))$/i;

// NAME=value in an .env file, where the name says that the value is private.
const PRIVATE_SETTING = /^\s*(?:export\s+)?([A-Z][A-Z0-9_]*(?:SECRET|PASSWORD|PASS|TOKEN|PRIVATE_KEY|API_KEY|ACCESS_KEY)[A-Z0-9_]*)\s*=\s*["']?([^"'\s#]+)/;

const PLACEHOLDER = /^(?:replace|your|change|example|placeholder|test|user|pass(?:word|wd)?$|pwd$|secret$|x{3,}|\*+|<|\$|\{|\.{3}|p$)/i;

/** @returns {{ line: number, kind: string }[]} what one file contains; never the value */
function findSecrets(file, text) {
  const settings = /^\.env(?:\.|$)/.test(path.basename(file));
  const found = [];
  text.split("\n").forEach((content, index) => {
    const add = (kind) => found.push({ line: index + 1, kind });
    for (const [kind, pattern] of KEYS) if (pattern.test(content)) add(kind);
    for (const [, password, host] of content.matchAll(CONNECTION)) {
      if (!PLACEHOLDER.test(password) && !LOCAL_HOST.test(host)) add("connection string with a password");
    }
    const [, name, value] = (settings && content.match(PRIVATE_SETTING)) || [];
    if (name && !PLACEHOLDER.test(value)) add(`value for ${name}`);
  });
  return found;
}

function main() {
  const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const root = git("rev-parse", "--show-toplevel").trim();
  // Also new files that are not committed yet, but not what .gitignore keeps out.
  const files = git("-C", root, "ls-files", "-z", "--cached", "--others", "--exclude-standard").split("\0");

  let checked = 0;
  let problems = 0;
  for (const file of new Set(files.filter(Boolean))) {
    let content;
    try {
      content = fs.readFileSync(path.join(root, file));
    } catch {
      continue; // deleted, but the deletion is not committed yet
    }
    if (content.subarray(0, 8000).includes(0)) continue; // a picture or another binary file
    checked += 1;
    for (const { line, kind } of findSecrets(file, content.toString("utf8"))) {
      console.error(`${file}:${line}  ${kind}`);
      problems += 1;
    }
  }
  console.log(problems ? `${problems} possible secret(s) in ${checked} files.` : `No secrets in ${checked} files.`);
  process.exitCode = problems ? 1 : 0;
}

if (require.main === module) main();

module.exports = { findSecrets };
