import { useState } from 'react';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';

import { useAuth } from '@/context/auth-context';
import { authApi } from '@/services/auth-api';
import { beginBrowserOAuth, endBrowserOAuth, oauthReturnUrl, waitForCapturedReturn } from '@/services/oauth-session';

WebBrowser.maybeCompleteAuthSession();

type GoogleAuthResult = { success: boolean; error?: string };

/**
 * Browser OAuth flow for web and as the fallback when a native build is not
 * available (for example, when the app is opened in Expo Go).
 */
export function useGoogleAuth() {
  const { loginWithOAuthCode } = useAuth();
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);

  const signInWithGoogle = async (): Promise<GoogleAuthResult> => {
    if (isGoogleLoading) return { success: false };

    setIsGoogleLoading(true);

    try {
      const returnUrl = oauthReturnUrl();
      if (__DEV__) console.log('[google-oauth] return URL:', returnUrl);
      // Ask the backend for the Google URL, then open Google directly. The
      // system auth sheet is branded accounts.google.com instead of localhost.
      const googleUrl = await authApi.oauthAuthorizationUrl('google', returnUrl);
      beginBrowserOAuth();
      // Android: launch the Google tab directly in its own no-history task, so Android closes it
      // as soon as the return link brings the app back. The default proxy mode depends on a
      // native hook to close it; when that doesn't run, the tab covers the app and the next
      // sign-in reopens the stale tab instead of a fresh Google page.
      const session = await WebBrowser.openAuthSessionAsync(googleUrl, returnUrl, { useProxyActivity: false });

      // Android can report "dismiss" when the return link brings the app back before the
      // session sees the link itself; fall back to the copy captured during this sign-in.
      const returnedUrl = session.type === 'success' ? session.url : await waitForCapturedReturn();
      if (!returnedUrl) {
        // Closing the provider sheet is not an error; the user chose not to continue.
        return { success: false };
      }

      const params = Linking.parse(returnedUrl).queryParams ?? {};
      const rawError = params.error;
      const providerError = Array.isArray(rawError) ? rawError[0] : rawError;

      if (providerError) {
        // User cancelled on Google's consent / account chooser page
        if (
          providerError === 'access_denied' ||
          providerError.toLowerCase().includes('cancel') ||
          providerError.toLowerCase().includes('denied')
        ) {
          return { success: false };
        }
        return { success: false, error: providerError };
      }

      const rawCode = params.code;
      const code = Array.isArray(rawCode) ? rawCode[0] : rawCode;

      if (!code) {
        return { success: false, error: 'Google did not return a sign-in code. Please try again.' };
      }

      return await loginWithOAuthCode(code);
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Google sign-in failed. Please try again.',
      };
    } finally {
      endBrowserOAuth();
      setIsGoogleLoading(false);
    }
  };

  return { isGoogleLoading, signInWithGoogle };
}
