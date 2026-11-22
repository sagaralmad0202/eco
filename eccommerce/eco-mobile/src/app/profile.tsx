import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AntDesign, Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

import { ScreenHeader } from '@/components/screen-header';
import { Reveal as FadeIn } from '@/components/ui/motion';
import { useTheme } from '@/hooks/use-theme';
import { useStorefrontTheme } from '@/hooks/use-storefront-theme';
import { useAuth } from '@/context/auth-context';

const ACCOUNT_LINKS = [
  { icon: 'receipt-outline' as const, label: 'Order history', description: 'Track recent purchases and payment status', route: '/orders' as const },
  { icon: 'heart-outline' as const, label: 'Wishlist', description: 'Your saved pieces', route: '/wishlist' as const },
  { icon: 'bag-handle-outline' as const, label: 'Shopping bag', description: 'Review items in your bag', route: '/bag' as const },
  { icon: 'search-outline' as const, label: 'Explore the shop', description: 'Discover the collection', route: '/shop' as const },
];

export default function ProfileScreen() {
  const router = useRouter();
  const theme = useTheme();
  const ui = useStorefrontTheme();
  const insets = useSafeAreaInsets();
  const isLight = theme.background === '#F8F7F4';
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const displayName = user?.fullName?.trim() || (user?.email ? user.email.split('@')[0] : 'Guest');
  const displayEmail = user?.email || 'Sign in to see your account details';

  const handleLogout = () => {
    Alert.alert('Sign out?', 'You can sign back in at any time.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: async () => {
          setIsLoggingOut(true);
          try {
            await logout();
            router.replace('/login');
          } finally {
            setIsLoggingOut(false);
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.safeArea, { backgroundColor: theme.background }]}>
      <StatusBar style={isLight ? 'dark' : 'light'} />
      <View style={[styles.page, { backgroundColor: theme.background }]}>
        <ScreenHeader title="My Account" />
        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, 16) + 84 }]}
          showsVerticalScrollIndicator={false}
        >
          <FadeIn delay={0}>
            <View style={[styles.identityCard, { backgroundColor: ui.fill_base, borderColor: ui.border_color_base }]}>
              <Image
                source={user?.avatar ? { uri: user.avatar } : require('@/assets/images/avatar1.webp')}
                style={[styles.avatar, { backgroundColor: ui.fill_tap, borderColor: ui.border_color_base }]}
              />
              <View style={styles.identityText}>
                <Text accessibilityRole="header" style={[styles.displayName, { color: ui.color_text_base }]} numberOfLines={2}>
                  {displayName}
                </Text>
                <Text style={[styles.displayEmail, { color: ui.color_text_caption }]} numberOfLines={2}>
                  {displayEmail}
                </Text>
                <View style={[styles.accountStatus, { backgroundColor: ui.fill_tap }]}>
                  <View style={[styles.statusDot, { backgroundColor: isAuthenticated ? '#32805A' : ui.color_text_caption }]} />
                  <Text style={[styles.statusText, { color: ui.color_text_caption }]}>
                    {isAuthenticated ? 'Signed in' : 'Guest account'}
                  </Text>
                </View>
              </View>
              {isAuthenticated && <Ionicons name="checkmark-circle" size={21} color="#32805A" />}
            </View>
          </FadeIn>

          {!isAuthenticated && (
            <FadeIn delay={50}>
              <View style={[styles.welcomeCard, { backgroundColor: ui.fill_base, borderColor: ui.border_color_base }]}>
                <Text style={[styles.welcomeTitle, { color: ui.color_text_base }]}>Welcome to eco</Text>
                <Text style={[styles.welcomeDescription, { color: ui.color_text_caption }]}>Sign in to manage your account and keep your shopping together.</Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => router.push('/login')}
                  activeOpacity={0.85}
                  style={[styles.primaryButton, { backgroundColor: ui.brand_primary }]}
                >
                  <Text style={[styles.primaryButtonText, { color: ui.color_text_base_inverse }]}>Sign in or create account</Text>
                  <AntDesign name="arrow-right" size={15} color={ui.color_text_base_inverse} />
                </TouchableOpacity>
              </View>
            </FadeIn>
          )}

          {isAuthenticated && (
            <FadeIn delay={70}>
              <View style={[styles.detailsCard, { backgroundColor: ui.fill_base, borderColor: ui.border_color_base }]}>
                <Text style={[styles.sectionTitle, { color: ui.color_text_base }]}>Account details</Text>
                <View style={[styles.detailRow, { borderBottomColor: ui.border_color_base }]}>
                  <Text style={[styles.detailLabel, { color: ui.color_text_caption }]}>Full name</Text>
                  <Text style={[styles.detailValue, { color: ui.color_text_base }]} numberOfLines={2}>{user?.fullName?.trim() || 'Not added'}</Text>
                </View>
                <View style={[styles.detailRow, { borderBottomColor: ui.border_color_base }]}>
                  <Text style={[styles.detailLabel, { color: ui.color_text_caption }]}>Email</Text>
                  <Text style={[styles.detailValue, { color: ui.color_text_base }]} numberOfLines={2}>{user?.email || 'Not added'}</Text>
                </View>
                <View style={[styles.detailRow, styles.lastDetailRow]}>
                  <Text style={[styles.detailLabel, { color: ui.color_text_caption }]}>Phone</Text>
                  <Text style={[styles.detailValue, { color: ui.color_text_base }]}>{user?.phone || 'Not added'}</Text>
                </View>
              </View>
            </FadeIn>
          )}

          <FadeIn delay={130}>
            <View style={styles.linksSection}>
              <Text style={[styles.sectionTitle, { color: ui.color_text_base }]}>Your shopping</Text>
              <View style={[styles.linksCard, { backgroundColor: ui.fill_base, borderColor: ui.border_color_base }]}>
                {ACCOUNT_LINKS.map((item, index) => (
                  <TouchableOpacity
                    key={item.label}
                    accessibilityRole="button"
                    onPress={() => router.push(item.route)}
                    activeOpacity={0.75}
                    style={[
                      styles.linkRow,
                      index < ACCOUNT_LINKS.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: ui.border_color_base },
                    ]}
                  >
                    <View style={[styles.linkIconWrap, { backgroundColor: ui.fill_tap }]}>
                      <Ionicons name={item.icon} size={19} color={ui.color_text_base} />
                    </View>
                    <View style={styles.linkText}>
                      <Text style={[styles.linkLabel, { color: ui.color_text_base }]}>{item.label}</Text>
                      <Text style={[styles.linkDescription, { color: ui.color_text_caption }]}>{item.description}</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={17} color={ui.color_text_caption} />
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </FadeIn>

          {isAuthenticated && (
            <FadeIn delay={180}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Sign out"
                onPress={handleLogout}
                disabled={isLoggingOut || isLoading}
                activeOpacity={0.75}
                style={[styles.signOutButton, { borderColor: isLight ? '#E7C9C9' : '#5B3434' }]}
              >
                {isLoggingOut ? <ActivityIndicator size="small" color="#B4232F" /> : <>
                  <Ionicons name="log-out-outline" size={18} color="#B4232F" />
                  <Text style={styles.signOutText}>Sign out</Text>
                </>}
              </TouchableOpacity>
            </FadeIn>
          )}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  page: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center' },
  scrollContent: { paddingHorizontal: 20, paddingTop: 16, gap: 14 },
  identityCard: { minHeight: 112, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 20, borderWidth: 1 },
  avatar: { width: 64, height: 64, borderRadius: 32, borderWidth: 1 },
  identityText: { flex: 1, minWidth: 0 },
  displayName: { fontSize: 18, lineHeight: 24, fontWeight: '600', letterSpacing: -0.3 },
  displayEmail: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  accountStatus: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 9, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 10 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 11, lineHeight: 15, fontWeight: '500' },
  welcomeCard: { padding: 18, borderRadius: 20, borderWidth: 1 },
  welcomeTitle: { fontSize: 18, lineHeight: 24, fontWeight: '600' },
  welcomeDescription: { fontSize: 14, lineHeight: 20, marginTop: 6, marginBottom: 16 },
  primaryButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, paddingHorizontal: 18, borderRadius: 14 },
  primaryButtonText: { fontSize: 14, fontWeight: '600' },
  detailsCard: { paddingHorizontal: 16, paddingTop: 16, borderRadius: 20, borderWidth: 1 },
  sectionTitle: { fontSize: 16, lineHeight: 22, fontWeight: '600', letterSpacing: -0.2, marginBottom: 8 },
  detailRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  lastDetailRow: { borderBottomWidth: 0 },
  detailLabel: { fontSize: 13, lineHeight: 19 },
  detailValue: { flex: 1, fontSize: 14, lineHeight: 19, fontWeight: '500', textAlign: 'right' },
  linksSection: { marginTop: 2 },
  linksCard: { borderRadius: 20, borderWidth: 1, paddingHorizontal: 14 },
  linkRow: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 12 },
  linkIconWrap: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  linkText: { flex: 1, minWidth: 0 },
  linkLabel: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
  linkDescription: { fontSize: 12, lineHeight: 17, marginTop: 2 },
  signOutButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1, borderRadius: 14 },
  signOutText: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: '#B4232F' },
});
