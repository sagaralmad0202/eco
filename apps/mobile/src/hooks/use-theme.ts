import { Colors } from '@/constants/theme';
import { useAppTheme } from '@/theme';

/**
 * Legacy colour hook: { text, background, backgroundElement, backgroundSelected, textSecondary }.
 * Follows the user's Appearance setting. Prefer `useAppTheme()` in new code.
 */
export function useTheme() {
  return Colors[useAppTheme().scheme];
}
