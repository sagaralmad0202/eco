import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import type { CardProduct } from '@/services/products-api';
import { font, useAppTheme } from '@/theme';
import { sizedImage } from '@/utils/sized-image';

import { StarRating, useCardShadow } from './store-shared';

/** Design card: 148 × 255 with a 116 × 100 photo; everything scales from the width. */
const DESIGN_WIDTH = 148;
const DESIGN_HEIGHT = 255;

type StoreProductCardProps = {
  product: CardProduct;
  /** Grid cell width (grid layout only). */
  width?: number;
  layout: 'grid' | 'list';
  onPress: () => void;
};

/** A product in the store-front grid (or a row in list view). Tapping opens the product page. */
export function StoreProductCard({ product, width = DESIGN_WIDTH, layout, onPress }: StoreProductCardProps) {
  const { colors } = useAppTheme();
  const shadow = useCardShadow();
  const scale = width / DESIGN_WIDTH;
  const isList = layout === 'list';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${product.name}, ${product.price}`}
      accessibilityHint="Opens the product page"
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        shadow,
        { backgroundColor: colors.store.card, opacity: pressed ? 0.9 : 1 },
        isList ? styles.listCard : { width, minHeight: DESIGN_HEIGHT * scale },
      ]}
    >
      <ProductPhoto
        uri={product.image}
        style={isList ? styles.listPhoto : { width: 116 * scale, height: 100 * scale, alignSelf: 'center' }}
      />

      <View style={isList ? styles.listInfo : styles.gridInfo}>
        <Text numberOfLines={2} maxFontSizeMultiplier={1.3} style={[styles.name, { color: colors.store.ink }]}>
          {product.name}
        </Text>
        <View style={styles.prices}>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[styles.price, { color: colors.store.accent }]}>
            {product.price}
          </Text>
          {product.oldPrice ? (
            <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[styles.oldPrice, { color: colors.store.meta }]}>
              {product.oldPrice}
            </Text>
          ) : null}
        </View>
        {/* Pinned to the bottom of grid cards, as in the design. */}
        <View style={isList ? undefined : styles.ratingBottom}>
          <StarRating rating={product.rating} count={product.reviewsCount} />
        </View>
      </View>
    </Pressable>
  );
}

/** Product photo (contain); a quiet garment icon stands in when there is none or it fails. */
function ProductPhoto({ uri, style }: { uri?: string; style: object }) {
  const { colors } = useAppTheme();
  const [failed, setFailed] = useState(false);
  if (!uri || failed) {
    return (
      <View style={[style, styles.fallback, { backgroundColor: colors.surface.muted }]} accessible={false}>
        <Ionicons name="shirt-outline" size={28} color={colors.icon.tertiary} />
      </View>
    );
  }
  return (
    <Image
      source={{ uri: sizedImage(uri, photoWidth(style)) }}
      style={style}
      contentFit="contain"
      cachePolicy="memory-disk"
      transition={200}
      accessible={false}
      onError={() => setFailed(true)}
    />
  );
}

/** The photo's drawn width when its style gives one (list rows), else a grid card's. */
function photoWidth(style: object) {
  const { width } = style as { width?: unknown };
  return typeof width === 'number' ? width : 200;
}

const styles = StyleSheet.create({
  card: { borderRadius: 12, padding: 16 },
  gridInfo: { flex: 1, marginTop: 12 },
  ratingBottom: { marginTop: 'auto', paddingTop: 8 },
  listCard: { flexDirection: 'row', gap: 16, alignItems: 'center' },
  listPhoto: { width: 96, height: 96 },
  listInfo: { flex: 1, minWidth: 0, gap: 4 },
  fallback: { alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  name: { ...font('regular'), fontSize: 13, lineHeight: 18 },
  prices: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 6 },
  price: { ...font('semibold'), fontSize: 15, lineHeight: 22 },
  oldPrice: { ...font('regular'), fontSize: 12, lineHeight: 16, textDecorationLine: 'line-through' },
});
