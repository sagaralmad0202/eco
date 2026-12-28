// Releases a commit to Render, checks the live shop, and goes back to the
// version before when the release broke something. GitHub runs this after all
// tests have passed (.github/workflows/ci.yml). By hand:
//
//   npm run release:check        checks the version that is live, changes nothing
//
// Settings (environment):
//   RELEASE_API_URL     address of the API, such as https://<service>.onrender.com/api
//   RELEASE_COMMIT      the full id of the commit that has to get live. Without it: only the checks.
//   RENDER_API_KEY and RENDER_SERVICE_ID
//                       let this script start the release and roll it back.
//                       Without them it only waits for the release and checks it.
//
// It never touches the database. Everything about releases:
// docs/architecture/DEPLOYMENT_AND_ROLLBACK.md.
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const { setTimeout: sleep } = require("node:timers/promises");

const { release, renderApi } = require("./lib/release");

function settings(env) {
  const { RELEASE_API_URL, RELEASE_COMMIT, RENDER_API_KEY, RENDER_SERVICE_ID } = env;
  if (!RELEASE_API_URL) throw new Error("RELEASE_API_URL is missing: the address of the API, ending in /api");
  const url = new URL(RELEASE_API_URL);
  if (url.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(url.hostname)) {
    throw new Error("RELEASE_API_URL must start with https://");
  }
  if (RELEASE_COMMIT && !/^[0-9a-f]{40}$/.test(RELEASE_COMMIT)) {
    throw new Error("RELEASE_COMMIT must be the full id of a commit (40 characters)");
  }
  if (Boolean(RENDER_API_KEY) !== Boolean(RENDER_SERVICE_ID)) {
    throw new Error("RENDER_API_KEY and RENDER_SERVICE_ID belong together: set both or none");
  }
  return {
    api: RELEASE_API_URL.replace(/\/+$/, ""),
    commit: RELEASE_COMMIT || undefined,
    render: RENDER_API_KEY ? renderApi({ key: RENDER_API_KEY, serviceId: RENDER_SERVICE_ID, fetch }) : undefined,
  };
}

/** Do two commits differ in apps/backend? When Git does not know one of them: yes. */
const changed = (from, to) =>
  spawnSync("git", ["diff", "--quiet", from, to, "--", "."], { cwd: path.join(__dirname, "..") }).status !== 0;

if (require.main === module) {
  const log = (line) => console.log(line);
  Promise.resolve()
    .then(() => release({ ...settings(process.env), changed, log, fetch, sleep }))
    .then(({ ok }) => {
      process.exitCode = ok ? 0 : 1;
    })
    .catch((err) => {
      log(err.message);
      process.exitCode = 1;
    });
}

module.exports = { changed, settings };
