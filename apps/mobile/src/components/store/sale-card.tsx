import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { font, useAppTheme } from '@/theme';
import { sizedImage } from '@/utils/sized-image';

import { useCardShadow } from './store-shared';

/** Spec: 240 × 240 cards, 16 apart. */
export const SALE_CARD_SIZE = 240;
export const SALE_CARD_GAP = 16;
const BAND_HEIGHT = 80;

export type SaleCardTone = 'warm' | 'cool';

export type SaleCardData = {
  key: string;
  title: string;
  /** Category the card opens in Shop. */
  categorySlug: string;
  description: string;
  /** Largest genuine saving in the category, in %; 0 when nothing there is reduced. */
  maxSaving: number;
  image?: string;
  tone: SaleCardTone;
};

/**
 * A sale card from the design: coloured band with a product photo spilling over the card's top
 * edge, a big light uppercase title, a short line and the "Hot Sale" tag. The tag only shows
 * when the category really has reduced items.
 */
export function SaleCard({ card, onPress }: { card: SaleCardData; onPress: () => void }) {
  const { colors } = useAppTheme();
  const shadow = useCardShadow();
  const band = card.tone === 'warm'
    ? [colors.store.warmBandStart, colors.store.warmBandEnd] as const
    : [colors.store.coolBandStart, colors.store.coolBandEnd] as const;
  const tagColor = card.tone === 'warm' ? colors.store.warmTag : colors.store.coolTag;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${card.title}. ${card.description}${card.maxSaving > 0 ? ' Hot sale.' : ''}`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, shadow, { backgroundColor: colors.store.card, opacity: pressed ? 0.9 : 1 }]}
    >
      <LinearGradient colors={band} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.band} />
      {card.image ? (
        <Image source={{ uri: sizedImage(card.image, 120) }} style={styles.photo} contentFit="cover" contentPosition="top" cachePolicy="memory-disk" transition={200} accessible={false} />
      ) : null}

      <View style={styles.copy}>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          maxFontSizeMultiplier={1.1}
          style={[styles.title, { color: colors.store.ink }]}
        >
          {card.title}
        </Text>
        <Text numberOfLines={2} maxFontSizeMultiplier={1.2} style={[styles.description, { color: colors.store.body }]}>
          {card.description}
        </Text>
      </View>

      {card.maxSaving > 0 ? (
        <View style={[styles.tag, { backgroundColor: tagColor }]}>
          <Text maxFontSizeMultiplier={1} style={[styles.tagText, { color: colors.store.onTag }]}>Hot Sale</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { width: SALE_CARD_SIZE, height: SALE_CARD_SIZE, borderRadius: 12 },
  band: { height: BAND_HEIGHT, borderTopLeftRadius: 12, borderTopRightRadius: 12 },
  /** Overflows above the card's top edge, like the design's shoe. */
  photo: { position: 'absolute', top: -20, right: 16, width: 120, height: 92, borderRadius: 8 },
  copy: { paddingHorizontal: 16, paddingTop: 12 },
  title: { ...font('regular'), fontSize: 26, lineHeight: 34, letterSpacing: -1, textTransform: 'uppercase' },
  description: { ...font('regular'), fontSize: 15, lineHeight: 22, marginTop: 4 },
  tag: {
    position: 'absolute',
    left: 16,
    bottom: 16,
    width: 54,
    height: 24,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagText: { ...font('semibold'), fontSize: 10, lineHeight: 14 },
});
