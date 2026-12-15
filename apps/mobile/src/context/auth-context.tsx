import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { authApi, authStorage, User } from '@/services/auth-api';
import {
  NO_BIOMETRICS,
  biometricStorage,
  confirmWithBiometrics,
  getBiometricSupport,
  type BiometricSupport,
} from '@/services/biometric-auth';

type SignInResult = { success: boolean; error?: string };

type BiometricSignInResult = SignInResult & {
  /** The person closed the prompt: say nothing. */
  cancelled?: boolean;
  /** Point them at the password field ("Use password", lockout, expired session). */
  usePassword?: boolean;
};

export type BiometricStatus = {
  support: BiometricSupport;
  /** Email biometric sign-in is turned on for on this phone, if any. */
  account: string | null;
  /** A signed-out session is waiting for a fingerprint or face, so the login screen can offer it. */
  canSignIn: boolean;
  /** Biometric sign-in is on for the signed-in shopper. */
  enabledForCurrentUser: boolean;
};

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<SignInResult>;
  signup: (payload: {
    fullName?: string;
    email: string;
    password: string;
    confirmPassword?: string;
    acceptPrivacy: true;
    confirmAdult: true;
    marketingOptIn?: boolean;
  }) => Promise<SignInResult>;
  loginWithGoogleIdToken: (idToken: string) => Promise<SignInResult>;
  loginWithOAuthCode: (code: string) => Promise<SignInResult>;
  logout: () => Promise<void>;
  setUser: (user: User | null) => void;

  biometric: BiometricStatus;
  /** Shows the system prompt, then signs in with the session kept at sign-out. */
  loginWithBiometrics: () => Promise<BiometricSignInResult>;
  /** Confirms a fingerprint or face once, then turns biometric sign-in on for the signed-in shopper. */
  enableBiometric: () => Promise<SignInResult>;
  /** Turns biometric sign-in off and ends any session kept for it. */
  disableBiometric: () => Promise<void>;
  /**
   * IRCTC-style fingerprint login: with it on, a saved session opens behind the fingerprint screen
   * each time eco is opened, and again after it has been away for LOCK_AFTER_BACKGROUND_MS.
   */
  locked: boolean;
  /** The startup lock decision is made (the splash waits for it, so the account never flashes). */
  lockReady: boolean;
  /** Shows the system prompt and opens the locked session. */
  unlockWithBiometrics: () => Promise<BiometricSignInResult>;
  /** Leaves the fingerprint screen without a fingerprint: signs out, keeping the session for fingerprint sign-in. */
  leaveLock: () => Promise<void>;
}

const NO_BIOMETRIC_STATUS: BiometricStatus = {
  support: NO_BIOMETRICS,
  account: null,
  canSignIn: false,
  enabledForCurrentUser: false,
};

const AuthContext = createContext<AuthContextType>({
  user: null,
  isAuthenticated: false,
  isLoading: false,
  login: async () => ({ success: false }),
  signup: async () => ({ success: false }),
  loginWithGoogleIdToken: async () => ({ success: false }),
  loginWithOAuthCode: async () => ({ success: false }),
  logout: async () => {},
  setUser: () => {},
  biometric: NO_BIOMETRIC_STATUS,
  loginWithBiometrics: async () => ({ success: false }),
  enableBiometric: async () => ({ success: false }),
  disableBiometric: async () => {},
  locked: false,
  lockReady: true,
  unlockWithBiometrics: async () => ({ success: false }),
  leaveLock: async () => {},
});

/** How long eco can sit in the background before fingerprint login is asked for again. */
export const LOCK_AFTER_BACKGROUND_MS = 5 * 60 * 1000;

type BiometricState = { support: BiometricSupport; account: string | null; hasParkedSession: boolean };

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUserState] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [biometric, setBiometric] = useState<BiometricState>({
    support: NO_BIOMETRICS,
    account: null,
    hasParkedSession: false,
  });
  const [locked, setLocked] = useState(false);
  const [lockReady, setLockReady] = useState(false);
  // Read by the AppState handler below, which outlives renders.
  const biometricRef = useRef(biometric);
  useEffect(() => {
    biometricRef.current = biometric;
  }, [biometric]);
  /** When eco last went to the background, to ask for the fingerprint again after a while away. */
  const backgroundedAtRef = useRef<number | null>(null);
  /** The startup session restore. Leaving the fingerprint screen waits briefly for it. */
  const restoreRef = useRef<Promise<void> | null>(null);
  /** Bumped when the fingerprint screen is left: a restore still running then throws its result away. */
  const restoreGenerationRef = useRef(0);

  // Callbacks run after awaits, before the next render: they read the signed-in user from here.
  const userRef = useRef<User | null>(null);
  const setUser = useCallback((next: User | null) => {
    userRef.current = next;
    setUserState(next);
  }, []);

  const loadBiometricState = useCallback(async () => {
    const [support, account, parked] = await Promise.all([
      getBiometricSupport(),
      biometricStorage.getAccount(),
      biometricStorage.getParkedSession(),
    ]);
    setBiometric({ support, account, hasParkedSession: !!parked });
  }, []);

  useEffect(() => {
    void loadBiometricState();
    // Fingerprints or Face ID may have been set up or removed in the phone's settings meanwhile.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void loadBiometricState();
    });
    return () => subscription.remove();
  }, [loadBiometricState]);

  useEffect(() => {
    let active = true;

    const restoreSession = async () => {
      const generation = restoreGenerationRef.current;
      try {
        await authStorage.initialize();
        if (!authStorage.getRefreshToken()) return;

        // Fingerprint login on: the saved session opens behind the fingerprint screen. Decided from
        // what's on the phone, before any network call, so the splash can go straight away.
        const [support, account] = await Promise.all([getBiometricSupport(), biometricStorage.getAccount()]);
        if (active && support.available && account) setLocked(true);
        if (active) setLockReady(true);

        await authApi.refreshSession();
        const response = await authApi.getMe();
        const restoredUser = response.data?.user || response.user;
        if (generation !== restoreGenerationRef.current) {
          // They left the fingerprint screen ("Use password instead" / "Continue as guest") while
          // this was still running: end the session it just renewed rather than signing them in.
          await authApi.logout();
          return;
        }
        if (active && restoredUser) {
          setUser(restoredUser);
          // Only the account fingerprint login was turned on for opens behind it.
          if (restoredUser.email.toLowerCase() !== account) setLocked(false);
        }
      } catch (error: any) {
        // Keep credentials on transient network/server errors. Clear only a
        // refresh token the backend has rejected as no longer valid.
        if (error?.status === 401 || error?.status === 403) {
          await authStorage.clear();
          // Nothing left to unlock: they're signed out.
          if (active) setLocked(false);
        }
      } finally {
        if (active) {
          setLockReady(true);
          setIsLoading(false);
        }
      }
    };

    restoreRef.current = restoreSession();
    return () => {
      active = false;
    };
  }, [setUser]);

  // Back after LOCK_AFTER_BACKGROUND_MS or longer away: fingerprint login again. "inactive" doesn't
  // count (Face ID's own prompt, Control Centre), and nor does a quick trip to a UPI app to pay.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        backgroundedAtRef.current = Date.now();
        return;
      }
      if (state !== 'active') return;
      const since = backgroundedAtRef.current;
      backgroundedAtRef.current = null;
      const current = userRef.current;
      const { support, account } = biometricRef.current;
      if (
        since !== null &&
        Date.now() - since >= LOCK_AFTER_BACKGROUND_MS &&
        current &&
        support.available &&
        account === current.email.toLowerCase()
      ) {
        setLocked(true);
      }
    });
    return () => subscription.remove();
  }, []);

  /**
   * After any sign-in: the new session replaces a session kept for biometric sign-in, and biometric
   * sign-in stays on only if this is the account it was turned on for.
   */
  const settleBiometricAfterSignIn = async (signedIn: User) => {
    const [account, parked] = await Promise.all([biometricStorage.getAccount(), biometricStorage.getParkedSession()]);
    if (parked) {
      void authApi.revokeRefreshToken(parked);
      await biometricStorage.clearParkedSession();
    }
    const sameAccount = !!account && account === signedIn.email.toLowerCase();
    if (account && !sameAccount) await biometricStorage.setAccount(null);
    setBiometric((current) => ({ ...current, account: sameAccount ? account : null, hasParkedSession: false }));
  };

  const finishSignIn = async (signedIn: User): Promise<SignInResult> => {
    setUser(signedIn);
    await settleBiometricAfterSignIn(signedIn);
    return { success: true };
  };

  const login = async (email: string, password: string) => {
    setIsLoading(true);
    try {
      const response = await authApi.login({ email, password });
      if (response.data?.user) return await finishSignIn(response.data.user);
      return { success: false, error: response.message || 'Login failed' };
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Invalid credentials or server error',
      };
    } finally {
      setIsLoading(false);
    }
  };

  const signup = async (payload: {
    fullName?: string;
    email: string;
    password: string;
    confirmPassword?: string;
    acceptPrivacy: true;
    confirmAdult: true;
    marketingOptIn?: boolean;
  }) => {
    setIsLoading(true);
    try {
      const response = await authApi.register(payload);
      if (response.data?.user) return await finishSignIn(response.data.user);
      return { success: false, error: response.message || 'Signup failed' };
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Failed to create account. Please try again.',
      };
    } finally {
      setIsLoading(false);
    }
  };

  const loginWithGoogleIdToken = async (idToken: string) => {
    setIsLoading(true);
    try {
      const response = await authApi.loginWithGoogleIdToken(idToken);
      if (response.data?.user) return await finishSignIn(response.data.user);
      return { success: false, error: response.message || 'Google login failed' };
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Google login failed. Please try again.',
      };
    } finally {
      setIsLoading(false);
    }
  };

  const loginWithOAuthCode = async (code: string) => {
    setIsLoading(true);
    try {
      const response = await authApi.exchangeOAuthCode(code);
      if (response.data?.user) return await finishSignIn(response.data.user);
      return { success: false, error: response.message || 'OAuth exchange failed' };
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Failed to exchange Google login credentials.',
      };
    } finally {
      setIsLoading(false);
    }
  };

  const loginWithBiometrics = async (): Promise<BiometricSignInResult> => {
    const [support, account, parked] = await Promise.all([
      getBiometricSupport(),
      biometricStorage.getAccount(),
      biometricStorage.getParkedSession(),
    ]);
    if (!parked || !account || !support.available) {
      setBiometric((current) => ({ ...current, support, account, hasParkedSession: !!parked }));
      return { success: false, usePassword: true, error: 'Sign in with your password this time.' };
    }

    const check = await confirmWithBiometrics('Sign in to eco');
    if (check === 'cancelled') return { success: false, cancelled: true };
    if (check === 'fallback') return { success: false, usePassword: true };
    if (check === 'lockout') {
      return {
        success: false,
        usePassword: true,
        error: `Too many attempts. Use your password, or try ${support.label} again later.`,
      };
    }
    if (check !== 'success') {
      return { success: false, error: `Couldn't confirm ${support.label}. Try again or use your password.` };
    }

    setIsLoading(true);
    // The refresh token issued in exchange for the parked one, once the server has swapped it.
    let renewed: string | null = null;
    try {
      const result = await authApi.refreshWithToken(parked);
      renewed = result.data?.refreshToken ?? null;
      await biometricStorage.clearParkedSession();
      setBiometric((current) => ({ ...current, hasParkedSession: false }));
      const response = await authApi.getMe();
      const signedIn = response.data?.user || response.user;
      if (!signedIn) throw new Error('Could not load your account. Please try again.');
      setUser(signedIn);
      return { success: true };
    } catch (error: any) {
      if (error?.status === 401 || error?.status === 403) {
        // Expired, revoked (password changed, signed out everywhere) or the account was closed.
        await Promise.all([biometricStorage.clearParkedSession(), renewed ? authStorage.clear() : null]);
        setBiometric((current) => ({ ...current, hasParkedSession: false }));
        return {
          success: false,
          usePassword: true,
          error: 'Your saved sign-in has expired. Sign in with your password this time.',
        };
      }
      if (renewed) {
        // The session was renewed but the account didn't load (connection dropped): keep the new
        // session behind the fingerprint or face, so trying again still works.
        try {
          await biometricStorage.parkSession(renewed);
          await authStorage.clear();
          setBiometric((current) => ({ ...current, hasParkedSession: true }));
        } catch {
          // Leave the stored tokens as they are; the app signs in with them next time it opens.
        }
      }
      return { success: false, error: error?.message || 'Could not sign you in. Check your connection and try again.' };
    } finally {
      setIsLoading(false);
    }
  };

  const enableBiometric = async (): Promise<SignInResult> => {
    const current = userRef.current;
    if (!current) return { success: false, error: 'Sign in first.' };
    const support = await getBiometricSupport();
    if (!support.available) {
      // Phone settings call it a fingerprint, not Finger ID.
      const what = Platform.OS === 'android' && support.kind === 'fingerprint' ? 'a fingerprint' : support.label;
      return { success: false, error: `Set up ${what} in your phone's settings first.` };
    }
    const check = await confirmWithBiometrics(`Turn on ${support.label} sign-in`);
    if (check === 'cancelled' || check === 'fallback') return { success: false };
    if (check !== 'success') return { success: false, error: `Couldn't confirm ${support.label}. Try again.` };

    await biometricStorage.setAccount(current.email);
    setBiometric({ support, account: current.email.toLowerCase(), hasParkedSession: false });
    return { success: true };
  };

  const disableBiometric = async () => {
    const parked = await biometricStorage.getParkedSession();
    if (parked) {
      void authApi.revokeRefreshToken(parked);
      await biometricStorage.clearParkedSession();
    }
    await biometricStorage.setAccount(null);
    setBiometric((current) => ({ ...current, account: null, hasParkedSession: false }));
  };

  const logout = async () => {
    const current = userRef.current;
    try {
      const [support, account] = await Promise.all([getBiometricSupport(), biometricStorage.getAccount()]);
      const keepForBiometrics = !!current && support.available && account === current.email.toLowerCase();
      if (keepForBiometrics) {
        let parked: string | null = null;
        try {
          // Keep the session behind a fingerprint or face instead of ending it.
          parked = await authApi.parkSession();
          await biometricStorage.parkSession(parked);
          setBiometric((state) => ({ ...state, support, hasParkedSession: true }));
        } catch {
          if (parked) {
            // Swapped on the server but the phone couldn't store it: end just that session.
            await authApi.revokeRefreshToken(parked);
          } else {
            // Couldn't reach the server to keep it: sign out the usual way (password next time).
            await authApi.logout();
          }
        }
      } else {
        await authApi.logout();
      }
    } catch (e) {
      // Ignore logout errors
    } finally {
      setUser(null);
    }
  };

  const unlockWithBiometrics = async (): Promise<BiometricSignInResult> => {
    const support = await getBiometricSupport();
    if (!support.available) {
      return {
        success: false,
        usePassword: true,
        error: 'Fingerprint or face unlock is no longer set up on this phone. Use your password.',
      };
    }
    const check = await confirmWithBiometrics('Sign in to eco');
    if (check === 'success') {
      setLocked(false);
      return { success: true };
    }
    if (check === 'cancelled') return { success: false, cancelled: true };
    if (check === 'fallback') return { success: false, usePassword: true };
    if (check === 'lockout') {
      return { success: false, error: `Too many attempts. Use your password, or try ${support.label} again later.` };
    }
    return { success: false, error: `Couldn't confirm ${support.label}. Try again or use your password.` };
  };

  const leaveLock = async () => {
    // Give the startup restore a moment to finish, so the session can be kept for fingerprint
    // sign-in. If it's still waiting on the network after that, it's told to discard its result.
    await Promise.race([restoreRef.current, new Promise((resolve) => setTimeout(resolve, 5000))]);
    restoreGenerationRef.current += 1;
    await logout();
    setLocked(false);
  };

  const userEmail = user?.email.toLowerCase();
  const biometricStatus: BiometricStatus = {
    support: biometric.support,
    account: biometric.account,
    canSignIn: biometric.support.available && !!biometric.account && biometric.hasParkedSession,
    enabledForCurrentUser: !!userEmail && biometric.account === userEmail,
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        login,
        signup,
        loginWithGoogleIdToken,
        loginWithOAuthCode,
        logout,
        setUser,
        biometric: biometricStatus,
        loginWithBiometrics,
        enableBiometric,
        disableBiometric,
        locked,
        lockReady,
        unlockWithBiometrics,
        leaveLock,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  return useContext(AuthContext);
}
