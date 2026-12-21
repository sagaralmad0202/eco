import { useCallback, useEffect, useRef } from "react";

/**
 * "Only the newest one counts" — for search boxes and filter panels.
 *
 *   const latest = useLatestRequest();
 *   const onFilterChange = (filters) =>
 *     latest((signal) => productsApi.list(filters, { signal })).then(setResults);
 *
 * Each call aborts the previous request before starting the next, and the
 * last one is aborted on unmount. An aborted call rejects with a CANCELLED
 * error, which callers (and notifyError) ignore.
 *
 * Use useApiRequest when the request is driven by state (a key); use this
 * when it is driven by events (onChange, onClick).
 */
export function useLatestRequest() {
  const controllerRef = useRef(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  return useCallback((start) => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    return start(controller.signal);
  }, []);
}

export default useLatestRequest;
