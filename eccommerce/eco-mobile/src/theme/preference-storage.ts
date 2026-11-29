import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

export type ThemePreference = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'eco.appearance';

type SecureStoreModule = typeof import('expo-secure-store');
let secureStore: SecureStoreModule | null | undefined;

function getSecureStore(): SecureStoreModule | null {
  if (secureStore !== undefined) return secureStore;
  try {
    // Check for the native module first so an older dev build degrades to "system".
    secureStore = requireOptionalNativeModule('ExpoSecureStore')
      ? (require('expo-secure-store') as SecureStoreModule)
      : null;
  } catch {
    secureStore = null;
  }
  return secureStore;
}

function isPreference(value: unknown): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark';
}

export async function readThemePreference(): Promise<ThemePreference | null> {
  try {
    const value =
      Platform.OS === 'web'
        ? globalThis.localStorage?.getItem(STORAGE_KEY)
        : await getSecureStore()?.getItemAsync(STORAGE_KEY);
    return isPreference(value) ? value : null;
  } catch {
    return null;
  }
}

export async function writeThemePreference(preference: ThemePreference): Promise<void> {
  try {
    if (Platform.OS === 'web') globalThis.localStorage?.setItem(STORAGE_KEY, preference);
    else await getSecureStore()?.setItemAsync(STORAGE_KEY, preference);
  } catch {
    // Not persisted; the choice still applies for this session.
  }
}
