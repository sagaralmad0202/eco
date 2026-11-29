import type { ComponentRef } from 'react';
import { Platform, type Text as RNText, type TextInput as RNTextInput, type TextStyle } from 'react-native';

import { useAppTheme, type ColorTokens, type FontWeightName, type TypographyVariant } from '@/theme';

import { BrandText, BrandTextInput, type BrandTextInputProps, type BrandTextProps } from './brand-text';

/** Instance types, so refs read naturally: `useRef<TextInput>(null)`. */
export type Text = ComponentRef<typeof RNText>;
export type TextInput = ComponentRef<typeof RNTextInput>;

export type TextTone =
  | 'primary'
  | 'secondary'
  | 'tertiary'
  | 'disabled'
  | 'inverse'
  | 'accent'
  | 'onPrimary'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'sale';

function toneColor(colors: ColorTokens, tone: TextTone): string {
  switch (tone) {
    case 'success':
    case 'warning':
    case 'danger':
    case 'info':
      return colors.status[tone].text;
    case 'sale':
      return colors.commerce.salePrice;
    case 'onPrimary':
      return colors.action.onPrimary;
    default:
      return colors.text[tone];
  }
}

export type TextProps = BrandTextProps & {
  /** Role in the type scale. Without a variant, Text keeps React Native's behaviour (brand font only). */
  variant?: TypographyVariant;
  /** Semantic colour. Defaults to `primary` when a variant is set. */
  tone?: TextTone;
  /** Use a different Poppins weight than the variant's. */
  weight?: FontWeightName;
  align?: TextStyle['textAlign'];
};

/**
 * The eco text component.
 *
 *   <Text variant="title">New arrivals</Text>
 *   <Text variant="caption" tone="tertiary">Free returns within 30 days</Text>
 *   <Text variant="price" tone="sale">₹85.00</Text>
 */
export function Text({ variant, tone, weight, align, style, maxFontSizeMultiplier, ...props }: TextProps) {
  const theme = useAppTheme();
  const color = tone ? toneColor(theme.colors, tone) : variant ? theme.colors.text.primary : undefined;

  return (
    <BrandText
      maxFontSizeMultiplier={maxFontSizeMultiplier ?? (variant ? theme.maxFontScale[variant] : undefined)}
      style={[
        variant ? theme.typography[variant] : null,
        color ? { color } : null,
        weight ? { fontFamily: theme.fontFamily[weight] } : null,
        align ? { textAlign: align } : null,
        style,
      ]}
      {...props}
    />
  );
}

export type TextInputProps = BrandTextInputProps;

/**
 * Text input with eco defaults: Poppins, on-theme text and placeholder colours, brand
 * caret and selection, and a keyboard that matches the colour scheme. All overridable.
 */
export function TextInput({
  style,
  placeholderTextColor,
  selectionColor,
  cursorColor,
  selectionHandleColor,
  keyboardAppearance,
  ...props
}: TextInputProps) {
  const { colors, isDark } = useAppTheme();

  return (
    <BrandTextInput
      placeholderTextColor={placeholderTextColor ?? colors.text.tertiary}
      // iOS tints the highlight itself; Android paints selectionColor as-is, so it must be translucent.
      selectionColor={selectionColor ?? (Platform.OS === 'ios' ? colors.text.primary : colors.selection)}
      cursorColor={cursorColor ?? colors.text.primary}
      selectionHandleColor={selectionHandleColor ?? colors.text.primary}
      keyboardAppearance={keyboardAppearance ?? (isDark ? 'dark' : 'light')}
      style={[{ color: colors.text.primary }, style]}
      {...props}
    />
  );
}
