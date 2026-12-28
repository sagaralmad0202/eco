// The steps of a release: start it, wait for it, check it, and go back to the
// version before when it broke something. scripts/release.js runs them.
// Only Node's own modules, so that no installed package comes near the Render key.

// The free server sleeps when nobody visits. Waking it takes about a minute.
const WAKE_UP_MS = 100_000;
const ANSWER_MS = 20_000;

const reasonOf = (err) => (err.name === "TimeoutError" ? "no answer in time" : err.cause?.code || err.message);

/** Reads from the API. `body` is null when the answer is not JSON. */
async function read(api, path, { fetch, limitMs = ANSWER_MS }) {
  const res = await fetch(`${api}${path}`, {
    headers: { "user-agent": "eco-release-check", "cache-control": "no-cache" },
    signal: AbortSignal.timeout(limitMs),
  });
  return { status: res.status, headers: res.headers, body: await res.json().catch(() => null) };
}

const must = (fine, reason) => {
  if (!fine) throw new Error(reason);
};

// What a customer or an attacker would notice first. Everything here only
// reads: it runs against the real shop.
const CHECKS = [
  {
    name: "the server and its database answer",
    run: async (get) => {
      const { status, body } = await get("/health/ready");
      must(status === 200, `${status} ${body?.status ?? ""} ${body?.database ?? ""}`.trim());
    },
  },
  {
    name: "products are listed and one opens",
    run: async (get) => {
      const list = await get("/products?limit=1");
      must(list.status === 200 && list.body?.items?.length, `the list answered ${list.status}`);
      const { slug } = list.body.items[0];
      const one = await get(`/products/${encodeURIComponent(slug)}`);
      must(one.status === 200 && one.body?.data?.slug === slug, `the product answered ${one.status}`);
    },
  },
  {
    name: "the departments are listed",
    run: async (get) => {
      const { status, body } = await get("/products/categories");
      must(status === 200 && body?.data?.length, `${status}`);
    },
  },
  {
    name: "accounts and the admin area need a sign-in",
    run: async (get) => {
      for (const path of ["/users/me/profile", "/admin/orders"]) {
        const { status } = await get(path);
        must(status === 401, `${path} answered ${status}`);
      }
    },
  },
  {
    name: "answers carry the protective headers",
    run: async (get) => {
      const { headers } = await get("/products?limit=1");
      must(headers.get("x-content-type-options") === "nosniff", "x-content-type-options is missing");
      must(!headers.get("x-powered-by"), "x-powered-by names the software");
    },
  },
];

/**
 * What fails is asked again twice: one lost answer is no reason to roll back.
 * @returns {Promise<{ name: string, error: string | null, ms: number }[]>}
 */
async function runChecks({ api, fetch, sleep, rounds = 3 }) {
  // Wakes a sleeping server, so that the first check does not pay for it.
  await read(api, "/health", { fetch, limitMs: WAKE_UP_MS }).catch(() => {});
  const results = CHECKS.map(({ name }) => ({ name, error: "not checked", ms: 0 }));
  for (let round = 1; ; round++) {
    for (const [i, { run }] of CHECKS.entries()) {
      if (!results[i].error) continue;
      const started = Date.now();
      results[i].error = await run((path) => read(api, path, { fetch })).then(() => null, reasonOf);
      results[i].ms = Date.now() - started;
    }
    if (round === rounds || results.every(({ error }) => !error)) return results;
    await sleep(5_000);
  }
}

/** The part of https://api-docs.render.com that a release needs. */
function renderApi({ key, serviceId, fetch }) {
  const call = async (method, path, body) => {
    const res = await fetch(`https://api.render.com/v1/services/${encodeURIComponent(serviceId)}${path}`, {
      method,
      headers: { authorization: `Bearer ${key}`, accept: "application/json", "content-type": "application/json" },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error(`Render refused (${res.status}): ${data?.message ?? "no reason given"}`);
    return data;
  };
  return {
    service: () => call("GET", ""),
    /** The newest first. */
    deploys: async () =>
      (await call("GET", "/deploys?limit=50"))
        .map(({ deploy }) => deploy)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
    deploy: (id) => call("GET", `/deploys/${encodeURIComponent(id)}`),
    start: (commitId) => call("POST", "/deploys", { commitId }),
    rollback: (deployId) => call("POST", "/rollback", { deployId }),
  };
}

const ENDED_BADLY = ["build_failed", "update_failed", "pre_deploy_failed", "canceled", "deactivated"];

/** Asks again and again until `ask` returns something. A question that fails is asked again as well. */
async function until(ask, { minutes, sleep, now, every = 10_000 }) {
  const end = now() + minutes * 60_000;
  for (;;) {
    const answer = await ask().catch(() => null);
    if (answer) return answer;
    if (now() >= end) return null;
    await sleep(every);
  }
}

/**
 * @param {{ api: string, commit?: string, render?: ReturnType<typeof renderApi>, minutes?: number,
 *   changed?: (from: string, to: string) => boolean, log: (line: string) => void, fetch: typeof fetch,
 *   sleep: (ms: number) => Promise<void>, now?: () => number }} options
 *   Without `render` the release is only waited for and checked. Without `commit` only checked.
 *   `changed` says whether two commits differ in the backend.
 * @returns {Promise<{ ok: boolean, rolledBack?: boolean }>}
 */
async function release({ api, commit, render, changed, minutes = 20, log, fetch, sleep, now = Date.now }) {
  const time = { minutes, sleep, now };
  const check = async (title) => {
    log(title);
    const results = await runChecks({ api, fetch, sleep });
    for (const { name, error, ms } of results) {
      log(error ? `  FAILED ${name}: ${error}` : `  ok     ${name} (${ms} ms)`);
    }
    return results;
  };
  // Servers from before this check existed do not know the address: undefined.
  const liveVersion = async () => {
    const { body } = await read(api, "/health/live", { fetch, limitMs: WAKE_UP_MS });
    return /^[0-9a-f]{7}$/.test(body?.version) ? body.version : undefined;
  };
  const waitForDeploy = (id) =>
    until(async () => {
      const { status } = await render.deploy(id);
      return (status === "live" || ENDED_BADLY.includes(status)) && status;
    }, time);

  if (!commit) {
    const results = await check("The version that is live now:");
    return { ok: results.every(({ error }) => !error) };
  }

  const version = commit.slice(0, 7);
  const live = await liveVersion().catch(() => undefined);
  if (live && live !== version && changed && !changed(live, commit)) {
    log(`Nothing changed in the backend since ${live}, which is live: nothing to release.`);
    return { ok: true };
  }

  // What already failed in the version before. Not known when the new one is live already.
  let before = [];
  let previous = null;
  if (render) {
    const service = await render.service();
    const automatic = service.autoDeployTrigger ?? (service.autoDeploy === "yes" ? "commit" : "off");
    if (automatic === "checksPass") {
      throw new Error(
        'Render is set to "After CI Checks Pass", so it waits for this job, and this job waits for Render. ' +
          'Set Auto-Deploy to "Off" in Render, then this job starts the release, or remove RELEASE_API_URL in GitHub.',
      );
    }
    if (live !== version) before = await check("Before the release:");
    const deploys = await render.deploys();
    previous = deploys.find((d) => ["live", "deactivated"].includes(d.status) && d.commit?.id !== commit) ?? null;

    let own = deploys.find((d) => d.commit?.id === commit && !ENDED_BADLY.includes(d.status));
    if (!own && automatic === "off") {
      log(`Starting the release of ${version}.`);
      own = await render.start(commit);
    }
    // Render starts it on its own after a push, or has only queued it.
    const find = async () => (await render.deploys()).find((d) => d.commit?.id === commit);
    if (!own?.id) own = await until(find, { ...time, minutes: 5 });
    if (!own) throw new Error("Render did not start this release. See the Events page of the service.");

    const status = await waitForDeploy(own.id);
    if (status !== "live") {
      log(`The release did not get live (${status ?? "still running"}). The reason is in its log in Render.`);
      log("Render keeps the version before, so there is nothing to roll back.");
      return { ok: false, rolledBack: false };
    }
  }

  log(`Waiting until ${version} answers.`);
  // Once Render calls it live, it has to answer soon.
  const wait = render ? Math.min(minutes, 5) : minutes;
  const answers = await until(async () => (await liveVersion()) === version, { ...time, minutes: wait });
  if (!answers) log(`  FAILED it did not answer within ${wait} minutes`);
  if (!answers && !render) {
    log("See the Events page of the service in Render.");
    return { ok: false, rolledBack: false };
  }

  const after = answers ? await check("After the release:") : [{ name: "the new version answers", error: "no" }];
  const wasBroken = new Set(before.filter(({ error }) => error).map(({ name }) => name));
  const broken = after.filter(({ name, error }) => error && !wasBroken.has(name));
  if (after.every(({ error }) => !error)) {
    log("The release is live and works.");
    return { ok: true };
  }
  if (!broken.length) {
    log("What fails now also failed before the release, so an older version would not help: no rollback.");
    return { ok: false, rolledBack: false };
  }
  if (!render || !previous) {
    log(
      "Roll back by hand: Render > the service > Deploys > Rollback beside the version before " +
        "(docs/architecture/DEPLOYMENT_AND_ROLLBACK.md).",
    );
    return { ok: false, rolledBack: false };
  }

  log(`Going back to ${previous.commit?.id?.slice(0, 7) ?? previous.id}. The database is not touched.`);
  const back = await render.rollback(previous.id);
  const status = await waitForDeploy(back.id);
  if (status !== "live") {
    log(`The rollback did not get live (${status ?? "still running"}). Look at the service in Render now.`);
    return { ok: false, rolledBack: false };
  }
  const again = await check("After the rollback:");
  const stillBroken = again.some(({ name, error }) => error && !wasBroken.has(name));
  log(stillBroken ? "It still fails. Look at the service in Render now." : "The version before is live and works.");
  return { ok: false, rolledBack: true };
}

module.exports = { CHECKS, release, renderApi, runChecks };
