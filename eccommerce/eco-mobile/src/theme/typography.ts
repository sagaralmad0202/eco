import { Platform, type TextStyle } from 'react-native';

/**
 * eco typography — Poppins, the brand typeface shared with the web storefront
 * (see figma-mobile-screens/design-system.css: "Poppins everywhere").
 *
 * Why these numbers:
 * - Poppins' glyph box is 1.4em (hhea 1050/-350), so text styles keep line-height
 *   ≥ 1.4× size; diacritics and descenders never clip. Display sizes go tighter.
 * - Poppins has a large x-height (0.548em) and wide geometric forms, so the scale sits
 *   ~1pt below a SF/Roboto scale while reading the same size.
 * - Three working weights: Regular (reading), Medium (labels), SemiBold (titles, CTAs,
 *   prices). Bold is reserved for the wordmark and rare emphasis.
 * - Poppins figures are proportional and the font has no `tnum` feature, so numeric
 *   columns (prices, totals) should be right-aligned rather than relying on tabular-nums.
 *
 * Each weight is its own font face. Never pair a Poppins family with `fontWeight`
 * yourself — Android would fall back to Roboto and web would synthesise faux bold.
 * The `Text` components in `@/components/ui/text` translate `fontWeight` for you.
 */
export const fontFamily = {
  regular: 'Poppins_400Regular',
  medium: 'Poppins_500Medium',
  semibold: 'Poppins_600SemiBold',
  bold: 'Poppins_700Bold',
} as const;

export type FontWeightName = keyof typeof fontFamily;
export type BrandFontFamily = (typeof fontFamily)[FontWeightName];

/** System monospace for order numbers and codes. */
export const monoFontFamily =
  Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, Menlo, monospace' }) ??
  'monospace';

const FAMILY_BY_WEIGHT: Record<string, BrandFontFamily> = {
  '100': fontFamily.regular,
  '200': fontFamily.regular,
  '300': fontFamily.regular,
  '400': fontFamily.regular,
  ultralight: fontFamily.regular,
  thin: fontFamily.regular,
  light: fontFamily.regular,
  normal: fontFamily.regular,
  regular: fontFamily.regular,
  condensed: fontFamily.regular,
  '500': fontFamily.medium,
  medium: fontFamily.medium,
  '600': fontFamily.semibold,
  semibold: fontFamily.semibold,
  '700': fontFamily.bold,
  '800': fontFamily.bold,
  '900': fontFamily.bold,
  bold: fontFamily.bold,
  condensedBold: fontFamily.bold,
  heavy: fontFamily.bold,
  black: fontFamily.bold,
};

const BRAND_FAMILIES = new Set<string>(Object.values(fontFamily));

/** The Poppins face for a React Native `fontWeight` value. */
export function familyForWeight(weight: TextStyle['fontWeight']): BrandFontFamily {
  return weight == null ? fontFamily.regular : FAMILY_BY_WEIGHT[String(weight)] ?? fontFamily.regular;
}

export function isBrandFamily(family: string | undefined): boolean {
  return family != null && BRAND_FAMILIES.has(family);
}

/** Style fragment for a weight — use inside StyleSheet.create. */
export function font(weight: FontWeightName): { fontFamily: BrandFontFamily } {
  return { fontFamily: fontFamily[weight] };
}

/**
 * The type scale. Names follow Material 3 roles, plus commerce-specific price styles.
 * Spread into styles (`...typography.body`) or use `<Text variant="body">`.
 */
export const typography = {
  /** Campaign heroes, splash moments. */
  displayLarge: { fontFamily: fontFamily.semibold, fontSize: 34, lineHeight: 42, letterSpacing: -0.8 },
  /** Large screen titles ("Shop"), product name on PDP. */
  display: { fontFamily: fontFamily.semibold, fontSize: 28, lineHeight: 36, letterSpacing: -0.5 },
  /** Hero and promo headlines, empty-state headlines. */
  headline: { fontFamily: fontFamily.semibold, fontSize: 24, lineHeight: 32, letterSpacing: -0.35 },
  /** Navigation titles, section titles, sheet titles. */
  titleLarge: { fontFamily: fontFamily.semibold, fontSize: 20, lineHeight: 28, letterSpacing: -0.25 },
  /** Card titles, account names. */
  title: { fontFamily: fontFamily.semibold, fontSize: 18, lineHeight: 25, letterSpacing: -0.2 },
  /** Group headers, dialog titles. */
  titleSmall: { fontFamily: fontFamily.semibold, fontSize: 16, lineHeight: 22, letterSpacing: -0.1 },
  /** Long-form reading, input values. */
  bodyLarge: { fontFamily: fontFamily.regular, fontSize: 16, lineHeight: 24, letterSpacing: 0 },
  /** Default UI text. */
  body: { fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, letterSpacing: 0 },
  /** Supporting copy, descriptions. */
  bodySmall: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 19, letterSpacing: 0 },
  /** Primary buttons and prominent actions. */
  labelLarge: { fontFamily: fontFamily.semibold, fontSize: 16, lineHeight: 22, letterSpacing: 0 },
  /** List labels, secondary buttons, chips, form labels. */
  label: { fontFamily: fontFamily.medium, fontSize: 14, lineHeight: 20, letterSpacing: 0 },
  /** Small buttons, tags, badges. */
  labelSmall: { fontFamily: fontFamily.medium, fontSize: 12, lineHeight: 16, letterSpacing: 0.1 },
  /** Meta, helper text, timestamps. */
  caption: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 17, letterSpacing: 0.1 },
  /** Tab-bar labels and the tiniest meta. Never smaller. */
  micro: { fontFamily: fontFamily.medium, fontSize: 11, lineHeight: 15, letterSpacing: 0.2 },
  /** Eyebrows above titles ("SS26 · DROP 01"). */
  overline: { fontFamily: fontFamily.semibold, fontSize: 11, lineHeight: 16, letterSpacing: 1.1, textTransform: 'uppercase' },
  /** Uppercase tags on imagery ("NEW", "SALE"). 11pt is the HIG / Material floor — nothing goes smaller. */
  badge: { fontFamily: fontFamily.semibold, fontSize: 11, lineHeight: 14, letterSpacing: 0.5, textTransform: 'uppercase' },
  /** Numeric count bubbles on icons and tabs (bag count, notifications). */
  count: { fontFamily: fontFamily.semibold, fontSize: 11, lineHeight: 14, letterSpacing: 0 },
  /** Product detail price. */
  priceLarge: { fontFamily: fontFamily.semibold, fontSize: 24, lineHeight: 30, letterSpacing: -0.3 },
  /** Prices in cards, bag lines and totals. */
  price: { fontFamily: fontFamily.semibold, fontSize: 16, lineHeight: 22, letterSpacing: -0.1 },
  /** Compact grids and secondary totals. */
  priceSmall: { fontFamily: fontFamily.semibold, fontSize: 14, lineHeight: 20, letterSpacing: 0 },
} as const satisfies Record<string, TextStyle>;

export type TypographyVariant = keyof typeof typography;

/**
 * Upper bound for Dynamic Type / Android font scaling per role. Reading text may reach
 * 200% (WCAG 1.4.4); large titles and single-line chrome scale less, so layouts hold.
 */
export const maxFontScale: Record<TypographyVariant, number> = {
  displayLarge: 1.15,
  display: 1.2,
  headline: 1.2,
  titleLarge: 1.3,
  title: 1.4,
  titleSmall: 1.5,
  bodyLarge: 2,
  body: 2,
  bodySmall: 2,
  labelLarge: 1.5,
  label: 1.5,
  labelSmall: 1.5,
  caption: 2,
  micro: 1.3,
  overline: 1.3,
  badge: 1.2,
  count: 1.2,
  priceLarge: 1.3,
  price: 1.5,
  priceSmall: 1.5,
};

/**
 * Scaling cap for text that doesn't name a role (legacy styles, antd internals): the
 * same curve as `maxFontScale`, keyed by size — big type scales least, reading text 200%.
 */
export function maxFontScaleForSize(fontSize: number | undefined): number {
  if (fontSize == null) return 2;
  if (fontSize >= 24) return 1.2;
  if (fontSize >= 18) return 1.4;
  return 2;
}
