import { Fragment, type ComponentProps, type ReactNode } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

import { EditorialPage } from '@/components/editorial/editorial-page';
import { headingFace, SectionTitle, useEditorialLayout } from '@/components/home/editorial/primitives';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { SOCIAL_LINKS, SUPPORT_IS_PLACEHOLDER, SUPPORT_PHONE } from '@/constants/brand';
import { useAppTheme } from '@/theme';

const socials = SOCIAL_LINKS.filter((link) => link.url);

/**
 * Contact us (Figma 417:615, "Contact us"): message, text, social. The kit promises 24/7 chat;
 * eco has no live chat, so the first block opens a message form and says so.
 */
export default function ContactScreen() {
  const router = useRouter();
  const { s, gutter } = useEditorialLayout();
  const canText = !SUPPORT_IS_PLACEHOLDER.phone;

  return (
    <EditorialPage white>
      <View style={{ paddingTop: s(33.75), paddingLeft: s(14.4), paddingRight: gutter, paddingBottom: s(26) }}>
        <SectionTitle ruleTop={32.6}>Contact us</SectionTitle>
        <View style={[styles.blocks, { marginTop: s(50.4), gap: s(60) }]}>
          <Block tight icon="chatbubble-ellipses-outline" button="Send a message" onPress={() => router.push('/contact-message')}>
            Need an answer? Send us a message any time. For an order you have already placed, please include your order number.
          </Block>

          {/* The kit's sample number belongs to someone else, so it is never shown as ours here. */}
          <Block
            icon="mail-open-outline"
            button={canText ? 'Text us' : 'Coming soon'}
            onPress={canText ? () => void Linking.openURL(`sms:${SUPPORT_PHONE.replace(/[^+\d]/g, '')}`) : undefined}
          >
            {canText
              ? `You can text us at ${SUPPORT_PHONE}, or tap the “text us” button below on your phone. Please include your question or order details. Consent is not required for any purchase. Message and data rates may apply. Text messaging may not be available via all carriers.`
              : 'Texting us is not available yet. Please send us a message instead.'}
          </Block>

          <Block icon="logo-twitter">
            {socials.length ? (
              <>
                To send us a private or direct message, find us on{' '}
                {socials.map((link, index) => (
                  <Fragment key={link.id}>
                    {index ? (index === socials.length - 1 ? ' or ' : ', ') : ''}
                    <Text accessibilityRole="link" onPress={() => void Linking.openURL(link.url)} style={styles.underline}>{link.label}</Text>
                  </Fragment>
                ))}
                . Please include your name, order number and email address for a faster response!
              </>
            ) : (
              'Our social pages are coming soon.'
            )}
          </Block>
        </View>
      </View>
    </EditorialPage>
  );
}

function Block({ icon, children, button, onPress, tight = false }: {
  icon: ComponentProps<typeof Ionicons>['name'];
  children: ReactNode;
  button?: string;
  onPress?: () => void;
  /** The first block's text is set closer (16/20) than the others (16/23). */
  tight?: boolean;
}) {
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const { accent, body, button: fill, onButton, muted } = colors.editorial;
  return (
    <View style={{ alignItems: 'center' }}>
      <Ionicons name={icon} size={s(50)} color={accent} accessible={false} style={{ width: s(50), height: s(50), lineHeight: s(50), textAlign: 'center' }} />
      <Text style={[headingFace, styles.copy, { color: body, fontSize: fs(16), lineHeight: fs(tight ? 20 : 23), marginTop: s(16) }]}>{children}</Text>
      {button ? (
        <Touchable
          accessibilityRole="button"
          accessibilityLabel={button}
          accessibilityState={{ disabled: !onPress }}
          disabled={!onPress}
          hitSlop={{ top: 6, bottom: 6 }}
          onPress={onPress}
          style={[styles.button, { minHeight: s(40), marginTop: s(tight ? 24 : 16), paddingHorizontal: s(30), backgroundColor: onPress ? fill : muted }]}
        >
          <Text maxFontSizeMultiplier={1.4} style={[headingFace, { color: onButton, fontSize: fs(16), lineHeight: fs(24) }]}>{button.toUpperCase()}</Text>
        </Touchable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  blocks: { width: '100%', maxWidth: 480, alignSelf: 'center' },
  copy: { alignSelf: 'stretch' },
  button: { alignItems: 'center', justifyContent: 'center' },
  underline: { textDecorationLine: 'underline' },
});
