import { Ionicons } from '@expo/vector-icons';
import { Image, Linking, StyleSheet, View } from 'react-native';

import { FadeImage } from '@/components/ui/fade-image';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { useAppTheme } from '@/theme';
import type { CardProduct } from '@/services/products-api';
import { SOCIAL_LINKS } from '@/constants/brand';
import { grayscaleImage } from '@/utils/sized-image';

import { headingFace, useEditorialLayout } from './primitives';

/** Clear at the top, 60% black at the foot: the kit's fade, as an image so no gradient package is needed. */
const FADE = require('@/assets/images/home/fade-bottom.png');

/**
 * Kit "Follow Us" (Figma 969:9114, 375 × 460): title 40 tall at y 16, Instagram glyph 24 at
 * y 58, tiles 164 square from y 100, 14 apart across and 15 down, 17 below. Frame: the tracked title, an Instagram glyph, then a
 * 2 × 2 grid of 164 squares 14 apart with a dark fade at the foot and a white caption at the
 * lower left. eco has no photo feed, so the tiles are catalogue photos in black and white,
 * like the kit's, and each opens its product. The glyph links out only once a real profile URL is set in src/constants/brand.ts.
 */
export function FollowUs({ products, onOpenProduct }: { products: CardProduct[]; onOpenProduct: (product: CardProduct) => void }) {
  const { colors } = useAppTheme();
  const { width, s, fs, gutter } = useEditorialLayout();
  const tiles = products.filter((p) => p.image).slice(0, 4);
  if (tiles.length < 2) return null;
  const gap = s(14);
  const rowGap = s(15);
  const tile = Math.floor((width - gutter * 2 - gap) / 2);
  const instagram = SOCIAL_LINKS.find((link) => link.id === 'instagram' && link.url);
  const title = fs(18);
  const caption = fs(14);
  const fade = tile * 0.4;

  return (
    <View style={{ backgroundColor: colors.editorial.page, paddingTop: s(16), paddingBottom: s(17) }}>
      <Text
        accessibilityRole="header"
        maxFontSizeMultiplier={1.3}
        style={[styles.title, { color: colors.editorial.ink, fontSize: title, lineHeight: title * 2.2, letterSpacing: title * 0.22 }]}
      >
        FOLLOW US
      </Text>
      <Touchable
        accessibilityRole={instagram ? 'link' : undefined}
        accessibilityLabel={instagram ? 'eco on Instagram' : undefined}
        accessible={Boolean(instagram)}
        disabled={!instagram}
        activeOpacity={0.7}
        onPress={instagram ? () => void Linking.openURL(instagram.url) : undefined}
        style={[styles.instagram, { marginTop: s(-8) }]}
      >
        <Ionicons name="logo-instagram" size={Math.max(22, s(24))} color={colors.editorial.ink} />
      </Touchable>

      <View style={[styles.grid, { paddingHorizontal: gutter, columnGap: gap, rowGap, marginTop: s(8) }]}>
        {tiles.map((product) => (
          <Touchable
            key={product.id}
            accessibilityRole="button"
            accessibilityLabel={product.name}
            accessibilityHint="Opens the product"
            activeOpacity={0.9}
            onPress={() => onOpenProduct(product)}
            style={{ width: tile, height: tile, backgroundColor: colors.editorial.band, overflow: 'hidden' }}
          >
            <FadeImage source={{ uri: grayscaleImage(product.image, tile) }} displayWidth={tile} style={StyleSheet.absoluteFill} accessible={false} />
            <Image source={FADE} resizeMode="stretch" accessible={false} style={[styles.fade, { width: tile, height: fade }]} />
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
              style={[styles.caption, { color: colors.editorial.onPhoto, fontSize: caption, lineHeight: caption * 1.45, left: s(10), right: s(10), bottom: s(10) }]}
            >
              @{product.name}
            </Text>
          </Touchable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { ...headingFace, textAlign: 'center' },
  instagram: { alignSelf: 'center', width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  caption: { ...headingFace, position: 'absolute', letterSpacing: 0.3, textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 3, textShadowOffset: { width: 0, height: 1 } },
});
