const ApiError = require("../../utils/ApiError");

const REVIEW_STATUSES = new Set(["NEEDS_REVIEW", "FAILED"]);

function parseLimit(value) {
  if (value === undefined) return 50;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw ApiError.badRequest("limit must be an integer between 1 and 100");
  }
  return Math.min(parsed, 100);
}

function parseReviewQuery(query) {
  const status = query.status ?? "NEEDS_REVIEW";
  if (typeof status !== "string" || !REVIEW_STATUSES.has(status)) {
    throw ApiError.badRequest("status must be NEEDS_REVIEW or FAILED");
  }

  const limit = parseLimit(query.limit);
  const cursor = query.cursor;
  if (
    cursor !== undefined &&
    (typeof cursor !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        cursor,
      ))
  ) {
    throw ApiError.badRequest("cursor is invalid");
  }
  return { status, limit, cursor };
}

module.exports = { parseReviewQuery };
