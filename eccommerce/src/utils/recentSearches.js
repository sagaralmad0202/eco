// The shopper's last few searches, newest first, kept in this browser only.
const STORAGE_KEY = "eco:recent-searches";
const MAX_RECENT = 6;

function write(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Storage can be full or disabled (private mode); recents are a nicety.
  }
  return list;
}

export function readRecentSearches() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(stored)
      ? stored.filter((term) => typeof term === "string" && term.trim()).slice(0, MAX_RECENT)
      : [];
  } catch {
    return [];
  }
}

/** Moves `term` to the front (case-insensitively unique) and returns the new list. */
export function saveRecentSearch(term) {
  const clean = String(term ?? "").trim().replace(/\s+/g, " ");
  const current = readRecentSearches();
  if (clean.length < 2) return current;
  const rest = current.filter((item) => item.toLowerCase() !== clean.toLowerCase());
  return write([clean, ...rest].slice(0, MAX_RECENT));
}

export function removeRecentSearch(term) {
  return write(readRecentSearches().filter((item) => item !== term));
}

export function clearRecentSearches() {
  return write([]);
}
