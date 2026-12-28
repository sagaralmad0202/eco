// The rate limits of slidingWindow.lua and loginAttempts.lua without Redis.
//
// Used only when no REDIS_URL is set. The rules are the same, but the counters
// belong to this one process: they start again after a restart, and two servers
// would count separately. That is right for one server and still far better than
// no limit. With several servers, set REDIS_URL.
//
// Change the Lua scripts and this file together: tests/memoryRateLimiter.test.js
// runs the same random operations through both and compares every answer.

// Enough for everybody who visits a small shop in an hour. When it is full, the
// entry that was used longest ago makes room.
const MAX_KEYS = 50_000;
const SWEEP_MS = 60_000;

const windows = new Map(); // key -> { times, expiresAt }
const accounts = new Map(); // key -> state of one account's sign-ins

function remember(map, key, entry) {
  map.delete(key); // to the end: used just now
  map.set(key, entry);
  if (map.size > MAX_KEYS) map.delete(map.keys().next().value);
}

const sweeper = setInterval(() => {
  const now = Date.now();
  for (const map of [windows, accounts]) {
    for (const [key, entry] of map) if (entry.expiresAt <= now) map.delete(key);
  }
}, SWEEP_MS);
sweeper.unref();

const seconds = (ms) => Math.ceil(ms / 1000);

/** Same answer as slidingWindow.lua. */
function hitWindow(key, limit, windowMs) {
  const now = Date.now();
  const times = (windows.get(key)?.times ?? []).filter((time) => time > now - windowMs);
  const allowed = times.length < limit;
  if (allowed) times.push(now);
  remember(windows, key, { times, expiresAt: times[times.length - 1] + windowMs });
  const nextSlot = times[0] + windowMs;
  return {
    allowed,
    remaining: Math.max(0, limit - times.length),
    retryAfter: allowed ? 0 : Math.max(1, seconds(nextSlot - now)),
    resetTime: seconds(nextSlot),
  };
}

/**
 * Same answer as loginAttempts.lua, where the rules are explained.
 * @param {"acquire" | "success" | "failure" | "release"} operation
 */
function loginAttempt(operation, { key, limit, windowMs, cooldownMs, leaseMs, reservationId, generation }) {
  const now = Date.now();
  const state = accounts.get(key) ?? { generation: null, failures: 0, windowStart: 0, blockedUntil: 0, pending: new Map() };
  const byExpiry = () => [...state.pending].sort((a, b) => a[1] - b[1]);

  const advance = (at) => {
    if (state.blockedUntil > 0) {
      if (state.blockedUntil <= at) Object.assign(state, { failures: 0, windowStart: 0, blockedUntil: 0 });
    } else if (state.windowStart > 0 && state.windowStart + windowMs <= at) {
      Object.assign(state, { failures: 0, windowStart: 0 });
    }
  };
  const addFailure = (at) => {
    advance(at);
    if (state.blockedUntil > at) return;
    if (state.failures === 0) state.windowStart = at;
    state.failures += 1;
    if (state.failures >= limit) state.blockedUntil = at + cooldownMs;
  };

  // Attempts that never came back count as failures, in the order they ran out.
  for (const [id, expiresAt] of byExpiry()) {
    if (expiresAt > now) continue;
    state.pending.delete(id);
    addFailure(expiresAt);
  }
  advance(now);

  const save = () => {
    if (state.failures === 0 && state.pending.size === 0 && state.blockedUntil === 0) {
      accounts.delete(key);
      state.generation = null;
      return;
    }
    let expiresAt = state.blockedUntil;
    if (state.failures > 0) expiresAt = Math.max(expiresAt, state.windowStart + windowMs);
    for (const until of state.pending.values()) {
      expiresAt = Math.max(expiresAt, until + Math.max(windowMs, cooldownMs));
    }
    remember(accounts, key, Object.assign(state, { expiresAt }));
  };

  const nextSlot = () => {
    if (state.blockedUntil > now) return state.blockedUntil;
    if (state.failures + state.pending.size < limit) return state.failures > 0 ? state.windowStart + windowMs : now;
    let failures = state.failures;
    let start = state.windowStart;
    for (const [, expiresAt] of byExpiry()) {
      if (failures > 0 && start + windowMs <= expiresAt) return start + windowMs;
      if (failures === 0) start = expiresAt;
      failures += 1;
      if (failures >= limit) return expiresAt + cooldownMs;
    }
    return Math.max(now, start + windowMs);
  };

  const answer = (allowed) => {
    const next = nextSlot();
    return {
      allowed,
      remaining: Math.max(0, limit - state.failures - state.pending.size),
      retryAfter: allowed ? 0 : Math.max(1, seconds(next - now)),
      resetTime: seconds(next),
      generation: state.generation ?? "",
    };
  };

  if (operation !== "acquire") {
    const known = state.generation === generation && state.pending.delete(reservationId);
    if (known && operation === "success") Object.assign(state, { failures: 0, windowStart: 0, blockedUntil: 0 });
    if (known && operation === "failure") addFailure(now);
    save();
    return answer(known);
  }

  if (state.blockedUntil > now || state.failures + state.pending.size >= limit) {
    save();
    return answer(false);
  }
  if (state.failures === 0 && state.pending.size === 0) state.generation = null;
  state.generation ??= generation;
  state.pending.set(reservationId, now + leaseMs);
  save();
  return answer(true);
}

function clearForTesting() {
  windows.clear();
  accounts.clear();
}

module.exports = { hitWindow, loginAttempt, clearForTesting, MAX_KEYS };
