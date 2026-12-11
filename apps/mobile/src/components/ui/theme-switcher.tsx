import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { haptics, useAppTheme, useThemePreference, type ThemePreference } from '@/theme';

import type { IoniconName } from './button';
import { Text } from './text';

const OPTIONS: { value: ThemePreference; label: string; icon: IoniconName; activeIcon: IoniconName }[] = [
  { value: 'system', label: 'System', icon: 'phone-portrait-outline', activeIcon: 'phone-portrait' },
  { value: 'light', label: 'Light', icon: 'sunny-outline', activeIcon: 'sunny' },
  { value: 'dark', label: 'Dark', icon: 'moon-outline', activeIcon: 'moon' },
];

const INSET = 4;

/** Appearance control (System / Light / Dark). The choice is saved and applied app-wide. */
export function ThemeSwitcher() {
  const { colors, elevation, motion } = useAppTheme();
  const { preference, setPreference } = useThemePreference();
  const [trackWidth, setTrackWidth] = useState(0);

  const segmentWidth = trackWidth > 0 ? (trackWidth - INSET * 2) / OPTIONS.length : 0;
  const index = Math.max(0, OPTIONS.findIndex((option) => option.value === preference));
  const offset = useSharedValue(0);
  const placed = useRef(false);

  useEffect(() => {
    if (segmentWidth === 0) return;
    // First layout: place the thumb on the saved option; afterwards, spring between options.
    offset.value = placed.current ? withSpring(index * segmentWidth, motion.spring.snappy) : index * segmentWidth;
    placed.current = true;
  }, [index, segmentWidth, offset, motion.spring.snappy]);

  const thumbStyle = useAnimatedStyle(() => ({ transform: [{ translateX: offset.value }] }));

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Appearance"
      onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}
      style={[styles.track, { backgroundColor: colors.surface.muted }]}>
      {segmentWidth > 0 ? (
        <Animated.View
          style={[
            styles.thumb,
            elevation.sm,
            { width: segmentWidth, backgroundColor: colors.surface.raised },
            thumbStyle,
          ]}
        />
      ) : null}
      {OPTIONS.map((option) => {
        const selected = option.value === preference;
        const tint = selected ? colors.text.primary : colors.text.secondary;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected, selected }}
            accessibilityLabel={`${option.label} appearance`}
            onPress={() => {
              if (selected) return;
              haptics.selection();
              setPreference(option.value);
            }}
            style={styles.segment}>
            <Ionicons name={selected ? option.activeIcon : option.icon} size={16} color={tint} />
            <Text variant="label" weight={selected ? 'semibold' : 'medium'} style={{ color: tint }}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    borderRadius: 999,
    padding: INSET,
  },
  thumb: {
    position: 'absolute',
    top: INSET,
    bottom: INSET,
    left: INSET,
    borderRadius: 999,
  },
  segment: {
    flex: 1,
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
});
