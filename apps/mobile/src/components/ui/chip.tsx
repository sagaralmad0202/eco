import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useAppTheme } from '@/theme';

import type { IoniconName } from './button';
import { PressableScale } from './pressable';
import { Text } from './text';

export type ChipProps = {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IoniconName;
  /** Optional count shown after the label ("Bags 12"). */
  count?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
};

/**
 * Selectable filter / category chip. Selected chips fill with the primary ink; changes
 * confirm with a selection haptic.
 */
export function Chip({ label, selected = false, onPress, icon, count, disabled, style, accessibilityLabel }: ChipProps) {
  const { colors, shape, borderWidth, motion } = useAppTheme();
  const foreground = selected ? colors.action.onPrimary : disabled ? colors.text.disabled : colors.text.secondary;
  const meta = selected ? colors.action.onPrimary : colors.text.tertiary;

  return (
    <PressableScale
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected, disabled: !!disabled }}
      disabled={disabled}
      haptic={selected ? undefined : 'selection'}
      hitSlop={CHIP_HIT_SLOP}
      onPress={onPress}
      scaleTo={motion.pressScale.chip}
      style={[
        styles.chip,
        {
          borderRadius: shape.chip,
          borderWidth: borderWidth.thin,
          backgroundColor: selected ? colors.action.primary : colors.surface.default,
          borderColor: selected ? colors.action.primary : colors.border.default,
        },
        style,
      ]}>
      <View style={styles.content}>
        {icon ? <Ionicons name={icon} size={15} color={foreground} /> : null}
        <Text variant="label" weight={selected ? 'semibold' : 'medium'} style={{ color: foreground }} numberOfLines={1}>
          {label}
        </Text>
        {count != null ? (
          <Text variant="labelSmall" style={{ color: meta }}>
            {count}
          </Text>
        ) : null}
      </View>
    </PressableScale>
  );
}

/** 40pt chip + 4pt slop = 48pt touch target. */
const CHIP_HIT_SLOP = { top: 4, bottom: 4, left: 0, right: 0 };

const styles = StyleSheet.create({
  chip: {
    minHeight: 40,
    paddingHorizontal: 18,
    justifyContent: 'center',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
});
