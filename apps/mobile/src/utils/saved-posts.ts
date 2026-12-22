import { requireOptionalNativeModule } from 'expo';
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

/** Blog posts bookmarked on this phone. */
const STORAGE_KEY = 'eco.savedPosts';

const nativeStore = () =>
  requireOptionalNativeModule('ExpoSecureStore') ? (require('expo-secure-store') as typeof import('expo-secure-store')) : null;

let saved: string[] = [];
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(next: string[]) {
  saved = next;
  listeners.forEach((listener) => listener());
}

function load(): Promise<void> {
  loading ??= (async () => {
    try {
      const raw = Platform.OS === 'web' ? globalThis.localStorage?.getItem(STORAGE_KEY) : await nativeStore()?.getItemAsync(STORAGE_KEY);
      const value: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(value)) set(value.filter((slug): slug is string => typeof slug === 'string'));
    } catch {
      // Unreadable: start with none.
    }
  })();
  return loading;
}

async function persist() {
  try {
    const raw = JSON.stringify(saved);
    if (Platform.OS === 'web') globalThis.localStorage?.setItem(STORAGE_KEY, raw);
    else await nativeStore()?.setItemAsync(STORAGE_KEY, raw);
  } catch {
    // Not kept; it still applies until the app closes.
  }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export function useSavedPosts() {
  const slugs = useSyncExternalStore(subscribe, () => saved, () => saved);
  useEffect(() => { void load(); }, []);
  const toggle = useCallback(async (slug: string) => {
    await load();
    set(saved.includes(slug) ? saved.filter((item) => item !== slug) : [...saved, slug]);
    await persist();
  }, []);
  return { slugs, toggle };
}
