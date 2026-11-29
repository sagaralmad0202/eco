/**
 * Primitive colour ramps — the raw material of the eco palette.
 *
 * Generated in OKLCH so every step has the same perceived lightness across hues:
 * step 600 is ≈5.5:1 on white (AA body text) and step 700 is ≈7.3:1, whatever the hue.
 * Anchors are pinned to the existing brand: stone-50 is the eco canvas, stone-950 is
 * the eco ink, sand-100 is the editorial hero beige.
 *
 * Components never read these directly — use the semantic tokens in `colors.ts`.
 */
export const palette = {
  white: '#FFFFFF',
  black: '#000000',

  /** Warm neutral (hue ≈ 88°). Text, borders, fills. */
  stone: {
    50: '#F8F7F4',
    100: '#F1EFEA',
    200: '#E6E4DF',
    300: '#D3D1CD',
    400: '#ACABA6',
    500: '#878682',
    600: '#696764',
    700: '#585653',
    800: '#3C3A38',
    900: '#262522',
    950: '#111111',
  },

  /** Editorial warm beige (hue ≈ 63°). Hero and campaign surfaces. */
  sand: {
    50: '#F9F7F5',
    100: '#F7F0EA',
    200: '#EAE2DC',
    300: '#DACFC6',
    400: '#B7A89B',
    500: '#948374',
    600: '#746456',
    700: '#625447',
    800: '#44382E',
    900: '#2C231C',
    950: '#1B1510',
  },

  /** The "eco" accent (hue ≈ 129°). Used sparingly: eyebrows, eco badges, highlights. */
  sage: {
    50: '#F5F8F3',
    100: '#ECF1E8',
    200: '#DFE7D7',
    300: '#CAD7BE',
    400: '#A1B28F',
    500: '#7B8E66',
    600: '#5C6F48',
    700: '#4D5D3A',
    800: '#334024',
    900: '#202915',
    950: '#12190B',
  },

  red: {
    50: '#FFF4F3',
    100: '#FFE9E7',
    200: '#FEDAD6',
    300: '#FEC0BA',
    400: '#FD8079',
    500: '#E64343',
    600: '#C01323',
    700: '#A50118',
    800: '#73010E',
    900: '#4C0308',
    950: '#320003',
  },

  amber: {
    50: '#FFF6EB',
    100: '#FFECD6',
    200: '#FEDEB8',
    300: '#FAC788',
    400: '#E29A2D',
    500: '#B67705',
    600: '#8D5C09',
    700: '#764D09',
    800: '#513304',
    900: '#352001',
    950: '#221200',
  },

  green: {
    50: '#EEFBF3',
    100: '#DFF6E7',
    200: '#C7EFD7',
    300: '#A5E2BE',
    400: '#62C18E',
    500: '#169F65',
    600: '#027B4C',
    700: '#04683F',
    800: '#03472A',
    900: '#002E19',
    950: '#001C0E',
  },

  blue: {
    50: '#F2F8FF',
    100: '#E5F0FE',
    200: '#D3E6FE',
    300: '#B4D4FE',
    400: '#6DADFF',
    500: '#3986E4',
    600: '#1166C0',
    700: '#0455A6',
    800: '#023973',
    900: '#00244E',
    950: '#001532',
  },
} as const;

export type Palette = typeof palette;
