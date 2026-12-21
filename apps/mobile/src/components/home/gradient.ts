import type { ViewStyle } from 'react-native';

/**
 * A linear gradient background, drawn natively by React Native (New Architecture), so Home's
 * campaign surfaces need no extra gradient package. Same syntax as CSS `linear-gradient`.
 *
 *   <View style={[styles.card, gradient(colors.promo.start, colors.promo.end)]} />
 */
export function gradient(start: string, end: string, angle = '135deg'): ViewStyle {
  return {
    backgroundColor: start, // Shown if a platform can't draw the gradient.
    experimental_backgroundImage: `linear-gradient(${angle}, ${start}, ${end})`,
  } as ViewStyle;
}
