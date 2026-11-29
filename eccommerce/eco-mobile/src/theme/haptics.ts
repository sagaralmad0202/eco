import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/**
 * Haptic vocabulary. Use with restraint — feedback confirms a meaningful change:
 * - selection: tab, chip, segment or size changed
 * - light:     minor tap on a custom control (stepper)
 * - medium:    long-press, drag start
 * - success:   added to bag, order placed
 * - warning:   blocked action (sold out, sign-in required)
 * - error:     failed action
 * - toggleOn / toggleOff: wishlist and other binary toggles
 *
 * iOS uses UIFeedbackGenerator; Android uses View.performHapticFeedback (no VIBRATE
 * permission, honours the system touch-feedback setting). Builds that predate
 * expo-haptics, and the web, silently do nothing.
 */
export type HapticKind = 'selection' | 'light' | 'medium' | 'success' | 'warning' | 'error' | 'toggleOn' | 'toggleOff';

const ios: Record<HapticKind, () => Promise<void>> = {
  selection: () => Haptics.selectionAsync(),
  light: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  medium: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
  success: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  warning: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
  error: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  toggleOn: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  toggleOff: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft),
};

const android: Record<HapticKind, Haptics.AndroidHaptics> = {
  selection: Haptics.AndroidHaptics.Segment_Tick,
  light: Haptics.AndroidHaptics.Virtual_Key,
  medium: Haptics.AndroidHaptics.Long_Press,
  success: Haptics.AndroidHaptics.Confirm,
  warning: Haptics.AndroidHaptics.Reject,
  error: Haptics.AndroidHaptics.Reject,
  toggleOn: Haptics.AndroidHaptics.Toggle_On,
  toggleOff: Haptics.AndroidHaptics.Toggle_Off,
};

const ignore = () => {};

export function haptic(kind: HapticKind): void {
  if (Platform.OS === 'ios') {
    ios[kind]().catch(ignore);
  } else if (Platform.OS === 'android') {
    Haptics.performAndroidHapticsAsync(android[kind]).catch(ignore);
  }
}

export const haptics = {
  selection: () => haptic('selection'),
  light: () => haptic('light'),
  medium: () => haptic('medium'),
  success: () => haptic('success'),
  warning: () => haptic('warning'),
  error: () => haptic('error'),
  toggle: (on: boolean) => haptic(on ? 'toggleOn' : 'toggleOff'),
};
