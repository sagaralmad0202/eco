import { ActionSheet, Modal, Toast } from '@ant-design/react-native';
import Constants from 'expo-constants';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useRef, useState } from 'react';
import { KeyboardAvoidingView, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { KitButton } from '@/components/auth/kit-auth';
import { EditorialHeader } from '@/components/home/editorial/editorial-header';
import { EditorialMenu } from '@/components/home/editorial/editorial-menu';
import { headingFace, SectionTitle, useEditorialLayout } from '@/components/home/editorial/primitives';
import { ProfileDetails } from '@/components/profile/profile-details';
import { OrderRow, OrderRowSkeleton } from '@/components/orders/order-row';
import { Reveal, staggerDelay } from '@/components/ui/motion';
import { Bone, Skeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { useAuth } from '@/context/auth-context';
import { useCart } from '@/context/cart-context';
import { authApi } from '@/services/auth-api';
import { checkoutApi, type OrderHistoryItem } from '@/services/checkout-api';
import { productsApi, type CategoryNode } from '@/services/products-api';
import { privacyApi, type PrivacySettings } from '@/services/privacy-api';
import { saveDataExport } from '@/utils/save-data-export';
import { haptics, layout, useAppTheme, useThemePreference, type ThemePreference } from '@/theme';

type AccountRow = {
  label: string;
  route?: Href;
  onPress?: () => void;
  /** Current value or count, shown before the chevron. */
  value?: string;
  danger?: boolean;
  disabled?: boolean;
};

const showDesignSystem = __DEV__ || process.env.EXPO_PUBLIC_SHOW_DESIGN_SYSTEM === 'true';
const APP_VERSION = Constants.expoConfig?.version;
/** `checkoutApi.listOrders()` returns at most this many orders. */
const ORDER_PAGE_SIZE = 50;

/** "fingerprint" → "Fingerprint"; "Face ID" stays as it is. */
function sentenceCase(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const APPEARANCE: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

/**
 * Profile (Figma 973:15747): the shopper's photo, name and details to edit in place. eco's own
 * account rows (orders, settings, privacy) follow under it in the same style.
 */
export default function ProfileScreen() {
  const router = useRouter();
  const { colors, isDark } = useAppTheme();
  const { preference, setPreference } = useThemePreference();
  const { user, isAuthenticated, isLoading, logout, setUser, biometric, enableBiometric, disableBiometric } = useAuth();
  const { cartCount, refreshCart } = useCart();
  const { orders, reload: reloadOrders } = useOrderHistory(isAuthenticated ? user?.id : undefined);
  const { width, s, fs, gutter } = useEditorialLayout();
  const { ink, price, muted } = colors.editorial;
  const [menuOpen, setMenuOpen] = useState(false);
  const [departments, setDepartments] = useState<CategoryNode[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const { privacy, setPrivacy, reload: reloadPrivacy } = usePrivacySettings(isAuthenticated ? user?.id : undefined);
  const [savingMarketing, setSavingMarketing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [savingBiometric, setSavingBiometric] = useState(false);

  const restoringSession = isLoading && !user;
  const lastOrder = orders?.[0];
  const orderCount = orders && orders.length > 0
    ? orders.length >= ORDER_PAGE_SIZE ? `${ORDER_PAGE_SIZE}+` : String(orders.length)
    : undefined;

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.allSettled([
      reloadOrders(),
      refreshCart(),
      reloadPrivacy(),
      authApi.getMe().then((response) => {
        const fresh = response.data?.user ?? response.user;
        if (fresh) setUser(fresh);
      }),
    ]);
    setRefreshing(false);
  }, [reloadOrders, refreshCart, reloadPrivacy, setUser]);

  // Giving and withdrawing marketing consent take the same single step (DPDP Act).
  function chooseMarketing() {
    if (!privacy || savingMarketing) return;
    ActionSheet.showActionSheetWithOptions(
      {
        title: 'Offers by email, SMS or WhatsApp',
        options: ['Send me offers', "Don't send offers", 'Cancel'],
        cancelButtonIndex: 2,
        tintColor: colors.text.primary,
        userInterfaceStyle: isDark ? 'dark' : 'light',
      },
      async (index) => {
        if (index !== 0 && index !== 1) return;
        const granted = index === 0;
        if (granted === privacy.marketing.granted) return;
        haptics.selection();
        setSavingMarketing(true);
        try {
          setPrivacy(await privacyApi.setMarketing(granted));
          Toast.info(granted ? 'You will receive offers.' : 'Offers turned off.', 1.2);
        } catch (err: any) {
          Modal.alert('Could not save', err?.message || 'Please try again.', [{ text: 'OK' }]);
        } finally {
          setSavingMarketing(false);
        }
      },
    );
  }

  async function downloadData() {
    if (exporting) return;
    haptics.light();
    setExporting(true);
    try {
      const delivery = await saveDataExport(await privacyApi.exportData());
      if (delivery !== 'cancelled') Toast.info('Your data file is ready.', 1.5);
    } catch (err: any) {
      Modal.alert('Could not prepare your data', err?.message || 'Please try again.', [{ text: 'OK' }]);
    } finally {
      setExporting(false);
    }
  }

  function chooseAppearance() {
    ActionSheet.showActionSheetWithOptions(
      {
        title: 'Appearance',
        options: [...APPEARANCE.map((option) => option.label), 'Cancel'],
        cancelButtonIndex: APPEARANCE.length,
        tintColor: colors.text.primary,
        userInterfaceStyle: isDark ? 'dark' : 'light',
      },
      (index) => {
        const choice = APPEARANCE[index];
        if (!choice || choice.value === preference) return;
        haptics.selection();
        setPreference(choice.value);
      },
    );
  }

  /** Fingerprint / Face ID sign-in: turning it on asks for a fingerprint or face once. */
  async function toggleBiometric() {
    if (savingBiometric) return;
    const label = biometric.support.label;
    if (biometric.enabledForCurrentUser) {
      Modal.alert(`Turn off ${label} sign-in?`, "You'll sign in with your password next time.", [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Turn off',
          onPress: async () => {
            haptics.selection();
            await disableBiometric();
            Toast.info(`${sentenceCase(label)} sign-in is off.`, 1.5);
          },
        },
      ]);
      return;
    }
    setSavingBiometric(true);
    try {
      const result = await enableBiometric();
      if (result.success) Toast.success(`${sentenceCase(label)} sign-in is on. eco will ask for it when you open the app.`, 3);
      else if (result.error) Toast.fail(result.error, 2.5);
    } finally {
      setSavingBiometric(false);
    }
  }

  function confirmLogout() {
    haptics.warning();
    const message = biometric.enabledForCurrentUser
      ? `You can sign back in with ${biometric.support.label}.`
      : 'You can sign back in at any time.';
    Modal.alert('Sign out?', message, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: { color: colors.status.danger.text },
        onPress: async () => {
          setIsLoggingOut(true);
          try {
            await logout();
            // Don't open the fingerprint / Face ID prompt the moment they've signed out.
            router.replace({ pathname: '/login', params: { signedOut: '1' } });
          } finally {
            setIsLoggingOut(false);
          }
        },
      },
    ]);
  }

  const openMenu = () => {
    setMenuOpen(true);
    if (!departments.length) productsApi.listCategoryTree().then(setDepartments).catch(() => {});
  };

  const shoppingRows: AccountRow[] = [
    ...(isAuthenticated
      ? [
          { label: 'Orders', route: '/orders' as const, value: orderCount },
          { label: 'Shipping addresses', route: '/addresses' as const },
        ]
      : []),
    { label: 'Wishlist', route: '/wishlist' },
    { label: 'Bag', route: '/bag', value: isAuthenticated && cartCount > 0 ? String(cartCount) : undefined },
  ];

  const settingRows: AccountRow[] = [
    {
      label: 'Appearance',
      value: APPEARANCE.find((option) => option.value === preference)?.label,
      onPress: chooseAppearance,
    },
    ...(isAuthenticated && biometric.support.available
      ? [
          {
            label: `Sign in with ${biometric.support.label}`,
            value: savingBiometric ? 'Saving…' : biometric.enabledForCurrentUser ? 'On' : 'Off',
            onPress: toggleBiometric,
            disabled: savingBiometric,
          },
        ]
      : []),
    ...(isAuthenticated
      ? [
          { label: 'Change password', route: '/change-password' as const },
          { label: 'Email notifications', route: '/email-notifications' as const },
        ]
      : []),
    { label: 'Privacy Notice', route: { pathname: '/privacy', params: { from: '/profile' } } },
    ...(showDesignSystem ? [{ label: 'Design system', route: '/design-system' as const }] : []),
  ];

  const dataRows: AccountRow[] = [
    {
      label: 'Marketing messages',
      value: privacy ? (savingMarketing ? 'Saving…' : privacy.marketing.granted ? 'On' : 'Off') : undefined,
      onPress: chooseMarketing,
      disabled: !privacy || savingMarketing,
    },
    {
      label: exporting ? 'Preparing your data…' : 'Download my data',
      onPress: downloadData,
      disabled: exporting,
    },
    { label: 'Delete account', route: '/delete-account', danger: true },
  ];

  return (
    <View style={[styles.flex, { backgroundColor: colors.editorial.page }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <EditorialHeader cartCount={cartCount} onOpenMenu={openMenu} onSearch={() => router.push('/shop')} onOpenBag={() => router.push(isAuthenticated ? '/bag' : '/login')} />
      <KeyboardAvoidingView behavior="padding" style={styles.flex}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ width, flexGrow: 1, paddingTop: s(16), paddingHorizontal: gutter, paddingBottom: s(32) }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            isAuthenticated ? (
              <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={ink} colors={[ink]} progressBackgroundColor={colors.surface.raised} />
            ) : undefined
          }>
          <View style={[styles.column, { gap: s(32) }]}>
            <SectionTitle>Profile</SectionTitle>

            {/* Blocks rise in one after another; real content fades in over its skeleton. */}
            <Reveal key={restoringSession ? 'identity-loading' : isAuthenticated ? 'identity' : 'signed-out'}>
              {restoringSession ? (
                <DetailsSkeleton />
              ) : isAuthenticated && user ? (
                <ProfileDetails key={user.id} user={user} />
              ) : (
                <View style={{ gap: s(12) }}>
                  <Text style={[headingFace, styles.center, { color: colors.editorial.body, fontSize: fs(14), lineHeight: fs(14) * 1.55, marginBottom: s(8) }]}>
                    Sign in to see your orders and keep your bag on every device.
                  </Text>
                  <KitButton label="Sign in" onPress={() => router.push('/login')} />
                  <KitButton outline label="Create an account" onPress={() => router.push('/signup')} />
                </View>
              )}
            </Reveal>

            {isAuthenticated && (orders === null || lastOrder) ? (
              <Reveal delay={staggerDelay(1)} style={{ gap: s(14) }}>
                <View style={styles.blockHeader}>
                  <GroupTitle>Last order</GroupTitle>
                  {lastOrder ? (
                    <Touchable accessibilityLabel="See all orders" hitSlop={14} activeOpacity={0.6} onPress={() => router.push('/orders')}>
                      <Text style={[headingFace, { color: price, fontSize: fs(13) }]}>See all</Text>
                    </Touchable>
                  ) : null}
                </View>
                <Reveal key={lastOrder ? lastOrder.id : 'order-loading'}>
                  {lastOrder ? (
                    <OrderRow kit order={lastOrder} onPress={() => router.push({ pathname: '/orders/[orderId]', params: { orderId: lastOrder.id } })} />
                  ) : (
                    <Skeleton label="Loading your last order"><OrderRowSkeleton /></Skeleton>
                  )}
                </Reveal>
              </Reveal>
            ) : null}

            <Reveal delay={staggerDelay(2)}>
              <RuledList title="Shopping" rows={shoppingRows} />
            </Reveal>
            <Reveal delay={staggerDelay(3)}>
              <RuledList title="Settings" rows={settingRows} />
            </Reveal>
            {isAuthenticated ? (
              <Reveal delay={staggerDelay(4)}>
                <RuledList title="Your data" rows={dataRows} />
              </Reveal>
            ) : null}
            {isAuthenticated ? (
              <Reveal delay={staggerDelay(5)}>
                <KitButton outline label="Sign out" busy={isLoggingOut} disabled={isLoading} onPress={confirmLogout} />
              </Reveal>
            ) : null}

            {APP_VERSION ? (
              <Text style={[headingFace, styles.center, { color: muted, fontSize: fs(12) }]}>Version {APP_VERSION}</Text>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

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

/** The signed-in shopper's privacy settings (consents), reloaded each time the tab comes into focus. */
function usePrivacySettings(userId?: string) {
  const [result, setResult] = useState<{ userId: string; settings: PrivacySettings }>();

  const reload = useCallback(async () => {
    if (!userId) return;
    try {
      const settings = await privacyApi.getSettings();
      setResult({ userId, settings });
    } catch {
      // The rows stay usable without it: Download and Delete do not depend on it.
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const setPrivacy = useCallback(
    (settings: PrivacySettings) => {
      if (userId) setResult({ userId, settings });
    },
    [userId],
  );

  // Never show one shopper's choices to the next one on this device.
  const privacy = userId && result?.userId === userId ? result.settings : null;
  return { privacy, setPrivacy, reload };
}

/** The signed-in shopper's order history, reloaded each time the tab comes into focus. */
function useOrderHistory(userId?: string) {
  const [result, setResult] = useState<{ userId: string; items: OrderHistoryItem[] }>();
  const latestRequest = useRef(0);

  const reload = useCallback(async () => {
    if (!userId) return;
    const request = ++latestRequest.current;
    try {
      const response = await checkoutApi.listOrders();
      if (request !== latestRequest.current) return;
      setResult({ userId, items: Array.isArray(response.items) ? response.items : [] });
    } catch {
      // The Orders row still opens the full history, which has its own error and retry.
      if (request !== latestRequest.current) return;
      setResult((previous) => (previous?.userId === userId ? previous : { userId, items: [] }));
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  // Never show one shopper's orders to the next one on this device.
  const orders = userId && result?.userId === userId ? result.items : null;
  return { orders, reload };
}

/** A group's tracked heading, as on Order details. */
function GroupTitle({ children }: { children: string }) {
  const { colors } = useAppTheme();
  const { fs } = useEditorialLayout();
  return <Text accessibilityRole="header" style={[headingFace, { color: colors.editorial.label, fontSize: fs(13), letterSpacing: fs(13) * 0.18 }]}>{children.toUpperCase()}</Text>;
}

/** Rows ruled with hairlines under a heading. */
function RuledList({ title, rows }: { title: string; rows: AccountRow[] }) {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const { ink, muted, rule } = colors.editorial;
  return (
    <View>
      <GroupTitle>{title}</GroupTitle>
      <View style={{ marginTop: s(4) }}>
        {rows.map((row, index) => (
          <Touchable
            key={row.label}
            accessibilityRole="button"
            accessibilityLabel={row.value ? `${row.label}, ${row.value}` : row.label}
            accessibilityState={{ disabled: Boolean(row.disabled) }}
            activeOpacity={0.6}
            disabled={row.disabled}
            onPress={row.onPress ?? (() => { if (row.route) router.push(row.route); })}
            style={[styles.row, { minHeight: Math.max(50, s(52)), gap: s(10), borderBottomColor: rule, borderBottomWidth: index === rows.length - 1 ? 0 : StyleSheet.hairlineWidth }]}
          >
            <Text style={[headingFace, styles.label, { color: row.danger ? colors.status.danger.text : ink, fontSize: fs(15), lineHeight: fs(15) * 1.4 }]}>{row.label}</Text>
            {row.value ? <Text style={[headingFace, { color: muted, fontSize: fs(13) }]}>{row.value}</Text> : null}
            {row.danger ? null : <Ionicons name="chevron-forward" size={16} color={muted} />}
          </Touchable>
        ))}
      </View>
    </View>
  );
}

function DetailsSkeleton() {
  const { s } = useEditorialLayout();
  return (
    <Skeleton label="Loading your account">
      <View style={[styles.row, { gap: s(12), marginBottom: s(24) }]}>
        <Bone width={s(65)} height={s(65)} round />
        <Bone width="45%" height={18} />
      </View>
      <View style={{ gap: s(24) }}>
        {[0, 1, 2, 3].map((line) => <Bone key={line} width="100%" height={s(40)} />)}
      </View>
    </Skeleton>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  column: { width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center' },
  blockHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center' },
  label: { flex: 1, minWidth: 0 },
});
