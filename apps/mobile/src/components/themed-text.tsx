import { StyleSheet } from 'react-native';

import { Text, type TextProps } from '@/components/ui/text';
import type { ThemeColor } from '@/constants/theme';
import { monoFontFamily, type TypographyVariant } from '@/theme';

export type ThemedTextProps = Omit<TextProps, 'variant' | 'tone'> & {
  type?: 'default' | 'title' | 'small' | 'smallBold' | 'subtitle' | 'link' | 'linkPrimary' | 'code';
  themeColor?: ThemeColor;
};

const VARIANT: Record<NonNullable<ThemedTextProps['type']>, TypographyVariant> = {
  default: 'bodyLarge',
  title: 'displayLarge',
  subtitle: 'display',
  small: 'body',
  smallBold: 'body',
  link: 'body',
  linkPrimary: 'body',
  code: 'caption',
};

/** @deprecated Template-era wrapper — use `Text` from `@/components/ui/text`. */
export function ThemedText({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) {
  return (
    <Text
      variant={VARIANT[type]}
      tone={type === 'linkPrimary' ? 'accent' : themeColor === 'textSecondary' ? 'secondary' : 'primary'}
      weight={type === 'smallBold' ? 'semibold' : undefined}
      style={[type === 'link' && styles.link, type === 'code' && styles.code, style]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  link: { textDecorationLine: 'underline' },
  code: { fontFamily: monoFontFamily },
});
