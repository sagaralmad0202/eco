import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

/**
 * Fingerprint / Face ID sign-in.
 *
 * How it works: when someone who turned biometric sign-in on signs out, their session's refresh
 * token is kept ("parked") in the device's secure storage instead of being revoked. The login
 * screen can then hand it back to the server, but only after the phone confirms a fingerprint or
 * face. The server rotates it on every use and it expires like any session (JWT_REFRESH_EXPIRES_IN),
 * so a stale or revoked one simply falls back to the password.
 *
 * Both native modules are optional: on web, or in a development build made before
 * expo-local-authentication was added, biometric sign-in is just not offered.
 */

type LocalAuthModule = typeof import('expo-local-authentication');
type SecureStoreModule = typeof import('expo-secure-store');

let cachedLocalAuth: LocalAuthModule | null | undefined;
let cachedSecureStore: SecureStoreModule | null | undefined;

function getLocalAuth(): LocalAuthModule | null {
  if (cachedLocalAuth !== undefined) return cachedLocalAuth;
  try {
    cachedLocalAuth =
      Platform.OS !== 'web' && requireOptionalNativeModule('ExpoLocalAuthentication')
        ? (require('expo-local-authentication') as LocalAuthModule)
        : null;
  } catch {
    cachedLocalAuth = null;
  }
  return cachedLocalAuth;
}

function getSecureStore(): SecureStoreModule | null {
  if (cachedSecureStore !== undefined) return cachedSecureStore;
  try {
    cachedSecureStore =
      Platform.OS !== 'web' && requireOptionalNativeModule('ExpoSecureStore')
        ? (require('expo-secure-store') as SecureStoreModule)
        : null;
  } catch {
    cachedSecureStore = null;
  }
  return cachedSecureStore;
}

/** Email of the account biometric sign-in is turned on for. Unset = off. */
const ACCOUNT_KEY = 'eco.biometric.account';
/** The signed-out session waiting for a fingerprint or face. */
const PARKED_SESSION_KEY = 'eco.biometric.session';

async function readItem(key: string): Promise<string | null> {
  const store = getSecureStore();
  if (!store) return null;
  try {
    return await store.getItemAsync(key);
  } catch {
    return null;
  }
}

async function writeItem(key: string, value: string | null): Promise<void> {
  const store = getSecureStore();
  if (!store) return;
  try {
    if (value) {
      // This device only: never restored onto another phone from a backup.
      await store.setItemAsync(key, value, { keychainAccessible: store.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
    } else {
      await store.deleteItemAsync(key);
    }
  } catch {
    // Biometric sign-in is a convenience; if storage fails it's simply not offered.
  }
}

export type BiometricKind = 'face' | 'fingerprint' | 'iris';

export type BiometricSupport = {
  /** The phone has strong biometrics set up that can protect a sign-in. */
  available: boolean;
  kind: BiometricKind;
  /** What to call it in the UI: "Face ID", "Touch ID", "Finger ID", "face unlock" or "iris". */
  label: string;
};

export const NO_BIOMETRICS: BiometricSupport = { available: false, kind: 'fingerprint', label: 'fingerprint' };

export async function getBiometricSupport(): Promise<BiometricSupport> {
  const auth = getLocalAuth();
  if (!auth) return NO_BIOMETRICS;
  try {
    const [hasHardware, isEnrolled, types, level] = await Promise.all([
      auth.hasHardwareAsync(),
      auth.isEnrolledAsync(),
      auth.supportedAuthenticationTypesAsync(),
      auth.getEnrolledLevelAsync(),
    ]);
    // Android: only strong (Class 3) biometrics may unlock a sign-in. Many face unlocks are weak.
    const strongEnough = Platform.OS === 'ios' || level === auth.SecurityLevel.BIOMETRIC_STRONG;
    const hasFace = types.includes(auth.AuthenticationType.FACIAL_RECOGNITION);
    const hasFingerprint = types.includes(auth.AuthenticationType.FINGERPRINT);
    const kind: BiometricKind =
      hasFingerprint && !(Platform.OS === 'ios' && hasFace)
        ? 'fingerprint'
        : hasFace
          ? 'face'
          : types.includes(auth.AuthenticationType.IRIS)
            ? 'iris'
            : 'fingerprint';
    // Android's fingerprint is "Finger ID" in eco, named like Face ID and Touch ID on iPhone.
    const label =
      Platform.OS === 'ios'
        ? kind === 'face'
          ? 'Face ID'
          : 'Touch ID'
        : kind === 'face'
          ? 'face unlock'
          : kind === 'iris'
            ? 'iris'
            : 'Finger ID';
    return { available: hasHardware && isEnrolled && strongEnough, kind, label };
  } catch {
    return NO_BIOMETRICS;
  }
}

export type BiometricResult = 'success' | 'cancelled' | 'fallback' | 'lockout' | 'unavailable' | 'failed';

/** Shows the system fingerprint / Face ID prompt. */
export async function confirmWithBiometrics(promptMessage: string): Promise<BiometricResult> {
  const auth = getLocalAuth();
  if (!auth) return 'unavailable';
  try {
    const result = await auth.authenticateAsync({
      promptMessage,
      cancelLabel: 'Cancel',
      // The fallback is the eco password, not the phone's passcode.
      disableDeviceFallback: true,
      fallbackLabel: 'Use password',
      biometricsSecurityLevel: 'strong',
      requireConfirmation: false,
    });
    if (result.success) return 'success';
    switch (result.error) {
      case 'user_cancel':
      case 'system_cancel':
      case 'app_cancel':
        return 'cancelled';
      case 'user_fallback':
        return 'fallback';
      case 'lockout':
        return 'lockout';
      case 'not_enrolled':
      case 'not_available':
      case 'passcode_not_set':
        return 'unavailable';
      default:
        return 'failed';
    }
  } catch {
    return 'failed';
  }
}

export const biometricStorage = {
  getAccount: () => readItem(ACCOUNT_KEY),
  setAccount: (email: string | null) => writeItem(ACCOUNT_KEY, email ? email.toLowerCase() : null),
  getParkedSession: () => readItem(PARKED_SESSION_KEY),
  parkSession: (refreshToken: string | null) => writeItem(PARKED_SESSION_KEY, refreshToken),
  clearParkedSession: () => writeItem(PARKED_SESSION_KEY, null),
};
