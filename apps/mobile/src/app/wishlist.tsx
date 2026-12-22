import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ActionSheet, Toast } from '@ant-design/react-native';

import { EditorialHeader } from '@/components/home/editorial/editorial-header';
import { EditorialMenu } from '@/components/home/editorial/editorial-menu';
import { EditorialProductCard } from '@/components/home/editorial/editorial-product-card';
import { KitHeart } from '@/components/home/editorial/kit-heart';
import { headingFace, SectionTitle, useEditorialLayout } from '@/components/home/editorial/primitives';
import { Reveal } from '@/components/ui/motion';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { useAuth } from '@/context/auth-context';
import { useCart } from '@/context/cart-context';
import { productsApi, type CardProduct, type CategoryNode } from '@/services/products-api';
import { wishlistApi } from '@/services/wishlist-api';
import { duration, useAppTheme } from '@/theme';
import { formatInr } from '@/utils/currency';

/** A saved style: what the card draws, plus the price to sort by. */
type SavedItem = {
  card: CardProduct;
  brand?: string;
  price: number | null;
  /** False once the style is retired; it stays listed, greyed out. */
  available: boolean;
};

type ApiEntry = {
  productId: string;
  product?: {
    id: string; name: string; slug: string; brand?: string | null; image?: string | null; priceFrom?: string | null;
    compareAtPrice?: string | null; inStock?: boolean; available?: boolean;
  };
};

function toSavedItem(entry: ApiEntry): SavedItem | null {
  const p = entry.product;
  if (!p) return null;
  const available = p.available !== false;
  const price = p.priceFrom ? Number(p.priceFrom) : null;
  const mrp = p.compareAtPrice ? Number(p.compareAtPrice) : null;
  const showPrice = available && price !== null;
  return {
    price,
    available,
    brand: p.brand?.trim() || undefined,
    card: {
      id: p.id,
      slug: p.slug,
      name: p.name,
      image: p.image ?? '',
      price: showPrice ? formatInr(price) : '',
      oldPrice: showPrice && mrp !== null && mrp > price ? formatInr(mrp) : undefined,
      inStock: p.inStock !== false,
      subtitle: '',
      colors: [],
      rating: '',
      category: '',
      categorySlug: '',
    },
  };
}

/** Photo height ÷ width in the kit's grid (165 × 200). */
const IMAGE_RATIO = 200 / 165;

const SORT_OPTIONS = ['Recently saved', 'Price: low to high', 'Price: high to low'];

/**
 * My favorites (Figma 973:15654, 375 × 797): the kit header, the tracked title over the
 * diamond rule, "You have no favorites…yet" with the heart in the sentence, and the black
 * bar at the foot. The bar signs the shopper in, or opens the shop when nothing is saved.
 * Saved styles are its two-column grid (973:15665): photo with the heart, brand, name and price.
 */
export default function WishlistScreen() {
  const router = useRouter();
  const { colors, isDark } = useAppTheme();
  const { width, s, fs, gutter } = useEditorialLayout();
  const { user, isAuthenticated, isLoading: authLoading, logout } = useAuth();
  const { cartCount } = useCart();
  const [items, setItems] = useState<SavedItem[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [sortIndex, setSortIndex] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [departments, setDepartments] = useState<CategoryNode[]>([]);

  const columns = width >= 600 ? 3 : 2;
  const gap = s(13);
  const cardWidth = Math.floor((width - gutter * 2 - gap * (columns - 1)) / columns);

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
      .catch(() => { if (active) setStatus((current) => (current === 'ready' ? current : 'error')); });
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
    setLeaving((current) => ({ ...current, [id]: true }));
    wishlistApi.toggle(id)
      .then(() => {
        setTimeout(() => {
          setItems((current) => current.filter((item) => item.card.id !== id));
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
    }, (index) => {
      if (index >= 0 && index < SORT_OPTIONS.length) setSortIndex(index);
    });
  };

  const openMenu = () => {
    setMenuOpen(true);
    if (!departments.length) productsApi.listCategoryTree().then(setDepartments).catch(() => {});
  };

  const openBag = () => {
    if (authLoading) {
      Toast.info('Please wait while we check your sign-in status', 1.5);
      return;
    }
    if (!isAuthenticated) {
      Toast.info('Please sign in to view your bag', 1.5);
      router.push('/login');
      return;
    }
    router.push('/bag');
  };

  const signedOut = !authLoading && !isAuthenticated;
  const loading = !signedOut && status === 'loading';
  const failed = !signedOut && status === 'error';
  const hasItems = !signedOut && status === 'ready' && savedItems.length > 0;
  const bar = signedOut
    ? { label: 'SIGN IN', onPress: () => router.push('/login') }
    : status === 'ready' && !hasItems
      ? { label: 'EXPLORE THE COLLECTION', onPress: () => router.push('/shop') }
      : null;

  // 16 on the frame; a little smaller on narrow phones so the sentence keeps to one line.
  const messageFont = Math.min(fs(16), Math.floor(((width - gutter * 2) / 20.8) * 2) / 2);
  const message = [headingFace, styles.message, { color: colors.editorial.ink, fontSize: messageFont, lineHeight: Math.round(messageFont * 1.6) }];

  return (
    <View style={[styles.flex, { backgroundColor: colors.editorial.page }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <EditorialHeader cartCount={cartCount} onOpenMenu={openMenu} onSearch={() => router.push('/shop')} onOpenBag={openBag} />

      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.content, { width, paddingTop: s(24), paddingBottom: s(32) }]}
        showsVerticalScrollIndicator={false}
      >
        <SectionTitle>My favorites</SectionTitle>

        {loading ? (
          <ActivityIndicator style={{ marginTop: s(96) }} color={colors.editorial.muted} accessibilityLabel="Loading your favorites" />
        ) : failed ? (
          <View style={{ marginTop: s(96), paddingHorizontal: gutter }}>
            <Text maxFontSizeMultiplier={1.5} style={message}>Couldn’t load your favorites</Text>
            <Text maxFontSizeMultiplier={1.5} style={message}>Check your connection and open this tab again</Text>
          </View>
        ) : hasItems ? (
          <View style={{ paddingHorizontal: gutter, marginTop: s(12) }}>
            <View style={styles.toolbar}>
              <Text maxFontSizeMultiplier={1.4} style={[headingFace, { color: colors.editorial.body, fontSize: fs(13), letterSpacing: fs(13) * 0.12 }]}>
                {savedItems.length} {savedItems.length === 1 ? 'ITEM' : 'ITEMS'}
              </Text>
              <Touchable
                accessibilityRole="button"
                accessibilityLabel={`Sort saved items, ${SORT_OPTIONS[sortIndex]}`}
                onPress={showSort}
                activeOpacity={0.7}
                style={styles.sort}
              >
                <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={[headingFace, styles.shrink, { color: colors.editorial.body, fontSize: fs(14) }]}>
                  {sortIndex === 0 ? 'Sort' : SORT_OPTIONS[sortIndex]}
                </Text>
                <Ionicons name="chevron-down-outline" size={16} color={colors.editorial.accent} />
              </Touchable>
            </View>

            <View style={[styles.grid, { columnGap: gap, rowGap: s(20), marginTop: s(8) }]}>
              {savedItems.map(({ card, brand, available }, index) => (
                <Reveal key={card.id} delay={index * 50} exitLeft layout>
                  <View style={{ width: cardWidth }}>
                    <EditorialProductCard
                      product={card}
                      width={cardWidth}
                      imageRatio={IMAGE_RATIO}
                      nameSize={12}
                      retired={!available}
                      flagOnTop
                      left
                      brand={brand}
                      onOpen={(product) => router.push(`/product/${product.slug}` as any)}
                    />
                    <View style={[styles.heart, { top: Math.round(cardWidth * IMAGE_RATIO) - 48 }]}>
                      <KitHeart saved={!leaving[card.id]} name={card.name} onPress={() => { if (!leaving[card.id]) toggleLike(card.id); }} size={18} />
                    </View>
                  </View>
                </Reveal>
              ))}
            </View>
          </View>
        ) : (
          <View
            accessible
            accessibilityLabel="You have no favorites yet. Tap the heart to save your favorites in one place."
            style={{ marginTop: s(118), paddingHorizontal: gutter }}
          >
            <Text maxFontSizeMultiplier={1.5} style={message}>You have no favorites…yet</Text>
            {/* Word by word, so with large text the sentence wraps around the heart like prose. */}
            <View style={[styles.sentence, { columnGap: messageFont * 0.32 }]}>
              <Text maxFontSizeMultiplier={1.5} style={message}>Tap</Text>
              <Ionicons name="heart-outline" size={Math.round(messageFont * 1.5)} color={colors.editorial.ink} />
              {'to save your favorites in one place'.split(' ').map((word) => (
                <Text key={word} maxFontSizeMultiplier={1.5} style={message}>{word}</Text>
              ))}
            </View>
          </View>
        )}
      </ScrollView>

      {bar ? (
        <Touchable
          accessibilityRole="button"
          accessibilityLabel={signedOut ? 'Sign in' : 'Explore the collection'}
          activeOpacity={0.85}
          onPress={bar.onPress}
          style={[styles.bar, { backgroundColor: colors.editorial.button, minHeight: Math.max(52, s(56)), paddingHorizontal: gutter }]}
        >
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1.3}
            style={[headingFace, { color: colors.editorial.onButton, fontSize: fs(16), letterSpacing: fs(16) * 0.06 }]}
          >
            {bar.label}
          </Text>
        </Touchable>
      ) : null}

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
  shrink: { flexShrink: 1 },
  content: { flexGrow: 1, alignSelf: 'center' },
  message: { textAlign: 'center' },
  sentence: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center' },
  toolbar: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  sort: { minHeight: 44, flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  heart: { position: 'absolute', right: 0 },
  bar: { alignItems: 'center', justifyContent: 'center' },
});
