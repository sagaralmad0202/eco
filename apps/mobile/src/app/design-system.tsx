import { Toast } from '@ant-design/react-native';
import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/screen-header';
import { Button, type ButtonVariant } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { HeartButton } from '@/components/ui/heart-button';
import { IconButton } from '@/components/ui/icon-button';
import { Reveal } from '@/components/ui/motion';
import { PressableScale } from '@/components/ui/pressable';
import { Text, TextInput } from '@/components/ui/text';
import { ThemeSwitcher } from '@/components/ui/theme-switcher';
import {
  contrastGrade,
  contrastRatio,
  createThemedStyles,
  fontFamily,
  haptic,
  useAppTheme,
  type AppTheme,
  type ElevationLevel,
  type HapticKind,
  type SpringName,
  type TypographyVariant,
} from '@/theme';

const SAMPLES: Record<TypographyVariant, string> = {
  displayLarge: 'Sustainable essentials',
  display: 'The new season edit',
  headline: 'Sports equipment',
  titleLarge: 'My account',
  title: 'New arrivals',
  titleSmall: 'Order summary',
  bodyLarge: 'Thoughtfully made pieces, designed to last.',
  body: 'Shipping charges are shown at checkout before you pay.',
  bodySmall: 'Choose your size, then add it to your bag.',
  labelLarge: 'Add to bag',
  label: 'Size guide',
  labelSmall: 'See all',
  caption: 'Delivered by Thu, 4 Dec',
  micro: 'Home · Shop · Bag',
  overline: 'SS26 · Drop 01',
  badge: 'New',
  count: '3',
  priceLarge: '₹1,299.00',
  price: '₹85.00',
  priceSmall: '₹45.00',
};

const WEIGHT_NAME: Record<string, string> = {
  [fontFamily.regular]: 'Regular',
  [fontFamily.medium]: 'Medium',
  [fontFamily.semibold]: 'SemiBold',
  [fontFamily.bold]: 'Bold',
};

type Swatch = { name: string; value: string; /** Background the role is read on, for the contrast check. */ on?: string };

function colorGroups({ colors: c }: AppTheme): { title: string; swatches: Swatch[] }[] {
  return [
    {
      title: 'Action & accent',
      swatches: [
        { name: 'action.primary', value: c.action.primary, on: c.background.default },
        { name: 'action.onPrimary', value: c.action.onPrimary, on: c.action.primary },
        { name: 'action.secondary', value: c.action.secondary },
        { name: 'accent.default', value: c.accent.default, on: c.surface.default },
        { name: 'accent.subtle', value: c.accent.subtle },
      ],
    },
    {
      title: 'Text',
      swatches: [
        { name: 'text.primary', value: c.text.primary, on: c.background.default },
        { name: 'text.secondary', value: c.text.secondary, on: c.background.default },
        { name: 'text.tertiary', value: c.text.tertiary, on: c.surface.muted },
        { name: 'text.disabled', value: c.text.disabled },
      ],
    },
    {
      title: 'Surfaces',
      swatches: [
        { name: 'background.default', value: c.background.default },
        { name: 'background.canvas', value: c.background.canvas },
        { name: 'surface.default', value: c.surface.default },
        { name: 'surface.muted', value: c.surface.muted },
        { name: 'surface.sand', value: c.surface.sand },
        { name: 'surface.sage', value: c.surface.sage },
      ],
    },
    {
      title: 'Borders',
      swatches: [
        { name: 'border.subtle', value: c.border.subtle },
        { name: 'border.default', value: c.border.default },
        { name: 'border.strong', value: c.border.strong },
        { name: 'border.control', value: c.border.control },
        { name: 'border.focus', value: c.border.focus },
      ],
    },
    {
      title: 'Status',
      swatches: (['success', 'warning', 'danger', 'info'] as const).flatMap((status) => [
        { name: `status.${status}.text`, value: c.status[status].text, on: c.status[status].surface },
        { name: `status.${status}.solid`, value: c.status[status].solid },
      ]),
    },
    {
      title: 'Commerce',
      swatches: [
        { name: 'commerce.salePrice', value: c.commerce.salePrice, on: c.surface.default },
        { name: 'commerce.rating', value: c.commerce.rating, on: c.surface.default },
        { name: 'commerce.wishlist', value: c.commerce.wishlist, on: c.surface.default },
        { name: 'commerce.badgeNew', value: c.commerce.badgeNew },
      ],
    },
  ];
}

const BUTTON_VARIANTS: ButtonVariant[] = ['primary', 'secondary', 'outline', 'ghost', 'accent', 'danger'];
const SIZES = ['XS', 'S', 'M', 'L', 'XL'];
const HAPTICS: { kind: HapticKind; label: string }[] = [
  { kind: 'selection', label: 'Selection' },
  { kind: 'light', label: 'Light' },
  { kind: 'medium', label: 'Medium' },
  { kind: 'success', label: 'Success' },
  { kind: 'warning', label: 'Warning' },
  { kind: 'error', label: 'Error' },
];
const PRESS_DEMOS = ['subtle', 'card', 'button', 'chip', 'icon'] as const;
const SPRING_DEMOS: SpringName[] = ['snappy', 'gentle', 'bouncy'];
const ELEVATIONS: ElevationLevel[] = ['xs', 'sm', 'md', 'lg', 'xl'];

export default function DesignSystemScreen() {
  const router = useRouter();
  const theme = useAppTheme();
  const { colors, typography, motion, spacing, radius, elevation } = theme;
  const styles = useStyles();
  const insets = useSafeAreaInsets();

  const [size, setSize] = useState('M');
  const [saved, setSaved] = useState(false);
  const [bagCount, setBagCount] = useState(2);
  const [adding, setAdding] = useState(false);
  const [email, setEmail] = useState('');
  const [focused, setFocused] = useState(false);

  const springX = useSharedValue(0);
  const [springTrack, setSpringTrack] = useState(0);
  const springStyle = useAnimatedStyle(() => ({ transform: [{ translateX: springX.value }] }));

  const simulateAddToBag = () => {
    setAdding(true);
    setTimeout(() => {
      setAdding(false);
      setBagCount((count) => count + 1);
      haptic('success');
      Toast.success('Added to bag', 1.4);
    }, 1100);
  };

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <ScreenHeader
        title="Design system"
        leading={<IconButton icon="chevron-back" accessibilityLabel="Go back" size="sm" onPress={() => router.back()} />}
      />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing['3xl'] }]}>
        <Reveal>
          <View style={styles.intro}>
            <Text variant="overline" tone="accent">eco · design system v1</Text>
            <Text variant="display">Calm, warm, made to last.</Text>
            <Text variant="body" tone="secondary">
              Poppins type, a warm stone palette with an eco sage accent, capsule controls and spring motion — every
              value here comes from tokens in src/theme. Switch appearance to see both schemes.
            </Text>
            <ThemeSwitcher />
          </View>
        </Reveal>

        <Section title="Typography" caption="Poppins · Regular, Medium, SemiBold, Bold">
          {(Object.keys(typography) as TypographyVariant[]).map((variant) => {
            const style = typography[variant];
            return (
              <View key={variant} style={styles.specimen}>
                <Text variant={variant} tone={variant.startsWith('price') ? 'primary' : undefined} numberOfLines={1}>
                  {SAMPLES[variant]}
                </Text>
                <Text variant="caption" tone="tertiary">
                  {variant} · {style.fontSize}/{style.lineHeight} · {WEIGHT_NAME[style.fontFamily]}
                </Text>
              </View>
            );
          })}
        </Section>

        <Section title="Colour" caption="Semantic roles · live WCAG contrast">
          {colorGroups(theme).map((group) => (
            <View key={group.title} style={styles.colorGroup}>
              <Text variant="labelSmall" tone="secondary">{group.title}</Text>
              {group.swatches.map((swatch) => (
                <SwatchRow key={swatch.name} swatch={swatch} />
              ))}
            </View>
          ))}
        </Section>

        <Section title="Buttons" caption="Capsule · Poppins SemiBold · press to feel">
          <View style={styles.wrap}>
            {BUTTON_VARIANTS.map((variant) => (
              <Button key={variant} title={variant[0].toUpperCase() + variant.slice(1)} variant={variant} size="md" />
            ))}
          </View>
          <View style={styles.wrap}>
            <Button title="Small" size="sm" variant="outline" />
            <Button title="Medium" size="md" variant="outline" />
            <Button title="Disabled" size="md" disabled />
          </View>
          <Button
            title="Add to bag"
            icon="bag-handle-outline"
            fullWidth
            loading={adding}
            onPress={simulateAddToBag}
          />
        </Section>

        <Section title="Selection & toggles" caption="Chips, wishlist and badges">
          <View style={styles.wrap}>
            {SIZES.map((label) => (
              <Chip key={label} label={label} selected={size === label} onPress={() => setSize(label)} />
            ))}
          </View>
          <View style={styles.row}>
            <HeartButton
              active={saved}
              onToggle={() => setSaved((value) => !value)}
              accessibilityLabel={saved ? 'Remove from wishlist' : 'Save to wishlist'}
              size="lg"
            />
            <IconButton
              icon="bag-handle-outline"
              accessibilityLabel={`Bag, ${bagCount} items`}
              variant="tonal"
              size="lg"
              badge={bagCount}
              haptic="light"
              onPress={() => setBagCount((count) => count + 1)}
            />
            <IconButton icon="notifications-outline" accessibilityLabel="Notifications" variant="outline" size="lg" badge />
            <IconButton icon="arrow-forward" accessibilityLabel="Continue" variant="primary" size="lg" />
          </View>
        </Section>

        <Section title="Inputs" caption="Brand caret, AA placeholder, focus ring">
          <View
            style={[
              styles.input,
              { borderColor: focused ? colors.border.focus : colors.border.control, borderWidth: focused ? 1.5 : 1 },
            ]}>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="Email address"
              keyboardType="email-address"
              autoCapitalize="none"
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              style={[typography.bodyLarge, styles.inputField]}
            />
          </View>
          <Text variant="caption" tone="tertiary">We'll only email you about your orders.</Text>
        </Section>

        <Section title="Ant Design" caption="antd components render with eco tokens and Poppins">
          <View style={styles.wrap}>
            <Button title="Info toast" size="sm" variant="secondary" onPress={() => Toast.info('Saved to wishlist', 1.4)} />
            <Button title="Success toast" size="sm" variant="secondary" onPress={() => Toast.success('Order placed', 1.4)} />
            <Button title="Error toast" size="sm" variant="secondary" onPress={() => Toast.fail('Payment declined', 1.4)} />
            <Button title="Loading" size="sm" variant="secondary" onPress={() => Toast.loading('Placing order…', 1.2)} />
          </View>
        </Section>

        <Section title="Motion" caption="Springs honour Reduce Motion">
          <View style={styles.wrap}>
            {PRESS_DEMOS.map((name) => (
              <PressableScale key={name} scaleTo={motion.pressScale[name]} style={styles.pressTile} accessibilityLabel={`${name} press`}>
                <Text variant="labelSmall">{name}</Text>
                <Text variant="micro" tone="tertiary">{motion.pressScale[name]}</Text>
              </PressableScale>
            ))}
          </View>
          <View style={styles.springTrack} onLayout={(event) => setSpringTrack(event.nativeEvent.layout.width - 40)}>
            <Animated.View style={[styles.springDot, springStyle]} />
          </View>
          <View style={styles.wrap}>
            {SPRING_DEMOS.map((name) => (
              <Button
                key={name}
                title={name}
                size="sm"
                variant="outline"
                onPress={() => {
                  springX.value = withSpring(springX.value > 0 ? 0 : springTrack, motion.spring[name]);
                }}
              />
            ))}
          </View>
        </Section>

        <Section title="Haptics" caption="Felt on device · respects system settings">
          <View style={styles.wrap}>
            {HAPTICS.map(({ kind, label }) => (
              <Button key={kind} title={label} size="sm" variant="secondary" onPress={() => haptic(kind)} />
            ))}
          </View>
        </Section>

        <Section title="Spacing, radius & elevation" caption="4-pt grid">
          {(['xs', 'sm', 'md', 'lg', 'xl', '2xl', '3xl', '4xl'] as const).map((key) => (
            <View key={key} style={styles.row}>
              <Text variant="caption" tone="tertiary" style={styles.tokenLabel}>{key} · {spacing[key]}</Text>
              <View style={[styles.spaceBar, { width: spacing[key] * 3 }]} />
            </View>
          ))}
          <View style={styles.wrap}>
            {(['sm', 'md', 'lg', 'xl', '2xl', 'full'] as const).map((key) => (
              <View key={key} style={styles.radiusItem}>
                <View style={[styles.radiusTile, { borderRadius: Math.min(radius[key], 28) }]} />
                <Text variant="micro" tone="tertiary">{key}</Text>
              </View>
            ))}
          </View>
          <View style={styles.wrap}>
            {ELEVATIONS.map((level) => (
              <View key={level} style={[styles.elevationTile, elevation[level]]}>
                <Text variant="labelSmall">{level}</Text>
              </View>
            ))}
          </View>
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ title, caption, children }: { title: string; caption: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <Reveal style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text variant="title" accessibilityRole="header">{title}</Text>
        <Text variant="caption" tone="tertiary">{caption}</Text>
      </View>
      <View style={styles.card}>{children}</View>
    </Reveal>
  );
}

function SwatchRow({ swatch }: { swatch: Swatch }) {
  const styles = useStyles();
  const ratio = swatch.on ? contrastRatio(swatch.value, swatch.on) : null;
  const grade = ratio ? contrastGrade(ratio) : null;
  const tone = grade === 'Fail' ? 'danger' : grade === 'AA Large' ? 'warning' : 'success';

  return (
    <View style={styles.swatchRow}>
      <View style={[styles.swatch, { backgroundColor: swatch.value }]} />
      <View style={styles.swatchText}>
        <Text variant="label" numberOfLines={1}>{swatch.name}</Text>
        <Text variant="caption" tone="tertiary">{swatch.value}</Text>
      </View>
      {ratio && grade ? (
        <Text variant="labelSmall" tone={tone}>{ratio.toFixed(1)} · {grade}</Text>
      ) : null}
    </View>
  );
}

const useStyles = createThemedStyles(({ colors, spacing, radius, shape, elevation }) => ({
  safeArea: { flex: 1, backgroundColor: colors.background.canvas },
  content: { padding: spacing.lg, gap: spacing['2xl'] },
  intro: { gap: spacing.md, paddingTop: spacing.sm },
  section: { gap: spacing.md },
  sectionHeader: { gap: spacing['2xs'] },
  card: {
    gap: spacing.lg,
    padding: spacing.lg,
    borderRadius: shape.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border.default,
    backgroundColor: colors.surface.default,
  },
  specimen: { gap: spacing['2xs'] },
  colorGroup: { gap: spacing.sm },
  swatchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  swatch: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border.strong,
  },
  swatchText: { flex: 1, minWidth: 0 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  input: {
    minHeight: 52,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    borderRadius: shape.input,
    backgroundColor: colors.surface.default,
  },
  inputField: { paddingVertical: spacing.sm },
  pressTile: {
    minWidth: 76,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    gap: spacing['2xs'],
    borderRadius: radius.lg,
    backgroundColor: colors.surface.muted,
  },
  springTrack: {
    height: 52,
    justifyContent: 'center',
    paddingHorizontal: 6,
    borderRadius: radius.full,
    backgroundColor: colors.surface.muted,
  },
  springDot: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.accent.solid },
  tokenLabel: { width: 72 },
  spaceBar: { height: 10, borderRadius: radius.xs, backgroundColor: colors.accent.default },
  radiusItem: { alignItems: 'center', gap: spacing.xs },
  radiusTile: { width: 52, height: 52, backgroundColor: colors.surface.sand, borderWidth: 1, borderColor: colors.border.default },
  elevationTile: {
    width: 76,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.lg,
    backgroundColor: colors.surface.raised,
  },
}));
