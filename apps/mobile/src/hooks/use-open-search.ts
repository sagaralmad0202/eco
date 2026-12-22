import { useCallback } from 'react';
import { usePathname, useRouter, type Href } from 'expo-router';

/** Opens the search screen, whose ✕ comes back to the screen it was opened from. */
export function useOpenSearch() {
  const router = useRouter();
  const from = usePathname();
  return useCallback(() => router.push({ pathname: '/search', params: { from } } as Href), [router, from]);
}
