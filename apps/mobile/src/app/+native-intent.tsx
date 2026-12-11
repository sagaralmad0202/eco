import { isBrowserOAuthPending, parseOAuthReturn } from '@/services/oauth-session';

/**
 * Rewrites incoming deep links before Expo Router matches them.
 *
 * The Google OAuth return link (`ecomobile://oauth?code=…`) can reach the router
 * with its scheme intact on Android, which shows "Unmatched Route". Normalise it to
 * `/oauth?code=…`. If the login screen's browser session is already handling the
 * link, drop the router's copy so the single-use code is not exchanged twice.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | null {
  try {
    const query = parseOAuthReturn(path);
    if (query === null) return path;
    if (!initial && isBrowserOAuthPending()) return null;
    return `/oauth${query}`;
  } catch {
    return path;
  }
}
