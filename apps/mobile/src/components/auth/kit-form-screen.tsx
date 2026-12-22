import type { ReactNode, Ref } from 'react';
import { KeyboardAvoidingView, Platform, type ScrollView, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FormScrollView } from '@/components/ui/form-scroll-view';
import { SectionTitle, useEditorialLayout } from '@/components/home/editorial/primitives';
import { StoreHeader } from '@/components/home/editorial/store-header';
import { useAppTheme } from '@/theme';

/** Form columns stop growing here, so fields stay readable on tablets. */
const MAX_FORM_WIDTH = 480;

/** An account page's title, where the kit sets it: 29.5 under the header, the rule close below. */
export function KitPageTitle({ children }: { children: string }) {
  const { s } = useEditorialLayout();
  return <SectionTitle ruleTop={32.6} style={{ marginTop: s(5.5) }}>{children}</SectionTitle>;
}

/** A kit page that holds a form: header with back, a scrolling column, and room for the keyboard. */
export function KitFormScreen({ backLabel, onBack, children, scrollRef, bottomInset = true, bar }: {
  backLabel: string;
  onBack: () => void;
  children: ReactNode;
  scrollRef?: Ref<ScrollView>;
  /** Off for pages above the tab bar, which already clears the home indicator. */
  bottomInset?: boolean;
  /** The kit's black bar, fixed under the form. */
  bar?: ReactNode;
}) {
  const { colors, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { s, gutter } = useEditorialLayout();
  return (
    <View style={[styles.flex, { backgroundColor: colors.editorial.sheet }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <StoreHeader back={{ label: backLabel, onPress: onBack }} />
      {/* "padding" on Android too: the app draws edge-to-edge there, so the window no longer
          resizes for the keyboard and the lower fields would sit under it. */}
      <KeyboardAvoidingView behavior="padding" style={styles.flex}>
        <FormScrollView
          ref={scrollRef}
          keyboardShouldPersistTaps="handled"
          // Interactive dismissal is iOS-only; on Android dragging the form dismisses the keyboard.
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ flexGrow: 1, paddingTop: s(24), paddingHorizontal: gutter, paddingBottom: s(24) + (bottomInset ? insets.bottom : 0) }}
        >
          <View style={styles.column}>{children}</View>
        </FormScrollView>
        {bar}
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  column: { width: '100%', maxWidth: MAX_FORM_WIDTH, alignSelf: 'center' },
});
