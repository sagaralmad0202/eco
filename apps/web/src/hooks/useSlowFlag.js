import { useEffect, useState } from "react";

export const SLOW_AFTER_MS = 3000;

/**
 * True once the same piece of work has been running for `ms`.
 *
 * Pass a key that is non-null while work is in progress and changes for each
 * new piece of work (a request key, a run id). Keying — rather than a boolean
 * — means a fast second request never inherits the first one's "slow" state.
 */
export function useSlowFlag(activeKey, ms = SLOW_AFTER_MS) {
  const [slowKey, setSlowKey] = useState(null);

  useEffect(() => {
    if (activeKey === null || activeKey === undefined) return undefined;
    const timer = setTimeout(() => setSlowKey(activeKey), ms);
    return () => clearTimeout(timer);
  }, [activeKey, ms]);

  return activeKey !== null && activeKey !== undefined && slowKey === activeKey;
}

export default useSlowFlag;
