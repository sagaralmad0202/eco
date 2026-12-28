const { release, renderApi } = require("../scripts/lib/release");
const { changed, settings } = require("../scripts/release");

const NEW = "b".repeat(40);
const OLD = "a".repeat(40);
const API = "https://shop.example.test/api";
const KEY = "a-key-that-must-not-be-printed";

// A pretend shop and a pretend Render behind one `fetch`. `broken` says for each
// version what does not work in it; a rollback or release changes the version.
function world({ autoDeployTrigger = "off", broken = {}, build = "live" } = {}) {
  const state = {
    commit: OLD,
    asked: [],
    deploys: [
      { id: "dep-older", status: "deactivated", commit: { id: "9".repeat(40) }, createdAt: "2026-12-01T00:00:00Z" },
      { id: "dep-old", status: "live", commit: { id: OLD }, createdAt: "2026-12-02T00:00:00Z" },
    ],
  };
  const answer = (status, body, headers = {}) =>
    new Response(JSON.stringify(body), { status, headers: { "x-content-type-options": "nosniff", ...headers } });

  const shop = (path) => {
    const bad = broken[state.commit] ?? [];
    if (bad.includes(path.split("?")[0])) return answer(500, { success: false });
    if (path === "/health/live") return answer(200, { version: state.commit.slice(0, 7) });
    if (path === "/products?limit=1") return answer(200, { items: [{ slug: "tunic" }] });
    if (path === "/products/tunic") return answer(200, { data: { slug: "tunic" } });
    if (path === "/products/categories") return answer(200, { data: [{ id: "1" }] });
    if (path === "/users/me/profile" || path === "/admin/orders") return answer(401, { success: false });
    return answer(200, { success: true, status: "ready" });
  };

  const goLive = (deploy) => {
    for (const d of state.deploys) if (d.status === "live") d.status = "deactivated";
    deploy.status = "live";
    state.commit = deploy.commit.id;
  };
  const add = (id, commit) => {
    const createdAt = new Date(Date.UTC(2026, 11, 3, 0, state.deploys.length)).toISOString();
    const deploy = { id, status: "build_in_progress", commit: { id: commit }, createdAt };
    state.deploys.push(deploy);
    return deploy;
  };
  const render = (method, path, body) => {
    if (path === "") return answer(200, { autoDeployTrigger });
    if (method === "GET" && path.startsWith("/deploys?")) {
      return answer(200, state.deploys.map((deploy) => ({ deploy, cursor: deploy.id })));
    }
    if (method === "GET") {
      const deploy = state.deploys.find((d) => path === `/deploys/${d.id}`);
      if (deploy.status === "build_in_progress") {
        if (build === "live" || deploy.id === "dep-back") goLive(deploy);
        else deploy.status = build;
      }
      return answer(200, deploy);
    }
    if (path === "/deploys") return answer(201, add("dep-new", body.commitId));
    const target = state.deploys.find((d) => d.id === body.deployId);
    return answer(201, add("dep-back", target.commit.id));
  };

  const fetch = async (url, { method = "GET", headers = {}, body } = {}) => {
    const { host, pathname, search } = new URL(url);
    if (host === "api.render.com") {
      if (headers.authorization !== `Bearer ${KEY}`) return answer(401, { message: "unauthorized" });
      const path = `${pathname.replace("/v1/services/srv-1", "")}${search}`;
      if (method === "POST") state.asked.push(`${path} ${body}`);
      return render(method, path, body && JSON.parse(body));
    }
    return shop(`${pathname.replace("/api", "")}${search}`);
  };
  return { state, fetch, add };
}

async function run(shop, { withRender = true, ...options } = {}) {
  const lines = [];
  let clock = 0;
  const result = await release({
    api: API,
    commit: NEW,
    render: withRender ? renderApi({ key: KEY, serviceId: "srv-1", fetch: shop.fetch }) : undefined,
    log: (line) => lines.push(line),
    fetch: shop.fetch,
    sleep: async (ms) => {
      clock += ms;
      options.onSleep?.();
    },
    now: () => clock,
    ...options,
  });
  const text = lines.join("\n");
  expect(text).not.toContain(KEY);
  return { ...result, text };
}

describe("release", () => {
  test("starts the release, waits until it answers, and is content when everything works", async () => {
    const shop = world();
    const { ok, text } = await run(shop);
    expect(ok).toBe(true);
    expect(shop.state.asked).toEqual([`/deploys {"commitId":"${NEW}"}`]);
    expect(shop.state.commit).toBe(NEW);
    expect(text).toContain("The release is live and works.");
  });

  test("goes back to the version that was live before when the release broke something", async () => {
    const shop = world({ broken: { [NEW]: ["/products"] } });
    const { ok, rolledBack, text } = await run(shop);
    expect({ ok, rolledBack }).toEqual({ ok: false, rolledBack: true });
    expect(shop.state.asked[1]).toBe('/rollback {"deployId":"dep-old"}');
    expect(shop.state.commit).toBe(OLD);
    expect(text).toContain("FAILED products are listed and one opens: the list answered 500");
    expect(text).toContain("The version before is live and works.");
  });

  test("does not roll back for something that already failed before, such as a database that is away", async () => {
    const shop = world({ broken: { [OLD]: ["/health/ready"], [NEW]: ["/health/ready"] } });
    const { ok, rolledBack } = await run(shop);
    expect({ ok, rolledBack }).toEqual({ ok: false, rolledBack: false });
    expect(shop.state.asked).toHaveLength(1);
    expect(shop.state.commit).toBe(NEW);
  });

  test("a build that fails leaves the old version alone", async () => {
    const shop = world({ build: "build_failed" });
    const { ok, rolledBack, text } = await run(shop);
    expect({ ok, rolledBack }).toEqual({ ok: false, rolledBack: false });
    expect(shop.state.asked).toHaveLength(1);
    expect(shop.state.commit).toBe(OLD);
    expect(text).toContain("The release did not get live (build_failed)");
  });

  test("goes back as well when the new version is live but never answers", async () => {
    const shop = world({ broken: { [NEW]: ["/health/live"] } });
    const { ok, rolledBack, text } = await run(shop);
    expect({ ok, rolledBack }).toEqual({ ok: false, rolledBack: true });
    expect(shop.state.commit).toBe(OLD);
    expect(text).toContain("it did not answer within 5 minutes");
  });

  test("goes back when Render had the broken version live before the check began", async () => {
    const shop = world({ autoDeployTrigger: "commit", broken: { [NEW]: ["/products"] } });
    shop.add("dep-auto", NEW);
    await renderApi({ key: KEY, serviceId: "srv-1", fetch: shop.fetch }).deploy("dep-auto");
    expect(shop.state.commit).toBe(NEW);
    const { ok, rolledBack } = await run(shop);
    expect({ ok, rolledBack }).toEqual({ ok: false, rolledBack: true });
    expect(shop.state.asked).toEqual(['/rollback {"deployId":"dep-old"}']);
    expect(shop.state.commit).toBe(OLD);
  });

  test("releases nothing when the backend is the same as in the live version", async () => {
    const shop = world();
    const asked = [];
    const { ok, text } = await run(shop, { changed: (from, to) => asked.push([from, to]) && false });
    expect(ok).toBe(true);
    expect(asked).toEqual([["aaaaaaa", NEW]]);
    expect(shop.state.asked).toEqual([]);
    expect(text).toContain("nothing to release");
  });

  test("one lost answer is no reason to roll back", async () => {
    const broken = { [NEW]: ["/products"] };
    const shop = world({ broken });
    const { ok } = await run(shop, {
      onSleep: () => {
        broken[NEW] = [];
      },
    });
    expect(ok).toBe(true);
    expect(shop.state.asked).toHaveLength(1);
  });

  test("waits for Render when Render starts the releases itself", async () => {
    const shop = world({ autoDeployTrigger: "commit" });
    let pushed = false;
    const { ok } = await run(shop, {
      onSleep: () => {
        if (!pushed) shop.add("dep-auto", NEW);
        pushed = true;
      },
    });
    expect(ok).toBe(true);
    expect(shop.state.asked).toEqual([]);
  });

  test("says so when both would wait for each other for ever", async () => {
    await expect(run(world({ autoDeployTrigger: "checksPass" }))).rejects.toThrow(/After CI Checks Pass/);
  });

  test("without a Render key it checks, and tells how to roll back by hand", async () => {
    const shop = world({ broken: { [NEW]: ["/products"] } });
    shop.state.commit = NEW;
    const { ok, rolledBack, text } = await run(shop, { withRender: false });
    expect({ ok, rolledBack }).toEqual({ ok: false, rolledBack: false });
    expect(text).toContain("Roll back by hand");
  });

  test("gives up when the new version never answers", async () => {
    const { ok, text } = await run(world(), { withRender: false, minutes: 2 });
    expect(ok).toBe(false);
    expect(text).toContain("it did not answer within 2 minutes");
  });

  test("a refused key is reported with Render's reason", async () => {
    const shop = world();
    const render = renderApi({ key: "wrong", serviceId: "srv-1", fetch: shop.fetch });
    await expect(run(shop, { render })).rejects.toThrow("Render refused (401): unauthorized");
  });
});

describe("settings", () => {
  test("a commit that Git does not know counts as changed", () => {
    expect(changed("0000000", "0".repeat(40))).toBe(true);
    expect(changed("HEAD", "HEAD")).toBe(false);
  });

  test("wants an address with https, a full commit id, and both Render settings or none", () => {
    expect(() => settings({})).toThrow(/RELEASE_API_URL is missing/);
    expect(() => settings({ RELEASE_API_URL: "http://shop.example.test/api" })).toThrow(/https/);
    expect(() => settings({ RELEASE_API_URL: API, RELEASE_COMMIT: "abc" })).toThrow(/full id/);
    expect(() => settings({ RELEASE_API_URL: API, RENDER_API_KEY: KEY })).toThrow(/belong together/);
    expect(settings({ RELEASE_API_URL: `${API}/`, RELEASE_COMMIT: NEW })).toEqual({ api: API, commit: NEW });
  });
});
