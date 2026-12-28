const UNIT_MS = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };

/** "15m", "7d" or "30s" in milliseconds: the format of every lifetime in config/env.js. */
function durationMs(duration) {
  const match = /^(\d+)([smhd])$/.exec(duration);
  if (!match) throw new Error(`Invalid duration format: ${duration}`);
  return Number(match[1]) * UNIT_MS[match[2]];
}

module.exports = { durationMs };
