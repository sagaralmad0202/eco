import { Poppins_400Regular } from '@expo-google-fonts/poppins/400Regular';
import { Poppins_500Medium } from '@expo-google-fonts/poppins/500Medium';
import { Poppins_600SemiBold } from '@expo-google-fonts/poppins/600SemiBold';
import { Poppins_700Bold } from '@expo-google-fonts/poppins/700Bold';

import { fontFamily } from './typography';

/**
 * Every font the app loads before first paint (passed to `useFonts` in the root layout).
 * Poppins is imported per weight: the package root would bundle all 18 faces (~2.8 MB);
 * these four are ~620 KB.
 */
export const appFonts = {
  [fontFamily.regular]: Poppins_400Regular,
  [fontFamily.medium]: Poppins_500Medium,
  [fontFamily.semibold]: Poppins_600SemiBold,
  [fontFamily.bold]: Poppins_700Bold,
  /** Ant Design's outline icon font, used by antd <Icon />. */
  antoutline: require('@ant-design/icons-react-native/fonts/antoutline.ttf'),
};
