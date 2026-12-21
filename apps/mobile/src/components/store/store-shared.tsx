import { Ionicons } from '@expo/vector-icons';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';

import { Text } from '@/components/ui/text';
import { typography, useAppTheme } from '@/theme';

/** Side padding of the store-front screen (spec: 32). */
export const STORE_GUTTER = 32;

/**
 * The store cards' soft green shadow. iOS (and web) draw the spec's box shadow; Android uses
 * native elevation tinted the same green, as the spec asks.
 */
export function useCardShadow(): ViewStyle {
  const { elevation, colors } = useAppTheme();
  return Platform.OS === 'android' ? { elevation: 6, shadowColor: colors.store.accent } : elevation.card;
}

/** Five stars filled to the rating (halves included) and the review count, e.g. "(38)". */
export function StarRating({ rating, count }: { rating: string; count?: number }) {
  const { colors } = useAppTheme();
  const value = Number(rating) || 0;
  const reviews = count ?? 0;
  const label = value > 0
    ? `Rated ${value} out of 5 from ${reviews} ${reviews === 1 ? 'review' : 'reviews'}`
    : 'No reviews yet';

  return (
    <View style={styles.row} accessible accessibilityLabel={label}>
      <View style={styles.stars}>
        {[1, 2, 3, 4, 5].map((step) => {
          const name = value >= step ? 'star' : value >= step - 0.5 ? 'star-half' : 'star';
          const filled = value >= step - 0.5;
          return <Ionicons key={step} name={name} size={12} color={filled ? colors.store.star : colors.store.starEmpty} />;
        })}
      </View>
      <Text maxFontSizeMultiplier={1.3} style={[styles.count, { color: colors.store.meta }]}>({reviews})</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  stars: { flexDirection: 'row', gap: 1 },
  count: { ...typography.bodySmall },
});
