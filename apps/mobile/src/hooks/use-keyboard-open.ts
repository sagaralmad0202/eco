import { useSyncExternalStore } from 'react';
import { Keyboard, Platform } from 'react-native';

let open = false;

function subscribe(onChange: () => void) {
  if (Platform.OS === 'web') return () => {};
  // iOS says so before the keyboard moves, so the layout can move with it; Android only after.
  const ios = Platform.OS === 'ios';
  const set = (next: boolean) => () => { open = next; onChange(); };
  const shown = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', set(true));
  const hidden = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', set(false));
  open = Keyboard.isVisible();
  return () => { shown.remove(); hidden.remove(); };
}

/** Whether the on-screen keyboard is up. */
export function useKeyboardOpen() {
  return useSyncExternalStore(subscribe, () => open, () => false);
}
