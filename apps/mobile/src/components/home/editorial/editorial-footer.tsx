import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { useAppTheme } from '@/theme';
import { DESIGN_CREDIT, SOCIAL_LINKS, SUPPORT_EMAIL, SUPPORT_HOURS, SUPPORT_IS_PLACEHOLDER, SUPPORT_PHONE } from '@/constants/brand';

import { DiamondRule, headingFace, useEditorialLayout } from './primitives';

const SOCIAL_ICONS: Record<(typeof SOCIAL_LINKS)[number]['id'], ComponentProps<typeof Ionicons>['name']> = {
  instagram: 'logo-instagram',
  x: 'logo-twitter',
  youtube: 'logo-youtube',
};

/** The kit's order: Twitter (X), Instagram, YouTube. */
const FOOTER_ORDER = ['x', 'instagram', 'youtube'] as const;
const FOOTER_SOCIALS = [...SOCIAL_LINKS].sort((a, b) => FOOTER_ORDER.indexOf(a.id) - FOOTER_ORDER.indexOf(b.id));

export type FooterLink = { label: string; onPress: () => void };

/**
 * Kit footer (Figma 969:9259, 375 × 340, white): three social glyphs, the diamond rule,
 * contact lines (email, phone, hours) in 16pt, the rule again, three page links, then a
 * #F9F9F9 copyright strip. Spacing follows the frame and scales with the width. Contact
 * lines show only once real details are set (src/constants/brand.ts); the glyphs always
 * show, as in the design, and link out once their URLs are set. The strip also carries the design credit the kit's CC BY 4.0 licence asks for:
 * keep it whenever this screen uses the kit's design.
 */
export function EditorialFooter({ links }: { links: FooterLink[] }) {
  const { colors } = useAppTheme();
  const { s, fs, gutter } = useEditorialLayout();
  const bodyFont = fs(16);
  const credit = DESIGN_CREDIT;
  const contact = [
    // The kit's sample email and phone are shown but never linked: they aren't eco's.
    SUPPORT_EMAIL ? { text: SUPPORT_EMAIL, label: `Email ${SUPPORT_EMAIL}`, url: SUPPORT_IS_PLACEHOLDER.email ? '' : `mailto:${SUPPORT_EMAIL}` } : null,
    SUPPORT_PHONE ? { text: SUPPORT_PHONE, label: `Call ${SUPPORT_PHONE}`, url: SUPPORT_IS_PLACEHOLDER.phone ? '' : `tel:${SUPPORT_PHONE.replace(/[^+\d]/g, '')}` } : null,
    SUPPORT_HOURS ? { text: SUPPORT_HOURS, label: `Support hours ${SUPPORT_HOURS}`, url: '' } : null,
  ].filter((line): line is { text: string; label: string; url: string } => Boolean(line));

  return (
    <View style={{ backgroundColor: colors.editorial.footer }}>
      <View style={{ paddingHorizontal: gutter, paddingTop: s(11), paddingBottom: s(13), alignItems: 'center' }}>
        <SocialIcons />

        <DiamondRule color={colors.editorial.rule} style={{ marginTop: s(13) }} />

        {contact.length > 0 ? (
          <>
            <View style={{ marginTop: s(20), alignItems: 'center' }}>
              {contact.map((line) => (
                <Touchable
                  key={line.text}
                  accessibilityRole={line.url ? 'link' : 'text'}
                  accessibilityLabel={line.label}
                  disabled={!line.url}
                  activeOpacity={0.7}
                  onPress={() => void Linking.openURL(line.url)}
                >
                  <Text maxFontSizeMultiplier={1.6} style={[styles.center, { color: colors.editorial.body, fontSize: bodyFont, lineHeight: Math.max(bodyFont * 1.5, s(29)) }]}>
                    {line.text}
                  </Text>
                </Touchable>
              ))}
            </View>
            <DiamondRule color={colors.editorial.rule} style={{ marginTop: s(21) }} />
          </>
        ) : null}

        {/* Three links, centres ~103 apart. */}
        <View style={[styles.row, styles.links, { marginTop: s(22) }]}>
          {links.map((link) => (
            <Touchable
              key={link.label}
              accessibilityRole="link"
              accessibilityLabel={link.label}
              activeOpacity={0.7}
              onPress={link.onPress}
              style={[styles.link, { minWidth: s(103) }]}
            >
              <Text maxFontSizeMultiplier={1.6} style={[styles.center, { color: colors.editorial.ink, fontSize: bodyFont }]}>
                {link.label}
              </Text>
            </Touchable>
          ))}
        </View>
      </View>

      {/* Copyright strip, 46 tall on the frame; it grows to hold the design credit. */}
      <View style={{ backgroundColor: colors.editorial.footerStrip, paddingHorizontal: gutter, paddingVertical: s(14), gap: s(6) }}>
        <Text maxFontSizeMultiplier={1.6} style={[styles.center, { color: colors.editorial.label, fontSize: fs(12), lineHeight: fs(12) * 1.5, letterSpacing: 0.6 }]}>
          Copyright© eco All Rights Reserved.
        </Text>
        {/* Design credit (CC BY 4.0 attribution): title, author, source, licence, and that it was changed. */}
        <Text maxFontSizeMultiplier={1.6} style={[styles.center, { color: colors.editorial.label, fontSize: fs(11), lineHeight: fs(11) * 1.5 }]}>
          Home page design from the{' '}
          <Text
            accessibilityRole={credit.sourceUrl ? 'link' : undefined}
            onPress={credit.sourceUrl ? () => void Linking.openURL(credit.sourceUrl) : undefined}
            style={credit.sourceUrl ? styles.underline : undefined}
          >
            {credit.work}
          </Text>
          {credit.creator ? ` by ${credit.creator}` : ''}, licensed under{' '}
          <Text accessibilityRole="link" onPress={() => void Linking.openURL(credit.licenseUrl)} style={styles.underline}>
            {credit.license}
          </Text>
          ; {credit.changes}.
        </Text>
      </View>
    </View>
  );
}

/**
 * The kit's social row: Twitter (X), Instagram, YouTube in #333, centres 69 apart. Each links
 * out once its URL is set in src/constants/brand.ts. Used by the footer and the menu.
 */
export function SocialIcons() {
  const { colors } = useAppTheme();
  const { s } = useEditorialLayout();
  return (
    <View style={[styles.row, { gap: s(21) }]}>
      {FOOTER_SOCIALS.map((link) => (
        <Touchable
          key={link.id}
          accessible={Boolean(link.url)}
          accessibilityRole="link"
          accessibilityLabel={`eco on ${link.label}`}
          disabled={!link.url}
          activeOpacity={0.7}
          onPress={() => void Linking.openURL(link.url)}
          style={styles.icon}
        >
          {link.id === 'instagram' ? (
            <InstagramFilled size={Math.max(20, s(20))} color={colors.editorial.body} />
          ) : (
            <Ionicons name={SOCIAL_ICONS[link.id]} size={Math.max(22, s(24))} color={colors.editorial.body} />
          )}
        </Touchable>
      ))}
    </View>
  );
}

/**
 * The kit's Instagram mark: a filled rounded square with the lens cut out (Ionicons only has
 * the outline). Drawn with views so it needs no image or icon font.
 */
function InstagramFilled({ size, color }: { size: number; color: string }) {
  const { colors } = useAppTheme();
  const hole = colors.editorial.footer;
  const ring = size * 0.46;
  return (
    <View accessible={false} style={{ width: size, height: size, borderRadius: size * 0.26, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: ring, height: ring, borderRadius: ring / 2, borderWidth: Math.max(1.5, size * 0.09), borderColor: hole }} />
      <View style={{ position: 'absolute', top: size * 0.17, right: size * 0.17, width: size * 0.1, height: size * 0.1, borderRadius: size * 0.05, backgroundColor: hole }} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  links: { flexWrap: 'wrap' },
  icon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  link: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  center: { ...headingFace, textAlign: 'center' },
  underline: { textDecorationLine: 'underline' },
});
