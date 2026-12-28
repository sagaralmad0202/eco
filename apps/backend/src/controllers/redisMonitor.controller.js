const asyncHandler = require("../utils/asyncHandler");
const ApiError = require("../utils/ApiError");
const { cacheEventEmitter, cacheInspector } = require("../lib/cache");
const { visitorAddress } = require("../utils/visitorAddress");

/**
 * Live Redis Monitoring Controller
 *
 * Exposes real-time telemetry, SCAN-based key inspection, historical metrics,
 * and audited cache management actions for system administrators.
 */

/**
 * GET /api/admin/redis/overview
 * Live high-level status, counters, memory stats, and Redis server information
 */
const getOverview = asyncHandler(async (req, res) => {
  const metrics = await cacheInspector.getOverviewMetrics();
  res.json({ success: true, data: metrics });
});

/**
 * GET /api/admin/redis/events
 * Real-time Server-Sent Events (SSE) stream of live cache operations
 */
const streamEvents = (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  // Send initial handshake
  res.write(
    `event: connected\ndata: ${JSON.stringify({
      message: "Connected to Redis live activity feed",
      timestamp: new Date().toISOString(),
    })}\n\n`,
  );

  cacheEventEmitter.addSseClient(res);
};

/**
 * GET /api/admin/redis/events/recent
 * Returns bounded history of recent cache operations
 */
const getRecentEvents = asyncHandler(async (req, res) => {
  const events = cacheEventEmitter.getRecentEvents(req.query);

  res.json({
    success: true,
    count: events.length,
    data: events,
  });
});

/**
 * GET /api/admin/redis/keys
 * SCAN-based incremental key discovery with pagination
 */
const getKeys = asyncHandler(async (req, res) => {
  const { type, ...page } = req.query;
  const result = await cacheInspector.scanKeys({ ...page, typeFilter: type });

  res.json({ success: true, ...result });
});

/**
 * GET /api/admin/redis/keys/:key
 * Deep inspection of a single Redis key and its structure
 */
const inspectKey = asyncHandler(async (req, res) => {
  const result = await cacheInspector.inspectKey(req.params.key);
  if (!result.found && result.error) {
    throw ApiError.badRequest(result.error);
  }

  res.json({ success: true, data: result });
});

/**
 * GET /api/admin/redis/lifecycle/:key
 * Retrieve recorded cache lifecycle timeline for a specific key
 */
const getKeyLifecycle = asyncHandler(async (req, res) => {
  const { key } = req.params;
  const history = cacheEventEmitter.getKeyLifecycle(key);
  const currentKeyInfo = await cacheInspector.inspectKey(key);

  res.json({
    success: true,
    data: {
      key,
      isCurrentlyCached: currentKeyInfo.found,
      currentTtl: currentKeyInfo.ttl,
      type: currentKeyInfo.type,
      history,
    },
  });
});

/**
 * GET /api/admin/redis/analytics
 * Bounded historical time-series analytics (hits, misses, hit ratio, latency, throughput)
 */
const getAnalytics = asyncHandler(async (req, res) => {
  const { range } = req.query;
  const timeSeries = cacheEventEmitter.getTimeSeriesMetrics(range);
  const overview = await cacheInspector.getOverviewMetrics();

  res.json({
    success: true,
    data: {
      range,
      overview: overview.cache,
      memory: overview.memory,
      timeSeries,
    },
  });
});

/**
 * POST /api/admin/redis/keys/delete
 * Delete an individual cache key with administrative auditing
 */
const deleteKey = asyncHandler(async (req, res) => {
  const { key } = req.body;
  const audit = {
    userId: req.user?.id,
    email: req.user?.email || "admin",
    ip: visitorAddress(req),
  };

  const result = await cacheInspector.deleteKey(key, audit);
  res.json({ success: true, ...result });
});

/**
 * POST /api/admin/redis/keys/invalidate
 * Safely invalidate keys matching an approved pattern with administrative auditing
 */
const invalidatePattern = asyncHandler(async (req, res) => {
  const { pattern } = req.body;
  const audit = {
    userId: req.user?.id,
    email: req.user?.email || "admin",
    ip: visitorAddress(req),
  };

  try {
    const result = await cacheInspector.invalidatePattern(pattern, audit);
    res.json({ success: true, ...result });
  } catch (err) {
    throw ApiError.badRequest(err.message);
  }
});

module.exports = {
  getOverview,
  streamEvents,
  getRecentEvents,
  getKeys,
  inspectKey,
  getKeyLifecycle,
  getAnalytics,
  deleteKey,
  invalidatePattern,
};
