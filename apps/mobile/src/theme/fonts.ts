import { Poppins_400Regular } from '@expo-google-fonts/poppins/400Regular';
import { Poppins_500Medium } from '@expo-google-fonts/poppins/500Medium';
import { Poppins_600SemiBold } from '@expo-google-fonts/poppins/600SemiBold';
import { Poppins_700Bold } from '@expo-google-fonts/poppins/700Bold';
import { BodoniModa_700Bold } from '@expo-google-fonts/bodoni-moda/700Bold';
import { BodoniModa_400Regular_Italic } from '@expo-google-fonts/bodoni-moda/400Regular_Italic';
import { BodoniModa_700Bold_Italic } from '@expo-google-fonts/bodoni-moda/700Bold_Italic';
import { BodoniModa_900Black } from '@expo-google-fonts/bodoni-moda/900Black';
import { BodoniModa_800ExtraBold_Italic } from '@expo-google-fonts/bodoni-moda/800ExtraBold_Italic';
import { TenorSans_400Regular } from '@expo-google-fonts/tenor-sans/400Regular';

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
  /** HiFashion kit faces for the home page: italic serif headlines and tracked headings. */
  BodoniModa_400Regular_Italic,
  BodoniModa_700Bold,
  BodoniModa_700Bold_Italic,
  BodoniModa_800ExtraBold_Italic,
  BodoniModa_900Black,
  TenorSans_400Regular,
  /** Ant Design's outline icon font, used by antd <Icon />. */
  antoutline: require('@ant-design/icons-react-native/fonts/antoutline.ttf'),
};
