import { useEffect, useState } from "react";
import { productsApi } from "../services/productsApi";

// Typeahead timing (SRC-001): ask the server only once the shopper pauses for
// DEBOUNCE_MS, and only for queries of at least MIN_QUERY_LENGTH characters.
export const MIN_QUERY_LENGTH = 2;
export const DEBOUNCE_MS = 250;

// Recent answers by normalised query, so backspacing or retyping a word shows
// its suggestions at once without another request.
const CACHE_TTL_MS = 60 * 1000;
const CACHE_MAX_ENTRIES = 50;
const cache = new Map();

/** "  Black   SUNGLASSES " → "black sunglasses": the cache and request key. */
export function normaliseQuery(text) {
  return String(text ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

function readCache(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return hit.data;
}

function writeCache(key, data) {
  cache.delete(key);
  cache.set(key, { at: Date.now(), data });
  // A Map iterates oldest first, so this evicts the least recently stored.
  while (cache.size > CACHE_MAX_ENTRIES) cache.delete(cache.keys().next().value);
}

/**
 * Suggestions for what the shopper has typed.
 *
 * - Debounced: a request starts DEBOUNCE_MS after the last keystroke.
 * - Cancelled: a newer keystroke aborts the request in flight, and a response
 *   for an older query never replaces the current one.
 * - Cached: a query answered in the last minute is shown without a request.
 *
 * `status` is "idle" (too short), "loading", "success" or "error". While a
 * new query loads, `previous` holds the last answer so the list can stay on
 * screen instead of flashing empty.
 */
export function useSearchSuggestions(text) {
  const query = normaliseQuery(text);
  const [settled, setSettled] = useState({ query: "", data: null, error: null });
  const [attempt, setAttempt] = useState(0);

  const tooShort = query.length < MIN_QUERY_LENGTH;
  const cached = tooShort ? null : readCache(query);

  useEffect(() => {
    if (tooShort || cached) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      productsApi
        .suggestions(query, { signal: controller.signal })
        .then((data) => {
          writeCache(query, data);
          if (!controller.signal.aborted) setSettled({ query, data, error: null });
        })
        .catch((error) => {
          if (!controller.signal.aborted) setSettled({ query, data: null, error });
        });
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, tooShort, cached, attempt]);

  const retry = () => {
    setSettled((current) => ({ ...current, query: "", error: null }));
    setAttempt((n) => n + 1);
  };

  const current = settled.query === query ? settled : null;
  let status = "loading";
  if (tooShort) status = "idle";
  else if (current?.error) status = "error";
  else if (current?.data || cached) status = "success";

  return {
    query,
    status,
    data: status === "success" ? (current?.data ?? cached) : null,
    previous: status === "loading" ? settled.data : null,
    error: status === "error" ? current.error : null,
    retry,
  };
}
