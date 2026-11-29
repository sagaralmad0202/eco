import { ThemeContext as AntThemeContext } from '@ant-design/react-native/lib/style';
import { useContext } from 'react';

/**
 * Ant Design tokens for the active colour scheme — generated from eco tokens in
 * `@/theme/antd` and provided once at the root. Screens that read antd token names
 * (`ui.fill_base`, `ui.color_text_caption`…) get on-brand values from here.
 */
export function useStorefrontTheme() {
  return useContext(AntThemeContext);
}
