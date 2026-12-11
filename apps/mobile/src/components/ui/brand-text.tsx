import { createContext, use, type ComponentPropsWithRef } from 'react';
import {
  Platform,
  StyleSheet,
  Text as RNText,
  TextInput as RNTextInput,
  type StyleProp,
  type TextStyle,
} from 'react-native';

import { familyForWeight, fontFamily, isBrandFamily, maxFontScaleForSize } from '@/theme/typography';

/**
 * Low-level text primitives that render in Poppins. They behave exactly like React
 * Native's Text/TextInput, except:
 * - `fontWeight` selects the matching Poppins face (and is then dropped, so Android never
 *   falls back to Roboto and web never synthesises bold);
 * - root text defaults to Poppins Regular, nested text inherits its parent's face;
 * - non-brand families (icon fonts, monospace) are left untouched;
 * - Android's extra font padding is removed so text centres like it does on iOS;
 * - Dynamic Type gets a size-based cap unless the caller sets `maxFontSizeMultiplier`.
 *
 * App code uses `Text` / `TextInput` from `@/components/ui/text`. These primitives are
 * also what Ant Design renders through (see `src/theme/antd-react-native.js`).
 */

/** Face of the nearest BrandText ancestor; null at the root of a text tree. */
const InheritedFamily = createContext<string | null>(null);

const IS_ANDROID = Platform.OS === 'android';

function withBrandFace(flat: TextStyle, family: string): TextStyle {
  const { fontWeight: _resolvedIntoFamily, ...rest } = flat;
  return IS_ANDROID ? { includeFontPadding: false, ...rest, fontFamily: family } : { ...rest, fontFamily: family };
}

function resolveTextStyle(
  style: StyleProp<TextStyle>,
  inherited: string | null,
): { style: StyleProp<TextStyle>; family: string; fontSize: number | undefined } {
  const flat: TextStyle = StyleSheet.flatten(style) ?? {};
  const explicit = flat.fontFamily;
  const weight = flat.fontWeight;
  const fontSize = flat.fontSize;

  if (explicit && !isBrandFamily(explicit)) return { style, family: explicit, fontSize };
  if (!explicit && inherited) {
    // Inside icon/monospace text, or nested text that doesn't change weight: inherit.
    if (!isBrandFamily(inherited) || weight == null) return { style, family: inherited, fontSize };
  }

  const family = weight != null ? familyForWeight(weight) : explicit ?? fontFamily.regular;
  return { style: withBrandFace(flat, family), family, fontSize };
}

export type BrandTextProps = ComponentPropsWithRef<typeof RNText>;

export function BrandText({ style, maxFontSizeMultiplier, ...props }: BrandTextProps) {
  const inherited = use(InheritedFamily);
  const resolved = resolveTextStyle(style, inherited);
  return (
    <InheritedFamily value={resolved.family}>
      <RNText
        {...props}
        // Nested text inherits its parent's cap; only root text needs one.
        maxFontSizeMultiplier={maxFontSizeMultiplier ?? (inherited ? undefined : maxFontScaleForSize(resolved.fontSize))}
        style={resolved.style}
      />
    </InheritedFamily>
  );
}

export type BrandTextInputProps = ComponentPropsWithRef<typeof RNTextInput>;

export function BrandTextInput({ style, ...props }: BrandTextInputProps) {
  const flat: TextStyle = StyleSheet.flatten(style) ?? {};
  if (flat.fontFamily && !isBrandFamily(flat.fontFamily)) {
    return <RNTextInput {...props} style={style} />;
  }
  const family = flat.fontWeight != null ? familyForWeight(flat.fontWeight) : flat.fontFamily ?? fontFamily.regular;
  return <RNTextInput {...props} style={withBrandFace(flat, family)} />;
}
