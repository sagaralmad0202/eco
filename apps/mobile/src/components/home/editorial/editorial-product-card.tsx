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
  /** The style has been retired: the card is faded, says so and can't be opened. */
  retired?: boolean;
  /** Puts the "Sold out" strip at the top of the photo, clear of a heart in the bottom corner. */
  flagOnTop?: boolean;
  /** The line above the name in the 'related' card. */
  brand?: string;
  /** The kit's exact spacing for Home (centred) and for the 165 × 285 card used in Shop and "You may also like". */
  variant?: 'home' | 'related';
};

/**
 * Kit product card: photo, centred name (two lines at most) and price in the accent colour.
 * Prices are the catalogue's (INR, formatted by the products API), with the MRP struck through
 * when the style is genuinely reduced.
 */
export function EditorialProductCard({ product, width, imageRatio, nameSize, onOpen, retired = false, flagOnTop = false, brand, variant }: EditorialProductCardProps) {
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const [failed, setFailed] = useState(false);
  const imageHeight = Math.round(width * imageRatio);
  const nameFont = fs(nameSize);
  const priceFont = fs(variant && nameSize === 16 ? 16 : nameSize + 3);
  const flag = retired ? 'No longer available' : product.inStock ? null : 'Sold out';
  const label = [brand, product.name, product.price, product.oldPrice ? `was ${product.oldPrice}` : null, retired ? 'no longer available' : product.inStock ? null : 'out of stock']
    .filter(Boolean)
    .join(', ');

  const price = (
    <View style={styles.priceRow}>
      <Text maxFontSizeMultiplier={1.5} style={[styles.price, { color: colors.editorial.price, fontSize: priceFont, lineHeight: variant ? priceFont * (24 / (nameSize === 16 ? 16 : 15)) : Math.round(priceFont * 1.55) }]}>
        {product.price}
      </Text>
      {product.oldPrice ? (
        <Text maxFontSizeMultiplier={1.5} style={[styles.oldPrice, { color: colors.editorial.muted, fontSize: Math.min(nameFont, fs(13)) }]}>
          {product.oldPrice}
        </Text>
      ) : null}
    </View>
  );

  return (
    <Touchable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={retired ? undefined : 'Opens the product'}
      disabled={retired}
      activeOpacity={0.88}
      onPress={() => onOpen(product)}
      style={{ width }}
    >
      <View style={{ width, height: imageHeight, backgroundColor: colors.editorial.band, opacity: retired ? 0.55 : 1 }}>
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
        {flag ? (
          <View style={[styles.soldOut, flagOnTop ? styles.top : styles.bottom, { backgroundColor: colors.editorial.photoScrim }]}>
            <Text maxFontSizeMultiplier={1.3} style={[styles.soldOutText, { color: colors.editorial.onPhoto }]}>{flag}</Text>
          </View>
        ) : null}
      </View>
      {variant === 'home' ? (
        // Names sit centred in two lines' height, so prices line up across a row.
        <View style={{ alignItems: 'center', paddingTop: s(nameSize === 16 ? 4 : 2) }}>
          <View style={{ minHeight: nameFont * 3, justifyContent: 'center' }}>
            <Text numberOfLines={2} maxFontSizeMultiplier={1.5} style={[styles.name, { color: colors.editorial.body, fontSize: nameFont, lineHeight: nameFont * 1.5 }]}>{product.name}</Text>
          </View>
          {price}
        </View>
      ) : variant === 'related' ? (
        <View style={{ alignItems: 'flex-start', paddingTop: s(8), paddingLeft: s(4) }}>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={[headingFace, { color: colors.editorial.ink, fontSize: nameFont, lineHeight: nameFont * 1.25 }]}>{brand}</Text>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={[headingFace, { color: colors.editorial.label, fontSize: nameFont, lineHeight: nameFont * (14 / 12), marginBottom: s(4) }]}>{product.name}</Text>
          {price}
        </View>
      ) : (
        <View style={styles.meta}>
          {brand ? (
            <Text numberOfLines={1} maxFontSizeMultiplier={1.5} style={[styles.name, { color: colors.editorial.ink, fontSize: nameFont, lineHeight: Math.round(nameFont * 1.45) }]}>{brand}</Text>
          ) : null}
          <Text
            numberOfLines={2}
            maxFontSizeMultiplier={1.5}
            style={[styles.name, { color: colors.editorial.body, fontSize: nameFont, lineHeight: Math.round(nameFont * 1.45) }]}
          >
            {product.name}
          </Text>
          {price}
        </View>
      )}
    </Touchable>
  );
}

const styles = StyleSheet.create({
  fallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  soldOut: { position: 'absolute', left: 0, right: 0, paddingVertical: 4, alignItems: 'center' },
  top: { top: 0 },
  bottom: { bottom: 0 },
  soldOutText: { ...headingFace, fontSize: 12, letterSpacing: 1 },
  meta: { alignItems: 'center', paddingHorizontal: 6, paddingTop: 6 },
  name: { ...headingFace, textAlign: 'center' },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, flexWrap: 'wrap', justifyContent: 'center' },
  price: { ...headingFace },
  oldPrice: { ...headingFace, textDecorationLine: 'line-through' },
});

/** The line above a product's name: its brand, or its type while everything is eco's own. */
export const cardBrand = (product: CardProduct) => (product.brand && product.brand !== 'Eco' ? product.brand : product.subtitle || 'Eco');
