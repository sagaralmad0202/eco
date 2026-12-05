import { palette as p } from './palette';

/**
 * Semantic colour tokens. Components ask for a *role* ("secondary text", "pressed
 * surface"), never a hex value, so light/dark and future rebrands stay a one-file change.
 *
 * Contrast (WCAG 2.2, verified against every background each role is used on):
 * - text.primary / secondary / tertiary: ≥ 4.5:1 on background, canvas, surface and muted.
 * - status.*.text, accent.default, commerce.salePrice: ≥ 4.5:1 on surface and their own tint.
 * - icon.tertiary, commerce.rating, commerce.wishlist: ≥ 3:1 (non-text graphics).
 * - border.control: ≥ 3:1 on background, canvas, surface and raised (form field outlines).
 *
 * Tokens consumed by Ant Design with alpha suffixes (see `antd.ts`) must stay 6-digit hex.
 */
export type ColorScheme = 'light' | 'dark';

export type StatusColors = {
  /** Text and icons on surface/background (AA). */
  text: string;
  /** Tinted fill for banners, inline alerts and soft badges. */
  surface: string;
  border: string;
  /** Filled backgrounds: solid badges, destructive buttons. */
  solid: string;
  /** Text and icons on `solid`. */
  onSolid: string;
};

export type ColorTokens = {
  background: {
    /** Primary pages: home, shop, product. */
    default: string;
    /** Grouped pages behind cards: account, bag, checkout, orders. */
    canvas: string;
    inverse: string;
  };
  surface: {
    /** Cards and list groups. */
    default: string;
    /** Sheets, menus and modals (paired with elevation). */
    raised: string;
    /** Inputs, chips, image placeholders. */
    muted: string;
    pressed: string;
    selected: string;
    disabled: string;
    inverse: string;
    /** Editorial / campaign beige. */
    sand: string;
    /** Eco accent tint. */
    sage: string;
  };
  text: {
    primary: string;
    secondary: string;
    /** Captions, meta and placeholders — still AA. */
    tertiary: string;
    disabled: string;
    inverse: string;
    accent: string;
    link: string;
  };
  icon: {
    primary: string;
    secondary: string;
    tertiary: string;
    inverse: string;
    accent: string;
  };
  border: {
    /** Hairline dividers. */
    subtle: string;
    /** Card outlines at rest. Decorative: never the only visible edge of a control. */
    default: string;
    strong: string;
    /** Form field outlines, checkbox and radio boxes (WCAG 1.4.11: 3:1 or more). */
    control: string;
    /** Focused inputs and keyboard focus rings. */
    focus: string;
    inverse: string;
  };
  action: {
    primary: string;
    primaryPressed: string;
    primaryDisabled: string;
    onPrimary: string;
    onPrimaryDisabled: string;
    /** Tonal / secondary buttons. */
    secondary: string;
    secondaryPressed: string;
    onSecondary: string;
  };
  accent: {
    default: string;
    strong: string;
    subtle: string;
    border: string;
    solid: string;
    onSolid: string;
  };
  status: {
    success: StatusColors;
    warning: StatusColors;
    danger: StatusColors;
    info: StatusColors;
  };
  commerce: {
    salePrice: string;
    rating: string;
    ratingEmpty: string;
    wishlist: string;
    badgeNew: string;
    onBadgeNew: string;
    badgeSale: string;
    onBadgeSale: string;
    inStock: string;
    lowStock: string;
  };
  overlay: {
    /** Behind modals and sheets. */
    scrim: string;
    /** Pressed tint layered over images and cards. */
    pressed: string;
    /** Floating controls on top of imagery (wishlist heart, gallery arrows). */
    glass: string;
    /** Legibility veil for text placed on photos. */
    onImage: string;
  };
  skeleton: {
    base: string;
    highlight: string;
  };
  /** Text-selection highlight (translucent; Android draws it as-is). */
  selection: string;
  /** Base colour for legacy `shadowColor` props. */
  shadow: string;
};

export const lightColors: ColorTokens = {
  background: {
    default: p.white,
    canvas: p.stone[50],
    inverse: p.stone[950],
  },
  surface: {
    default: p.white,
    raised: p.white,
    muted: p.stone[100],
    pressed: p.stone[200],
    selected: '#EAE8E3',
    disabled: p.stone[100],
    inverse: p.stone[950],
    sand: p.sand[100],
    sage: p.sage[100],
  },
  text: {
    primary: p.stone[950],
    secondary: p.stone[700],
    tertiary: p.stone[600],
    disabled: p.stone[400],
    inverse: p.white,
    accent: p.sage[600],
    link: p.stone[950],
  },
  icon: {
    primary: p.stone[950],
    secondary: p.stone[700],
    tertiary: p.stone[500],
    inverse: p.white,
    accent: p.sage[600],
  },
  border: {
    subtle: '#EFEDE8',
    default: p.stone[200],
    strong: p.stone[300],
    control: p.stone[500], // 3.6:1 on white, 3.4:1 on canvas
    focus: p.stone[950],
    inverse: p.stone[800],
  },
  action: {
    primary: p.stone[950],
    primaryPressed: '#2C2B29',
    primaryDisabled: p.stone[200],
    onPrimary: p.white,
    onPrimaryDisabled: p.stone[500],
    secondary: p.stone[100],
    secondaryPressed: p.stone[200],
    onSecondary: p.stone[950],
  },
  accent: {
    default: p.sage[600],
    strong: p.sage[700],
    subtle: p.sage[100],
    border: p.sage[200],
    solid: p.sage[600],
    onSolid: p.white,
  },
  status: {
    success: { text: p.green[600], surface: p.green[50], border: p.green[200], solid: p.green[600], onSolid: p.white },
    warning: { text: p.amber[600], surface: p.amber[50], border: p.amber[200], solid: p.amber[400], onSolid: p.stone[950] },
    danger: { text: p.red[600], surface: p.red[50], border: p.red[200], solid: p.red[600], onSolid: p.white },
    info: { text: p.blue[600], surface: p.blue[50], border: p.blue[200], solid: p.blue[600], onSolid: p.white },
  },
  commerce: {
    salePrice: p.red[600],
    rating: '#C68207',
    ratingEmpty: p.stone[300],
    wishlist: p.red[500],
    badgeNew: p.stone[950],
    onBadgeNew: p.white,
    badgeSale: p.red[600],
    onBadgeSale: p.white,
    inStock: p.green[600],
    lowStock: p.amber[600],
  },
  overlay: {
    scrim: 'rgba(17, 17, 17, 0.48)',
    pressed: 'rgba(17, 17, 17, 0.06)',
    glass: 'rgba(255, 255, 255, 0.9)',
    onImage: 'rgba(17, 17, 17, 0.45)',
  },
  skeleton: {
    base: '#EEEDE9',
    highlight: p.stone[50],
  },
  selection: 'rgba(92, 111, 72, 0.24)',
  shadow: p.stone[950],
};

export const darkColors: ColorTokens = {
  background: {
    default: '#110F0D',
    canvas: '#0D0C0A',
    inverse: '#F5F2EE',
  },
  surface: {
    default: '#1B1917',
    raised: '#23211F',
    muted: '#22201E',
    pressed: '#2B2A28',
    selected: '#32302E',
    disabled: '#22201E',
    inverse: '#F5F2EE',
    sand: '#2C2520',
    sage: '#21261C',
  },
  text: {
    primary: '#F5F2EE',
    secondary: '#C1BDB8',
    tertiary: '#9B9893',
    disabled: '#5A5854',
    inverse: p.stone[950],
    accent: p.sage[400],
    link: '#F5F2EE',
  },
  icon: {
    primary: '#F5F2EE',
    secondary: '#C1BDB8',
    tertiary: '#9B9893',
    inverse: p.stone[950],
    accent: p.sage[400],
  },
  border: {
    subtle: '#242320',
    default: '#2F2D2B',
    strong: '#464542',
    control: '#85827D', // 4.6:1 on surface, 4.2:1 on raised
    focus: '#F5F2EE',
    inverse: p.stone[200],
  },
  action: {
    primary: '#F5F2EE',
    primaryPressed: '#D6D4D0',
    primaryDisabled: '#2B2A28',
    onPrimary: p.stone[950],
    onPrimaryDisabled: '#5A5854',
    secondary: '#272523',
    secondaryPressed: '#32302E',
    onSecondary: '#F5F2EE',
  },
  accent: {
    default: p.sage[400],
    strong: p.sage[300],
    subtle: '#21261C',
    border: p.sage[800],
    solid: p.sage[400],
    onSolid: p.stone[950],
  },
  status: {
    success: { text: p.green[400], surface: '#0F271A', border: p.green[800], solid: p.green[600], onSolid: p.white },
    warning: { text: p.amber[300], surface: '#2C1F0E', border: p.amber[800], solid: p.amber[400], onSolid: p.stone[950] },
    danger: { text: p.red[400], surface: '#361715', border: p.red[800], solid: p.red[600], onSolid: p.white },
    info: { text: p.blue[400], surface: '#122237', border: p.blue[800], solid: p.blue[600], onSolid: p.white },
  },
  commerce: {
    salePrice: p.red[400],
    rating: p.amber[300],
    ratingEmpty: '#464542',
    wishlist: p.red[400],
    badgeNew: '#F5F2EE',
    onBadgeNew: p.stone[950],
    badgeSale: p.red[600],
    onBadgeSale: p.white,
    inStock: p.green[400],
    lowStock: p.amber[300],
  },
  overlay: {
    scrim: 'rgba(0, 0, 0, 0.6)',
    pressed: 'rgba(255, 255, 255, 0.08)',
    glass: 'rgba(27, 25, 23, 0.88)',
    onImage: 'rgba(0, 0, 0, 0.5)',
  },
  skeleton: {
    base: '#211F1D',
    highlight: '#2A2926',
  },
  selection: 'rgba(161, 178, 143, 0.32)',
  shadow: p.black,
};

export const colorSchemes: Record<ColorScheme, ColorTokens> = {
  light: lightColors,
  dark: darkColors,
};
