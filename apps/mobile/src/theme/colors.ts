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
  /**
   * Home campaign surfaces (promo carousel, floating search). Gradients run start → end.
   * `on*` text keeps ≥ 4.5:1 on both stops.
   */
  promo: {
    /** Lead campaign card and floating search: eco green. */
    start: string;
    end: string;
    onPromo: string;
    onPromoMuted: string;
    /** Secondary campaign cards (departments): soft green. */
    softStart: string;
    softEnd: string;
    onSoft: string;
    onSoftMuted: string;
    /** Saving tag on product tiles. */
    saleStart: string;
    saleEnd: string;
    onSale: string;
    /** Count bubble on the bag button. */
    count: string;
    onCount: string;
  };
  /** The store-front Products screen (UIPro "26 Products"). Light values are the spec's. */
  store: {
    bannerStart: string;
    bannerEnd: string;
    onBanner: string;
    logo: string;
    onLogo: string;
    /** Names, titles, the back arrow. */
    ink: string;
    /** Brand green text: Verified, active tab, Popularity, prices. */
    accent: string;
    body: string;
    meta: string;
    divider: string;
    underlineStart: string;
    underlineEnd: string;
    star: string;
    starEmpty: string;
    card: string;
    warmBandStart: string;
    warmBandEnd: string;
    warmTag: string;
    coolBandStart: string;
    coolBandEnd: string;
    coolTag: string;
    onTag: string;
  };
  /**
   * Editorial home page (HiFashion kit design). Light values are the kit's, except where text
   * needed darker shades to reach 4.5:1: `price` and `muted` (the kit's #DD8560 and #888888
   * are 2.7:1 and 3.5:1 on its off-white).
   */
  editorial: {
    /** Page and section background (the kit's "Off white"). */
    page: string;
    /** Header bar. */
    header: string;
    /** Brand story band and hashtag chips. */
    band: string;
    chip: string;
    /** Titles: "NEW ARRIVAL", product names in the carousel. */
    ink: string;
    /** Logo text in the header and brand story (kit "Title-Active"). */
    logo: string;
    /** Body copy and product names. */
    body: string;
    /** Secondary copy: chips, the brand story, the copyright line (kit "Label" #555). */
    label: string;
    /** Footer background (white in the kit) and its copyright strip. */
    footer: string;
    footerStrip: string;
    /** Inactive tabs, notes, placeholders on dark rows (kit "Placeholder" #888). */
    muted: string;
    /** The kit's plain white pages: product, cart, checkout. */
    sheet: string;
    /** The kit's always-dark collection pages. */
    night: string;
    /** Behind the brand story on Home. */
    storyBand: string;
    /** The chosen department tab. */
    tabActive: string;
    /** Form fields: the placeholder and the line under it. */
    placeholder: string;
    fieldLine: string;
    /** Price text. */
    price: string;
    /** Decorative accent: the active-tab diamond. Not for text. */
    accent: string;
    /** Divider rules and outline button borders. */
    rule: string;
    /** Solid "Explore collection" button. */
    button: string;
    onButton: string;
    /** Serif headline over the hero photo (stays dark on the light photo in both schemes). */
    heroInk: string;
    /** Light text and indicators over photos. */
    onPhoto: string;
    /** Caption strip over photos. */
    photoScrim: string;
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
  promo: {
    start: p.green[700],
    end: p.green[600],
    onPromo: p.white,
    onPromoMuted: p.green[100],
    softStart: p.green[100],
    softEnd: p.green[200],
    onSoft: p.green[800],
    onSoftMuted: p.green[700],
    saleStart: p.red[600],
    saleEnd: p.red[500],
    onSale: p.white,
    count: p.green[600],
    onCount: p.white,
  },
  store: {
    bannerStart: '#0A5C3A',
    bannerEnd: '#22C17A',
    onBanner: p.white,
    logo: '#0E8A55',
    onLogo: p.white,
    ink: '#020202',
    accent: '#0B7A4B',
    body: '#3F424D',
    meta: '#6B7280',
    divider: '#E5E7EB',
    underlineStart: '#0E8A55',
    underlineEnd: '#22C17A',
    star: '#F5A524',
    starEmpty: '#E5E7EB',
    card: p.white,
    warmBandStart: '#FF6B4A',
    warmBandEnd: '#FF9A62',
    warmTag: '#EA580C',
    coolBandStart: '#7C3AED',
    coolBandEnd: '#A78BFA',
    coolTag: '#DB2777',
    onTag: p.white,
  },
  editorial: {
    page: '#FCFCFC',
    header: '#E7EAEF',
    band: '#F7F7F7',
    chip: '#F9F9F9',
    ink: '#000000',
    logo: '#14142B',
    body: '#333333',
    label: '#555555',
    footer: '#FFFFFF',
    footerStrip: '#F9F9F9',
    muted: '#888888',
    sheet: '#FFFFFF',
    night: '#111111',
    storyBand: '#F7F7F7',
    tabActive: '#212806',
    placeholder: '#979797',
    fieldLine: '#D4D4D4',
    price: '#DD8560',
    accent: '#DD8560',
    rule: '#DEDEDE',
    button: '#000000',
    onButton: '#FCFCFC',
    heroInk: '#333333',
    onPhoto: '#FCFCFC',
    photoScrim: 'rgba(0, 0, 0, 0.45)',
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
  promo: {
    start: p.green[800],
    end: p.green[700],
    onPromo: p.white,
    onPromoMuted: p.green[200],
    softStart: '#0F271A',
    softEnd: p.green[900],
    onSoft: p.green[200],
    onSoftMuted: p.green[300],
    saleStart: p.red[600],
    saleEnd: p.red[700],
    onSale: p.white,
    count: p.green[500],
    onCount: p.white,
  },
  store: {
    bannerStart: '#06432A',
    bannerEnd: '#0E8A55',
    onBanner: p.white,
    logo: '#0E8A55',
    onLogo: p.white,
    ink: '#F5F2EE',
    accent: p.green[400],
    body: '#C1BDB8',
    meta: '#9B9893',
    divider: '#2F2D2B',
    underlineStart: '#0E8A55',
    underlineEnd: '#22C17A',
    star: '#F5A524',
    starEmpty: '#464542',
    card: '#1B1917',
    warmBandStart: '#C2410C',
    warmBandEnd: '#EA580C',
    warmTag: '#EA580C',
    coolBandStart: '#5B21B6',
    coolBandEnd: '#7C3AED',
    coolTag: '#DB2777',
    onTag: p.white,
  },
  editorial: {
    page: '#141414',
    header: '#1C1C1E',
    band: '#1F1F1F',
    chip: '#262626',
    ink: '#F5F5F5',
    logo: '#F5F5F5',
    body: '#D4D4D4',
    label: '#BDBDBD',
    footer: '#101010',
    footerStrip: '#1C1C1C',
    muted: '#A8A8A8',
    sheet: '#141414',
    night: '#111111',
    storyBand: '#1C1C1C',
    tabActive: '#F5F5F5',
    placeholder: '#A8A8A8',
    fieldLine: '#3A3A3A',
    price: '#E9A27F',
    accent: '#DD8560',
    rule: '#3A3A3A',
    button: '#F5F5F5',
    onButton: '#141414',
    heroInk: '#333333',
    onPhoto: '#FCFCFC',
    photoScrim: 'rgba(0, 0, 0, 0.55)',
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
