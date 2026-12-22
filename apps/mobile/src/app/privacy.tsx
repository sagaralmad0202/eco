import { useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/screen-header';
import { IconButton } from '@/components/ui/icon-button';
import { Text } from '@/components/ui/text';
import { PRIVACY_CONTACT_EMAIL, PRIVACY_NOTICE_VERSION } from '@/constants/privacy';
import { useBackTo } from '@/hooks/use-back-to';
import { layout, spacing, useAppTheme } from '@/theme';

/**
 * The privacy notice, in plain language, as India's DPDP Act asks: what is
 * collected, why, who receives it, how long it is kept, and the customer's rights.
 * Have it reviewed by a lawyer before launch; bump PRIVACY_NOTICE_VERSION (here
 * and on the backend) whenever the text changes.
 */
const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: 'What we collect',
    body: [
      'Your name, email address and password, plus your phone number, date of birth and photo if you add them.',
      'Delivery addresses, the orders you place, and the status of your payments.',
      'Your bag, wishlist and reviews, and any message you send us.',
      'Card and UPI details go straight to Razorpay, our payment partner. If you save a card, Razorpay keeps it and eco shows only its name, brand, last 4 digits and expiry. eco never stores your card number or CVV.',
    ],
  },
  {
    title: 'Why we use it',
    body: [
      'To run your account, deliver your orders and send you updates about them.',
      'To keep the store safe from fraud and abuse, and to meet tax and accounting law.',
      'To send you offers by email, SMS or WhatsApp, only if you say yes. You can change this at any time in Account.',
    ],
  },
  {
    title: 'Who receives it',
    body: [
      'Razorpay, to take payments; delivery partners, to bring your order; email and SMS providers, to send messages; and the companies that host our servers.',
      'Each one receives only what it needs for that job. We never sell your data.',
    ],
  },
  {
    title: 'How long we keep it',
    body: [
      'For as long as your account is open.',
      'If you delete your account, we erase your profile, addresses, bag, wishlist, reviews and messages. Past orders and payments are kept, without your phone number and no longer linked to you, for as long as tax and payment-dispute rules require.',
    ],
  },
  {
    title: 'Your rights',
    body: [
      'Get a copy of your data: Account > Download my data.',
      'Correct your details: edit them in Account.',
      'Withdraw consent for offers: Account > Marketing messages.',
      'Erase your account: Account > Delete account.',
      `Ask a question or complain: write to ${PRIVACY_CONTACT_EMAIL}. If we cannot resolve it, you can complain to the Data Protection Board of India.`,
    ],
  },
  {
    title: 'Age',
    body: ['eco is for people aged 18 or older. We do not knowingly create accounts for children.'],
  },
];

/** Screens that link here. Anything else (a deep link, a typo) goes back to Account. */
const RETURN_TO = ['/signup', '/login', '/profile', '/settings'] as const;
type ReturnTo = (typeof RETURN_TO)[number];

export default function PrivacyNoticeScreen() {
  const { colors, isDark } = useAppTheme();
  const { from } = useLocalSearchParams<{ from?: string }>();
  // Return to the screen that opened the notice: sign-up keeps everything the
  // shopper has typed so far.
  const returnTo: ReturnTo = RETURN_TO.find((path) => path === from) ?? '/profile';
  const goBack = useBackTo(returnTo);

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.screen, { backgroundColor: colors.surface.default }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <ScreenHeader
        title="Privacy Notice"
        leading={
          <IconButton
            icon="chevron-back"
            accessibilityLabel="Go back"
            size="sm"
            onPress={goBack}
          />
        }
      />
      <ScrollView
        style={{ backgroundColor: colors.background.default }}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}>
        <View style={styles.column}>
          <View style={styles.intro}>
            <Text variant="headline" accessibilityRole="header">How eco uses your data</Text>
            <Text variant="body" tone="secondary">
              This notice explains what eco collects, why, and the choices you have under India&apos;s Digital
              Personal Data Protection Act, 2023.
            </Text>
          </View>

          {SECTIONS.map((section) => (
            <View key={section.title} style={styles.section}>
              <Text variant="titleSmall" accessibilityRole="header">{section.title}</Text>
              {section.body.map((line) => (
                <View key={line} style={styles.line}>
                  <View style={[styles.dot, { backgroundColor: colors.icon.tertiary }]} />
                  <Text variant="body" style={styles.lineText}>{line}</Text>
                </View>
              ))}
            </View>
          ))}

          <Text variant="caption" tone="tertiary">Version {PRIVACY_NOTICE_VERSION}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { flexGrow: 1, paddingHorizontal: layout.gutter, paddingBottom: spacing['3xl'] },
  column: { width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center', gap: spacing['2xl'], paddingTop: spacing['2xl'] },
  intro: { gap: spacing.sm },
  section: { gap: spacing.sm },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 8 },
  lineText: { flex: 1 },
});
