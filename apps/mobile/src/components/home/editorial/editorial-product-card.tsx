import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FadeImage } from '@/components/ui/fade-image';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { useAppTheme } from '@/theme';
import type { CardProduct } from '@/services/products-api';

import { headingFace, useEditorialLayout } from './primitives';

type EditorialProductCardProps = {
  product: CardProduct;
  width: number;
  /** Photo height ÷ width. Grid: 200/165; carousel: 312/255. */
  imageRatio: number;
  /** Name size on the 375 frame: 12 in the grid, 16 in the carousel. */
  nameSize: number;
  onOpen: (product: CardProduct) => void;
};

/**
 * Kit product card: photo, centred name (two lines at most) and price in the accent colour.
 * Prices are the catalogue's (INR, formatted by the products API), with the MRP struck through
 * when the style is genuinely reduced.
 */
export function EditorialProductCard({ product, width, imageRatio, nameSize, onOpen }: EditorialProductCardProps) {
  const { colors } = useAppTheme();
  const { fs } = useEditorialLayout();
  const [failed, setFailed] = useState(false);
  const imageHeight = Math.round(width * imageRatio);
  const nameFont = fs(nameSize);
  const priceFont = fs(nameSize + 3);
  const label = [product.name, product.price, product.oldPrice ? `was ${product.oldPrice}` : null, product.inStock ? null : 'out of stock']
    .filter(Boolean)
    .join(', ');

  return (
    <Touchable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Opens the product"
      activeOpacity={0.88}
      onPress={() => onOpen(product)}
      style={{ width }}
    >
      <View style={{ width, height: imageHeight, backgroundColor: colors.editorial.band }}>
        {product.image && !failed ? (
          <FadeImage
            source={{ uri: product.image }}
            displayWidth={width}
            style={StyleSheet.absoluteFill}
            onError={() => setFailed(true)}
            accessible={false}
          />
        ) : (
          <View style={styles.fallback}>
            <Ionicons name="shirt-outline" size={28} color={colors.editorial.muted} />
          </View>
        )}
        {!product.inStock ? (
          <View style={[styles.soldOut, { backgroundColor: colors.editorial.photoScrim }]}>
            <Text maxFontSizeMultiplier={1.3} style={[styles.soldOutText, { color: colors.editorial.onPhoto }]}>Sold out</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.meta}>
        <Text
          numberOfLines={2}
          maxFontSizeMultiplier={1.5}
          style={[styles.name, { color: colors.editorial.body, fontSize: nameFont, lineHeight: Math.round(nameFont * 1.45) }]}
        >
          {product.name}
        </Text>
        <View style={styles.priceRow}>
          <Text maxFontSizeMultiplier={1.5} style={[styles.price, { color: colors.editorial.price, fontSize: priceFont, lineHeight: Math.round(priceFont * 1.55) }]}>
            {product.price}
          </Text>
          {product.oldPrice ? (
            <Text maxFontSizeMultiplier={1.5} style={[styles.oldPrice, { color: colors.editorial.muted, fontSize: nameFont }]}>
              {product.oldPrice}
            </Text>
          ) : null}
        </View>
      </View>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  fallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  soldOut: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingVertical: 4, alignItems: 'center' },
  soldOutText: { ...headingFace, fontSize: 12, letterSpacing: 1 },
  meta: { alignItems: 'center', paddingHorizontal: 6, paddingTop: 6 },
  name: { ...headingFace, textAlign: 'center' },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, flexWrap: 'wrap', justifyContent: 'center' },
  price: { ...headingFace },
  oldPrice: { ...headingFace, textDecorationLine: 'line-through' },
});
