// Single source of truth for "is the browser online?".
//
// navigator.onLine === false is reliable (no network interface at all).
// navigator.onLine === true is only a hint — wifi with no internet still
// reports true — which is why a request that gets no answer is classified as
// NETWORK, and only becomes OFFLINE when the browser agrees.
//
// Shaped for useSyncExternalStore: subscribe + getSnapshot.

const listeners = new Set();
let attached = false;

function emit() {
  listeners.forEach((listener) => listener());
}

export function isOnline() {
  return typeof navigator === "undefined" ? true : navigator.onLine !== false;
}

export function subscribeOnlineStatus(listener) {
  listeners.add(listener);
  if (!attached && typeof window !== "undefined") {
    window.addEventListener("online", emit);
    window.addEventListener("offline", emit);
    attached = true;
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && attached) {
      window.removeEventListener("online", emit);
      window.removeEventListener("offline", emit);
      attached = false;
    }
  };
}

// "Retry everything that failed" — fired by the offline banner's Retry
// button. Pages using useApiRequest listen and refetch if their last error
// was OFFLINE or NETWORK. A plain event target keeps this free of Redux.
const retryTarget = typeof EventTarget !== "undefined" ? new EventTarget() : null;

export function requestGlobalRetry() {
  retryTarget?.dispatchEvent(new Event("retry"));
}

export function onGlobalRetry(listener) {
  retryTarget?.addEventListener("retry", listener);
  return () => retryTarget?.removeEventListener("retry", listener);
}
