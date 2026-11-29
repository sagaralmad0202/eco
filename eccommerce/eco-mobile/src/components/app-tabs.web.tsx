import {
  Tabs,
  TabList,
  TabTrigger,
  TabSlot,
  TabTriggerSlotProps,
  TabListProps,
} from 'expo-router/ui';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, View, StyleSheet } from 'react-native';

import { ExternalLink } from './external-link';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useAppTheme } from '@/theme';

import { usePathname } from 'expo-router';
import { useCart } from '@/context/cart-context';

export default function AppTabs() {
  const pathname = usePathname();
  const isProduct = pathname?.startsWith('/product');
  const { cartCount } = useCart();

  return (
    <Tabs>
      <TabSlot style={[styles.tabSlot, isProduct && { paddingTop: 0 }]} />
      {!isProduct && (
        <TabList asChild>
          <CustomTabList>
            <TabTrigger name="home" href="/" asChild>
              <TabButton>Home</TabButton>
            </TabTrigger>
            <TabTrigger name="shop" href="/shop" asChild>
              <TabButton>Shop</TabButton>
            </TabTrigger>
            <TabTrigger name="bag" href="/bag" asChild>
              <TabButton badge={cartCount > 0 ? cartCount : undefined}>Bag</TabButton>
            </TabTrigger>
            <TabTrigger name="wishlist" href="/wishlist" asChild>
              <TabButton>Wishlist</TabButton>
            </TabTrigger>
            <TabTrigger name="profile" href="/profile" asChild>
              <TabButton>Profile</TabButton>
            </TabTrigger>
          </CustomTabList>
        </TabList>
      )}
    </Tabs>
  );
}

export function TabButton({ children, isFocused, badge, ...props }: TabTriggerSlotProps & { badge?: number }) {
  const { colors } = useAppTheme();
  return (
    <Pressable {...props} style={({ pressed }) => pressed && styles.pressed}>
      <ThemedView
        type={isFocused ? 'backgroundSelected' : 'backgroundElement'}
        style={[styles.tabButtonView, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
        <ThemedText type="small" themeColor={isFocused ? 'text' : 'textSecondary'}>
          {children}
        </ThemedText>
        {badge != null && badge > 0 && (
          <View style={{ backgroundColor: colors.commerce.badgeSale, borderRadius: 10, paddingHorizontal: 6, paddingVertical: 1 }}>
            <ThemedText style={{ color: colors.commerce.onBadgeSale, fontSize: 11, lineHeight: 14, fontWeight: '600' }}>{badge}</ThemedText>
          </View>
        )}
      </ThemedView>
    </Pressable>
  );
}

export function CustomTabList(props: TabListProps) {
  const { colors } = useAppTheme();

  return (
    <View {...props} style={styles.tabListContainer}>
      <ThemedView type="backgroundElement" style={styles.innerContainer}>
        <ThemedText type="smallBold" style={styles.brandText}>
          eco
        </ThemedText>

        {props.children}

        <ExternalLink href="https://docs.expo.dev" asChild>
          <Pressable style={styles.externalPressable}>
            <ThemedText type="link">Docs</ThemedText>
            <Ionicons
              color={colors.text.primary}
              name="open-outline"
              size={12}
            />
          </Pressable>
        </ExternalLink>
      </ThemedView>
    </View>
  );
}

const styles = StyleSheet.create({
  tabSlot: {
    height: '100%',
    paddingTop: 64,
  },
  tabListContainer: {
    position: 'absolute',
    width: '100%',
    padding: Spacing.three,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
  },
  innerContainer: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.five,
    borderRadius: Spacing.five,
    flexDirection: 'row',
    alignItems: 'center',
    flexGrow: 1,
    gap: Spacing.two,
    maxWidth: MaxContentWidth,
  },
  brandText: {
    marginRight: 'auto',
  },
  pressed: {
    opacity: 0.7,
  },
  tabButtonView: {
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.three,
  },
  externalPressable: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.one,
    marginLeft: Spacing.three,
  },
});
