import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { font, typography, useAppTheme } from '@/theme';

type HomeTopBarProps = {
  cartCount: number;
  onOpenMenu: () => void;
  onOpenBag: () => void;
  onOpenProfile: () => void;
};

/**
 * Home's top bar, after the UIPro "11 Home" design: menu on the left, "My Bag" with a count
 * bubble on the right. eco keeps its wordmark beside the menu and a profile shortcut.
 */
export function HomeTopBar({ cartCount, onOpenMenu, onOpenBag, onOpenProfile }: HomeTopBarProps) {
  const { colors } = useAppTheme();
  const bagLabel = cartCount > 0 ? `Open bag, ${cartCount} ${cartCount === 1 ? 'item' : 'items'}` : 'Open bag';

  return (
    <View style={[styles.bar, { backgroundColor: colors.background.default }]}>
      <View style={styles.left}>
        <Touchable accessibilityRole="button" accessibilityLabel="Open menu" style={styles.iconBtn} activeOpacity={0.7} onPress={onOpenMenu}>
          <Ionicons name="menu" size={26} color={colors.text.primary} />
        </Touchable>
        <Text maxFontSizeMultiplier={1} style={[styles.wordmark, { color: colors.text.primary }]}>eco</Text>
      </View>

      <View style={styles.right}>
        {/* "My Bag" + count bubble (the design's "My Cart"). */}
        <Touchable accessibilityRole="button" accessibilityLabel={bagLabel} style={styles.bagBtn} activeOpacity={0.7} onPress={onOpenBag}>
          <Text maxFontSizeMultiplier={1.2} style={[styles.bagText, { color: colors.text.primary }]}>My Bag</Text>
          {cartCount > 0 ? (
            <View style={[styles.count, { backgroundColor: colors.promo.count, borderColor: colors.background.default }]}>
              <Text maxFontSizeMultiplier={1} style={[styles.countText, { color: colors.promo.onCount }]}>
                {cartCount > 99 ? '99+' : cartCount}
              </Text>
            </View>
          ) : (
            <Ionicons name="bag-handle-outline" size={22} color={colors.text.primary} />
          )}
        </Touchable>
        <Touchable accessibilityRole="button" accessibilityLabel="Open profile" style={styles.iconBtn} activeOpacity={0.7} onPress={onOpenProfile}>
          <Ionicons name="person-outline" size={22} color={colors.text.primary} />
        </Touchable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: 60,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  left: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  right: { flexDirection: 'row', alignItems: 'center' },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  /** The "eco" wordmark: Poppins Bold, tightly tracked. */
  wordmark: { ...font('bold'), fontSize: 24, lineHeight: 28, letterSpacing: -0.9, marginLeft: 6 },
  bagBtn: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4 },
  bagText: { ...typography.title, ...font('regular') },
  count: {
    minWidth: 26,
    height: 26,
    paddingHorizontal: 5,
    borderRadius: 13,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: { ...typography.count, fontSize: 13 },
});
