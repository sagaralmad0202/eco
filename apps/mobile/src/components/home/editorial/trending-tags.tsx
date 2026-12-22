import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { haptics, useAppTheme } from '@/theme';

import { headingFace, useEditorialLayout } from './primitives';

/**
 * Kit "Trending" (Figma 969:9149, 375 × 140): "@TRENDING" title (18, tracking 4), then
 * hashtag pills 32 tall on #F9F9F9 with 14pt #333 text, 8 apart both ways, from x 16.
 * The pills wrap onto as many rows as the width needs. Each pill keeps a 44pt touch area
 * through hitSlop, so it looks like the kit but is easy to tap.
 *
 * The tags are the catalogue's occasions and patterns (most-stocked first); each opens Shop
 * searching that word, which the API matches against occasions and patterns.
 */
export function TrendingTags({ tags, onOpenTag }: { tags: string[]; onOpenTag: (tag: string) => void }) {
  const { colors } = useAppTheme();
  const { s, fs, gutter } = useEditorialLayout();
  if (tags.length === 0) return null;
  const titleFont = fs(18);
  const chipFont = fs(14);
  const chipHeight = Math.max(30, s(32));
  const gap = s(8);

  return (
    <View style={{ paddingHorizontal: gutter, paddingTop: s(6), paddingBottom: s(14) }}>
      <Text
        accessibilityRole="header"
        maxFontSizeMultiplier={1.3}
        style={[styles.title, { color: colors.editorial.ink, fontSize: titleFont, lineHeight: titleFont * (40 / 18), letterSpacing: titleFont * (4 / 18) }]}
      >
        @TRENDING
      </Text>
      <View style={[styles.chips, { gap, marginTop: s(8) }]}>
        {tags.map((tag) => (
          <Touchable
            key={tag}
            accessibilityRole="button"
            accessibilityLabel={`Shop ${tag}`}
            activeOpacity={0.6}
            hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
            onPress={() => {
              haptics.selection();
              onOpenTag(tag);
            }}
            style={[styles.chip, { minHeight: chipHeight, borderRadius: chipHeight / 2, paddingHorizontal: s(10), backgroundColor: colors.editorial.chip }]}
          >
            <Text maxFontSizeMultiplier={1.5} style={[styles.chipText, { color: colors.editorial.body, fontSize: chipFont, lineHeight: chipFont * (16 / 14), letterSpacing: 0.14 }]}>
              #{tag}
            </Text>
          </Touchable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { ...headingFace, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  chip: { justifyContent: 'center' },
  chipText: { ...headingFace },
});
