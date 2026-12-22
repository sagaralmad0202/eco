import { Toast } from '@ant-design/react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useIsFocused, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';

import { CollectionHero, collectionMonth } from '@/components/editorial/collection-hero';
import { EditorialFooter } from '@/components/home/editorial/editorial-footer';
import { EditorialHeader } from '@/components/home/editorial/editorial-header';
import { EditorialMenu } from '@/components/home/editorial/editorial-menu';
import { KitHeart } from '@/components/home/editorial/kit-heart';
import { headingFace, SectionTitle, useEditorialLayout } from '@/components/home/editorial/primitives';
import { FadeImage } from '@/components/ui/fade-image';
import { Bone, Skeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { useAuth } from '@/context/auth-context';
import { useCart } from '@/context/cart-context';
import { productsApi, type CardProduct, type CategoryNode } from '@/services/products-api';
import { wishlistApi } from '@/services/wishlist-api';
import { darkColors, haptics, ThemeScope } from '@/theme';
import { prefetchProductImage } from '@/utils/sized-image';
import { useBackTo } from '@/hooks/use-back-to';
import { useOpenSearch } from '@/hooks/use-open-search';

const GRID_SIZE = 6;
const ALSO_LIKE = 6;
/** Photo height ÷ width: grid 165 × 220, carousel 254 × 300. */
const GRID_RATIO = 220 / 165;
const ALSO_RATIO = 300 / 254;

const ink = darkColors.editorial;

/** The month's styles: new arrivals, or simply the newest when that collection is nearly empty. */
async function fetchCollection(): Promise<CardProduct[]> {
  const res = await productsApi.list({ collection: 'new-arrivals', sort: 'newest', limit: GRID_SIZE });
  if (res.items.length >= 2) return res.items;
  return (await productsApi.list({ sort: 'newest', limit: GRID_SIZE })).items;
}

/** Featured styles that aren't already in the grid; the row hides itself when there are none. */
async function fetchAlsoLike(shown: CardProduct[]): Promise<CardProduct[]> {
  const ids = new Set(shown.map((p) => p.id));
  const fresh = (items: CardProduct[]) => items.filter((p) => !ids.has(p.id)).slice(0, ALSO_LIKE);
  const featured = fresh((await productsApi.list({ featured: true, limit: GRID_SIZE + ALSO_LIKE })).items);
  if (featured.length >= 2) return featured;
  return fresh(await productsApi.listNewest(GRID_SIZE + ALSO_LIKE));
}

/**
 * The month's collection (Figma 973:15289, 375 × 2434), opened from the Collection page.
 * Always dark, whatever the app's appearance: the month in serif italic over its oversized
 * number, a 3:4 black-and-white photo with the number again in its corner, a two-column grid
 * of the newest styles, "You may also like", then the usual footer.
 */
export default function CollectionScreen() {
  const router = useRouter();
  const openSearch = useOpenSearch();
  const goBack = useBackTo('/lookbook');
  const focused = useIsFocused();
  const { width, s, fs, gutter } = useEditorialLayout();
  const { user, isAuthenticated, isLoading: authLoading, logout } = useAuth();
  const { cartCount } = useCart();

  const [products, setProducts] = useState<CardProduct[]>([]);
  const [alsoLike, setAlsoLike] = useState<CardProduct[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const pendingLikes = useRef(new Set<string>());
  const [menuOpen, setMenuOpen] = useState(false);
  const [departments, setDepartments] = useState<CategoryNode[]>([]);

  const { month, numeral } = collectionMonth();

  useEffect(() => {
    let active = true;
    setStatus('loading');
    fetchCollection()
      .then((items) => {
        if (!active) return;
        setProducts(items);
        setStatus('ready');
        fetchAlsoLike(items).then((more) => { if (active) setAlsoLike(more); }).catch(() => {});
      })
      .catch(() => { if (active) setStatus('error'); });
    return () => { active = false; };
  }, [attempt]);

  // Hearts show what's really in the wishlist, read again whenever the page comes back into view.
  useFocusEffect(useCallback(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      setLiked({});
      return;
    }
    let active = true;
    wishlistApi.list()
      .then((res) => { if (active) setLiked(Object.fromEntries((res.data ?? []).map((entry) => [entry.productId, true]))); })
      .catch(() => {});
    return () => { active = false; };
  }, [authLoading, isAuthenticated]));

  const toggleLike = async ({ id }: CardProduct) => {
    if (authLoading || pendingLikes.current.has(id)) return;
    if (!isAuthenticated) {
      Toast.info('Please log in to add items to your wishlist', 2);
      router.push('/login');
      return;
    }
    const wasLiked = !!liked[id];
    pendingLikes.current.add(id);
    setLiked((current) => ({ ...current, [id]: !wasLiked }));
    try {
      const { saved: added } = await wishlistApi.toggle(id);
      setLiked((current) => ({ ...current, [id]: added }));
      Toast.success(added ? 'Added to wishlist' : 'Removed from wishlist', 1.5);
    } catch {
      setLiked((current) => ({ ...current, [id]: wasLiked }));
      haptics.error();
      Toast.fail('Could not update wishlist', 1.5);
    } finally {
      pendingLikes.current.delete(id);
    }
  };

  const openProduct = (product: CardProduct) => {
    prefetchProductImage(product.image);
    router.push(`/product/${product.slug || product.id}` as any);
  };
  const openMenu = () => {
    setMenuOpen(true);
    if (!departments.length) productsApi.listCategoryTree().then(setDepartments).catch(() => {});
  };
  const openBag = () => {
    if (!isAuthenticated) Toast.info('Please sign in to view your bag', 1.5);
    router.push(isAuthenticated ? '/bag' : '/login');
  };

  const inner = width - gutter * 2;
  const columns = width >= 600 ? 3 : 2;
  const gap = s(12);
  const cardWidth = Math.floor((inner - gap * (columns - 1)) / columns);
  const alsoWidth = Math.min(s(254), width * 0.7);

  return (
    <View style={[styles.flex, { backgroundColor: ink.night }]}>
      {focused ? <StatusBar style="light" /> : null}
      <ThemeScope scheme="dark">
        <EditorialHeader flat back={{ label: 'Back to the collections', onPress: goBack }} cartCount={cartCount} onOpenMenu={openMenu} onSearch={openSearch} onOpenBag={openBag} />
      </ThemeScope>

      <ScrollView style={styles.flex} contentContainerStyle={styles.grow} showsVerticalScrollIndicator={false}>
        <ThemeScope scheme="dark">
          <View style={[styles.column, { width }]}>
            <CollectionHero month={month} numeral={numeral} />

            <View style={{ paddingHorizontal: gutter, marginTop: s(28.25) }}>
              {status === 'loading' ? (
                <Skeleton label={`Loading the ${month} collection`}>
                  <View style={[styles.grid, { gap }]}>
                    {[0, 1, 2, 3].map((key) => <Bone key={key} width={cardWidth} height={cardWidth * GRID_RATIO} />)}
                  </View>
                </Skeleton>
              ) : products.length === 0 ? (
                <View style={{ alignItems: 'center', gap: s(16), paddingVertical: s(32) }}>
                  <Text maxFontSizeMultiplier={1.5} style={[headingFace, styles.center, { color: ink.body, fontSize: fs(15), lineHeight: fs(15) * 1.5 }]}>
                    {status === 'error' ? 'The collection couldn’t load. Check your connection and try again.' : 'This month’s styles are on their way.'}
                  </Text>
                  {status === 'error' ? (
                    <Touchable accessibilityRole="button" accessibilityLabel="Try again" activeOpacity={0.7} onPress={() => setAttempt((n) => n + 1)} style={[styles.retry, { borderColor: ink.muted }]}>
                      <Text maxFontSizeMultiplier={1.4} style={[headingFace, { color: ink.ink, fontSize: fs(14), letterSpacing: 1 }]}>TRY AGAIN</Text>
                    </Touchable>
                  ) : null}
                </View>
              ) : (
                <View style={[styles.grid, { columnGap: gap, rowGap: s(22.5) }]}>
                  {products.map((product) => (
                    <View key={product.id} style={{ width: cardWidth }}>
                      <Touchable
                        accessibilityRole="button"
                        accessibilityLabel={[product.name, product.price, product.inStock ? null : 'out of stock'].filter(Boolean).join(', ')}
                        accessibilityHint="Opens the product"
                        activeOpacity={0.88}
                        onPress={() => openProduct(product)}
                      >
                        <Photo uri={product.image} width={cardWidth} height={Math.round(cardWidth * GRID_RATIO)} soldOut={!product.inStock} />
                        <View style={{ paddingLeft: s(4), paddingTop: s(8) }}>
                          <Text numberOfLines={1} maxFontSizeMultiplier={1.5} style={[headingFace, { color: ink.onPhoto, fontSize: fs(12), lineHeight: fs(15) }]}>
                            {month} collection
                          </Text>
                          <Text numberOfLines={1} maxFontSizeMultiplier={1.5} style={[headingFace, { color: '#F9F9F9', opacity: 0.5, fontSize: fs(12), lineHeight: fs(14), marginBottom: s(4) }]}>
                            {product.name}
                          </Text>
                          <View style={styles.prices}>
                            <Text maxFontSizeMultiplier={1.5} style={[headingFace, { color: ink.accent, fontSize: fs(15), lineHeight: fs(24) }]}>{product.price}</Text>
                            {product.oldPrice ? (
                              <Text maxFontSizeMultiplier={1.5} style={[headingFace, styles.struck, { color: ink.muted, fontSize: fs(12) }]}>{product.oldPrice}</Text>
                            ) : null}
                          </View>
                        </View>
                      </Touchable>
                      <View style={[styles.heart, { top: Math.round(cardWidth * GRID_RATIO) - s(14) - 24, right: s(17) - 24 }]}>
                        <KitHeart saved={!!liked[product.id]} name={product.name} onPress={() => void toggleLike(product)} size={s(16)} />
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </View>

            {alsoLike.length ? (
              <View style={{ marginTop: s(44) }}>
                <SectionTitle ruleColor={ink.onPhoto}>You may also like</SectionTitle>
                <FlatList
                  horizontal
                  data={alsoLike}
                  keyExtractor={(item) => item.id}
                  showsHorizontalScrollIndicator={false}
                  snapToInterval={alsoWidth + gap}
                  decelerationRate="fast"
                  contentContainerStyle={{ paddingHorizontal: gutter, paddingTop: s(29.6), gap }}
                  renderItem={({ item }) => (
                    <Touchable
                      accessibilityRole="button"
                      accessibilityLabel={`${item.name}, ${item.price}`}
                      accessibilityHint="Opens the product"
                      activeOpacity={0.88}
                      onPress={() => openProduct(item)}
                      style={{ width: alsoWidth }}
                    >
                      <Photo uri={item.image} width={alsoWidth} height={Math.round(alsoWidth * ALSO_RATIO)} soldOut={!item.inStock} />
                      <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={[headingFace, { color: ink.onPhoto, fontSize: fs(12.93), lineHeight: fs(29.1), letterSpacing: s(2), marginTop: s(6.8) }]}>
                        {item.name.toUpperCase()}
                      </Text>
                    </Touchable>
                  )}
                />
              </View>
            ) : null}
            <View style={{ height: s(64.6) }} />
          </View>
        </ThemeScope>

        <EditorialFooter />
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

function Photo({ uri, width, height, soldOut }: { uri: string; width: number; height: number; soldOut: boolean }) {
  const { fs } = useEditorialLayout();
  const [failed, setFailed] = useState(false);
  return (
    <View style={{ width, height, backgroundColor: ink.band }}>
      {uri && !failed ? (
        <FadeImage source={{ uri }} displayWidth={width} style={StyleSheet.absoluteFill} onError={() => setFailed(true)} accessible={false} />
      ) : (
        <View style={styles.fallback}><Ionicons name="shirt-outline" size={28} color={ink.muted} /></View>
      )}
      {soldOut ? (
        <View style={[styles.soldOut, { backgroundColor: ink.photoScrim }]}>
          <Text maxFontSizeMultiplier={1.3} style={[headingFace, { color: ink.onPhoto, fontSize: fs(12), letterSpacing: 1 }]}>Sold out</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  grow: { flexGrow: 1 },
  column: { alignSelf: 'center' },
  center: { textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  prices: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 6 },
  struck: { textDecorationLine: 'line-through' },
  heart: { position: 'absolute' },
  fallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  // At the top of the photo: the heart has the bottom corner.
  soldOut: { position: 'absolute', left: 0, right: 0, top: 0, paddingVertical: 4, alignItems: 'center' },
  retry: { minHeight: 44, paddingHorizontal: 24, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
