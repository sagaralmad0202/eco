import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  View,
  ScrollView,
  Image,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '@/components/ui/text';
import { useRouter } from 'expo-router';
import { Card } from '@ant-design/react-native';
import { QuickAddButton, quickAddCompact } from '@/components/product/QuickAddButton';
import { HeartButton } from '@/components/ui/heart-button';
import { PressableScale } from '@/components/ui/pressable';
import { FadeImage } from '@/components/ui/fade-image';
import { font, pressScale, shape, typography, useAppTheme } from '@/theme';
import { productsApi, CardProduct } from '@/services/products-api';
import { prefetchProductImage } from '@/utils/sized-image';

interface RelatedProductsProps {
  currentProductId?: string;
  currentProductSlug?: string;
  /** The product type to draw related styles from. */
  categorySlug?: string;
  /** Product ids in the shopper's wishlist, so each heart shows its real state. */
  savedIds?: Record<string, boolean>;
  /** Saves or removes a product; without it the cards have no heart. */
  onToggleSave?: (item: CardProduct) => void;
}

const LOCAL_ASSETS_MAP: Record<string, any> = {
  '1': require('@/assets/images/p1.webp'),
  '2': require('@/assets/images/p2.webp'),
  '3': require('@/assets/images/p3.webp'),
  '4': require('@/assets/images/p4.webp'),
  '5': require('@/assets/images/p5.webp'),
  '6': require('@/assets/images/p6.webp'),
  '7': require('@/assets/images/p7.webp'),
  '8': require('@/assets/images/p8.webp'),
};

function ProductCardImage({ imageUrl, width }: { imageUrl?: string; width: number }) {
  const [error, setError] = useState(false);
  const fallback =
    LOCAL_ASSETS_MAP['2'];

  if (!imageUrl || error) {
    return <Image source={fallback} style={styles.cardImg} resizeMode="cover" />;
  }

  return (
    <FadeImage
      source={{ uri: imageUrl }}
      style={styles.cardImg}
      resizeMode="cover"
      displayWidth={width}
      onError={() => setError(true)}
    />
  );
}

export default function RelatedProducts({
  currentProductId,
  currentProductSlug,
  categorySlug,
  savedIds = {},
  onToggleSave,
}: RelatedProductsProps) {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  // Two across with the next one peeking in from the edge, like Home's rails (page max 640).
  const cardWidth = Math.min(194, (Math.min(width, 640) - 56) / 2);
  const compactAdd = quickAddCompact(cardWidth, 10);
  const [products, setProducts] = useState<CardProduct[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    async function loadRelated() {
      try {
        setLoading(true);
        // Same product type first; the newest styles fill in if it is small.
        const others = (items: CardProduct[]) =>
          items.filter((p) => p.id !== currentProductId && p.slug !== currentProductSlug);
        const near = categorySlug ? others((await productsApi.list({ category: categorySlug, limit: 12 })).items) : [];
        const rest = near.length >= 4 ? [] : others((await productsApi.list({ sort: 'newest', limit: 12 })).items);
        if (mounted) setProducts([...near, ...rest.filter((p) => !near.some((n) => n.id === p.id))].slice(0, 12));
      } catch (e) {
        console.warn('Could not load related products:', e);
      } finally {
        if (mounted) setLoading(false);
      }
    }
    loadRelated();
    return () => {
      mounted = false;
    };
  }, [currentProductId, currentProductSlug, categorySlug]);

  if (!loading && products.length === 0) return null;

  return (
    <View style={styles.container}>
      <Text accessibilityRole="header" style={[styles.heading, { color: colors.text.primary }]}>
        You may also like
      </Text>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.rail}
        contentContainerStyle={styles.scrollContent}
      >
        {products.map((item) => (
          <Card key={item.id} style={[styles.card, { width: cardWidth, borderRadius: shape.tile, backgroundColor: colors.surface.default, borderColor: colors.border.default }]}>
            <PressableScale
              onPress={() => {
                prefetchProductImage(item.image);
                router.push(`/product/${item.slug || item.id}` as any);
              }}
              scaleTo={pressScale.card}
              accessibilityLabel={`View ${item.name}`}
            >
              {/* Image Wrap */}
              <View style={[styles.imgWrap, { backgroundColor: colors.surface.muted }]}>
                <ProductCardImage imageUrl={item.image} width={cardWidth} />

                {/* Tag / Badge */}
                {!!item.tag && (
                  <View style={[styles.tagBadge, { backgroundColor: colors.surface.default }]}>
                    <Text style={[styles.tagText, { color: colors.text.primary }]}>
                      {item.tag.replace('🔥', '').replace(/hot/i, 'Popular').trim()}
                    </Text>
                  </View>
                )}
              </View>

              {/* Info Body */}
              <View style={styles.cardBody}>
                {/* Swatches */}
                <View style={styles.swatchesRow}>
                  {item.colors.slice(0, 3).map((c, i) => (
                    <View
                      key={i}
                      style={[
                        styles.colorDot,
                        { backgroundColor: c, borderColor: colors.border.strong },
                      ]}
                    />
                  ))}
                </View>

                <Text style={[styles.name, { color: colors.text.primary }]} numberOfLines={1}>
                  {item.name}
                </Text>
                <View style={styles.subRow}>
                  <Text style={[styles.sub, { color: colors.text.secondary }]} numberOfLines={1}>
                    {item.subtitle}
                  </Text>
                  {!!item.rating && (
                    <View style={styles.ratingBadge}>
                      <Ionicons name="star" size={11} color={colors.commerce.rating} />
                      <Text style={[styles.ratingVal, { color: colors.text.secondary }]}>
                        {item.rating}
                      </Text>
                    </View>
                  )}
                </View>
              </View>
            </PressableScale>

            {/* Same wishlist heart as the Shop and Home cards, over the photo's top-right corner. */}
            {onToggleSave && (
              <HeartButton
                active={!!savedIds[item.id]}
                onToggle={() => onToggleSave(item)}
                accessibilityLabel={`${savedIds[item.id] ? 'Remove' : 'Save'} ${item.name} ${savedIds[item.id] ? 'from' : 'to'} wishlist`}
                style={styles.saveButton}
              />
            )}

            <View style={styles.cardFooter}>
              <View style={styles.cardPrices}>
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={[styles.priceText, { color: colors.text.primary }]}>{item.price}</Text>
                {!!item.oldPrice && (
                  <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={[styles.oldPriceText, { color: colors.text.tertiary }]}>
                    {item.oldPrice}
                  </Text>
                )}
              </View>
              <QuickAddButton product={item} compact={compactAdd} />
            </View>
          </Card>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 16,
    marginBottom: 8,
  },
  heading: {
    ...typography.titleLarge,
    marginBottom: 14,
  },
  // Runs to the screen edge past the product page's 20 pt gutter; the first card lines up with it.
  rail: {
    marginHorizontal: -20,
  },
  scrollContent: {
    paddingHorizontal: 20,
    gap: 12,
  },
  card: {
    paddingBottom: 0,
    overflow: 'hidden',
  },
  imgWrap: {
    width: '100%',
    aspectRatio: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  cardImg: {
    width: '100%',
    height: '100%',
  },
  saveButton: {
    position: 'absolute',
    top: 8,
    right: 8,
  },
  tagBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  tagText: {
    ...typography.badge,
    textTransform: 'uppercase',
  },
  cardBody: {
    paddingHorizontal: 10,
    paddingTop: 10,
    paddingBottom: 4,
    gap: 2,
  },
  swatchesRow: {
    flexDirection: 'row',
    gap: 4,
    marginBottom: 4,
  },
  colorDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1,
  },
  name: {
    ...typography.bodySmall,
    ...font('semibold'),
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
    marginTop: 1,
  },
  sub: {
    ...typography.caption,
    flex: 1,
  },
  cardFooter: {
    minHeight: 44,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingBottom: 10,
    gap: 8,
  },
  cardPrices: {
    flex: 1,
    justifyContent: 'center',
    gap: 2,
  },
  priceText: {
    ...typography.priceSmall,
  },
  oldPriceText: {
    ...typography.caption,
    textDecorationLine: 'line-through',
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  ratingVal: {
    ...typography.micro,
  },
});
