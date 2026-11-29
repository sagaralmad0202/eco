import { getExpoGoProjectConfig, isRunningInExpoGo } from 'expo';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Linking from 'expo-linking';

const RETURN_PATH = 'oauth';
const EXPO_GO_URL = /^exps?:\/\//;

function inExpoGo(): boolean {
  return (
    isRunningInExpoGo() ||
    Constants.executionEnvironment === ExecutionEnvironment.StoreClient ||
    Constants.appOwnership === 'expo' ||
    EXPO_GO_URL.test(Constants.linkingUri ?? '')
  );
}

/**
 * The link Google (via the backend) sends the browser back to after sign-in.
 *
 * - Expo Go: `exp://<dev server>/--/oauth`. Only Expo Go opens `exp://` links.
 * - Development / production builds: `ecomobile://oauth`, the app's own scheme.
 *
 * Expo Go's link is built by hand: `Linking.createURL` can resolve the app's custom
 * scheme inside Expo Go, and Android then hands `ecomobile://` to a separately
 * installed build of the app instead of returning to Expo Go.
 */
export function oauthReturnUrl(): string {
  if (inExpoGo()) {
    const linkingUri = Constants.linkingUri ?? '';
    if (EXPO_GO_URL.test(linkingUri)) {
      const base = linkingUri.split('?')[0].split('/--/')[0].replace(/\/+$/, '');
      return `${base}/--/${RETURN_PATH}`;
    }
    const host = getExpoGoProjectConfig()?.debuggerHost ?? Constants.expoConfig?.hostUri;
    if (host) return `exp://${host.replace(/\/+$/, '')}/--/${RETURN_PATH}`;
  }
  return Linking.createURL(RETURN_PATH);
}

/**
 * Tracks whether a browser OAuth session (WebBrowser.openAuthSessionAsync) is in flight.
 *
 * On Android the OAuth return link is delivered twice: to the auth session (which
 * finishes sign-in on the login screen) and to Expo Router as a normal deep link.
 * The sign-in code is single-use, so the router must ignore the link while the
 * session is handling it. See `src/app/+native-intent.tsx`.
 */
let pending = false;
let clearTimer: ReturnType<typeof setTimeout> | undefined;
let capturedReturn: string | null = null;
let captureSubscription: { remove(): void } | null = null;

export function beginBrowserOAuth() {
  if (clearTimer) clearTimeout(clearTimer);
  pending = true;
  capturedReturn = null;
  captureSubscription?.remove();
  // Keep our own copy of the return link: on Android the "browser closed" signal can
  // win the race against it inside openAuthSessionAsync, which then reports "dismiss".
  captureSubscription = Linking.addEventListener('url', ({ url }) => {
    if (parseOAuthReturn(url) !== null) capturedReturn = url;
  });
}

/** Keep the flag briefly after the session ends, in case the router's copy of the link arrives late. */
export function endBrowserOAuth() {
  captureSubscription?.remove();
  captureSubscription = null;
  capturedReturn = null;
  if (clearTimer) clearTimeout(clearTimer);
  clearTimer = setTimeout(() => {
    pending = false;
  }, 2000);
}

/** The return link received during this sign-in, waiting briefly in case it is still on its way. */
export async function waitForCapturedReturn(timeoutMs = 1200): Promise<string | null> {
  const deadline = Date.now() + timeoutMs;
  while (!capturedReturn && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return capturedReturn;
}

export function isBrowserOAuthPending() {
  return pending;
}

/**
 * Matches an OAuth return link in any form the app receives it:
 * `ecomobile://oauth?code=…`, `ecomobile:///oauth?code=…`,
 * `exp://192.168.x.x:8081/--/oauth?code=…`, or an already-parsed `/oauth?code=…`.
 * Returns the query string (with `?`) when it is one, otherwise null.
 */
export function parseOAuthReturn(url: string): string | null {
  const [beforeQuery, ...rest] = url.split('?');
  if (!/(^|[/:])oauth\/?$/.test(beforeQuery)) return null;
  const query = rest.join('?');
  if (!/(^|&)(code|error)=/.test(query)) return null;
  return `?${query}`;
}
