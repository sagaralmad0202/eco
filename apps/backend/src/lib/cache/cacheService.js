const crypto = require("crypto");
const env = require("../../config/env");
const { getRedisClient, isRedisConfigured, isRedisReady } = require("../redis");
const logger = require("../logger");
const { cacheReads } = require("../metrics");
const cacheEventEmitter = require("./cacheEventEmitter");
const memory = require("./memoryStore");

// Values are kept in Redis, which all servers share. While there is no Redis, or
// it does not answer, they are kept in the memory of this server (memoryStore.js),
// so the shop stays quick and nobody notices.

/**
 * Cache metrics for operational observability
 */
const cacheMetrics = {
  hits: 0,
  misses: 0,
  sets: 0,
  deletes: 0,
  errors: 0,
};

/**
 * In-flight promise map for single-flight / cache stampede protection.
 * When multiple requests miss the same key simultaneously, only the first request
 * hits the database. Subsequent requests await the first request's promise.
 */
const inFlightPromises = new Map();

// ------------------------------- versions ----------------------------------

// Every group of keys (cache:<group>:…) has a version that changes with each
// deletion in it. It answers "has anything changed since I began reading?":
// without it, data that was read just before a change could be stored just
// after it, and the shop would show the old price until the entry runs out.
const localVersions = new Map();
const groupOf = (key) => key.split(":")[1] ?? "";
const versionKey = (group) => `cache:version:${group}`;

/** Changes whenever something in this group was deleted, by any server that shares the Redis. */
async function versionOf(group) {
  const local = localVersions.get(group) ?? 0;
  const client = usableRedis();
  if (!client) return `memory.${local}`;
  try {
    await deleteMissed();
    return `${(await client.get(versionKey(group))) ?? "none"}.${local}`;
  } catch {
    return `memory.${local}`;
  }
}

function usableRedis() {
  const client = getRedisClient();
  return client && isRedisReady() ? client : null;
}

// ------------------------- deletions Redis missed ---------------------------

// While Redis is away, prices and stock still change. What should have been
// deleted meanwhile is deleted before Redis is read again.
const MAX_MISSED = 500;
let missed = new Set();
let deletingMissed = null;

function rememberMissed(pattern) {
  missed.add(pattern);
  // Too many to remember one by one: everything in their groups goes instead.
  if (missed.size > MAX_MISSED) missed = new Set([...missed].map((key) => `cache:${groupOf(key)}:*`));
}

function deleteMissed() {
  if (missed.size && !deletingMissed) {
    const patterns = [...missed];
    missed.clear();
    deletingMissed = Promise.all(patterns.map((pattern) => deleteFromRedis(pattern).catch(() => rememberMissed(pattern))))
      .finally(() => {
        deletingMissed = null;
      });
  }
  return deletingMissed;
}

async function deleteFromRedis(pattern) {
  const client = usableRedis();
  if (!client) throw new Error("Redis is not available");
  // First the version: from here on, nobody stores what was read before.
  await client.set(versionKey(groupOf(pattern)), crypto.randomUUID());
  if (!pattern.includes("*")) return client.del(pattern);

  // SCAN instead of KEYS, which would stop Redis for everybody else meanwhile.
  let cursor = "0";
  let deleted = 0;
  do {
    const [nextCursor, keys] = await client.scan(cursor, "MATCH", pattern, "COUNT", 100);
    cursor = String(nextCursor);
    if (keys?.length) {
      deleted += typeof client.unlink === "function" ? await client.unlink(...keys) : await client.del(...keys);
    }
  } while (cursor !== "0");
  return deleted;
}

// ------------------------------- basics ------------------------------------

/**
 * Calculate TTL with optional jitter (+/- 10%) to prevent simultaneous cache expirations
 * (thundering herd problem).
 */
function calculateJitteredTtl(ttlSeconds, useJitter = true) {
  if (!useJitter || ttlSeconds <= 10) return ttlSeconds;
  const jitterRange = Math.floor(ttlSeconds * 0.1);
  const jitter = Math.floor(Math.random() * (jitterRange * 2 + 1)) - jitterRange;
  return Math.max(1, ttlSeconds + jitter);
}

/**
 * Safely parse JSON from the cache
 */
function safeJsonParse(data) {
  if (data === null || data === undefined) return null;
  try {
    return JSON.parse(data);
  } catch (err) {
    logger.warn({ err: err.message }, "Failed to parse cached JSON, treating as cache miss");
    return null;
  }
}

/**
 * Safely serialize value to JSON for storage
 */
function safeJsonStringify(value) {
  try {
    return JSON.stringify(value);
  } catch (err) {
    logger.warn({ err: err.message }, "Failed to serialize value for cache storage");
    return null;
  }
}

function record(type, key, started, more, options = {}) {
  cacheEventEmitter.recordEvent({
    type,
    key,
    durationMs: performance.now() - started,
    caller: options.caller || null,
    correlationId: options.correlationId || null,
    ...more,
  });
}

function recordFailure(operation, key, started, err) {
  cacheMetrics.errors++;
  record("CACHE_ERROR", key, started, { details: { error: err.message, operation } });
  logger.warn({ err: err.message, key, operation }, "Redis did not answer; carrying on without it");
}

/**
 * Get cached item by key. Returns null when it is not there.
 */
async function get(key, options = {}) {
  if (!env.CACHE_ENABLED) return null;
  const started = performance.now();
  const client = usableRedis();
  let raw;
  try {
    if (client) await deleteMissed();
    raw = client ? await client.get(key) : memory.get(key);
  } catch (err) {
    recordFailure("get", key, started, err);
    raw = memory.get(key);
  }

  const value = safeJsonParse(raw);
  if (value === null) {
    cacheMetrics.misses++;
    cacheReads.inc({ result: "miss" });
    record("CACHE_MISS", key, started, { source: "database" }, options);
    return null;
  }
  cacheMetrics.hits++;
  cacheReads.inc({ result: "hit" });
  record("CACHE_HIT", key, started, { source: "cache", details: { size: raw.length } }, options);
  return value;
}

/**
 * Set cached item with TTL in seconds.
 * Silently catches errors to preserve system availability.
 */
async function set(key, value, ttlSeconds = 300, options = {}) {
  if (!env.CACHE_ENABLED) return false;
  const serialized = safeJsonStringify(value);
  if (serialized === null || serialized === undefined) return false;

  let ttl = calculateJitteredTtl(ttlSeconds, options.jitter !== false);
  const started = performance.now();
  const client = usableRedis();
  try {
    if (client) await client.setex(key, ttl, serialized);
    else ttl = memory.set(key, serialized, ttl);
  } catch (err) {
    recordFailure("setex", key, started, err);
    ttl = memory.set(key, serialized, ttl);
  }
  if (!ttl) return false;

  cacheMetrics.sets++;
  record("CACHE_SET", key, started, { ttl, source: "database", details: { size: serialized.length } }, options);
  return true;
}

/**
 * Deletes one key, or every key that fits a pattern.
 * @param {"CACHE_DELETE" | "CACHE_INVALIDATE"} type - what the monitor shows
 * @returns {Promise<number | null>} how many; null when Redis missed it (it is told later)
 */
async function remove(type, pattern, options) {
  const started = performance.now();
  const group = groupOf(pattern);
  localVersions.set(group, (localVersions.get(group) ?? 0) + 1);
  // Always from both: this server may have used its own memory a moment ago.
  let deleted = memory.removePattern(pattern);
  if (isRedisConfigured()) {
    try {
      deleted += await deleteFromRedis(pattern);
    } catch (err) {
      rememberMissed(pattern);
      recordFailure(type === "CACHE_DELETE" ? "del" : "delPattern", pattern, started, err);
      return null;
    }
  }
  cacheMetrics.deletes += deleted;
  record(type, pattern, started, { count: deleted, details: options.details }, options);
  return deleted;
}

/**
 * Delete a specific cache key. Returns false when Redis could not be reached;
 * the key is then deleted as soon as it can be.
 */
async function del(key, options = {}) {
  return (await remove("CACHE_DELETE", key, options)) !== null;
}

/**
 * Invalidate keys matching a pattern, such as "cache:products:list:*".
 */
async function delPattern(pattern, options = {}) {
  return (await remove("CACHE_INVALIDATE", pattern, options)) !== null;
}

/**
 * Cache-Aside Helper with Single-Flight / Stampede Protection
 *
 * @param {string} key - Cache key
 * @param {number} ttlSeconds - Time-to-live in seconds
 * @param {Function} fetchFn - Database query function executed on cache miss
 * @param {Object} [options] - Optional settings (e.g. { jitter: true, caller: 'listProducts' })
 */
async function wrap(key, ttlSeconds, fetchFn, options = {}) {
  const cached = await get(key, options);
  if (cached !== null) return cached;

  // Requests that miss the same key at the same time share one query. The local
  // version keeps a request after a change from sharing a query from before it.
  const group = groupOf(key);
  const flight = `${localVersions.get(group) ?? 0}|${key}`;
  if (!inFlightPromises.has(flight)) {
    const fetching = (async () => {
      const before = await versionOf(group);
      const fresh = await fetchFn();
      if (fresh !== undefined && fresh !== null && before === (await versionOf(group))) {
        await set(key, fresh, ttlSeconds, options);
      }
      return fresh;
    })().finally(() => inFlightPromises.delete(flight));
    inFlightPromises.set(flight, fetching);
  }
  return inFlightPromises.get(flight);
}

/**
 * Operational stats / telemetry
 */
function getMetrics() {
  const totalQueries = cacheMetrics.hits + cacheMetrics.misses;
  const hitRatio = totalQueries > 0 ? (cacheMetrics.hits / totalQueries).toFixed(4) : "0.0000";

  return {
    ...cacheMetrics,
    totalQueries,
    hitRatio: parseFloat(hitRatio),
    isReady: isRedisReady(),
    // Where values are kept right now.
    store: !env.CACHE_ENABLED ? "off" : usableRedis() ? "redis" : "memory",
  };
}

function resetMetricsForTesting() {
  cacheMetrics.hits = 0;
  cacheMetrics.misses = 0;
  cacheMetrics.sets = 0;
  cacheMetrics.deletes = 0;
  cacheMetrics.errors = 0;
  inFlightPromises.clear();
  cacheEventEmitter.resetForTesting();
}

async function clearCacheForTesting() {
  resetMetricsForTesting();
  memory.clear();
  missed.clear();
  const client = getRedisClient();
  if (client && typeof client.flushdb === "function") {
    await client.flushdb();
  }
}

module.exports = {
  get,
  set,
  del,
  delPattern,
  wrap,
  remove,
  versionOf,
  getMetrics,
  calculateJitteredTtl,
  resetMetricsForTesting,
  clearCacheForTesting,
};
