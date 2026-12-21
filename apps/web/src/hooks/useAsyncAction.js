import { useCallback, useEffect, useRef, useState } from "react";
import { normalizeError } from "../services/http/errors";
import { useSlowFlag } from "./useSlowFlag";

/**
 * Run a mutation (submit, add to cart, place order) at most once at a time.
 *
 *   const { run, pending, isSlow, error } = useAsyncAction(submitContactMessage);
 *   <button disabled={pending} onClick={() => run(payload)} />
 *
 * The guard is a REF, not just state. Two clicks 10ms apart both run before
 * React re-renders with `disabled`, so a state-only flag lets the second one
 * through — that is how duplicate orders happen. The ref flips synchronously.
 *
 * run() never throws: it resolves { ok: true, data } or { ok: false, error }
 * (normalized), or { skipped: true } when a run was already in flight.
 * pending is cleared in `finally`, so it is cleared on every path.
 */
export function useAsyncAction(action) {
  const actionRef = useRef(action);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  const [runId, setRunId] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    actionRef.current = action;
  });

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = useCallback(async (...args) => {
    if (inFlight.current) return { skipped: true };
    inFlight.current = true;
    setPending(true);
    setError(null);
    setRunId((n) => n + 1);
    try {
      const data = await actionRef.current(...args);
      return { ok: true, data };
    } catch (thrown) {
      const normalized = normalizeError(thrown);
      if (mounted.current) setError(normalized);
      return { ok: false, error: normalized };
    } finally {
      inFlight.current = false;
      if (mounted.current) setPending(false);
    }
  }, []);

  const reset = useCallback(() => setError(null), []);

  return { run, pending, isSlow: useSlowFlag(pending ? runId : null), error, reset };
}

export default useAsyncAction;
