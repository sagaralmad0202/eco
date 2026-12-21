// In-flight de-duplication, implemented as the Axios adapter.
//
// When three components mount at once and all ask for GET /cart, one request
// goes to the network and all three callers share its result. This sits at
// the adapter (transport) level, below the interceptors, so every caller
// still gets its own interceptor pass (token refresh, retry, error mapping)
// and its own config on the response.
//
// Only GETs WITHOUT a caller-supplied signal are shared. A caller that passes
// a signal wants to be able to cancel; if it shared a request with others,
// cancelling would cancel theirs too.

import axios, { AxiosError } from "axios";

const defaultTransport = axios.getAdapter(axios.defaults.adapter);
let transport = defaultTransport;

/** Swap the real network layer (tests). Pass nothing to restore it. */
export function setTransport(fn) {
  transport = fn ?? defaultTransport;
}

const inflight = new Map();

export function dedupeKey(config) {
  if ((config.method || "get").toLowerCase() !== "get") return null;
  if (config.dedupe === false || config._userSignal) return null;
  return JSON.stringify([config.baseURL ?? "", config.url ?? "", config.params ?? null]);
}

function rebindError(error, config) {
  // Joiners must see their own config, so their interceptor clears their own
  // timer and a timeout is reported as TIMEOUT, not CANCELLED.
  if (error?.config?._timedOut) config._timedOut = true;
  if (!(error instanceof AxiosError)) return error;
  const copy = new AxiosError(error.message, error.code, config, error.request, error.response);
  copy.name = error.name;
  return copy;
}

export function dedupingAdapter(config) {
  const key = dedupeKey(config);
  if (!key) return transport(config);

  const existing = inflight.get(key);
  if (existing) {
    return existing.then(
      (response) => ({ ...response, config }),
      (error) => {
        throw rebindError(error, config);
      },
    );
  }

  const request = Promise.resolve()
    .then(() => transport(config))
    .finally(() => inflight.delete(key));
  inflight.set(key, request);
  return request;
}

export function inflightCount() {
  return inflight.size;
}
