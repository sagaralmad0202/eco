import { requireOptionalNativeModule } from 'expo';
import { useEffect, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

/** The last few searches made on this phone, newest first. */
const STORAGE_KEY = 'eco.recentSearches';
const MAX_TERMS = 8;
const MAX_LENGTH = 60;

const nativeStore = () =>
  requireOptionalNativeModule('ExpoSecureStore') ? (require('expo-secure-store') as typeof import('expo-secure-store')) : null;

let recent: string[] = [];
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(next: string[]) {
  recent = next;
  listeners.forEach((listener) => listener());
}

function load(): Promise<void> {
  loading ??= (async () => {
    try {
      const raw = Platform.OS === 'web' ? globalThis.localStorage?.getItem(STORAGE_KEY) : await nativeStore()?.getItemAsync(STORAGE_KEY);
      const value: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(value)) set(value.filter((term): term is string => typeof term === 'string').slice(0, MAX_TERMS));
    } catch {
      // Unreadable: start with none.
    }
  })();
  return loading;
}

async function change(update: (terms: string[]) => string[]) {
  await load();
  set(update(recent));
  try {
    const raw = JSON.stringify(recent);
    if (Platform.OS === 'web') globalThis.localStorage?.setItem(STORAGE_KEY, raw);
    else await nativeStore()?.setItemAsync(STORAGE_KEY, raw);
  } catch {
    // Not kept; it still applies until the app closes.
  }
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export function addRecentSearch(term: string) {
  const clean = term.trim().slice(0, MAX_LENGTH);
  if (!clean) return;
  void change((terms) => [clean, ...terms.filter((item) => !same(item, clean))].slice(0, MAX_TERMS));
}

export function removeRecentSearch(term: string) {
  void change((terms) => terms.filter((item) => !same(item, term)));
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export function useRecentSearches() {
  const terms = useSyncExternalStore(subscribe, () => recent, () => recent);
  useEffect(() => { void load(); }, []);
  return terms;
}
