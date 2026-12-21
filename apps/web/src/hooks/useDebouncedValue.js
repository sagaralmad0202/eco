import { useEffect, useState } from "react";

export const SEARCH_DEBOUNCE_MS = 300;

/**
 * `value`, but only after it has stopped changing for `ms`.
 * Feed the debounced value — not the raw input — into a request key, so
 * typing "jacket" sends one request instead of six.
 */
export function useDebouncedValue(value, ms = SEARCH_DEBOUNCE_MS) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);

  return debounced;
}

export default useDebouncedValue;
