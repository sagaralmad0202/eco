// A small cache in the memory of this server, for the time Redis cannot be used:
// none is set up, or it does not answer. Without it every visitor of such a
// shop would read the whole catalogue from the database.
//
// - Values are JSON text, as in Redis, so nobody can change what is stored.
// - Nothing stays longer than MAX_SECONDS. Another server cannot tell this one
//   that something changed, so the wrong answer must end by itself.
// - Its size is limited. The entry that was used longest ago makes room.
// - Personal data is not kept here, only what every visitor may see.
const MAX_SECONDS = 60;
const MAX_CHARS = 20_000_000;
const MAX_CHARS_PER_ENTRY = 1_000_000;
const PERSONAL = "cache:user:";

const entries = new Map(); // key -> { json, expiresAt }
let chars = 0;

function remove(key) {
  const entry = entries.get(key);
  if (!entry) return 0;
  chars -= entry.json.length;
  entries.delete(key);
  return 1;
}

function get(key) {
  const entry = entries.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    remove(key);
    return null;
  }
  // To the end: used just now.
  entries.delete(key);
  entries.set(key, entry);
  return entry.json;
}

/** @returns {number} how many seconds it is kept; 0 when it is not kept at all */
function set(key, json, ttlSeconds) {
  remove(key);
  if (key.startsWith(PERSONAL) || json.length > MAX_CHARS_PER_ENTRY) return 0;
  const seconds = Math.min(ttlSeconds, MAX_SECONDS);
  entries.set(key, { json, expiresAt: Date.now() + seconds * 1000 });
  chars += json.length;
  while (chars > MAX_CHARS) remove(entries.keys().next().value);
  return seconds;
}

/** Removes every key that fits a pattern such as "cache:products:list:*". */
function removePattern(pattern) {
  const [start, ...rest] = pattern.split("*");
  const parts = rest.map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const fits = new RegExp(`^${parts.length ? `.*${parts.join(".*")}` : ""}$`, "s");
  let removed = 0;
  for (const key of [...entries.keys()]) {
    if (key.startsWith(start) && fits.test(key.slice(start.length))) removed += remove(key);
  }
  return removed;
}

function clear() {
  entries.clear();
  chars = 0;
}

const size = () => ({ entries: entries.size, chars });

module.exports = { get, set, remove, removePattern, clear, size, MAX_SECONDS, MAX_CHARS };
