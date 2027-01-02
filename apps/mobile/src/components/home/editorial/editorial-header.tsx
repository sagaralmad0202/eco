import { Ionicons } from '@expo/vector-icons';
import { usePathname, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { useAuth } from '@/context/auth-context';
import { useNotifications } from '@/context/notifications-context';
import { useAppTheme } from '@/theme';

import { KitIcon } from './kit-icon';
import { EcoLogo, headingFace, useEditorialLayout, useKitHeaderBar } from './primitives';

type EditorialHeaderProps = {
  cartCount: number;
  onOpenMenu: () => void;
  onSearch: () => void;
  onOpenBag: () => void;
  /** No tint: the bar takes the page colour, as on the kit's dark collection page. */
  flat?: boolean;
  /** The kit's white bar (product, checkout). */
  white?: boolean;
  /** Adds a small back arrow beside the menu, for pages a shopper steps into. */
  back?: { label: string; onPress: () => void };
};

/** Touch area around each 24pt icon (Android asks 48dp; iOS 44pt). */
const TOUCH = 48;

/**
 * Kit header (Figma "Header", fill #E7EAEF): menu at x 16, the logo centred
 * (140 × 40, here the text "eco"), search at x 288 and the bag at x 328, every icon 24 and
 * vertically centred. Signed-in shoppers also get eco's bell, left of the search. Positions scale with the width. The tint runs up behind the status
 * bar, notch or Dynamic Island; the row itself starts right below it (useKitHeaderBar).
 */
export function EditorialHeader({ cartCount, onOpenMenu, onSearch, onOpenBag, flat = false, white = false, back }: EditorialHeaderProps) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { width, s } = useEditorialLayout();
  const bagLabel = cartCount > 0 ? `Open bag, ${cartCount} ${cartCount === 1 ? 'item' : 'items'}` : 'Open bag';
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated } = useAuth();
  const { unread } = useNotifications();
  const icon = s(24);
  const { top, height } = useKitHeaderBar();
  const iconTop = (height - TOUCH) / 2;
  const ink = colors.editorial.logo;
  const fill = flat ? colors.editorial.night : white ? colors.editorial.sheet : colors.editorial.header;
  // Icon centres on the frame: menu 16 + 12, search 288 + 12, bag 328 + 12.
  const leftOf = (centre: number) => s(centre) - TOUCH / 2;
  const rightOf = (centreFromRight: number) => s(centreFromRight) - TOUCH / 2;

  return (
    <View
      style={[
        styles.outer,
        { backgroundColor: fill, paddingTop: top, paddingLeft: insets.left, paddingRight: insets.right },
      ]}
    >
      <View style={{ width, height, alignSelf: 'center' }}>
        <View pointerEvents="none" style={styles.logo}>
          <EcoLogo />
        </View>

        <Touchable
          accessibilityRole="button"
          accessibilityLabel="Open menu"
          activeOpacity={0.6}
          onPress={onOpenMenu}
          style={[styles.icon, { left: leftOf(28), top: iconTop }]}
        >
          <KitIcon name="menu" size={icon} color={ink} />
        </Touchable>
        {back ? (
          <Touchable
            accessibilityRole="button"
            accessibilityLabel={back.label}
            activeOpacity={0.6}
            onPress={back.onPress}
            style={[styles.back, { left: Math.max(leftOf(28) + TOUCH, s(70) - 20), top: iconTop }]}
          >
            <KitIcon name="arrow-left" size={s(20)} color={ink} />
          </Touchable>
        ) : null}

        {isAuthenticated ? (
          <Touchable
            accessibilityRole="button"
            accessibilityLabel={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
            activeOpacity={0.6}
            onPress={() => {
              // The list's back arrow returns to the page it was opened from.
              if (pathname !== '/notifications') router.push({ pathname: '/notifications', params: { from: pathname } });
            }}
            style={[styles.icon, { right: rightOf(115), top: iconTop }]}
          >
            <Ionicons name="notifications-outline" size={s(22)} color={ink} />
            {unread > 0 ? (
              <View style={[styles.count, { backgroundColor: colors.editorial.accent, borderColor: fill }]}>
                <Text maxFontSizeMultiplier={1} style={[styles.countText, { color: colors.editorial.onPhoto }]}>
                  {unread > 99 ? '99+' : unread}
                </Text>
              </View>
            ) : null}
          </Touchable>
        ) : null}

        <Touchable
          accessibilityRole="button"
          accessibilityLabel="Search products"
          activeOpacity={0.6}
          onPress={onSearch}
          style={[styles.icon, { right: rightOf(75), top: iconTop }]}
        >
          <KitIcon name="search" size={icon} color={ink} />
        </Touchable>

        <Touchable
          accessibilityRole="button"
          accessibilityLabel={bagLabel}
          activeOpacity={0.6}
          onPress={onOpenBag}
          style={[styles.icon, { right: rightOf(35), top: iconTop }]}
        >
          <KitIcon name="bag" size={icon} color={ink} />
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
  back: { position: 'absolute', width: 40, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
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
