import { useMemo } from 'react';
import { PixelRatio, Platform, StyleSheet, useWindowDimensions, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';
import { useAppTheme } from '@/theme';

/**
 * Editorial home page building blocks, from the HiFashion kit (Figma "Home page" frame).
 *
 * The kit sets headlines in Bodoni Moda italic and headings in Tenor Sans; both are bundled
 * (src/theme/fonts.ts, SIL Open Font License). Everything else on the home page (product names,
 * prices, chips, captions, footer) is Tenor Sans too, as in the kit. Neither is a Poppins face, so BrandText leaves them alone.
 */
// includeFontPadding: Android adds padding above and below custom-font text; off, it centres as on iOS.
export const serifItalic: TextStyle = { fontFamily: 'BodoniModa_400Regular_Italic', includeFontPadding: false };

/** The banners' headlines (bold italic) and the oversized month number behind them. */
export const headlineFace: TextStyle = { fontFamily: 'BodoniModa_700Bold_Italic', includeFontPadding: false };
export const numeralFace: TextStyle = { fontFamily: 'BodoniModa_800ExtraBold_Italic', includeFontPadding: false };

/** The kit's sans (Tenor Sans, one weight): headings, tabs, buttons, product names, prices, body copy. */
export const headingFace: TextStyle = { fontFamily: 'TenorSans_400Regular', includeFontPadding: false };

/** Logo text in the kit's sans (the kit's "HiFashion" logotype is artwork; "eco" is set in Tenor Sans). */
const logoFace: TextStyle = { fontFamily: 'TenorSans_400Regular', includeFontPadding: false };

/**
 * The kit's logo, with the text "eco": a 140 × 40 box on the frame, glyphs ~22 tall,
 * "Title-Active" ink at 80% opacity.
 */
export function EcoLogo({ scale = 1, style }: { scale?: number; style?: StyleProp<TextStyle> }) {
  const { colors } = useAppTheme();
  const { fs } = useEditorialLayout();
  const size = fs(34) * scale;
  return (
    <Text
      accessibilityRole="header"
      accessibilityLabel="eco"
      maxFontSizeMultiplier={1}
      style={[logoFace, { color: colors.editorial.logo, fontSize: size, lineHeight: size * 1.18, letterSpacing: size * 0.04, opacity: 0.8 }, style]}
    >
      eco
    </Text>
  );
}

/** Width of the kit's frame: every size in these components is a value on that frame. */
const DESIGN_WIDTH = 375;
/** Wider than this (tablets, landscape) the page stops growing and is centred. */
export const MAX_CONTENT_WIDTH = 720;

export type EditorialLayout = {
  /** Width the page is laid out in: the window, capped at MAX_CONTENT_WIDTH. */
  width: number;
  /** A length from the 375 frame, scaled to this width (320-wide phones get 0.85×). */
  s: (designValue: number) => number;
  /** A font size from the frame; grows more gently than lengths so text stays readable. */
  fs: (designSize: number) => number;
  /** Side margin (the frame's 16). */
  gutter: number;
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * Sizes for the current screen. Uses the window width (not the screen), so split screen,
 * foldables and rotation re-lay the page out.
 */
export function useEditorialLayout(): EditorialLayout {
  const { width: windowWidth } = useWindowDimensions();
  return useMemo(() => {
    const width = Math.min(windowWidth, MAX_CONTENT_WIDTH);
    const ratio = width / DESIGN_WIDTH;
    const lengthScale = clamp(ratio, 0.85, 1.92);
    const fontScale = clamp(ratio, 0.9, 1.3);
    const s = (v: number) => PixelRatio.roundToNearestPixel(v * lengthScale);
    const fs = (v: number) => Math.round(v * fontScale * 2) / 2;
    return { width, s, fs, gutter: s(16) };
  }, [windowWidth]);
}

/** Height of the kit's full-width black bars: 56, a little less on narrow phones, never more. */
export function kitBarHeight(s: EditorialLayout['s']) {
  return Math.min(56, Math.max(48, s(56)));
}

/**
 * The kit header's row, right under the status bar: just tall enough for its 24pt icons and
 * the logo (the frame's 60 left an empty band above them). iPhones with a Dynamic Island
 * reserve about 11 below the island, so the row starts 8 into that.
 */
export function useKitHeaderBar() {
  const { top } = useSafeAreaInsets();
  const { s } = useEditorialLayout();
  return { top: Platform.OS === 'ios' && top >= 59 ? top - 8 : top, height: Math.max(44, s(24) + 20) };
}

/** A 45°-turned square: the kit's bullet, tab marker and carousel dot. */
export function Diamond({
  size = 5.66,
  color,
  filled = true,
  style,
}: {
  size?: number;
  color: string;
  filled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      accessible={false}
      style={[
        {
          width: size,
          height: size,
          transform: [{ rotate: '45deg' }],
          backgroundColor: filled ? color : 'transparent',
          borderColor: color,
          borderWidth: filled ? 0 : Math.max(StyleSheet.hairlineWidth, PixelRatio.roundToNearestPixel(0.5)),
        },
        style,
      ]}
    />
  );
}

/** Thin rule with a diamond in the middle, under section titles. */
export function DiamondRule({ color, style }: { color: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View accessible={false} style={[styles.rule, style]}>
      <View style={[styles.ruleLine, { backgroundColor: color }]} />
      <Diamond size={6.54} color={color} filled={false} style={styles.ruleDiamond} />
      <View style={[styles.ruleLine, { backgroundColor: color }]} />
    </View>
  );
}

/** Page dots for carousels: the current page filled, the rest outlined. */
export function DiamondDots({ count, active, color, gap = 7.44, style, activeColor = color }: { count: number; active: number; color: string; activeColor?: string; gap?: number; style?: StyleProp<ViewStyle> }) {
  if (count < 2) return null;
  return (
    <View
      style={[styles.dots, { gap }, style]}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={`Page ${active + 1} of ${count}`}
    >
      {Array.from({ length: count }, (_, index) => (
        <Diamond key={index} color={color} filled={index === active} />
      ))}
    </View>
  );
}

/**
 * Centred, widely tracked uppercase title ("Title", 18/40, tracking 4) with the diamond rule
 * below. `ruleTop` is the rule's distance from the top of the title; null leaves the rule out.
 */
export function SectionTitle({ children, style, ruleTop = 40.5, ruleColor }: { children: string; style?: StyleProp<ViewStyle>; ruleTop?: number | null; ruleColor?: string }) {
  const { colors } = useAppTheme();
  const { width, s, fs, gutter } = useEditorialLayout();
  // A long title ("Add shipping address") just fits the kit's frame; narrower phones draw it a little smaller.
  const size = Math.max(14, Math.min(fs(18), (width - gutter * 2) / (children.length * 0.95)));
  return (
    <View style={[styles.titleBlock, style]}>
      <Text
        accessibilityRole="header"
        maxFontSizeMultiplier={1.3}
        style={[styles.title, { color: colors.editorial.ink, fontSize: size, lineHeight: size * (40 / 18), letterSpacing: size * (4 / 18) }]}
      >
        {children.toUpperCase()}
      </Text>
      {ruleTop === null ? null : <DiamondRule color={ruleColor ?? colors.editorial.label} style={{ marginTop: s(ruleTop) - size * (40 / 18) }} />}
    </View>
  );
}

const styles = StyleSheet.create({
  rule: { width: 125, height: 9.25, flexDirection: 'row', alignItems: 'center', alignSelf: 'center' },
  ruleLine: { flex: 1, height: StyleSheet.hairlineWidth },
  // The turned square is 9.25 across its corners, which meet the lines.
  ruleDiamond: { marginHorizontal: 1.35 },
  dots: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  titleBlock: { alignItems: 'center' },
  // Kit "Title": 18/40, tracking 4.
  title: { ...headingFace, textAlign: 'center' },
});
