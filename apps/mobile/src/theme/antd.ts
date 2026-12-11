import type { Theme as AntdTheme } from '@ant-design/react-native/lib/style';
import { StyleSheet } from 'react-native';

import { palette } from './palette';
import type { AppTheme } from './theme';

/**
 * Ant Design (React Native) theme generated from eco tokens. Every antd token is set,
 * so antd components (Button, Toast, ActionSheet, Modal, InputItem, Badge, Card…) match
 * the rest of the app in both colour schemes. Typography reaches antd through the
 * Metro alias described in `antd-react-native.js`.
 */
export function createAntdTheme(theme: AppTheme): AntdTheme {
  const { colors: c, isDark, radius, shape, spacing, layout } = theme;

  const antdTheme: AntdTheme = {
    // Text
    color_text_base: c.text.primary,
    color_text_base_inverse: c.text.inverse,
    color_text_placeholder: c.text.tertiary,
    color_text_disabled: c.text.disabled,
    color_text_caption: c.text.secondary,
    color_text_paragraph: c.text.secondary,
    color_link: c.text.link,
    color_icon_base: c.icon.tertiary,

    // Fills (screens also read fill_tap as a subtle fill; antd's own pressed state uses it at 30% alpha)
    fill_body: c.background.canvas,
    fill_base: c.surface.default,
    fill_tap: c.surface.muted,
    fill_disabled: c.surface.disabled,
    fill_mask: c.overlay.scrim,
    fill_grey: c.surface.muted,

    // Brand & status
    brand_primary: c.action.primary,
    brand_primary_tap: c.action.primaryPressed,
    brand_success: c.status.success.solid,
    brand_warning: c.status.warning.solid,
    brand_error: c.status.danger.solid,
    brand_important: c.commerce.badgeSale,

    // Borders
    border_color_base: c.border.default,
    border_color_thin: c.border.subtle,
    border_width_sm: StyleSheet.hairlineWidth,
    border_width_md: 1,
    border_width_lg: 2,

    // Type sizes (antd's names: "caption" is its primary list text, not a caption)
    font_size_icontext: 11,
    font_size_caption_sm: 12,
    font_size_base: 14,
    font_size_subhead: 15,
    font_size_caption: 16,
    font_size_heading: 16,

    // Shape & spacing (antd md = buttons, cards, modals; lg = toast)
    radius_xs: radius.xs,
    radius_sm: radius.sm,
    radius_md: shape.tile,
    radius_lg: shape.card,
    h_spacing_sm: spacing.xs,
    h_spacing_md: spacing.sm,
    h_spacing_lg: spacing.lg,
    v_spacing_xs: spacing.xs,
    v_spacing_sm: spacing.sm,
    v_spacing_md: spacing.md,
    v_spacing_lg: spacing.lg,
    v_spacing_xl: spacing['2xl'],

    // Icons
    icon_size_xxs: 14,
    icon_size_xs: 16,
    icon_size_sm: 20,
    icon_size_md: 22,
    icon_size_lg: 36,

    // Buttons (small antd buttons keep a 44pt touch target — they double as chips)
    button_height: 48,
    button_font_size: 15,
    button_height_sm: layout.minTouchTarget,
    button_font_size_sm: 13,
    primary_button_fill: c.action.primary,
    primary_button_fill_tap: c.action.primaryPressed,
    ghost_button_color: c.action.primary,
    ghost_button_fill_tap: `${c.action.primary}99`,
    warning_button_fill: c.status.danger.solid,
    warning_button_fill_tap: palette.red[700],
    link_button_font_size: 15,

    // Overlays
    actionsheet_item_height: 52,
    actionsheet_item_font_size: 16,
    modal_font_size_heading: 18,
    modal_button_font_size: 16,
    modal_button_height: 50,
    toast_fill: isDark ? 'rgba(245, 242, 238, 0.96)' : 'rgba(17, 17, 17, 0.92)',
    tooltip_dark: isDark ? 'rgba(245, 242, 238, 0.96)' : 'rgba(17, 17, 17, 0.94)',
    tooltip_border_radius: 10,
    tooltip_arrow_size: 8,

    // Lists, tabs, search
    list_item_height_sm: 40,
    list_item_height: 52,
    tabs_height: 44,
    tabs_font_size_heading: 14,
    tab_bar_fill: c.surface.default,
    tab_bar_height: 56,
    search_bar_fill: c.background.canvas,
    search_bar_height: 48,
    search_bar_input_height: 36,
    search_bar_font_size: 14,
    search_color_icon: c.icon.tertiary,

    // Form controls & feedback
    notice_bar_fill: c.status.warning.surface,
    notice_bar_height: 36,
    checkbox_fill_disabled: c.surface.disabled,
    checkbox_border: c.border.strong,
    checkbox_border_disabled: c.border.default,
    switch_unchecked: c.border.strong,
    switch_unchecked_disabled: `${c.border.strong}66`,
    tag_height: 26,
    tag_small_height: 18,
    picker_header_height: 48,
    picker_item_height: 40,
    prefix_width: 65,
    prefix_padding: 6,
    extra_max_width: '70%',

    // Stacking
    toast_zindex: 1999,
    action_sheet_zindex: 1000,
    popup_zindex: 999,
    modal_zindex: 999,
    tooltip_zindex: 999,
    switch_inner_zindex: -1,
  };

  if (__DEV__) assertAlphaSafe(antdTheme);
  return antdTheme;
}

/**
 * antd derives pressed/disabled colours by appending a hex alpha ("#111111" + "4D").
 * Those tokens must be 6-digit hex, otherwise buttons silently lose their colours.
 */
const ALPHA_SUFFIXED_TOKENS = [
  'color_text_base',
  'color_text_base_inverse',
  'brand_primary',
  'fill_tap',
  'primary_button_fill_tap',
  'warning_button_fill_tap',
] as const;

function assertAlphaSafe(antdTheme: AntdTheme) {
  for (const key of ALPHA_SUFFIXED_TOKENS) {
    if (!/^#[0-9a-f]{6}$/i.test(antdTheme[key])) {
      console.error(`[theme] antd token "${key}" must be 6-digit hex, got "${antdTheme[key]}"`);
    }
  }
}
