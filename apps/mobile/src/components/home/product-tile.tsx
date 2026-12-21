import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { QuickAddButton } from '@/components/product/QuickAddButton';
import { ColorDot } from '@/components/ui/color-dot';
import { FadeImage } from '@/components/ui/fade-image';
import { HeartButton } from '@/components/ui/heart-button';
import { PressableScale } from '@/components/ui/pressable';
import { Text } from '@/components/ui/text';
import { prefetchProductImage } from '@/utils/sized-image';
import type { CardProduct } from '@/services/products-api';
import { font, pressScale, shape, typography, useAppTheme } from '@/theme';

import { gradient } from './gradient';

type ProductTileProps = {
  product: CardProduct;
  onOpen: () => void;
  /** Round "+" instead of the "+ Add" pill, for tiles too narrow for both. */
  compact: boolean;
  /** Wishlist heart; left out where the design has none (new arrivals). */
  liked?: boolean;
  onToggleLike?: () => void;
  style?: StyleProp<ViewStyle>;
};

/**
 * A product tile from the UIPro "11 Home" design: white rounded tile with a soft tinted shadow,
 * photo on top, the saving tag in the corner, price below. eco only shows facts it has, so the
 * design's "sold" counts, stock meters and countdowns are left out.
 */
export function ProductTile({ product, onOpen, compact, liked, onToggleLike, style }: ProductTileProps) {
  const { colors, elevation } = useAppTheme();

  return (
    <View style={[styles.tile, elevation.tile, { backgroundColor: colors.surface.default }, style]}>
      <PressableScale scaleTo={pressScale.card} accessibilityLabel={`View ${product.name}`} onPress={() => {
        prefetchProductImage(product.image);
        onOpen();
      }}>
        <View style={[styles.imageWrap, { backgroundColor: colors.surface.muted }]}>
          <TileImage uri={product.image} />
          {onToggleLike ? (
            <HeartButton
              active={!!liked}
              onToggle={onToggleLike}
              size="sm"
              accessibilityLabel={`${liked ? 'Remove' : 'Save'} ${product.name} ${liked ? 'from' : 'to'} wishlist`}
              style={styles.heart}
            />
          ) : null}
          {product.tag ? <SaleTag tag={product.tag} /> : null}
        </View>

        <View style={styles.body}>
          {product.colors.length > 0 ? (
            <View style={styles.swatches}>
              {product.colors.map((c, i) => <ColorDot key={i} color={c} />)}
            </View>
          ) : null}
          <Text numberOfLines={1} style={[styles.name, { color: colors.text.primary }]}>{product.name}</Text>
          <View style={styles.metaRow}>
            <Text numberOfLines={1} style={[styles.subtitle, { color: colors.text.secondary }]}>{product.subtitle}</Text>
            {product.rating ? (
              <View style={styles.rating} accessible accessibilityLabel={`Rated ${product.rating} out of 5`}>
                <Ionicons name="star" size={12} color={colors.commerce.rating} />
                <Text style={[styles.ratingText, { color: colors.text.secondary }]}>{product.rating}</Text>
              </View>
            ) : null}
          </View>
        </View>
      </PressableScale>

      <View style={styles.footer}>
        <View style={styles.prices}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={[styles.price, { color: colors.text.primary }]}>
            {product.price}
          </Text>
          {product.oldPrice ? (
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={[styles.oldPrice, { color: colors.text.tertiary }]}>
              {product.oldPrice}
            </Text>
          ) : null}
        </View>
        <QuickAddButton product={product} compact={compact} />
      </View>
    </View>
  );
}

/** The design's pink "-30%" tag, in eco's sale red. Only shown for a genuine saving. */
function SaleTag({ tag }: { tag: string }) {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.saleTag, gradient(colors.promo.saleStart, colors.promo.saleEnd)]}>
      <Text maxFontSizeMultiplier={1.3} style={[styles.saleText, { color: colors.promo.onSale }]}>{tag}</Text>
    </View>
  );
}

/** Product photo; a quiet garment icon stands in while there is none or it fails. */
function TileImage({ uri }: { uri?: string }) {
  const { colors } = useAppTheme();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri]);
  if (!uri || failed) {
    return (
      <View style={[styles.image, styles.fallback]} accessible={false}>
        <Ionicons name="shirt-outline" size={28} color={colors.icon.tertiary} />
      </View>
    );
  }
  return <FadeImage source={{ uri }} style={styles.image} resizeMode="cover" displayWidth={TILE_IMAGE_WIDTH} recyclingKey={uri} onError={() => setFailed(true)} />;
}

const TILE_PADDING = 8;
/** Tiles are at most about half a phone wide; used to pick the resized photo size. */
const TILE_IMAGE_WIDTH = 200;

const styles = StyleSheet.create({
  tile: { borderRadius: shape.tile, padding: TILE_PADDING },
  imageWrap: { width: '100%', aspectRatio: 1, borderRadius: shape.thumbnail, overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  fallback: { alignItems: 'center', justifyContent: 'center' },
  heart: { position: 'absolute', top: 6, left: 6 },
  saleTag: {
    position: 'absolute',
    top: 8,
    right: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 4,
  },
  saleText: { ...typography.badge, textTransform: 'none' },
  body: { paddingHorizontal: 4, paddingTop: 10 },
  swatches: { flexDirection: 'row', gap: 5, marginBottom: 6 },
  name: { ...typography.label, ...font('semibold') },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  subtitle: { ...typography.caption, flex: 1 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  ratingText: { ...typography.labelSmall },
  footer: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 4,
    paddingTop: 6,
  },
  prices: { flex: 1, gap: 1 },
  price: { ...typography.priceSmall },
  oldPrice: { ...typography.caption, textDecorationLine: 'line-through' },
});

/** Horizontal padding inside a tile, for `quickAddCompact`. */
export const PRODUCT_TILE_PADDING = TILE_PADDING + 4;
