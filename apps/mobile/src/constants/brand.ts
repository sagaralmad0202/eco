/**
 * Store identity shown on Home's brand story and footer.
 *
 * Only real details go here: a footer link or social icon is shown only when its value is
 * set, so the app never sends shoppers to a placeholder address or an account eco doesn't own.
 */

/**
 * Footer contact lines. Until the real values are set (EXPO_PUBLIC_SUPPORT_EMAIL / _PHONE /
 * _HOURS), the footer shows the HiFashion kit's sample text so it looks like the design.
 * TODO before release: set the env values; the samples are not eco's contact details.
 */
const PLACEHOLDER_CONTACT = {
  email: 'Support@HiFashion.com',
  phone: '+60 825 876',
  hours: '08:00 - 22:00 - Everyday',
};

/** True while a line shows the kit's sample text: the footer shows it but doesn't link it. */
export const SUPPORT_IS_PLACEHOLDER = {
  email: !process.env.EXPO_PUBLIC_SUPPORT_EMAIL,
  phone: !process.env.EXPO_PUBLIC_SUPPORT_PHONE,
  hours: !process.env.EXPO_PUBLIC_SUPPORT_HOURS,
};

/** Public support inbox. */
export const SUPPORT_EMAIL = process.env.EXPO_PUBLIC_SUPPORT_EMAIL || PLACEHOLDER_CONTACT.email;
/** Public support phone, as it should be shown (e.g. "+91 98765 43210"). */
export const SUPPORT_PHONE = process.env.EXPO_PUBLIC_SUPPORT_PHONE || PLACEHOLDER_CONTACT.phone;
/** When support answers (e.g. "10:00 - 19:00 - Mon to Sat"). */
export const SUPPORT_HOURS = process.env.EXPO_PUBLIC_SUPPORT_HOURS || PLACEHOLDER_CONTACT.hours;

/**
 * Who sells the goods, printed on invoices. Only real details go here: a line is left off
 * the invoice until its value is set. In EXPO_PUBLIC_SELLER_ADDRESS, "|" starts a new line.
 * TODO before release: set these to the registered business details.
 */
export const SELLER = {
  name: process.env.EXPO_PUBLIC_SELLER_NAME || 'eco',
  address: (process.env.EXPO_PUBLIC_SELLER_ADDRESS || '').split('|').map((line) => line.trim()).filter(Boolean),
  gstin: process.env.EXPO_PUBLIC_SELLER_GSTIN || '',
  pan: process.env.EXPO_PUBLIC_SELLER_PAN || '',
};

/** Social accounts for Home's "Follow us" section and footer. Fill in real profile URLs to show them. */
export const SOCIAL_LINKS: { id: 'instagram' | 'x' | 'youtube'; label: string; url: string }[] = [
  { id: 'instagram', label: 'Instagram', url: process.env.EXPO_PUBLIC_INSTAGRAM_URL || '' },
  { id: 'x', label: 'X', url: process.env.EXPO_PUBLIC_X_URL || '' },
  { id: 'youtube', label: 'YouTube', url: process.env.EXPO_PUBLIC_YOUTUBE_URL || '' },
];

/**
 * Attribution for the home page design (required by its CC BY 4.0 licence): who made it,
 * where it comes from, the licence, and that eco changed it.
 *
 * TODO(before release): set `creator` to the kit author's name exactly as the Figma
 * Community page shows it, and `sourceUrl` to that page. The footer prints this credit.
 */
export const DESIGN_CREDIT = {
  work: 'HiFashion UI Kit',
  creator: '',
  sourceUrl: '',
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  changes: 'adapted for eco',
};
