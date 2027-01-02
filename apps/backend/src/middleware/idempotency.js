// ---------------------------------------------------------------------------
// Idempotency middleware
//
// Guarantees that a mutation guarded by an Idempotency-Key header executes its
// business logic at most once, regardless of network retries, load balancer
// replays, or user double-clicks.
//
// Usage:
//   const { idempotency } = require("../middleware/idempotency");
//   router.post("/", authenticate, idempotency(), validate(schema), ctrl.create);
//
// The middleware:
//   1. Reads and validates the Idempotency-Key header.
//   2. Hashes the request body (SHA-256) to detect key reuse with a different
//      payload (409 Conflict).
//   3. Atomically claims the key in PostgreSQL via INSERT ... ON CONFLICT.
//   4. For completed keys, replays the stored response without re-executing
//      the handler.
//   5. For keys stuck in PROCESSING past a lock timeout (server crash),
//      reclaims the key so a retry can succeed.
//   6. Intercepts the response to persist status + body for future replays.
//
// Storage: PostgreSQL, not Redis, on purpose. The unique (userId, key) row is
// the atomic lock AND the durable record, and expiresAt + idempotencyCleanup
// give it a TTL. A Redis SET NX EX would be faster, but a Redis restart or
// LRU eviction would silently forget a key, which is exactly when a retry
// storm creates duplicate orders. Money paths get the durable store.
//
// Concurrency: a duplicate that arrives while the first request is still
// running (double-click, client auto-retry after a timeout) WAITS for the
// first to finish and replays its response, instead of failing with 409.
// ---------------------------------------------------------------------------

const { createHash } = require("crypto");
const prisma = require("../lib/prisma");
const logger = require("../lib/logger");
const ApiError = require("../utils/ApiError");

// Keys older than this are eligible for cleanup.
const DEFAULT_TTL_HOURS = 24;

// A PROCESSING record older than this is treated as abandoned (server crash).
const LOCK_TIMEOUT_MS = 60_000;

// Maximum length of a client-supplied idempotency key.
const MAX_KEY_LENGTH = 256;

// Matches UUIDs, ULIDs, nanoids and other URL-safe random strings.
const KEY_PATTERN = /^[\w.~-]{8,256}$/;

/**
 * Stable JSON: object keys sorted at every depth, so semantically identical
 * payloads always hash the same regardless of key order. (The previous
 * JSON.stringify(body, sortedTopLevelKeys) dropped every NESTED key that was
 * not also a top-level key, so { address: { city: "A" } } and
 * { address: { city: "B" } } hashed identically.) For flat bodies the output
 * is byte-for-byte the same as before, so keys stored before this change
 * still match.
 */
function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object" && !(value instanceof Date)) {
    const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function hashRequestBody(body) {
  return createHash("sha256").update(canonicalJson(body ?? {})).digest("hex");
}

/**
 * Attempts an atomic INSERT of a new idempotency record. If the (userId, key)
 * pair already exists, returns the existing row without modifying it.
 *
 * This uses raw SQL because Prisma's `upsert` is not truly atomic under
 * concurrent inserts — two transactions can both read "not found" and then
 * both attempt to insert, with one failing on the unique constraint. The
 * native INSERT ... ON CONFLICT DO NOTHING + a follow-up SELECT is safe.
 */
async function atomicClaimOrFetch({
  key,
  userId,
  requestPath,
  requestHash,
  expiresAt,
}) {
  // Try to insert. ON CONFLICT DO NOTHING means a concurrent insert for the
  // same (userId, key) silently becomes a no-op rather than throwing.
  const insertCount = await prisma.$executeRaw`
    INSERT INTO "idempotency_keys" ("id", "key", "userId", "requestPath", "requestHash", "status", "createdAt", "updatedAt", "expiresAt")
    VALUES (gen_random_uuid(), ${key}, ${userId}::uuid, ${requestPath}, ${requestHash}, 'PROCESSING', timezone('UTC', now()), timezone('UTC', now()), ${expiresAt})
    ON CONFLICT ("userId", "key") DO NOTHING`;

  // Whether we just inserted or the row already existed, fetch it.
  const rows = await prisma.$queryRaw`
    SELECT "id", "key", "userId", "requestPath", "requestHash",
           "status"::"text" AS "status", "responseStatus", "responseBody",
           "createdAt", "updatedAt", "expiresAt"
    FROM "idempotency_keys"
    WHERE "userId" = ${userId}::uuid AND "key" = ${key}`;

  if (!rows[0]) return null;

  return {
    ...rows[0],
    isNewClaim: insertCount > 0,
  };
}

/**
 * Reclaims a stale PROCESSING record so a retry after a server crash can
 * re-execute the business logic. Only succeeds if the record is still in
 * PROCESSING and its updatedAt is old enough (lock expired).
 */
async function reclaimStaleRecord(id, requestHash, lockCutoff) {
  const result = await prisma.$executeRaw`
    UPDATE "idempotency_keys"
    SET "status" = 'PROCESSING', "updatedAt" = timezone('UTC', now())
    WHERE "id" = ${id}::uuid
      AND "status" = 'PROCESSING'
      AND "requestHash" = ${requestHash}
      AND "updatedAt" < ${lockCutoff}`;
  return result > 0;
}

/**
 * Persists the handler's response so future retries replay it.
 */
async function completeIdempotencyRecord(id, responseStatus, responseBody) {
  await prisma.idempotencyKey.update({
    where: { id },
    data: {
      status: "COMPLETED",
      responseStatus,
      responseBody: responseBody ?? undefined,
    },
  });
}

/**
 * Marks a failed request so the key can be retried.
 */
async function failIdempotencyRecord(id) {
  try {
    await prisma.idempotencyKey.update({
      where: { id },
      data: { status: "FAILED" },
    });
  } catch (err) {
    // Non-fatal: the key will eventually expire or be reclaimed.
    logger.warn({ err, idempotencyId: id }, "idempotency.fail_record_error");
  }
}

/**
 * Deletes a FAILED record so the same key can be retried cleanly from scratch.
 * Deletion (rather than update-back-to-PROCESSING) avoids any ambiguity about
 * whether a record represents the current attempt or a stale one.
 */
async function deleteFailedRecord(id) {
  try {
    await prisma.idempotencyKey.deleteMany({
      where: { id, status: "FAILED" },
    });
  } catch (err) {
    logger.warn({ err, idempotencyId: id }, "idempotency.delete_failed_error");
  }
}

/** Current status of a record, or null if it was deleted. */
async function readRecord(id) {
  const rows = await prisma.$queryRaw`
    SELECT "id", "status"::"text" AS "status", "responseStatus", "responseBody", "updatedAt"
    FROM "idempotency_keys" WHERE "id" = ${id}::uuid`;
  return rows[0] ?? null;
}

/**
 * Wait (bounded) for an in-flight request with the same key to finish.
 * Returns the settled record, or the still-PROCESSING one if time ran out.
 */
async function waitForSettled(record, waitMs, pollMs = 150) {
  const deadline = Date.now() + waitMs;
  let current = record;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, pollMs));
    current = await readRecord(record.id);
    if (!current || current.status !== "PROCESSING") return current;
  }
  return current;
}

function inProgressError() {
  const err = new ApiError(
    409,
    "Your previous attempt is still being processed. Please wait a moment.",
    undefined,
    "IDEMPOTENCY_IN_PROGRESS",
  );
  err.retryAfter = 2;
  return err;
}

// ---------------------------------------------------------------------------
// Express middleware factory
// ---------------------------------------------------------------------------

/**
 * Returns Express middleware that enforces idempotency on the decorated route.
 *
 * @param {object} [options]
 * @param {number} [options.ttlHours=24]  How long completed keys are retained.
 * @param {number} [options.inProgressWaitMs=8000]  How long a duplicate waits
 *   for the original request before giving up with 409 IDEMPOTENCY_IN_PROGRESS.
 */
function idempotency({ ttlHours = DEFAULT_TTL_HOURS, inProgressWaitMs = 8000 } = {}) {
  return async function idempotencyMiddleware(req, res, next) {
    // 1. Extract and validate the key ----------------------------------------
    const key = req.headers["idempotency-key"];

    if (!key) {
      return next(
        ApiError.badRequest("Idempotency-Key header is required for this endpoint"),
      );
    }

    if (typeof key !== "string" || !KEY_PATTERN.test(key)) {
      return next(
        ApiError.badRequest(
          `Idempotency-Key must be ${MAX_KEY_LENGTH} characters or fewer ` +
            "and contain only alphanumeric characters, hyphens, underscores, dots, or tildes",
        ),
      );
    }

    // The middleware runs after authenticate, so req.user is guaranteed.
    if (!req.user?.id) {
      return next(ApiError.unauthorized("Authentication required for idempotent requests"));
    }

    const userId = req.user.id;
    const requestPath = req.originalUrl || req.url;
    const requestHash = hashRequestBody(req.body);
    const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);

    const log = req.log || logger;

    log.debug(
      { idempotencyKey: key, requestPath },
      "idempotency.request_received",
    );

    // 2. Atomic claim --------------------------------------------------------
    let record;
    try {
      record = await atomicClaimOrFetch({
        key,
        userId,
        requestPath,
        requestHash,
        expiresAt,
      });
    } catch (err) {
      log.error({ err, idempotencyKey: key }, "idempotency.claim_error");
      return next(err);
    }

    if (!record) {
      // Should never happen — the SELECT after INSERT always returns a row.
      log.error({ idempotencyKey: key }, "idempotency.missing_after_claim");
      return next(new Error("Idempotency claim failed unexpectedly"));
    }

    // 3. Handle existing vs new records --------------------------------------
    if (!record.isNewClaim) {
      // The same key for something else: another body, or another address. The
      // stored answer belongs to neither.
      if (record.requestHash !== requestHash || record.requestPath !== requestPath) {
        log.warn(
          { idempotencyKey: key, userId },
          "idempotency.request_conflict",
        );
        return next(
          ApiError.conflict(
            "Idempotency-Key has already been used with a different request",
          ),
        );
      }

      // 4. Handle completed records (replay)
      if (record.status === "COMPLETED") {
        log.info({ idempotencyKey: key }, "idempotency.key_reused");
        return res
          .status(record.responseStatus || 200)
          .json(record.responseBody);
      }

      // Handle failed records (re-attempt)
      if (record.status === "FAILED") {
        await deleteFailedRecord(record.id);

        try {
          record = await atomicClaimOrFetch({
            key,
            userId,
            requestPath,
            requestHash,
            expiresAt,
          });
        } catch (err) {
          log.error({ err, idempotencyKey: key }, "idempotency.reclaim_error");
          return next(err);
        }

        if (!record || record.status === "COMPLETED") {
          if (record?.status === "COMPLETED") {
            return res
              .status(record.responseStatus || 200)
              .json(record.responseBody);
          }
          return next(new Error("Idempotency reclaim failed unexpectedly"));
        }
      }

      // Handle in-progress records (concurrent or stale)
      if (record.status === "PROCESSING" && !record.isNewClaim) {
        const updatedAt = new Date(record.updatedAt);
        const lockCutoff = new Date(Date.now() - LOCK_TIMEOUT_MS);

        if (updatedAt <= lockCutoff) {
          // Stale PROCESSING — the original server likely crashed.
          const reclaimed = await reclaimStaleRecord(
            record.id,
            requestHash,
            lockCutoff,
          );

          if (!reclaimed) {
            log.info(
              { idempotencyKey: key },
              "idempotency.request_in_progress",
            );
            return next(inProgressError());
          }

          log.info(
            { idempotencyKey: key },
            "idempotency.request_expired",
          );
        } else {
          // Another request with this key is running right now (double-click,
          // or the client retried after its own timeout). Wait for it and
          // replay its answer: the user sees one order, not an error.
          log.info({ idempotencyKey: key }, "idempotency.waiting_for_in_progress");
          const settled = await waitForSettled(record, inProgressWaitMs);

          if (settled?.status === "COMPLETED") {
            log.info({ idempotencyKey: key }, "idempotency.key_reused_after_wait");
            return res.status(settled.responseStatus || 200).json(settled.responseBody);
          }
          // FAILED or deleted: the original did not succeed, so the caller
          // may retry from scratch with the same key.
          if (!settled || settled.status === "FAILED") {
            if (settled) await deleteFailedRecord(settled.id);
            return next(inProgressError());
          }
          log.info({ idempotencyKey: key }, "idempotency.request_in_progress");
          return next(inProgressError());
        }
      }
    }

    // 5. Intercept the response ----------------------------------------------
    // Override res.json to capture the response body and status before it is
    // sent to the client, then persist it for future replays.
    const idempotencyId = record.id;
    const originalJson = res.json.bind(res);

    req.idempotencyId = idempotencyId;

    res.json = function captureAndSend(body) {
      const statusCode = res.statusCode || 200;

      // Our request-timeout middleware answered 503 while the handler is
      // still running. Do NOT mark the key FAILED: that would let the
      // client's retry run the order a second time in parallel. Leave it
      // PROCESSING; when the handler finishes, its res.json lands here again
      // and stores the real result for the retry to replay.
      if (req.timedOut && statusCode >= 500 && !res.headersSent) {
        log.warn({ idempotencyKey: key }, "idempotency.timed_out_still_processing");
        return originalJson(body);
      }

      const send = () => {
        // After a timeout the 503 has already gone out; the late handler
        // result is persisted for replay, but must not be written twice.
        if (res.headersSent) return;
        try {
          originalJson(body);
        } catch (err) {
          log.warn({ err, idempotencyKey: key }, "idempotency.send_error");
        }
      };

      // 202 is "not finished yet": a repeat has to look again, not hear it again.
      if (statusCode >= 200 && statusCode < 500 && statusCode !== 202) {
        // Persist BEFORE responding. If we answered first, a retry arriving
        // in the gap would still see PROCESSING. Now any request that sees
        // our response can replay it.
        completeIdempotencyRecord(idempotencyId, statusCode, body)
          .then(() => log.info({ idempotencyKey: key, statusCode }, "idempotency.request_completed"))
          .catch((err) => {
            log.error({ err, idempotencyId, idempotencyKey: key }, "idempotency.complete_record_error");
          })
          .finally(send);
      } else {
        // 202, or 5xx from the handler itself: the key may be retried.
        failIdempotencyRecord(idempotencyId).finally(send);
      }
      return res;
    };

    // If the handler throws (caught by asyncHandler/errorHandler), mark the
    // record as failed so the key can be retried.
    const originalNext = next;

    // Wrap next to detect errors propagated via next(err)
    const wrappedNext = (err) => {
      if (err) {
        // Handler threw — mark as failed so the key can be retried.
        // But only for 5xx (server) errors. 4xx are client errors and the
        // response should be stored so retries get the same client error.
        const statusCode = err.statusCode || 500;
        if (statusCode >= 500) {
          failIdempotencyRecord(idempotencyId).catch((failErr) => {
            log.error(
              { err: failErr, idempotencyId },
              "idempotency.fail_on_error",
            );
          });
        }
        // For 4xx errors, the error handler will call res.json which we
        // intercept above, persisting the error response for replay.
        return originalNext(err);
      }
      originalNext();
    };

    wrappedNext();
  };
}

module.exports = { idempotency, hashRequestBody, canonicalJson, LOCK_TIMEOUT_MS };
