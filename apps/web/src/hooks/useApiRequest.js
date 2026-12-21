import { useCallback, useEffect, useRef, useState } from "react";
import { ErrorType, normalizeError } from "../services/http/errors";
import { onGlobalRetry } from "../services/http/onlineStatus";
import { useSlowFlag, SLOW_AFTER_MS } from "./useSlowFlag";

/**
 * Load data for a page or section: loading → success | error, with Retry.
 *
 *   const { data, loading, isSlow, error, retry } = useApiRequest(
 *     slug ? `product:${slug}` : null,
 *     ({ signal }) => productsApi.getBySlug(slug, { signal }),
 *   );
 *
 * - `key` identifies the request; null skips it. When the key changes, the
 *   previous request is ABORTED (not just ignored), so a slow old response
 *   can never overwrite a newer one and the network is freed.
 * - `loading` is derived ("has this key settled yet?") instead of being a
 *   flag set true/false by hand, so it cannot get stuck on after an error
 *   or an unmount — the bug a forgotten `finally` causes.
 * - `isSlow` turns true after 3s for the "Taking longer than usual…" note.
 * - After the offline banner's Retry, a request that failed OFFLINE/NETWORK
 *   refetches by itself.
 */
export function useApiRequest(key, fetcher, { slowAfterMs = SLOW_AFTER_MS } = {}) {
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState({ key: null, data: undefined, error: null });
  const fetcherRef = useRef(fetcher);

  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  const fullKey = key === null || key === undefined ? null : `${attempt}|${key}`;

  useEffect(() => {
    if (fullKey === null) return undefined;
    const controller = new AbortController();

    Promise.resolve()
      .then(() => fetcherRef.current({ signal: controller.signal }))
      .then(
        (data) => {
          if (!controller.signal.aborted) setSettled({ key: fullKey, data, error: null });
        },
        (thrown) => {
          const error = normalizeError(thrown);
          if (controller.signal.aborted || error.type === ErrorType.CANCELLED) return;
          setSettled({ key: fullKey, data: undefined, error });
        },
      );

    return () => controller.abort();
  }, [fullKey]);

  const isCurrent = fullKey !== null && settled.key === fullKey;
  const loading = fullKey !== null && !isCurrent;
  const error = isCurrent ? settled.error : null;

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  // Refetch after the offline banner's Retry if we failed for lack of network.
  const lastErrorType = error?.type;
  useEffect(() => {
    if (lastErrorType !== ErrorType.OFFLINE && lastErrorType !== ErrorType.NETWORK) return undefined;
    return onGlobalRetry(retry);
  }, [lastErrorType, retry]);

  /** Local update after a related change (e.g. new review count). */
  const mutate = useCallback((updater) => {
    setSettled((prev) => ({ ...prev, data: typeof updater === "function" ? updater(prev.data) : updater }));
  }, []);

  return {
    data: isCurrent ? settled.data : undefined,
    // Last good data while a new key loads — lets a list stay on screen dimmed.
    previousData: settled.data,
    loading,
    isSlow: useSlowFlag(loading ? fullKey : null, slowAfterMs),
    error,
    retry,
    mutate,
  };
}

export default useApiRequest;
