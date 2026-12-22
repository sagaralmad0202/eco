import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState, type ComponentProps } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { KitButton } from '@/components/auth/kit-auth';
import { EditorialFooter } from '@/components/home/editorial/editorial-footer';
import { EditorialHeader } from '@/components/home/editorial/editorial-header';
import { EditorialMenu } from '@/components/home/editorial/editorial-menu';
import { headingFace, SectionTitle, useEditorialLayout } from '@/components/home/editorial/primitives';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { useAuth } from '@/context/auth-context';
import { useCart } from '@/context/cart-context';
import { productsApi, type CategoryNode } from '@/services/products-api';
import { layout, useAppTheme } from '@/theme';

type Tile = { label: string; icon: ComponentProps<typeof Ionicons>['name']; route: Href; open?: boolean };

const TILES: Tile[] = [
  // Appearance and the Privacy Notice are for everyone, signed in or not.
  { label: 'Setting', icon: 'settings-outline', route: '/settings', open: true },
  { label: 'Profile', icon: 'person-outline', route: '/profile-details' },
  { label: 'Password', icon: 'lock-closed-outline', route: '/change-password' },
  { label: 'Orders', icon: 'basket-outline', route: '/order-menu' },
  { label: 'Shipping address', icon: 'location-outline', route: '/addresses' },
  { label: 'Email notification', icon: 'chatbox-ellipses-outline', route: '/email-notifications' },
];

/** My account (Figma 417:615, "Account"): six ways into the account, two by two, over the kit footer. */
export default function AccountScreen() {
  const router = useRouter();
  const { colors, isDark } = useAppTheme();
  const { s, fs, gutter } = useEditorialLayout();
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const { cartCount } = useCart();
  const { ink, body, page } = colors.editorial;
  const [menuOpen, setMenuOpen] = useState(false);
  const [departments, setDepartments] = useState<CategoryNode[]>([]);
  const signedOut = !isAuthenticated && !isLoading;

  const openMenu = () => {
    setMenuOpen(true);
    if (!departments.length) productsApi.listCategoryTree().then(setDepartments).catch(() => {});
  };

  return (
    <View style={[styles.flex, { backgroundColor: page }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <EditorialHeader cartCount={cartCount} onOpenMenu={openMenu} onSearch={() => router.push('/shop')} onOpenBag={() => router.push(isAuthenticated ? '/bag' : '/login')} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={[styles.column, { paddingTop: s(16), paddingHorizontal: gutter, paddingBottom: s(48) }]}>
          <SectionTitle>My account</SectionTitle>

          {signedOut ? (
            <View style={{ gap: s(12), marginTop: s(24) }}>
              <Text style={[headingFace, styles.center, { color: body, fontSize: fs(14), lineHeight: fs(14) * 1.55, marginBottom: s(8) }]}>
                Sign in to see your orders and keep your bag on every device.
              </Text>
              <KitButton label="Sign in" onPress={() => router.push('/login')} />
              <KitButton outline label="Create an account" onPress={() => router.push('/signup')} />
            </View>
          ) : null}

          <View style={[styles.grid, { marginTop: s(20), rowGap: s(8) }]}>
            {TILES.map((tile) => (
              <Touchable
                key={tile.label}
                accessibilityRole="button"
                accessibilityLabel={tile.label}
                activeOpacity={0.6}
                onPress={() => router.push(signedOut && !tile.open ? '/login' : tile.route)}
                style={[styles.tile, { minHeight: s(110), paddingTop: s(24), paddingHorizontal: s(6), gap: s(8) }]}
              >
                <Ionicons name={tile.icon} size={s(25)} color={ink} />
                {/* Scales down to keep "NOTIFICATION" on one line on the narrowest phones. */}
                <Text maxFontSizeMultiplier={1.3} style={[headingFace, styles.center, { color: ink, fontSize: fs(14), lineHeight: fs(14) * 1.45, letterSpacing: fs(14) * 0.18 }]}>
                  {tile.label.toUpperCase()}
                </Text>
              </Touchable>
            ))}
          </View>
        </View>

        <EditorialFooter
          links={[
            { label: 'Shop', onPress: () => router.push('/shop') },
            { label: 'My Orders', onPress: () => router.push(isAuthenticated ? '/orders' : '/login') },
            { label: 'Privacy', onPress: () => router.push({ pathname: '/privacy', params: { from: '/profile' } }) },
          ]}
        />
      </ScrollView>

      <EditorialMenu
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        departments={departments}
        isAuthenticated={isAuthenticated}
        user={user}
        onLogout={() => void logout()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  content: { flexGrow: 1, justifyContent: 'space-between' },
  column: { width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  tile: { width: '50%', alignItems: 'center' },
});
