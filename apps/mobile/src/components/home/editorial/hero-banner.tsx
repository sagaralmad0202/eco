import { Image } from 'expo-image';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { useAppTheme } from '@/theme';

import { DiamondDots, headingFace, headlineFace, useEditorialLayout } from './primitives';

/** Three photos, one per dot. The first is the kit's own; the others are from its blog and collections. */
const SLIDES = [
  { source: require('@/assets/images/home/hero.jpg'), position: 'top' },
  { source: require('@/assets/images/editorial/post-handbag.jpg'), position: 'top' },
  { source: require('@/assets/images/home/collection-autumn.jpg'), position: 'left' },
] as const;

/**
 * Kit banner (375 × 600): the photo with the three-line bold italic headline multiplied into it,
 * a black "Explore collection" button (253 × 40) and three diamonds. Swipe to change the photo.
 */
export function HeroBanner({ onExplore, maxHeight }: { onExplore: () => void; maxHeight: number }) {
  const { colors } = useAppTheme();
  const { width, s, fs } = useEditorialLayout();
  const [slide, setSlide] = useState(0);
  const height = Math.min(width * 1.6, maxHeight);
  const top = (frameY: number) => (frameY / 600) * height;
  const line = { color: colors.editorial.heroInk, fontSize: s(38.66), lineHeight: s(43), letterSpacing: s(1.208) };

  return (
    <View style={{ width, height }}>
      <ScrollView
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={(event) => setSlide(Math.min(SLIDES.length - 1, Math.max(0, Math.round(event.nativeEvent.contentOffset.x / width))))}
        style={StyleSheet.absoluteFill}
      >
        {SLIDES.map((item, index) => (
          <Image key={index} source={item.source} style={{ width, height }} contentFit="cover" contentPosition={item.position} accessibilityIgnoresInvertColors accessible={false} />
        ))}
      </ScrollView>

      <View pointerEvents="none" accessible accessibilityRole="header" accessibilityLabel="Luxury fashion and accessories" style={[StyleSheet.absoluteFill, styles.multiply]}>
        <Text maxFontSizeMultiplier={1} style={[headlineFace, styles.line, line, { left: s(42.84), top: top(231.44) }]}>LUXURY</Text>
        <Text maxFontSizeMultiplier={1} style={[headlineFace, styles.line, line, { left: s(60.37), top: top(231.44) + s(38.2) }]}>FASHION</Text>
        <Text maxFontSizeMultiplier={1} style={[headlineFace, styles.line, line, { left: s(36.71), top: top(231.44) + s(85.8), fontSize: s(30.59), lineHeight: s(34) }]}>&</Text>
        <Text maxFontSizeMultiplier={1} style={[headlineFace, styles.line, line, { left: s(65.24), top: top(231.44) + s(77.58) }]}>ACCESSORIES</Text>
      </View>

      <Touchable
        accessibilityRole="button"
        accessibilityLabel="Explore collection"
        activeOpacity={0.85}
        hitSlop={4}
        onPress={onExplore}
        style={[styles.button, { width: s(253), bottom: s(43), minHeight: s(40), backgroundColor: colors.editorial.button }]}
      >
        <Text maxFontSizeMultiplier={1.3} numberOfLines={1} adjustsFontSizeToFit style={[headingFace, { color: colors.editorial.onButton, fontSize: fs(16), lineHeight: fs(16) * 1.5 }]}>
          EXPLORE COLLECTION
        </Text>
      </Touchable>
      <DiamondDots count={SLIDES.length} active={slide} color="#FCFCFC" gap={s(16) - 5.66} style={[styles.dots, { bottom: s(20.5) }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  multiply: { mixBlendMode: 'multiply', opacity: 0.7 },
  line: { position: 'absolute' },
  button: { position: 'absolute', alignSelf: 'center', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  dots: { position: 'absolute', left: 0, right: 0 },
});
