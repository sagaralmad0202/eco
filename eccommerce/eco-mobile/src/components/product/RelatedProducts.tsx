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
import { QuickAddButton } from '@/components/product/QuickAddButton';
import { PressableScale } from '@/components/ui/pressable';
import { FadeImage } from '@/components/ui/fade-image';
import { font, pressScale, shape, typography, useAppTheme } from '@/theme';
import { productsApi, CardProduct } from '@/services/products-api';

interface RelatedProductsProps {
  currentProductId?: string;
  currentProductSlug?: string;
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
  'leather-tote-bag': require('@/assets/images/p1.webp'),
  'silk-midi-dress': require('@/assets/images/p2.webp'),
  'denim-jacket': require('@/assets/images/p3.webp'),
  'cashmere-sweater': require('@/assets/images/p4.webp'),
  'linen-blazer': require('@/assets/images/p5.webp'),
  'velvet-skirt': require('@/assets/images/p6.webp'),
  'wool-trench-coat': require('@/assets/images/p7.webp'),
  'cotton-shirt': require('@/assets/images/p8.webp'),
  'sunrise-on-the-red-sand-dunes': require('@/assets/images/p7.webp'),
  'zara-lisboa-seoul': require('@/assets/images/p8.webp'),
  'quilted-chain-shoulder-bag': require('@/assets/images/p1.webp'),
  'designer-petite-mini-handbag': require('@/assets/images/p2.webp'),
  'active-utility-belt-bag': require('@/assets/images/p5.webp'),
  'drawstring-leather-bucket-bag': require('@/assets/images/p3.webp'),
};

function ProductCardImage({ imageUrl, slug }: { imageUrl?: string; slug?: string }) {
  const [error, setError] = useState(false);
  const fallback =
    (slug && LOCAL_ASSETS_MAP[slug]) ||
    LOCAL_ASSETS_MAP['leather-tote-bag'] ||
    LOCAL_ASSETS_MAP['1'];

  if (!imageUrl || error) {
    return <Image source={fallback} style={styles.cardImg} resizeMode="cover" />;
  }

  return (
    <FadeImage
      source={{ uri: imageUrl }}
      style={styles.cardImg}
      resizeMode="cover"
      onError={() => setError(true)}
    />
  );
}

export default function RelatedProducts({
  currentProductId,
  currentProductSlug,
}: RelatedProductsProps) {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(194, width * 0.46);
  const [products, setProducts] = useState<CardProduct[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    async function loadRelated() {
      try {
        setLoading(true);
        const res = await productsApi.list({ limit: 12 });
        if (mounted && res?.items) {
          const filtered = res.items.filter(
            (p) =>
              p.id !== currentProductId &&
              p.slug !== currentProductSlug
          );
          setProducts(filtered);
        }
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
  }, [currentProductId, currentProductSlug]);

  if (!loading && products.length === 0) return null;

  return (
    <View style={styles.container}>
      <Text accessibilityRole="header" style={[styles.heading, { color: colors.text.primary }]}>
        You may also like
      </Text>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {products.map((item) => (
          <Card key={item.id} style={[styles.card, { width: cardWidth, borderRadius: shape.tile, backgroundColor: colors.surface.default, borderColor: colors.border.default }]}>
            <PressableScale
              onPress={() => router.push(`/product/${item.slug || item.id}` as any)}
              scaleTo={pressScale.card}
              accessibilityLabel={`View ${item.name}`}
            >
              {/* Image Wrap */}
              <View style={[styles.imgWrap, { backgroundColor: colors.surface.muted }]}>
                <ProductCardImage imageUrl={item.image} slug={item.slug} />

                {/* Tag / Badge */}
                {item.tag && (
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
                  {item.rating && (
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

            <View style={styles.cardFooter}>
              <View style={styles.cardPrices}>
                <Text style={[styles.priceText, { color: colors.text.primary }]}>{item.price}</Text>
                {item.oldPrice && (
                  <Text style={[styles.oldPriceText, { color: colors.text.tertiary }]}>
                    {item.oldPrice}
                  </Text>
                )}
              </View>
              <QuickAddButton product={item} />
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
  scrollContent: {
    paddingRight: 16,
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
