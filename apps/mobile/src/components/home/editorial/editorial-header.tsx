import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { useAppTheme } from '@/theme';

import { EcoLogo, headingFace, useEditorialLayout } from './primitives';

type EditorialHeaderProps = {
  cartCount: number;
  onOpenMenu: () => void;
  onSearch: () => void;
  onOpenBag: () => void;
  /** No tint: the bar takes the page colour, as on the kit's dark collection page. */
  flat?: boolean;
};

/** Touch area around each 24pt icon (Android asks 48dp; iOS 44pt). */
const TOUCH = 48;

/**
 * Kit header (Figma "Header", 375 × 60, fill #E7EAEF): menu at x 16, the logo centred
 * (140 × 40, here the text "eco"), search at x 288 and the bag at x 328, every icon 24 and
 * vertically centred. Positions scale with the width. The tint runs up behind the status
 * bar, notch or Dynamic Island; the bar itself starts below the safe-area inset.
 */
export function EditorialHeader({ cartCount, onOpenMenu, onSearch, onOpenBag, flat = false }: EditorialHeaderProps) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { width, s } = useEditorialLayout();
  const bagLabel = cartCount > 0 ? `Open bag, ${cartCount} ${cartCount === 1 ? 'item' : 'items'}` : 'Open bag';
  const icon = Math.max(20, s(21));
  // Compact bar: just tall enough for the 48pt touch areas.
  const height = Math.max(TOUCH, s(48));
  const ink = colors.editorial.logo;
  const fill = flat ? colors.editorial.page : colors.editorial.header;
  // Icon centres on the frame: menu 16 + 12, search 288 + 12, bag 328 + 12.
  const leftOf = (centre: number) => s(centre) - TOUCH / 2;
  const rightOf = (centreFromRight: number) => s(centreFromRight) - TOUCH / 2;

  return (
    <View
      style={[
        styles.outer,
        { backgroundColor: fill, paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right },
      ]}
    >
      <View style={{ width, height, alignSelf: 'center' }}>
        <View pointerEvents="none" style={styles.logo}>
          <EcoLogo scale={0.76} />
        </View>

        <Touchable
          accessibilityRole="button"
          accessibilityLabel="Open menu"
          activeOpacity={0.6}
          onPress={onOpenMenu}
          style={[styles.icon, { left: leftOf(28), top: (height - TOUCH) / 2 }]}
        >
          <Ionicons name="reorder-three-outline" size={icon + 3} color={ink} />
        </Touchable>

        <Touchable
          accessibilityRole="button"
          accessibilityLabel="Search products"
          activeOpacity={0.6}
          onPress={onSearch}
          style={[styles.icon, { right: rightOf(75), top: (height - TOUCH) / 2 }]}
        >
          <Ionicons name="search-outline" size={icon} color={ink} />
        </Touchable>

        <Touchable
          accessibilityRole="button"
          accessibilityLabel={bagLabel}
          activeOpacity={0.6}
          onPress={onOpenBag}
          style={[styles.icon, { right: rightOf(35), top: (height - TOUCH) / 2 }]}
        >
          <Ionicons name="bag-outline" size={icon} color={ink} />
          {cartCount > 0 ? (
            <View style={[styles.count, { backgroundColor: colors.editorial.accent, borderColor: fill }]}>
              <Text maxFontSizeMultiplier={1} style={[styles.countText, { color: colors.editorial.onPhoto }]}>
                {cartCount > 99 ? '99+' : cartCount}
              </Text>
            </View>
          ) : null}
        </Touchable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { width: '100%', zIndex: 2 },
  logo: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  icon: { position: 'absolute', width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  count: {
    position: 'absolute',
    top: 7,
    right: 6,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 3,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: { ...headingFace, fontSize: 9, lineHeight: 11 },
});
