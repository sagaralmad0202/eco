import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { useAppTheme } from '@/theme';

import { headingFace, SectionTitle, serifItalic, useEditorialLayout } from './primitives';

const OCTOBER = require('@/assets/images/home/collection-october.jpg');
const AUTUMN = require('@/assets/images/home/collection-autumn.jpg');
const MOOD = require('@/assets/images/home/video-still.jpg');

export type CollectionBanner = {
  key: string;
  /** Large serif word ("October", "Autumn"). */
  title: string;
  /** Oversized number behind the title on the wide banner ("10"); optional. */
  numeral?: string;
  onPress: () => void;
};

/**
 * Kit "Collections": a full-width banner (375 × 240) with the oversized numeral, then a
 * centred portrait card (260 × 296). Both keep their frame proportions on any width.
 */
export function CollectionBanners({ wide, portrait }: { wide: CollectionBanner; portrait: CollectionBanner }) {
  const { colors } = useAppTheme();
  const { width, s, fs } = useEditorialLayout();
  const wideHeight = width * (240 / 375);
  const portraitWidth = s(260);
  const portraitHeight = portraitWidth * (296 / 260);
  const titleFont = fs(42);
  const kickerFont = fs(12.5);

  return (
    <View style={{ paddingTop: s(8), paddingBottom: s(32) }}>
      <SectionTitle>Collections</SectionTitle>

      <Touchable
        accessibilityRole="button"
        accessibilityLabel={`${wide.title} collection`}
        activeOpacity={0.9}
        onPress={wide.onPress}
        style={{ width, height: wideHeight, marginTop: s(12), overflow: 'hidden' }}
      >
        <Image source={OCTOBER} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
        {wide.numeral ? (
          <Text
            maxFontSizeMultiplier={1}
            style={[
              serifItalic,
              styles.numeral,
              { color: colors.editorial.body, fontSize: width * 0.43, lineHeight: width * 0.65, left: width * 0.5, top: wideHeight * 0.02 },
            ]}
          >
            {wide.numeral}
          </Text>
        ) : null}
        <View style={[styles.wideLabel, { left: width * 0.56, top: wideHeight * 0.4, right: s(8) }]}>
          <Text
            maxFontSizeMultiplier={1}
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[serifItalic, { color: colors.editorial.onPhoto, fontSize: titleFont, lineHeight: titleFont * 1.2 }]}
          >
            {wide.title}
          </Text>
          <Text maxFontSizeMultiplier={1} style={[styles.kicker, { color: colors.editorial.onPhoto, fontSize: kickerFont, letterSpacing: kickerFont * 0.47 }]}>
            COLLECTION
          </Text>
        </View>
      </Touchable>

      <Touchable
        accessibilityRole="button"
        accessibilityLabel={`${portrait.title} collection`}
        activeOpacity={0.9}
        onPress={portrait.onPress}
        style={{ width: portraitWidth, height: portraitHeight, marginTop: s(40), alignSelf: 'center', overflow: 'hidden' }}
      >
        <Image source={AUTUMN} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="left" accessible={false} />
        <View style={[styles.portraitLabel, { top: portraitHeight * 0.11, right: portraitWidth * 0.05 }]}>
          <Text
            maxFontSizeMultiplier={1}
            style={[serifItalic, styles.portraitTitle, { color: colors.editorial.heroInk, fontSize: titleFont, lineHeight: titleFont * 1.2 }]}
          >
            {portrait.title}
          </Text>
          <Text maxFontSizeMultiplier={1} style={[styles.kicker, { color: colors.editorial.heroInk, fontSize: fs(11.3), letterSpacing: fs(5.3) }]}>
            COLLECTION
          </Text>
        </View>
      </Touchable>
    </View>
  );
}

/**
 * The kit's wide still under Collections (a video placeholder with a play button in the kit).
 * eco has no campaign film, so it's a quiet image band with no play control.
 */
export function MoodBanner() {
  const { width } = useEditorialLayout();
  return (
    <View style={{ width, height: width * (176 / 375) }} accessible={false}>
      <Image source={MOOD} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
    </View>
  );
}

const styles = StyleSheet.create({
  numeral: { position: 'absolute', opacity: 0.5, letterSpacing: -8 },
  wideLabel: { position: 'absolute' },
  portraitLabel: { position: 'absolute', alignItems: 'center' },
  portraitTitle: { opacity: 0.85, letterSpacing: -1 },
  kicker: { ...headingFace, marginTop: -4 },
});
