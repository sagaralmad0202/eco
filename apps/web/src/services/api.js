// The one HTTP client for the web app. Every service in ./ imports this.
//
// Pipeline for each call:
//   request interceptor  → offline gate → wait for an in-flight token refresh
//                         → bearer token → X-Request-Id → AbortController + timer
//   adapter              → in-flight GET de-duplication → network
//   response interceptor → clear timer → normalizeError → 401 silent refresh
//                         → automatic retry (backoff / Retry-After) → reject
//
// Callers only ever see a response, or one normalized error
// ({ type, status, message, userMessage, retryable, ... } — see http/errors.js).

import axios, { AxiosError, CanceledError } from "axios";
import { isProtectedPath, loginPathFor } from "../utils/authRedirect";
import { normalizeError, ErrorType } from "./http/errors";
import { countRetry, retryDelay, shouldAutoRetry, sleep } from "./http/retry";
import { isOnline } from "./http/onlineStatus";
import { dedupingAdapter } from "./http/dedupe";

const CONFIGURED_API_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api";

// In development the Vite dev server forwards this path to CONFIGURED_API_URL
// (vite.config.js), so requests stay on the page's own origin and the session
// cookies are first-party. The website does the same: netlify.toml sets /api and
// passes it on. A backend on another site only works for pages without cookies.
export const API_BASE_URL = import.meta.env.DEV
  ? new URL(CONFIGURED_API_URL, window.location.origin).pathname.replace(/\/$/, "")
  : CONFIGURED_API_URL;

export const DEFAULT_TIMEOUT_MS = Number(import.meta.env.VITE_API_TIMEOUT_MS) || 10_000;
// Multipart bodies (avatar, product images) get longer on slow uplinks.
export const UPLOAD_TIMEOUT_MS = 60_000;
// Checking a password is slow on purpose, on a small server several seconds.
export const PASSWORD_TIMEOUT_MS = 30_000;

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
    "X-Requested-With": "XMLHttpRequest",
  },
  timeout: DEFAULT_TIMEOUT_MS,
  // Required so the browser attaches HttpOnly session and refresh cookies automatically.
  withCredentials: true,
  adapter: dedupingAdapter,
});

// ─── Session token (in memory only; never localStorage — XSS) ────────────────

let currentAccessToken = null;

try {
  localStorage.removeItem("accessToken");
  localStorage.removeItem("refreshToken");
} catch {
  // Ignore storage errors
}

let refreshRequest = null;
const authChangeListeners = new Set();

export function setAccessToken(token) {
  currentAccessToken = token || null;
  try {
    localStorage.removeItem("accessToken");
    localStorage.removeItem("refreshToken");
  } catch {
    // Ignore storage errors
  }
}

export function getAccessToken() {
  return currentAccessToken;
}

export function onAuthChange(listener) {
  authChangeListeners.add(listener);
  return () => authChangeListeners.delete(listener);
}

function notifyAuthChange(state) {
  authChangeListeners.forEach((listener) => {
    try {
      listener(state);
    } catch (e) {
      console.error("[Auth] Listener error", e);
    }
  });
}

export function clearStoredSession() {
  currentAccessToken = null;
  try {
    localStorage.removeItem("accessToken");
    localStorage.removeItem("refreshToken");
    localStorage.removeItem("redux_user");
  } catch {
    // Ignore storage errors
  }
  notifyAuthChange(null);
}

// A bare instance for the refresh call: same transport, NO interceptors. Going
// through `api` would let a failing refresh trigger another refresh (a loop)
// and would make the refresh wait behind its own queue.
const refreshClient = axios.create({ adapter: dedupingAdapter });

export async function refreshAccessToken() {
  // The refresh token itself travels in the httpOnly cookie.
  const response = await refreshClient.post(
    `${API_BASE_URL}/auth/refresh`,
    {},
    {
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "XMLHttpRequest",
      },
      timeout: DEFAULT_TIMEOUT_MS,
      withCredentials: true,
    },
  );

  const newToken = response.data?.data?.accessToken || response.data?.accessToken || null;
  if (newToken) setAccessToken(newToken);
  notifyAuthChange({ isAuthenticated: true, accessToken: newToken });
  return response.data;
}

/** One refresh at a time; everyone who needs it awaits the same promise. */
function sharedRefresh() {
  if (!refreshRequest) {
    refreshRequest = refreshAccessToken().finally(() => {
      refreshRequest = null;
    });
  }
  return refreshRequest;
}

const PUBLIC_AUTH_PATHS = ["/auth/login", "/auth/register", "/auth/forgot-password", "/auth/reset-password"];
const NO_REFRESH_PATHS = [...PUBLIC_AUTH_PATHS, "/auth/refresh", "/auth/oauth/"];

const matches = (url, list) => Boolean(url) && list.some((p) => url.includes(p));

// ─── Helpers ────────────────────────────────────────────────────────────────

function newRequestId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function isFormData(data) {
  return typeof FormData !== "undefined" && data instanceof FormData;
}

/**
 * Every attempt gets a fresh AbortController. It aborts when either the
 * caller's own signal aborts (unmount, newer search) or our timer fires; the
 * `_timedOut` flag tells normalizeError which of the two happened.
 */
function armAbortController(config) {
  if (!("_userSignal" in config)) config._userSignal = config.signal ?? null;
  if (config._timeoutMs === undefined) {
    const explicit = config.timeout;
    config._timeoutMs =
      isFormData(config.data) && explicit === DEFAULT_TIMEOUT_MS ? UPLOAD_TIMEOUT_MS : explicit;
  }

  const userSignal = config._userSignal;
  if (userSignal?.aborted) {
    throw new CanceledError("Request cancelled before it was sent", config);
  }

  const controller = new AbortController();
  config._timedOut = false;

  const onUserAbort = () => controller.abort(userSignal.reason);
  userSignal?.addEventListener("abort", onUserAbort, { once: true });

  const ms = config._timeoutMs;
  const timer =
    ms > 0
      ? setTimeout(() => {
          config._timedOut = true;
          controller.abort();
        }, ms)
      : null;

  config._cleanup = () => {
    if (timer) clearTimeout(timer);
    userSignal?.removeEventListener("abort", onUserAbort);
  };
  config.signal = controller.signal;
  // Axios's own timer is switched off; ours owns the deadline.
  config.timeout = 0;
}

// ─── Request interceptor ────────────────────────────────────────────────────

api.interceptors.request.use(async (config) => {
  config.headers = config.headers || {};
  config.headers["X-Requested-With"] = "XMLHttpRequest";

  // Don't fire requests we know cannot leave the device; fail fast with a
  // message the banner and the page can act on.
  if (!isOnline() && config.allowOffline !== true) {
    throw new AxiosError("Browser is offline", "ERR_OFFLINE", config);
  }

  // While a token refresh is in flight, hold new requests until it lands so
  // they go out with the fresh token instead of each collecting a 401.
  if (refreshRequest && !matches(config.url, NO_REFRESH_PATHS)) {
    await refreshRequest.catch(() => {});
  }

  const token = getAccessToken();
  if (token && !matches(config.url, PUBLIC_AUTH_PATHS)) {
    config.headers["Authorization"] = `Bearer ${token}`;
  }

  // Same id across retries, so the backend log shows all attempts together.
  config._requestId ??= newRequestId();
  config._waitingSince ??= Date.now();
  config.headers["X-Request-Id"] = config._requestId;

  armAbortController(config);
  return config;
});

// ─── Response interceptor ───────────────────────────────────────────────────

function endSession() {
  clearStoredSession();
  // Shopping pages are public, so a guest (or a shopper whose session ended)
  // stays where they are. Pages showing the shopper's own data send them to
  // sign in and bring them back afterwards.
  const { pathname, search } = window.location;
  if (isProtectedPath(pathname)) {
    window.location.assign(loginPathFor(`${pathname}${search}`));
  }
}

api.interceptors.response.use(
  (response) => {
    response.config?._cleanup?.();
    const tokenFromHeader = response.headers?.["x-access-token"];
    if (tokenFromHeader) setAccessToken(tokenFromHeader);
    return response;
  },
  async (rawError) => {
    const config = rawError?.config;
    config?._cleanup?.();
    const error = normalizeError(rawError);

    if (!config || error.type === ErrorType.CANCELLED) throw error;

    // 401 → one silent refresh, then replay this request once. A wrong
    // password is a 401 as well, but no new session makes it right.
    if (
      error.type === ErrorType.UNAUTHORIZED &&
      error.code !== "WRONG_PASSWORD" &&
      !config._retriedAfterRefresh &&
      !matches(config.url, NO_REFRESH_PATHS)
    ) {
      config._retriedAfterRefresh = true;
      try {
        await sharedRefresh();
      } catch (refreshErr) {
        const status = refreshErr?.response?.status;
        if (status === 400 || status === 401 || status === 403) {
          endSession();
          throw error; // UNAUTHORIZED: "Your session has ended…"
        }
        // Refresh failed for a transient reason (network, 5xx): keep the
        // session and report that reason, not a misleading "signed out".
        throw normalizeError(refreshErr);
      }
      const fresh = getAccessToken();
      if (fresh) config.headers["Authorization"] = `Bearer ${fresh}`;
      return api(config);
    }

    if (shouldAutoRetry(error, config)) {
      const delay = retryDelay(error, config);
      countRetry(error, config);
      try {
        await sleep(delay, config._userSignal);
      } catch (abortReason) {
        throw normalizeError(new CanceledError(String(abortReason ?? "cancelled"), config));
      }
      return api(config);
    }

    if (import.meta.env.DEV && error.type !== ErrorType.VALIDATION) {
      console.warn(`[api] ${error.method} ${error.url} → ${error.type}`, {
        status: error.status,
        requestId: error.requestId ?? config._requestId,
        devMessage: error.devMessage,
      });
    }
    if (!error.requestId) error.requestId = config._requestId ?? null;
    throw error;
  },
);

export default api;
