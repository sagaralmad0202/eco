import { useEffect, useRef, useState } from "react";
import { useOnlineStatus } from "../../hooks/useOnlineStatus";
import { requestGlobalRetry } from "../../services/http/onlineStatus";

/**
 * Fixed strip at the bottom of the screen.
 * Offline: "You're offline" (new requests are blocked by the API client).
 * Back online: "You're back online" with Retry, which refetches every page
 * section that failed for lack of network. Hides itself after 8s.
 */
export default function OfflineBanner() {
  const online = useOnlineStatus();
  const wasOffline = useRef(!online);
  const [showBack, setShowBack] = useState(false);

  useEffect(() => {
    if (!online) {
      wasOffline.current = true;
      return undefined;
    }
    if (!wasOffline.current) return undefined;
    wasOffline.current = false;
    const show = setTimeout(() => setShowBack(true), 0);
    const hide = setTimeout(() => setShowBack(false), 8000);
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
    };
  }, [online]);

  if (online && !showBack) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 bottom-4 z-[100] flex justify-center px-4 pointer-events-none"
    >
      <div className="pointer-events-auto flex items-center gap-4 rounded-full bg-neutral-900 px-5 py-3 text-sm text-white shadow-lg dark:bg-neutral-100 dark:text-neutral-900">
        <span className={`h-2 w-2 rounded-full ${online ? "bg-green-400" : "bg-red-400"}`} aria-hidden="true" />
        {online ? (
          <>
            <span>You&apos;re back online.</span>
            <button
              type="button"
              onClick={() => {
                setShowBack(false);
                requestGlobalRetry();
              }}
              className="rounded-full bg-white px-4 py-1.5 text-xs font-medium text-neutral-900 hover:bg-neutral-200 dark:bg-neutral-900 dark:text-white"
            >
              Retry
            </button>
          </>
        ) : (
          <span>You&apos;re offline. We&apos;ll keep what you&apos;ve done here.</span>
        )}
      </div>
    </div>
  );
}
