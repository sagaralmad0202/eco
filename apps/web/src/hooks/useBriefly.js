import { useCallback, useEffect, useRef, useState } from "react";

/** True for a moment after `show()`: long enough to read a confirmation. */
export default function useBriefly(ms = 1600) {
  const [on, setOn] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const show = useCallback(() => {
    clearTimeout(timer.current);
    setOn(true);
    timer.current = setTimeout(() => setOn(false), ms);
  }, [ms]);
  return [on, show];
}
