import { useSyncExternalStore } from "react";
import { isOnline, subscribeOnlineStatus } from "../services/http/onlineStatus";

/**
 * true/false, re-rendering on the browser's online/offline events.
 * useSyncExternalStore (not useState + useEffect) so every component reads
 * the same value in the same render — no banner saying "offline" next to a
 * button that thinks it is online.
 */
export function useOnlineStatus() {
  return useSyncExternalStore(subscribeOnlineStatus, isOnline, () => true);
}

export default useOnlineStatus;
