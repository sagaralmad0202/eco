import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { Text } from '@/components/ui/text';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ActionSheet, Toast } from '@ant-design/react-native';

import { useAuth } from '@/context/auth-context';
import { FadeImage } from '@/components/ui/fade-image';
import { wishlistApi } from '@/services/wishlist-api';
import { formatInr } from '@/utils/currency';

import { ScreenHeader } from '@/components/screen-header';
import { Button } from '@/components/ui/button';
import { HeartButton } from '@/components/ui/heart-button';
import { Reveal as FadeIn, RollingText } from '@/components/ui/motion';
import { PressableScale } from '@/components/ui/pressable';
import { Touchable } from '@/components/ui/touchable';
import { duration, font, pressScale, radius, shape, typography, useAppTheme } from '@/theme';

/** A saved style as the wishlist API returns it. */
type SavedItem = {
  id: string;
  slug: string;
  name: string;
  image: string | null;
  price: number | null;
  oldPrice: number | null;
  inStock: boolean;
  /** False once the style is retired; it stays listed, greyed out. */
  available: boolean;
};

type ApiEntry = {
  productId: string;
  product?: {
    id: string; name: string; slug: string; image?: string | null; priceFrom?: string | null;
    compareAtPrice?: string | null; inStock?: boolean; available?: boolean;
  };
};

function toSavedItem(entry: ApiEntry): SavedItem | null {
  const p = entry.product;
  if (!p) return null;
  const price = p.priceFrom ? Number(p.priceFrom) : null;
  const mrp = p.compareAtPrice ? Number(p.compareAtPrice) : null;
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    image: p.image ?? null,
    price,
    oldPrice: mrp !== null && price !== null && mrp > price ? mrp : null,
    inStock: p.inStock !== false,
    available: p.available !== false,
  };
}

const SORT_OPTIONS = ['Recently saved', 'Price: low to high', 'Price: high to low'];

export default function WishlistScreen() {
  const router = useRouter();
  const { colors, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [items, setItems] = useState<SavedItem[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [sortIndex, setSortIndex] = useState(0);
  const contentWidth = Math.min(windowWidth, 720);
  const cardWidth = (contentWidth - 40 - 12) / 2;

  // Reload whenever the tab comes into view, so hearts set elsewhere show up.
  useFocusEffect(useCallback(() => {
    if (authLoading || !isAuthenticated) return;
    let active = true;
    wishlistApi.list()
      .then((res) => {
        if (!active) return;
        setItems((res.data as unknown as ApiEntry[]).map(toSavedItem).filter((x): x is SavedItem => !!x));
        setStatus('ready');
      })
      .catch(() => { if (active) setStatus((s) => (s === 'ready' ? s : 'error')); });
    return () => { active = false; };
  }, [authLoading, isAuthenticated]));

  const savedItems = useMemo(() => {
    const price = (item: SavedItem) => item.price ?? Number.MAX_SAFE_INTEGER;
    if (sortIndex === 1) return [...items].sort((a, b) => price(a) - price(b));
    if (sortIndex === 2) return [...items].sort((a, b) => price(b) - price(a));
    return items;
  }, [items, sortIndex]);

  // Unsaving lets the heart empty first, then the card leaves and the grid closes up.
  const [leaving, setLeaving] = useState<Record<string, boolean>>({});
  const toggleLike = (id: string) => {
    setLeaving(current => ({ ...current, [id]: true }));
    wishlistApi.toggle(id)
      .then(() => {
        setTimeout(() => {
          setItems(current => current.filter((item) => item.id !== id));
          setLeaving(({ [id]: _done, ...rest }) => rest);
        }, duration.normal);
      })
      .catch(() => {
        setLeaving(({ [id]: _done, ...rest }) => rest);
        Toast.fail('Could not update your wishlist', 1.5);
      });
  };
  const showSort = () => {
    ActionSheet.showActionSheetWithOptions({
      title: 'Sort saved items',
      options: [...SORT_OPTIONS, 'Cancel'],
      cancelButtonIndex: SORT_OPTIONS.length,
      tintColor: colors.text.primary,
      userInterfaceStyle: isDark ? 'dark' : 'light',
    }, index => {
      if (index >= 0 && index < SORT_OPTIONS.length) setSortIndex(index);
    });
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.safeArea, { backgroundColor: colors.background.canvas }]}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <View style={[styles.page, { backgroundColor: colors.background.default }]}>
          <ScreenHeader title="Wishlist" />

          <View style={[styles.listHeader, { borderBottomColor: colors.border.default }]}>
            <View style={styles.listHeading}>
              <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.text.primary }]}>Saved items</Text>
              <View style={[styles.countBadge, { backgroundColor: colors.surface.muted }]}>
                <RollingText style={[styles.countText, { color: colors.text.secondary }]}>{savedItems.length}</RollingText>
              </View>
            </View>
            {savedItems.length > 0 && (
              <Touchable
                accessibilityRole="button"
                accessibilityLabel={`Sort saved items, ${SORT_OPTIONS[sortIndex]}`}
                onPress={showSort}
                activeOpacity={0.7}
                style={styles.sortButton}
              >
                <Ionicons name="swap-vertical-outline" size={16} color={colors.text.primary} />
                <Text style={[styles.sortText, { color: colors.text.primary }]}>{sortIndex === 0 ? 'Sort' : SORT_OPTIONS[sortIndex]}</Text>
                <Ionicons name="chevron-down" size={13} color={colors.text.secondary} />
              </Touchable>
            )}
          </View>

          <ScrollView
            contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, 16) + 84 }]}
            showsVerticalScrollIndicator={false}
          >
            {!authLoading && !isAuthenticated ? (
              <View style={[styles.emptyState, { backgroundColor: colors.surface.default, borderColor: colors.border.default }]}>
                <Text style={[styles.emptyTitle, { color: colors.text.primary }]}>Sign in to see your wishlist</Text>
                <Text style={[styles.emptyDescription, { color: colors.text.secondary }]}>Your saved pieces follow your account across devices.</Text>
                <Button title="Sign in" onPress={() => router.push('/login')} />
              </View>
            ) : status === 'loading' ? (
              <ActivityIndicator style={styles.loading} color={colors.icon.secondary} accessibilityLabel="Loading your wishlist" />
            ) : status === 'error' ? (
              <View style={[styles.emptyState, { backgroundColor: colors.surface.default, borderColor: colors.border.default }]}>
                <Text style={[styles.emptyTitle, { color: colors.text.primary }]}>Couldn’t load your wishlist</Text>
                <Text style={[styles.emptyDescription, { color: colors.text.secondary }]}>Check your connection and open this tab again.</Text>
              </View>
            ) : savedItems.length > 0 ? (
              <View style={styles.productGrid}>
                {savedItems.map((item, index) => (
                  <FadeIn key={item.id} delay={index * 50} exitLeft layout>
                    <View style={[styles.productCard, { width: cardWidth, backgroundColor: colors.surface.default, borderColor: colors.border.default }]}>
                      <PressableScale
                        accessibilityLabel={item.available ? `View ${item.name}` : `${item.name}, no longer available`}
                        scaleTo={pressScale.card}
                        disabled={!item.available}
                        onPress={() => router.push(`/product/${item.slug}` as any)}
                      >
                        <View style={[styles.productImageFrame, { backgroundColor: colors.surface.muted, opacity: item.available ? 1 : 0.45 }]}>
                          {item.image
                            ? <FadeImage source={{ uri: item.image }} style={styles.productImage} displayWidth={200} recyclingKey={item.id} />
                            : <View style={[styles.productImage, styles.photoFallback]}><Ionicons name="shirt-outline" size={28} color={colors.icon.tertiary} /></View>}
                        </View>
                        <View style={styles.productInfo}>
                          <Text style={[styles.productName, { color: colors.text.primary }]} numberOfLines={2}>{item.name}</Text>
                          <View style={styles.productMetaRow}>
                            <Text style={[styles.productSubtitle, { color: item.available && item.inStock ? colors.text.secondary : colors.status.danger.text }]} numberOfLines={1}>
                              {!item.available ? 'No longer available' : item.inStock ? 'In stock' : 'Sold out'}
                            </Text>
                          </View>
                          {item.available && item.price !== null && (
                            <View style={styles.priceRow}>
                              <Text style={[styles.productPrice, { color: colors.text.primary }]}>{formatInr(item.price)}</Text>
                              {item.oldPrice !== null && (
                                <Text style={[styles.oldPrice, { color: colors.text.tertiary }]}>{formatInr(item.oldPrice)}</Text>
                              )}
                            </View>
                          )}
                        </View>
                      </PressableScale>
                      <HeartButton
                        active={!leaving[item.id]}
                        onToggle={() => { if (!leaving[item.id]) toggleLike(item.id); }}
                        accessibilityLabel={`Remove ${item.name} from wishlist`}
                        size="lg"
                        style={styles.saveButton}
                      />
                    </View>
                  </FadeIn>
                ))}
              </View>
            ) : (
              <View style={[styles.emptyState, { backgroundColor: colors.surface.default, borderColor: colors.border.default }]}>
                <View style={[styles.emptyIcon, { backgroundColor: colors.surface.muted }]}>
                  <Ionicons name="heart-outline" size={28} color={colors.text.secondary} />
                </View>
                <Text style={[styles.emptyTitle, { color: colors.text.primary }]}>Your wishlist is empty</Text>
                <Text style={[styles.emptyDescription, { color: colors.text.secondary }]}>Save pieces you love and they’ll be waiting here.</Text>
                <Button
                  title="Explore the collection"
                  icon="arrow-forward"
                  iconPosition="trailing"
                  onPress={() => router.push('/shop')}
                />
              </View>
            )}
          </ScrollView>
        </View>
      </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  page: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center' },
  listHeader: { minHeight: 58, paddingHorizontal: 20, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  listHeading: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  sectionTitle: { ...typography.titleSmall },
  countBadge: { minWidth: 24, height: 24, paddingHorizontal: 7, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full },
  countText: { ...typography.labelSmall, ...font('semibold') },
  sortButton: { minHeight: 44, maxWidth: '58%', flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6, paddingLeft: 8 },
  sortText: { flexShrink: 1, ...typography.bodySmall, ...font('medium') },
  scrollContent: { paddingHorizontal: 20, paddingTop: 16 },
  productGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-start', columnGap: 12, rowGap: 16 },
  productCard: { position: 'relative', borderWidth: 1, borderRadius: shape.tile, overflow: 'hidden' },
  productImageFrame: { width: '100%', aspectRatio: 0.92, position: 'relative', overflow: 'hidden' },
  productImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  saveButton: { position: 'absolute', top: 8, right: 8 },
  productInfo: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12 },
  productName: { minHeight: 40, ...typography.label, ...font('semibold') },
  productMetaRow: { minHeight: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 5, marginTop: 2 },
  productSubtitle: { flex: 1, minWidth: 0, ...typography.caption },
  productPrice: { ...typography.price },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 7 },
  oldPrice: { ...typography.caption, textDecorationLine: 'line-through' },
  photoFallback: { alignItems: 'center', justifyContent: 'center' },
  loading: { paddingVertical: 64 },
  emptyState: { minHeight: 300, paddingHorizontal: 24, paddingVertical: 32, alignItems: 'center', justifyContent: 'center', borderRadius: shape.card, borderWidth: 1 },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  emptyTitle: { ...typography.title, textAlign: 'center' },
  emptyDescription: { maxWidth: 270, ...typography.body, textAlign: 'center', marginTop: 7, marginBottom: 20 },
});
