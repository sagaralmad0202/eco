import { ActionSheet, List, Modal, Toast } from '@ant-design/react-native';
import Constants from 'expo-constants';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useRef, useState, type ReactElement } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/screen-header';
import { Button } from '@/components/ui/button';
import { OrderRow, OrderRowSkeleton } from '@/components/orders/order-row';
import { FadeImage } from '@/components/ui/fade-image';
import { Reveal, staggerDelay } from '@/components/ui/motion';
import { Bone, Skeleton } from '@/components/ui/skeleton';
import { PressableScale } from '@/components/ui/pressable';
import { Text } from '@/components/ui/text';
import { useAuth } from '@/context/auth-context';
import { useCart } from '@/context/cart-context';
import { authApi } from '@/services/auth-api';
import { checkoutApi, type OrderHistoryItem } from '@/services/checkout-api';
import { privacyApi, type PrivacySettings } from '@/services/privacy-api';
import { saveDataExport } from '@/utils/save-data-export';
import {
  borderWidth,
  controlHeight,
  haptics,
  iconSize,
  layout,
  pressScale,
  radius,
  spacing,
  typography,
  useAppTheme,
  useThemePreference,
  type ThemePreference,
} from '@/theme';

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

const AVATAR_SIZE = spacing['5xl'] + spacing.sm;

/** "fingerprint" → "Fingerprint"; "Face ID" stays as it is. */
function sentenceCase(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const APPEARANCE: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export default function ProfileScreen() {
  const router = useRouter();
  const { colors, isDark } = useAppTheme();
  const { preference, setPreference } = useThemePreference();
  const { user, isAuthenticated, isLoading, logout, setUser, biometric, enableBiometric, disableBiometric } = useAuth();
  const { cartCount, refreshCart } = useCart();
  const { orders, reload: reloadOrders } = useOrderHistory(isAuthenticated ? user?.id : undefined);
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

  const shoppingRows: AccountRow[] = [
    ...(isAuthenticated ? [{ label: 'Orders', route: '/orders' as const, value: orderCount }] : []),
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
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.screen, { backgroundColor: colors.surface.default }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <ScreenHeader title="Account" />
      <ScrollView
        style={{ backgroundColor: colors.background.default }}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          isAuthenticated ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refresh}
              tintColor={colors.text.primary}
              colors={[colors.text.primary]}
              progressBackgroundColor={colors.surface.raised}
            />
          ) : undefined
        }>
        <View style={styles.column}>
          {/* Blocks rise in one after another; real content fades in over its skeleton. */}
          <Reveal key={restoringSession ? 'identity-loading' : isAuthenticated ? 'identity' : 'signed-out'}>
            {restoringSession ? (
              <IdentitySkeleton />
            ) : isAuthenticated && user ? (
              <Identity name={displayName(user.fullName, user.email)} email={user.email} phone={user.phone} avatar={user.avatar} />
            ) : (
              <SignedOut onSignIn={() => router.push('/login')} onCreateAccount={() => router.push('/signup')} />
            )}
          </Reveal>

          {isAuthenticated && (orders === null || lastOrder) ? (
            <Reveal delay={staggerDelay(1)} style={styles.lastOrder}>
              <View style={styles.blockHeader}>
                <Text variant="titleSmall" accessibilityRole="header">Last order</Text>
                {lastOrder ? (
                  <PressableScale
                    scaleTo={pressScale.chip}
                    hitSlop={12}
                    accessibilityLabel="See all orders"
                    onPress={() => router.push('/orders')}>
                    <Text variant="label" weight="semibold" style={{ color: colors.text.link }}>See all</Text>
                  </PressableScale>
                ) : null}
              </View>
              <Reveal key={lastOrder ? lastOrder.id : 'order-loading'}>
                {lastOrder ? (
                  <OrderRow
                    order={lastOrder}
                    onPress={() => router.push({ pathname: '/orders/[orderId]', params: { orderId: lastOrder.id } })}
                  />
                ) : (
                  <OrderSkeleton />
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
              <RuledList
                rows={[{
                  label: isLoggingOut ? 'Signing out…' : 'Sign out',
                  danger: true,
                  disabled: isLoggingOut || isLoading,
                  onPress: confirmLogout,
                }]}
              />
            </Reveal>
          ) : null}

          {APP_VERSION ? (
            <Text variant="caption" tone="tertiary" style={styles.version}>Version {APP_VERSION}</Text>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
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

function displayName(fullName?: string, email?: string) {
  return fullName?.trim() || email?.split('@')[0] || 'Your account';
}

function initialsOf(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join('')
    .toUpperCase();
}

function Identity({ name, email, phone, avatar }: { name: string; email: string; phone?: string; avatar?: string }) {
  const { colors } = useAppTheme();
  const [failedAvatar, setFailedAvatar] = useState<string>();
  const showPhoto = Boolean(avatar) && avatar !== failedAvatar;

  return (
    <View style={styles.identity} accessible accessibilityLabel={[name, email, phone].filter(Boolean).join(', ')}>
      <View style={[styles.avatar, { backgroundColor: colors.surface.muted }]}>
        {showPhoto ? (
          <FadeImage accessible={false} source={{ uri: avatar }} style={styles.fill} displayWidth={AVATAR_SIZE} onError={() => setFailedAvatar(avatar)} />
        ) : (
          <Text variant="title" maxFontSizeMultiplier={1.2}>{initialsOf(name)}</Text>
        )}
      </View>
      <View style={styles.identityText}>
        <Text variant="title" numberOfLines={1}>{name}</Text>
        <Text variant="body" tone="secondary" numberOfLines={1}>{email}</Text>
        {phone ? <Text variant="body" tone="secondary" numberOfLines={1}>{phone}</Text> : null}
      </View>
    </View>
  );
}

function SignedOut({ onSignIn, onCreateAccount }: { onSignIn: () => void; onCreateAccount: () => void }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.signedOut}>
      <Text variant="headline" accessibilityRole="header">Sign in to eco</Text>
      <Text variant="body" tone="secondary" style={styles.signedOutBody}>
        See your orders and keep your bag on every device.
      </Text>
      <Button
        title="Sign in"
        fullWidth
        onPress={() => {
          haptics.light();
          onSignIn();
        }}
      />
      <View style={styles.signedOutFooter}>
        <Text variant="body" tone="secondary">New to eco?</Text>
        <PressableScale scaleTo={pressScale.chip} hitSlop={12} accessibilityLabel="Create an account" onPress={onCreateAccount}>
          <Text variant="label" weight="semibold" style={{ color: colors.text.link }}>Create an account</Text>
        </PressableScale>
      </View>
    </View>
  );
}

/**
 * Text rows ruled with hairlines, as in a printed catalogue. antd List.Item underneath.
 * A titled group reads as one unit; rules sit between rows, never under the last one.
 * An untitled group (Sign out) is ruled above instead.
 */
function RuledList({ title, rows }: { title?: string; rows: AccountRow[] }) {
  const router = useRouter();
  const { colors } = useAppTheme();

  const items: ReactElement[] = rows.map((row, index) => {
    const onPress = row.onPress ?? (row.route ? () => router.push(row.route!) : undefined);
    return (
      <List.Item
        key={row.label}
        arrow={row.danger ? undefined : 'horizontal'}
        extra={row.value}
        disabled={row.disabled}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={row.value ? `${row.label}, ${row.value}` : row.label}
        accessibilityState={{ disabled: Boolean(row.disabled) }}
        styles={{
          underlayColor: { backgroundColor: colors.surface.muted },
          Item: { paddingLeft: 0, backgroundColor: colors.background.default },
          Line: {
            minHeight: controlHeight.lg,
            paddingVertical: spacing.sm,
            paddingRight: 0,
            borderBottomWidth: index === rows.length - 1 ? 0 : borderWidth.hairline,
            borderBottomColor: colors.border.default,
          },
          Content: { ...typography.bodyLarge, color: row.danger ? colors.status.danger.text : colors.text.primary },
          Extra: { ...typography.body, color: colors.text.secondary },
          Arrow: { marginTop: 0, marginLeft: spacing.sm, fontSize: iconSize.sm, color: colors.icon.tertiary },
        }}>
        {row.label}
      </List.Item>
    );
  });

  return (
    <View>
      {title ? <Text variant="titleSmall" accessibilityRole="header">{title}</Text> : null}
      {/* Without a heading, a rule above keeps the group (Sign out) anchored. */}
      <List
        styles={title ? LIST_CHROME : {
          ...LIST_CHROME,
          Body: { ...LIST_CHROME.Body, borderTopWidth: borderWidth.hairline, borderTopColor: colors.border.default },
        }}>
        {items}
      </List>
    </View>
  );
}

function IdentitySkeleton() {
  return (
    <Skeleton label="Loading your account" style={styles.identity}>
      <Bone width={AVATAR_SIZE} height={AVATAR_SIZE} round />
      <View style={[styles.identityText, styles.boneStack]}>
        <Bone width="50%" height={typography.title.fontSize} />
        <Bone width="70%" height={typography.body.fontSize} />
      </View>
    </Skeleton>
  );
}

function OrderSkeleton() {
  return (
    <Skeleton label="Loading your last order">
      <OrderRowSkeleton />
    </Skeleton>
  );
}

/** Strip antd's grouped-list chrome; the hairline rules replace it. */
const LIST_CHROME = {
  List: { backgroundColor: 'transparent' },
  Body: { borderTopWidth: 0, backgroundColor: 'transparent' },
  BodyBottomLine: { height: 0 },
};

/**
 * A plain, typographic page — no cards. Browse-screen rhythm (DESIGN.md §5, §6.5):
 *   16 gutters · max 720 wide · 24 above the name · 28 between groups · 52 rows
 * Type: name `title` 18 (below the 20pt screen title) · group headings `titleSmall` 16 ·
 *   rows `bodyLarge` 16 · order meta `bodySmall` 13 (iOS footnote size, never 12 for reading).
 */
const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { flexGrow: 1, paddingHorizontal: layout.gutter, paddingBottom: spacing['3xl'] },
  column: { width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center', gap: layout.sectionGap },
  fill: { width: '100%', height: '100%' },

  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingTop: spacing['2xl'] },
  identityText: { flex: 1, minWidth: 0, gap: spacing['2xs'] },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: radius.full,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },

  signedOut: { paddingTop: spacing['2xl'] },
  signedOutBody: { marginTop: spacing.sm, marginBottom: spacing.xl },
  signedOutFooter: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs, marginTop: spacing.lg },

  lastOrder: { gap: spacing.md },
  blockHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },

  boneStack: { gap: spacing.sm },
  version: { marginTop: -spacing.md },
});
