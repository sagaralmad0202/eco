import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';

import { headingFace, headlineFace, numeralFace, useEditorialLayout } from '@/components/home/editorial/primitives';
import { Text } from '@/components/ui/text';
import { MONTH_NAMES } from '@/constants/months';
import { darkColors } from '@/theme';

const HERO = require('@/assets/images/home/collection-hero.jpg');
const ink = darkColors.editorial;

/** The month's name, and its number as the kit prints it behind the title ("October", "10"). */
export function collectionMonth(now = new Date()) {
  return { month: MONTH_NAMES[now.getMonth()], numeral: String(now.getMonth() + 1) };
}

/**
 * Top of both collection pages (kit frame at y 90): the month over its oversized number, then a
 * 343 × 456.62 photo with the number multiplied into its corner, running off the right edge.
 * The words are artwork, so they scale with the page rather than with the phone's text size.
 */
export function CollectionHero({ month, numeral }: { month: string; numeral: string }) {
  const { width, s, gutter } = useEditorialLayout();
  const inner = width - gutter * 2;
  const photo = inner * (456.62 / 343);
  return (
    <View style={{ width, paddingTop: s(30) + s(98.13), overflow: 'hidden' }}>
      <View accessible accessibilityRole="header" accessibilityLabel={`${month} collection`} style={StyleSheet.absoluteFill}>
        <Text
          maxFontSizeMultiplier={1}
          numberOfLines={1}
          style={[numeralFace, styles.at, { left: s(-50), right: 0, top: s(30 - 57.8), textAlign: 'center', color: '#343434', opacity: 0.5, fontSize: s(162.7), lineHeight: s(244), letterSpacing: s(-31.5) }]}
        >
          {numeral}
        </Text>
        <Text
          maxFontSizeMultiplier={1}
          numberOfLines={1}
          style={[headlineFace, styles.at, { left: s(12), right: 0, top: s(45.48), textAlign: 'center', color: ink.onPhoto, fontSize: s(41.86), lineHeight: s(63), letterSpacing: s(2) }]}
        >
          {month}
        </Text>
        <Text
          maxFontSizeMultiplier={1}
          numberOfLines={1}
          style={[headingFace, styles.at, { left: s(10), right: 0, top: s(92.86), textAlign: 'center', color: ink.onPhoto, fontSize: s(12.93), lineHeight: s(29.1), letterSpacing: s(6.06) }]}
        >
          COLLECTION
        </Text>
      </View>

      <View style={{ height: photo }}>
        <Image source={HERO} style={{ width: inner, height: photo, marginLeft: gutter }} contentFit="cover" accessible={false} />
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.multiply]}>
          <Text
            accessible={false}
            maxFontSizeMultiplier={1}
            numberOfLines={1}
            style={[numeralFace, styles.at, { left: 0, right: s(-22), top: s(181.7), paddingRight: s(50), textAlign: 'right', color: '#343434', fontSize: s(228), lineHeight: s(342), letterSpacing: s(-44) }]}
          >
            {numeral}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  at: { position: 'absolute' },
  multiply: { mixBlendMode: 'multiply', opacity: 0.5 },
});
