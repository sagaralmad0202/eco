import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { useAppTheme } from '@/theme';

import { DiamondRule, EcoLogo, headingFace, useEditorialLayout } from './primitives';

/** The kit's stickers with their size on the frame. */
const POINTS = [
  // Never a fixed fee or free-shipping amount here: the server decides it (src/constants/store-policy.ts).
  { icon: require('@/assets/images/kit/sticker-shapes.png'), size: [33, 37], text: 'Fast shipping. Charges are shown at checkout.' },
  { icon: require('@/assets/images/kit/sticker-plant.png'), size: [35, 40], text: 'Sustainable process from start to finish.' },
  { icon: require('@/assets/images/kit/sticker-confetti.png'), size: [41, 40], text: 'Unique designs and high-quality materials.' },
  { icon: require('@/assets/images/kit/sticker-heart.png'), size: [32, 40], text: 'Fast shipping. Charges are shown at checkout.' },
] as const;

/** Kit brand story (375 × 465): the logo, a line about eco, four hand-drawn points and a flourish. */
export function BrandStory() {
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const { label, body, ink, storyBand } = colors.editorial;
  return (
    <View style={{ backgroundColor: storyBand, alignItems: 'center', paddingTop: s(28), paddingBottom: s(28) }}>
      <View style={{ height: s(40), justifyContent: 'center' }}>
        <EcoLogo />
      </View>
      <Text maxFontSizeMultiplier={1.5} style={[headingFace, styles.center, { width: s(285), marginTop: s(16), color: label, fontSize: fs(14), lineHeight: fs(14) * (20 / 14), letterSpacing: 0.14 }]}>
        Making a luxurious lifestyle accessible for a generous group of women is our daily drive.
      </Text>
      <DiamondRule color={label} style={{ marginTop: s(10.75) }} />
      <View style={[styles.grid, { paddingHorizontal: s(16), marginTop: s(13.6), rowGap: s(16) }]}>
        {POINTS.map((point, index) => (
          <View key={index} style={[styles.cell, { paddingHorizontal: s(6) }]}>
            <View style={{ height: s(46), justifyContent: 'center' }}>
              <Image source={point.icon} tintColor={ink} contentFit="contain" accessible={false} style={{ width: s(point.size[0]), height: s(point.size[1]) }} />
            </View>
            <Text maxFontSizeMultiplier={1.5} style={[headingFace, styles.center, { color: label, fontSize: fs(13), lineHeight: fs(13) * (20 / 13) }]}>{point.text}</Text>
          </View>
        ))}
      </View>
      <Image source={require('@/assets/images/kit/flourish.png')} tintColor={body} contentFit="contain" accessible={false} style={{ width: s(66.5), height: s(39.6), marginTop: s(29) }} />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', alignSelf: 'stretch' },
  cell: { width: '50%', alignItems: 'center' },
});
