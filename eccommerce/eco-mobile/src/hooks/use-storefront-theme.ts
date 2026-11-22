import { useContext, useMemo } from 'react';
import { ThemeContext as AntThemeContext } from '@ant-design/react-native/lib/style';
import { useTheme } from '@/hooks/use-theme';

/** Shared Ant Design tokens for the home and shop storefronts. */
export function useStorefrontTheme() {
  const theme = useTheme();
  const isLight = theme.background === '#F8F7F4';
  const inheritedAntTheme = useContext(AntThemeContext);
  return useMemo(() => ({
    ...inheritedAntTheme,
    brand_primary: theme.text,
    brand_primary_tap: isLight ? '#303033' : '#DEDEE3',
    primary_button_fill: theme.text,
    primary_button_fill_tap: isLight ? '#303033' : '#DEDEE3',
    ghost_button_color: theme.text,
    color_text_base: theme.text,
    color_text_base_inverse: theme.backgroundElement,
    color_text_caption: isLight ? '#68686B' : '#AFB2BA',
    border_color_base: isLight ? '#E6E6E2' : '#38393E',
    fill_base: theme.backgroundElement,
    fill_tap: isLight ? '#F4F4F2' : '#303137',
    font_size_base: 14,
    font_size_caption: 12,
    font_size_subhead: 15,
    font_size_heading: 20,
    radius_sm: 8,
    radius_md: 16,
    radius_lg: 20,
    h_spacing_sm: 4,
    h_spacing_md: 8,
    h_spacing_lg: 16,
    v_spacing_sm: 8,
    v_spacing_md: 12,
    v_spacing_lg: 16,
    v_spacing_xl: 24,
    button_height: 48,
    button_height_sm: 44,
    button_font_size: 14,
    button_font_size_sm: 13,
  }), [inheritedAntTheme, isLight, theme]);
}
