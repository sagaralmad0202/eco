import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { useAppTheme } from '@/theme';

import { headingFace, serifItalic, useEditorialLayout } from './primitives';

const HERO = require('@/assets/images/home/hero.jpg');

/**
 * Kit hero: full-width photo (375 × 600 on the frame, so 5:8) with the three-line serif
 * headline and a solid "Explore collection" button. The photo's aspect ratio is kept on every
 * width, but the hero never takes more than ~75% of a short screen.
 */
export function HeroBanner({ onExplore, maxHeight }: { onExplore: () => void; maxHeight: number }) {
  const { colors } = useAppTheme();
  const { width, s, fs } = useEditorialLayout();
  const height = Math.min(width * 1.6, maxHeight);
  // Headline positions are fractions of the frame's 600 height so they track the photo.
  const y = (frameY: number) => (frameY / 600) * height;
  const line = fs(38.66);
  const headline = [
    { text: 'LUXURY', left: s(43), top: y(231) },
    { text: 'FASHION', left: s(60), top: y(231) + line * 1.0 },
    { text: '&ACCESSORIES', left: s(37), top: y(231) + line * 2.02 },
  ];

  return (
    <View style={{ width, height }}>
      <Image
        source={HERO}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        contentPosition="top"
        accessibilityIgnoresInvertColors
        accessible={false}
      />
      <View accessible accessibilityRole="header" accessibilityLabel="Luxury fashion and accessories" style={StyleSheet.absoluteFill}>
        {headline.map((item) => (
          <Text
            key={item.text}
            maxFontSizeMultiplier={1}
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[
              styles.headline,
              serifItalic,
              {
                left: item.left,
                right: s(8),
                top: item.top,
                fontSize: line,
                lineHeight: line * 1.12,
                letterSpacing: line * 0.03,
                color: colors.editorial.heroInk,
              },
            ]}
          >
            {item.text}
          </Text>
        ))}
      </View>

      <Touchable
        accessibilityRole="button"
        accessibilityLabel="Explore collection"
        activeOpacity={0.85}
        onPress={onExplore}
        style={[
          styles.button,
          {
            left: s(61),
            right: s(61),
            bottom: Math.max(s(43), 24),
            minHeight: Math.max(44, s(40)),
            backgroundColor: colors.editorial.button,
          },
        ]}
      >
        <Text maxFontSizeMultiplier={1.3} numberOfLines={1} adjustsFontSizeToFit style={[styles.buttonText, { color: colors.editorial.onButton, fontSize: fs(16) }]}>
          EXPLORE COLLECTION
        </Text>
      </Touchable>
    </View>
  );
}

const styles = StyleSheet.create({
  headline: { position: 'absolute', opacity: 0.72 },
  button: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  buttonText: { ...headingFace, letterSpacing: 1, lineHeight: 24 },
});
