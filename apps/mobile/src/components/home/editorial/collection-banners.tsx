import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Linking, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { useAppTheme } from '@/theme';

import { KitIcon } from './kit-icon';
import { headingFace, headlineFace, numeralFace, SectionTitle, useEditorialLayout } from './primitives';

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
 * Kit "Collections" (375 × 640): a full-width banner (375 × 240) with the month over its oversized
 * number, then a centred portrait card (260 × 296). The words are part of the artwork, so they
 * scale with the photo rather than with the phone's text size.
 */
export function CollectionBanners({ wide, portrait }: { wide: CollectionBanner; portrait: CollectionBanner }) {
  const { colors } = useAppTheme();
  const { width, s } = useEditorialLayout();
  const { body, onPhoto } = colors.editorial;
  const multiplied = { color: '#333333' };

  return (
    <View style={{ paddingBottom: s(8) }}>
      <SectionTitle ruleTop={null}>Collections</SectionTitle>

      <Touchable
        accessibilityRole="button"
        accessibilityLabel={`${wide.title} collection`}
        activeOpacity={0.9}
        onPress={wide.onPress}
        style={{ width, height: width * (240 / 375), marginTop: s(16), overflow: 'hidden', backgroundColor: body }}
      >
        <Image source={OCTOBER} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
        {wide.numeral ? (
          <View style={[StyleSheet.absoluteFill, styles.multiply]}>
            <Text maxFontSizeMultiplier={1} numberOfLines={1} style={[numeralFace, styles.at, multiplied, { left: s(187.93), top: s(22.49), fontSize: s(162.7), lineHeight: s(244), letterSpacing: s(-31.5), paddingRight: s(40) }]}>
              {wide.numeral}
            </Text>
          </View>
        ) : null}
        <Text maxFontSizeMultiplier={1} numberOfLines={1} adjustsFontSizeToFit style={[headlineFace, styles.at, { left: s(212.21), right: s(6), top: s(99.28), color: onPhoto, fontSize: s(wide.title.length > 7 ? 34 : 41.86), lineHeight: s(63) }]}>
          {wide.title}
        </Text>
        <Text maxFontSizeMultiplier={1} style={[headingFace, styles.at, { left: s(210.53), top: s(143.12), color: onPhoto, fontSize: s(12.93), lineHeight: s(29), letterSpacing: s(6.06) }]}>COLLECTION</Text>
      </Touchable>

      <Touchable
        accessibilityRole="button"
        accessibilityLabel={`${portrait.title} collection`}
        activeOpacity={0.9}
        onPress={portrait.onPress}
        style={{ width: s(260), height: s(296), marginTop: s(40), alignSelf: 'center', overflow: 'hidden' }}
      >
        <Image source={AUTUMN} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="left" accessible={false} />
        <View style={[styles.at, { left: s(66), right: 0, top: s(32.67), alignItems: 'center' }]}>
          <Text maxFontSizeMultiplier={1} style={[headlineFace, multiplied, { opacity: 0.8, fontSize: s(41.86), lineHeight: s(63), letterSpacing: s(-1) }]}>{portrait.title}</Text>
          <Text maxFontSizeMultiplier={1} style={[headingFace, multiplied, { marginTop: s(-17.85), fontSize: s(11.32), lineHeight: s(25), letterSpacing: s(5.307) }]}>COLLECTION</Text>
        </View>
      </Touchable>
    </View>
  );
}

/** eco's campaign film, once there is one: a link to it (YouTube, Vimeo or a video file). */
const FILM_URL = process.env.EXPO_PUBLIC_CAMPAIGN_VIDEO_URL ?? '';

/** The kit's video band (375 × 176) with its play button. Until eco has a film, it opens the lookbook. */
export function MoodBanner() {
  const router = useRouter();
  const { width, s } = useEditorialLayout();
  return (
    <Touchable
      accessibilityRole="button"
      accessibilityLabel={FILM_URL ? 'Play eco’s film' : 'Open the lookbook'}
      activeOpacity={0.9}
      onPress={() => (FILM_URL ? void Linking.openURL(FILM_URL) : router.push('/lookbook'))}
      style={{ width, height: width * (176 / 375) }}
    >
      <Image source={MOOD} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
      <View style={[StyleSheet.absoluteFill, styles.shade]} />
      <View style={[styles.at, styles.play, { left: s(178.36), top: s(75.84), width: s(33.27), height: s(33.27), borderRadius: s(17) }]}>
        <KitIcon name="play" size={s(24)} color="#FFFFFF" />
      </View>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  at: { position: 'absolute' },
  multiply: { mixBlendMode: 'multiply', opacity: 0.5 },
  shade: { backgroundColor: 'rgba(0,0,0,0.1)' },
  play: { backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' },
});
