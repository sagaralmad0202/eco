import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useAppTheme } from '@/theme';

import { Text } from './text';

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export type StatusBadgeProps = {
  label: string;
  tone?: StatusTone;
  /** Leading dot, for live states ("In stock", "On its way"). */
  dot?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** Soft status pill — tinted surface + AA text, correct in both colour schemes. */
export function StatusBadge({ label, tone = 'neutral', dot = false, style }: StatusBadgeProps) {
  const { colors, radius } = useAppTheme();
  const palette =
    tone === 'neutral'
      ? { surface: colors.surface.muted, text: colors.text.secondary }
      : { surface: colors.status[tone].surface, text: colors.status[tone].text };

  return (
    <View style={[styles.badge, { backgroundColor: palette.surface, borderRadius: radius.full }, style]}>
      {dot ? <View style={[styles.dot, { backgroundColor: palette.text }]} /> : null}
      <Text variant="labelSmall" weight="semibold" style={{ color: palette.text }} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    minHeight: 26,
    paddingHorizontal: 10,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
