import type { ReactNode, Ref } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useEditorialLayout } from '@/components/home/editorial/primitives';
import { KitHeader } from '@/components/orders/kit-header';
import { useAppTheme } from '@/theme';

/** Form columns stop growing here, so fields stay readable on tablets. */
const MAX_FORM_WIDTH = 480;

/** A kit page that holds a form: header with back, a scrolling column, and room for the keyboard. */
export function KitFormScreen({ backLabel, onBack, children, scrollRef, bottomInset = true }: {
  backLabel: string;
  onBack: () => void;
  children: ReactNode;
  scrollRef?: Ref<ScrollView>;
  /** Off for pages above the tab bar, which already clears the home indicator. */
  bottomInset?: boolean;
}) {
  const { colors, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { s, gutter } = useEditorialLayout();
  return (
    <View style={[styles.flex, { backgroundColor: colors.editorial.page }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <KitHeader backLabel={backLabel} onBack={onBack} />
      {/* "padding" on Android too: the app draws edge-to-edge there, so the window no longer
          resizes for the keyboard and the lower fields would sit under it. */}
      <KeyboardAvoidingView behavior="padding" style={styles.flex}>
        <ScrollView
          ref={scrollRef}
          keyboardShouldPersistTaps="handled"
          // Interactive dismissal is iOS-only; on Android dragging the form dismisses the keyboard.
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ flexGrow: 1, paddingTop: s(16), paddingHorizontal: gutter, paddingBottom: s(24) + (bottomInset ? insets.bottom : 0) }}
        >
          <View style={styles.column}>{children}</View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  column: { width: '100%', maxWidth: MAX_FORM_WIDTH, alignSelf: 'center' },
});
