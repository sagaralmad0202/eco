import { Ionicons } from '@expo/vector-icons';
import { StyleSheet } from 'react-native';

import { Touchable } from '@/components/ui/touchable';
import { useAppTheme } from '@/theme';

/** The kit's wishlist heart, in the corner of a product photo: an accent outline, filled once saved. */
export function KitHeart({ saved, name, onPress, size }: { saved: boolean; name: string; onPress: () => void; size: number }) {
  const { colors } = useAppTheme();
  return (
    <Touchable
      accessibilityRole="button"
      accessibilityState={{ selected: saved }}
      accessibilityLabel={`${saved ? 'Remove' : 'Save'} ${name} ${saved ? 'from' : 'to'} wishlist`}
      activeOpacity={0.6}
      onPress={onPress}
      style={styles.heart}
    >
      <Ionicons name={saved ? 'heart' : 'heart-outline'} size={size} color={colors.editorial.accent} />
    </Touchable>
  );
}

const styles = StyleSheet.create({
  heart: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
