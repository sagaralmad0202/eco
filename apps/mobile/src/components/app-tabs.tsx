import { Ionicons } from '@expo/vector-icons';
import { Tabs, usePathname } from 'expo-router';
import { useEffect, useRef, type ComponentProps } from 'react';
import { Easing as RNEasing, Platform, StyleSheet, View, type Animated as RNAnimated, type ColorValue } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCart } from '@/context/cart-context';
import { duration, haptics, useAppTheme } from '@/theme';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

type TabIconProps = {
  name: IoniconName;
  activeName: IoniconName;
  focused: boolean;
  color: ColorValue;
  /** Bounces the icon whenever this value goes up (e.g. bag count). */
  pulse?: number;
};

/** Tab icon that pops when selected and bounces on `pulse` increases. */
function TabIcon({ name, activeName, focused, color, pulse = 0 }: TabIconProps) {
  const { motion } = useAppTheme();
  const scale = useSharedValue(1);
  const lastPulse = useRef(pulse);

  useEffect(() => {
    if (focused) scale.value = withSequence(withSpring(0.86, motion.spring.press), withSpring(1, motion.spring.bouncy));
  }, [focused, scale, motion.spring]);

  useEffect(() => {
    if (pulse > lastPulse.current) {
      scale.value = withSequence(withSpring(1.22, motion.spring.press), withSpring(1, motion.spring.bouncy));
    }
    lastPulse.current = pulse;
  }, [pulse, scale, motion.spring]);

  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <Animated.View style={animatedStyle}>
      <Ionicons name={focused ? activeName : name} size={22} color={color} />
    </Animated.View>
  );
}

/**
 * Routes that live in the navigator but get no tab button (product, checkout, auth…).
 *
 * Don't use `href: null` for these: since expo-router 58 it marks the route `hidden`, and
 * focusing a hidden tab redirects to the first tab — so the screen could never open.
 * Hiding just the button keeps the route reachable via router.push.
 */
const hidden = { tabBarButton: () => null, tabBarItemStyle: { display: 'none' } } as const;

type SceneProgress = { current: { progress: RNAnimated.Value } };

/** How far a screen travels while it cross-fades. Short, so it reads as direction, not as a slide. */
const SCENE_SHIFT = 20;

/**
 * Screen changes cross-fade with a short shift along the tab order (Material 3 "shared
 * axis"): moving right in the bar, the new screen arrives from the right; product, bag and
 * order screens sit after the tabs, so opening one feels like a push and going back a pop.
 */
function forSharedAxis({ current }: SceneProgress) {
  return {
    sceneStyle: {
      opacity: current.progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] }),
      transform: [
        { translateX: current.progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [-SCENE_SHIFT, 0, SCENE_SHIFT] }) },
      ],
    },
  };
}

/** Reduce Motion: a plain dissolve, no movement. */
function forDissolve({ current }: SceneProgress) {
  return { sceneStyle: { opacity: current.progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] }) } };
}

const SCENE_TIMING = {
  animation: 'timing',
  config: { duration: duration.normal + 20, easing: RNEasing.bezier(0.2, 0, 0, 1) },
} as const;
const hiddenWithoutBar = { ...hidden, tabBarStyle: { display: 'none' } } as const;

export default function AppTabs() {
  const { colors, typography, fontFamily } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { cartCount } = useCart();
  // Orders, order details, addresses and notifications live under Account, so the Profile tab stays lit there.
  const pathname = usePathname();
  const inAccountSection = pathname === '/orders' || pathname.startsWith('/orders/') || ['/order-menu', '/settings', '/profile-details', '/email-notifications', '/notification-settings', '/notifications', '/addresses'].includes(pathname);
  const reduceMotion = useReducedMotion();

  // Bottom inset for Android 3-button navigation or the iOS home indicator.
  const bottomInset = insets.bottom > 0 ? insets.bottom : Platform.OS === 'android' ? 12 : 8;
  const background = colors.surface.default;
  const labelStyle = { ...typography.micro, fontFamily: fontFamily.semibold, marginTop: 3 };
  const border = colors.border.subtle;

  return (
    <Tabs
      screenListeners={{ tabPress: () => haptics.selection() }}
      screenOptions={{
        headerShown: false,
        transitionSpec: SCENE_TIMING,
        sceneStyleInterpolator: reduceMotion ? forDissolve : forSharedAxis,
        tabBarActiveTintColor: colors.text.primary,
        tabBarInactiveTintColor: colors.text.tertiary,
        tabBarBackground: () => (
          <View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: background, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border },
            ]}
          />
        ),
        tabBarStyle: {
          backgroundColor: background,
          borderTopColor: border,
          borderTopWidth: StyleSheet.hairlineWidth,
          height: 62 + bottomInset,
          paddingBottom: bottomInset,
          paddingTop: 8,
          elevation: 0,
        },
        tabBarLabelStyle: labelStyle,
        tabBarAllowFontScaling: false,
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, focused }) => <TabIcon name="home-outline" activeName="home" focused={focused} color={color} />,
        }}
      />
      <Tabs.Screen
        name="shop"
        options={{
          title: 'Shop',
          tabBarIcon: ({ color, focused }) => <TabIcon name="search-outline" activeName="search" focused={focused} color={color} />,
        }}
      />
      <Tabs.Screen
        name="bag"
        options={{
          title: 'Bag',
          tabBarBadge: cartCount > 0 ? cartCount : undefined,
          tabBarBadgeStyle: {
            backgroundColor: colors.commerce.badgeSale,
            color: colors.commerce.onBadgeSale,
            fontFamily: fontFamily.semibold,
            fontSize: 11,
          },
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name="bag-handle-outline" activeName="bag-handle" focused={focused} color={color} pulse={cartCount} />
          ),
        }}
      />
      <Tabs.Screen
        name="wishlist"
        options={{
          title: 'Wishlist',
          tabBarIcon: ({ color, focused }) => <TabIcon name="heart-outline" activeName="heart" focused={focused} color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarLabelStyle: inAccountSection ? [labelStyle, { color: colors.text.primary }] : labelStyle,
          tabBarIcon: ({ color, focused }) => (
            <TabIcon
              name="person-outline"
              activeName="person"
              focused={focused || inAccountSection}
              color={inAccountSection ? colors.text.primary : color}
            />
          ),
        }}
      />
      <Tabs.Screen name="product/[slug]" options={hidden} />
      <Tabs.Screen name="products/[slug]" options={hidden} />
      <Tabs.Screen name="products/index" options={hidden} />
      <Tabs.Screen name="collection" options={hidden} />
      <Tabs.Screen name="lookbook" options={hidden} />
      <Tabs.Screen name="our-story" options={hidden} />
      <Tabs.Screen name="contact" options={hidden} />
      <Tabs.Screen name="contact-message" options={hidden} />
      <Tabs.Screen name="blog" options={hidden} />
      <Tabs.Screen name="blog/[slug]" options={hidden} />
      <Tabs.Screen name="search" options={hiddenWithoutBar} />
      <Tabs.Screen name="+not-found" options={hidden} />
      <Tabs.Screen name="explore" options={hidden} />
      <Tabs.Screen name="design-system" options={hiddenWithoutBar} />
      <Tabs.Screen name="login" options={hiddenWithoutBar} />
      <Tabs.Screen name="signup" options={hiddenWithoutBar} />
      <Tabs.Screen name="oauth" options={hiddenWithoutBar} />
      <Tabs.Screen name="checkout" options={hiddenWithoutBar} />
      <Tabs.Screen name="privacy" options={hiddenWithoutBar} />
      <Tabs.Screen name="delete-account" options={hiddenWithoutBar} />
      <Tabs.Screen name="forgot-password" options={hiddenWithoutBar} />
      <Tabs.Screen name="change-password" options={hiddenWithoutBar} />
      <Tabs.Screen name="settings" options={hidden} />
      <Tabs.Screen name="profile-details" options={hidden} />
      <Tabs.Screen name="order-menu" options={hidden} />
      <Tabs.Screen name="addresses" options={hidden} />
      <Tabs.Screen name="email-notifications" options={hidden} />
      <Tabs.Screen name="notifications" options={hidden} />
      <Tabs.Screen name="notification-settings" options={hidden} />
      <Tabs.Screen name="orders" options={hidden} />
      <Tabs.Screen name="orders/[orderId]" options={hidden} />
    </Tabs>
  );
}
