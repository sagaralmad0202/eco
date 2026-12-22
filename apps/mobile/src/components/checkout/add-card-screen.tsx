import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View, type TextInputProps } from 'react-native';
import { Toast } from '@ant-design/react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';

import { Diamond, DiamondRule, headingFace, useEditorialLayout } from '@/components/home/editorial/primitives';
import { Reveal } from '@/components/ui/motion';
import { Text, TextInput } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { addCard } from '@/services/card-vault';
import type { SavedCard } from '@/services/checkout-api';
import { haptics, useAppTheme } from '@/theme';
import { cardBrand, cardErrors, cvvLength, digitsOf, EMPTY_CARD, formatCardNumber, formatYear, type CardField, type CardForm } from '@/utils/card-input';

/**
 * PAYMENT METHOD with card fields (Figma 973:15426): swipeable cards with diamond dots, the
 * kit's underlined fields and the black ADD CARD bar. The middle card previews what is being
 * typed; the ones on either side are saved cards, and tapping one pays with it.
 *
 * What is typed lives only in this component's state, goes to Razorpay's SDK through
 * card-vault, and is dropped when the card is saved or the screen closes. Never log it, store
 * it, or lift it into checkout.
 */

/** The kit's card faces: the middle card, the one to its right, the one to its left. */
const FACES = [
  ['#434343', '#000000'],
  ['#29323C', '#485563'],
  ['#3B41C5', '#A981BB', '#FFC8A9'],
] as const;

/** Face for a card this many places right (+) or left (-) of the middle one. */
const faceAt = (offset: number) => FACES[((offset % FACES.length) + FACES.length) % FACES.length];

const CARD_WIDTH = 316;
const CARD_RATIO = 190 / 316;
const CARD_GAP = 14;
/** Saved cards' text sits in a little further, so none of it shows in the edge beside the new card. */
const SIDE_INSET = 19;
/** Cards stop growing here, so tablets don't get a poster-sized one. */
const MAX_CARD_WIDTH = 420;

type BarProps = { icon: 'add'; label: string; busy: boolean; a11y: string; onPress: () => void };

export function AddCardScreen({ savedCards, phone, onAdded, onChoose, onRemove, onBusyChange, renderBar }: {
  savedCards: SavedCard[];
  /** Mobile number of the delivery address; the bank's verification needs one. */
  phone: string;
  onAdded: (card: SavedCard) => void;
  onChoose: (card: SavedCard) => void;
  onRemove: (card: SavedCard) => void;
  onBusyChange: (busy: boolean) => void;
  /** Checkout's black bar, so this step's button is the same one as every other step's. */
  renderBar: (props: BarProps) => ReactNode;
}) {
  const { colors } = useAppTheme();
  const { width: windowWidth } = useWindowDimensions();
  const { width: layoutWidth, s, fs, gutter } = useEditorialLayout();
  const { ink, muted, rule, accent } = colors.editorial;

  const [form, setForm] = useState<CardForm>(EMPTY_CARD);
  const [errors, setErrors] = useState<Partial<Record<CardField, string>>>({});
  const [busy, setBusy] = useState(false);
  /** Which card is centred: 0 is the new card, +1 the one to its right, -1 to its left. */
  const [at, setAt] = useState(0);
  const cardsRef = useRef<ScrollView>(null);
  const submitting = useRef(false);
  const nameRef = useRef<TextInput>(null);
  const numberRef = useRef<TextInput>(null);
  const monthRef = useRef<TextInput>(null);
  const yearRef = useRef<TextInput>(null);
  const cvvRef = useRef<TextInput>(null);

  useEffect(() => () => onBusyChange(false), []); // eslint-disable-line react-hooks/exhaustive-deps

  const pageWidth = Math.min(windowWidth, layoutWidth);
  const cardWidth = Math.min(s(CARD_WIDTH), pageWidth - gutter * 2, MAX_CARD_WIDTH);
  const gap = s(CARD_GAP);
  /** Room beside the centred card, filled by the edge of the kit's neighbouring card. */
  const peek = Math.max(0, (pageWidth - cardWidth) / 2 - gap);

  // The new card stays in the middle, as in the kit: saved cards go right, left, right, left…
  const right = savedCards.filter((_, index) => index % 2 === 0);
  const left = savedCards.filter((_, index) => index % 2 === 1).reverse();
  const step = cardWidth + gap;
  /** Dots on each side of the middle one; at least one, for the edge that always shows. */
  const sideDots = Math.max(1, right.length);

  const set = (key: CardField, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const submit = async () => {
    if (submitting.current) return;
    const found = cardErrors(form);
    setErrors(found);
    const first = (['name', 'number', 'month', 'year', 'cvv'] as const).find((key) => found[key]);
    if (first) {
      haptics.error();
      // The reason is under each field; go to the first one that needs fixing.
      ({ name: nameRef, number: numberRef, month: monthRef, year: yearRef, cvv: cvvRef })[first].current?.focus();
      return;
    }
    submitting.current = true;
    setBusy(true);
    onBusyChange(true);
    try {
      const result = await addCard(form, phone);
      setForm(EMPTY_CARD);
      if (!result.card) {
        haptics.warning();
        Toast.info('Your bank approved the card, but Razorpay didn’t save it. The ₹1 is being refunded.', 4);
        return;
      }
      haptics.success();
      Toast.success(result.refunded ? 'Card saved. Your ₹1 is being refunded.' : 'Card saved. Your ₹1 refund will follow.', 2.5);
      onAdded(result.card);
    } catch (error: any) {
      haptics.error();
      Toast.fail(error?.message || 'The card could not be saved. Please try again.', 4);
    } finally {
      submitting.current = false;
      setBusy(false);
      onBusyChange(false);
    }
  };

  const field = (key: CardField, label: string, props: TextInputProps, ref?: React.Ref<TextInput>) => (
    <View style={styles.field}>
      <TextInput
        ref={ref}
        value={form[key]}
        editable={!busy}
        placeholder={label}
        placeholderTextColor={muted}
        accessibilityLabel={errors[key] ? `${label}. ${errors[key]}` : label}
        autoCorrect={false}
        spellCheck={false}
        maxFontSizeMultiplier={1.5}
        style={[headingFace, styles.input, { color: ink, borderBottomColor: errors[key] ? colors.status.danger.text : rule, fontSize: fs(15), minHeight: Math.max(48, s(50)) }]}
        {...props}
      />
      {errors[key] ? (
        <Text accessibilityLiveRegion="polite" style={[headingFace, { color: colors.status.danger.text, fontSize: fs(11), marginTop: s(4) }]}>{errors[key]}</Text>
      ) : null}
    </View>
  );

  const typed = digitsOf(form.number);
  const expiry = form.month || form.year ? `${form.month.padStart(2, '0')}/${form.year || 'YY'}` : 'MM/YY';

  const savedFace = (card: SavedCard, offset: number) => (
    <Touchable
      key={card.id}
      disabled={busy}
      accessibilityLabel={`Pay with ${card.network ?? 'card'} ending ${card.last4 ?? 'unknown'}`}
      accessibilityHint="Long press to remove"
      onPress={() => { haptics.selection(); onChoose(card); }}
      onLongPress={() => onRemove(card)}
    >
      <CardFace
        offset={offset}
        width={cardWidth}
        brand={card.network}
        name={card.name ?? ''}
        expiry={card.expiryMonth && card.expiryYear ? `${String(card.expiryMonth).padStart(2, '0')}/${String(card.expiryYear).slice(-2)}` : ''}
        number={`•••• •••• •••• ${card.last4 ?? '••••'}`}
      />
    </Touchable>
  );

  return (
    <>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: s(24), paddingBottom: s(24) }}>
        <View style={[styles.column, { maxWidth: layoutWidth }]}>
          <Reveal style={{ alignItems: 'center', marginBottom: s(16), paddingHorizontal: gutter }}>
            <Text accessibilityRole="header" maxFontSizeMultiplier={1.4} style={[headingFace, { color: ink, fontSize: fs(18), letterSpacing: fs(18) * 0.22, textAlign: 'center' }]}>PAYMENT METHOD</Text>
            <DiamondRule color={muted} style={{ marginTop: s(6) }} />
          </Reveal>

          <ScrollView
            ref={cardsRef}
            horizontal
            keyboardShouldPersistTaps="handled"
            showsHorizontalScrollIndicator={false}
            decelerationRate="fast"
            snapToInterval={step}
            disableIntervalMomentum
            scrollEnabled={savedCards.length > 0}
            contentContainerStyle={{ gap }}
            onContentSizeChange={() => {
              // Saved cards arrived or changed: bring the new card back to the middle.
              cardsRef.current?.scrollTo({ x: left.length * step, animated: false });
              setAt(0);
            }}
            onScroll={(event) => {
              const next = Math.round(event.nativeEvent.contentOffset.x / step) - left.length;
              setAt(Math.min(right.length, Math.max(-left.length, next)));
            }}
            scrollEventThrottle={32}
          >
            <CardEdge offset={-left.length - 1} side="left" width={peek} cardWidth={cardWidth} />
            {left.map((card, index) => savedFace(card, index - left.length))}
            <CardFace
              offset={0}
              width={cardWidth}
              brand={cardBrand(typed)}
              name={form.name.trim() || 'Name On Card'}
              expiry={expiry}
              number={previewNumber(form.number)}
              label="New card preview"
            />
            {right.map((card, index) => savedFace(card, index + 1))}
            <CardEdge offset={right.length + 1} side="right" width={peek} cardWidth={cardWidth} />
          </ScrollView>

          <View
            accessible={savedCards.length > 0}
            accessibilityLabel={savedCards.length > 0 ? `Card ${at + left.length + 1} of ${savedCards.length + 1}` : undefined}
            style={[styles.dots, { marginTop: s(14) }]}
          >
            {Array.from({ length: sideDots * 2 + 1 }, (_, index) => index - sideDots).map((offset) => (
              <Diamond key={offset} color={offset === at ? accent : muted} filled={offset === at} />
            ))}
          </View>

          <View style={{ paddingHorizontal: gutter, marginTop: s(12), gap: s(16) }}>
            {at !== 0 ? (
              <Text style={[headingFace, { color: muted, fontSize: fs(11), textAlign: 'center' }]}>Tap the card to pay with it. Press and hold to remove it.</Text>
            ) : null}
            {field('name', 'Name On Card', {
              onChangeText: (value) => set('name', value),
              autoCapitalize: 'words',
              autoComplete: 'cc-name',
              textContentType: 'creditCardName',
              maxLength: 60,
              returnKeyType: 'next',
              onSubmitEditing: () => numberRef.current?.focus(),
            }, nameRef)}
            {field('number', 'Card Number', {
              onChangeText: (value) => set('number', formatCardNumber(value)),
              keyboardType: 'number-pad',
              autoComplete: 'cc-number',
              textContentType: 'creditCardNumber',
              maxLength: 23,
            }, numberRef)}
            <View style={{ flexDirection: 'row', gap: s(24), alignItems: 'flex-start' }}>
              {field('month', 'Exp Month', {
                onChangeText: (value) => {
                  const month = digitsOf(value).slice(0, 2);
                  set('month', month);
                  if (month.length === 2) yearRef.current?.focus();
                },
                keyboardType: 'number-pad',
                autoComplete: 'cc-exp-month',
                textContentType: 'creditCardExpirationMonth',
                accessibilityHint: 'Two digits, 01 to 12',
                maxLength: 2,
              }, monthRef)}
              {field('year', 'Exp Year', {
                onChangeText: (value) => {
                  const year = formatYear(value);
                  set('year', year);
                  if (year.length === 2 && digitsOf(value) !== '20') cvvRef.current?.focus();
                },
                keyboardType: 'number-pad',
                autoComplete: 'cc-exp-year',
                textContentType: 'creditCardExpirationYear',
                accessibilityHint: 'Last two digits of the year',
                maxLength: 4,
              }, yearRef)}
            </View>
            {field('cvv', 'CVV', {
              onChangeText: (value) => set('cvv', digitsOf(value).slice(0, cvvLength(form.number))),
              keyboardType: 'number-pad',
              secureTextEntry: true,
              autoComplete: 'cc-csc',
              textContentType: 'creditCardSecurityCode',
              maxLength: 4,
            }, cvvRef)}
            <Text style={[headingFace, { color: muted, fontSize: fs(11), lineHeight: fs(11) * 1.5 }]}>
              By tapping ADD CARD you agree to save this card with Razorpay for future payments. Your bank will ask you to approve ₹1 to verify it, which we refund. eco never stores your card number or CVV.
            </Text>
          </View>
        </View>
      </ScrollView>
      {renderBar({ icon: 'add', label: busy ? 'VERIFYING' : 'ADD CARD', busy, a11y: 'Add card. Charges 1 rupee to verify it, then refunds it', onPress: () => void submit() })}
    </>
  );
}

/** The number as it is typed, with dots for the digits still to come. */
function previewNumber(number: string) {
  const digits = digitsOf(number);
  // Amex and Diners are shorter and grouped differently, so they show only what is typed.
  if (/^3/.test(digits) || digits.length >= 16) return formatCardNumber(digits);
  return (digits.padEnd(16, '•').match(/.{4}/g) ?? []).join(' ');
}

/** The rounded edge of a neighbouring card at the side of the page. Decoration only: it holds no card. */
function CardEdge({ offset, side, width, cardWidth }: { offset: number; side: 'left' | 'right'; width: number; cardWidth: number }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={{ width, height: cardWidth * CARD_RATIO, overflow: 'hidden' }}
    >
      <LinearGradient
        colors={faceAt(offset)}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={{ position: 'absolute', top: 0, bottom: 0, [side === 'left' ? 'right' : 'left']: 0, width: cardWidth, borderRadius: 16 * (cardWidth / CARD_WIDTH) }}
      />
    </View>
  );
}

/** One card, laid out as in the kit: network top right, then name and expiry over the number. */
function CardFace({ offset, width, brand, name, expiry, number, label }: {
  offset: number;
  width: number;
  brand: string | null;
  name: string;
  expiry: string;
  number: string;
  label?: string;
}) {
  const scale = width / CARD_WIDTH;
  const line = [headingFace, { color: '#FFFFFF', fontSize: 16 * scale }];
  return (
    <LinearGradient
      accessible={!!label}
      accessibilityLabel={label}
      colors={faceAt(offset)}
      start={{ x: 0, y: 0.5 }}
      end={{ x: 1, y: 0.5 }}
      style={{ width, height: width * CARD_RATIO, borderRadius: 16 * scale, paddingVertical: 12 * scale, paddingHorizontal: (offset === 0 ? 12 : SIDE_INSET) * scale, justifyContent: 'space-between' }}
    >
      <View style={{ alignItems: 'flex-end', minHeight: 32 * scale }}>
        {brand && /master/i.test(brand) ? (
          <Image source={require('../../../assets/images/payment/mastercard.svg')} style={{ width: 52.15 * scale, height: 32 * scale }} contentFit="contain" accessibilityLabel="Mastercard" />
        ) : (
          <Text maxFontSizeMultiplier={1.1} style={[line, { letterSpacing: 1 }]}>{(brand ?? '').toUpperCase()}</Text>
        )}
      </View>
      <View style={{ gap: 8 * scale, paddingBottom: 6 * scale }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 * scale }}>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.1} style={[line, { flexShrink: 1 }]}>{name}</Text>
          <Text maxFontSizeMultiplier={1.1} style={line}>{expiry}</Text>
        </View>
        <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1} style={[line, { fontSize: 18 * scale, letterSpacing: 1 }]}>{number}</Text>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  column: { width: '100%', alignSelf: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  field: { flex: 1, minWidth: 0 },
  input: { borderBottomWidth: StyleSheet.hairlineWidth * 2, paddingVertical: 10, paddingHorizontal: 0 },
});
