// A free server sleeps after a while without visitors. Its host then refuses the first
// request itself: "429", but not as JSON like everything from the API. The next one wakes
// the server and waits for it, up to a minute.
const STARTING_MS = 60_000;
const STARTING_PAUSES_MS = [5_000, 10_000, 15_000, 20_000, 20_000];
const isStarting = (response: Response) =>
  response.status === 429 && !response.headers.get('content-type')?.includes('application/json');
const TIMED_OUT = 'The request timed out. Check your connection and try again.';

/** For answers that do not come from the API, such as an error page of its host. */
export const NOT_READY = 'The shop is not ready right now. Please try again in a minute.';

/** fetch that gives up after a while, so a screen never waits for ever, or when the caller does. */
export async function timedFetch(url: string, options: RequestInit = {}, limitMs = 30_000): Promise<Response> {
  // Reading twice does no harm, and by then the server has started.
  const askAgain = (options.method ?? 'GET') === 'GET' && limitMs < STARTING_MS;
  const ask = () =>
    fetchOnce(url, options, limitMs).catch((error) => {
      if (askAgain && error.message === TIMED_OUT) return fetchOnce(url, options, limitMs);
      throw error;
    });

  let response = await ask();
  for (const pause of STARTING_PAUSES_MS) {
    if (!isStarting(response)) break;
    await new Promise((resolve) => setTimeout(resolve, pause));
    response = await ask();
  }
  return response;
}

async function fetchOnce(url: string, options: RequestInit, limitMs: number): Promise<Response> {
  const controller = new AbortController();
  const stop = () => controller.abort();
  if (options.signal?.aborted) stop();
  options.signal?.addEventListener('abort', stop);
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    stop();
  }, limitMs);

  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    // Only while developing: what a customer looks at does not belong in the phone's log.
    if (__DEV__) console.log(`[api] ${response.status} ${options.method || 'GET'} ${url}`);
    return response;
  } catch (error) {
    if (timedOut) throw new Error(TIMED_OUT);
    throw error;
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', stop);
  }
}

/** The server's stable name for a problem ("VALIDATION_ERROR", "RATE_LIMITED"), if it sent one. */
export function errorCode(data: any): string | null {
  return data?.error?.code ?? null;
}
