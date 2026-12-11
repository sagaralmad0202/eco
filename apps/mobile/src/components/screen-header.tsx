import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';

import { Text } from '@/components/ui/text';
import { duration, useAppTheme } from '@/theme';

const HEADER_ENTERING = FadeIn.duration(duration.normal).reduceMotion(ReduceMotion.System);

type ScreenHeaderProps = {
  accessory?: ReactNode;
  leading?: ReactNode;
  title: string;
};

export function ScreenHeader({ accessory, leading, title }: ScreenHeaderProps) {
  const { colors, layout } = useAppTheme();

  return (
    <Animated.View
      entering={HEADER_ENTERING}
      style={[
        styles.container,
        {
          minHeight: layout.headerHeight,
          paddingHorizontal: layout.gutter,
          backgroundColor: colors.surface.default,
          borderBottomColor: colors.border.subtle,
        },
      ]}>
      {leading ? <View style={styles.accessory}>{leading}</View> : null}
      <Text accessibilityRole="header" variant="titleLarge" numberOfLines={1} style={styles.title}>
        {title}
      </Text>
      {accessory ? <View style={styles.accessory}>{accessory}</View> : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  title: {
    flexShrink: 1,
  },
  accessory: {
    minWidth: 24,
    minHeight: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
