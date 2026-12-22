import { Image, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { EditorialPage } from '@/components/editorial/editorial-page';
import { KitIcon } from '@/components/home/editorial/kit-icon';
import { headingFace, useEditorialLayout } from '@/components/home/editorial/primitives';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { useAppTheme } from '@/theme';

/** The kit's 404: a link that opens no screen lands here. */
export default function NotFoundScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { s, fs, gutter } = useEditorialLayout();
  const { ink, button, onButton } = colors.editorial;

  return (
    <EditorialPage white>
      <View style={[styles.centre, { paddingHorizontal: gutter, paddingTop: s(33.75), paddingBottom: s(64) }]}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} style={[headingFace, styles.text, { color: ink, fontSize: fs(18), lineHeight: fs(40), letterSpacing: s(4) }]}>
          PAGE NOT FOUND
        </Text>
        <Image accessible={false} source={require('@/assets/images/editorial/dress-form.png')} tintColor="#A8715A" style={{ width: s(50), height: s(50), marginTop: s(55.2) }} />
        <Text style={[headingFace, styles.text, { color: ink, fontSize: fs(18), lineHeight: fs(28), minHeight: s(84), marginTop: s(22.6), maxWidth: s(272) }]}>
          We can’t find the page you’re looking for. Let’s go back to the
        </Text>
        <Touchable
          accessibilityRole="button"
          accessibilityLabel="Home page"
          activeOpacity={0.85}
          hitSlop={{ top: 6, bottom: 6 }}
          onPress={() => router.replace('/')}
          style={[styles.button, { backgroundColor: button, marginTop: s(7.4), paddingHorizontal: s(30), minHeight: s(40), gap: s(8) }]}
        >
          <KitIcon name="arrow-left" size={s(24)} color={onButton} />
          <Text style={[headingFace, { color: onButton, fontSize: fs(16), lineHeight: fs(24) }]}>HOME PAGE</Text>
        </Touchable>
      </View>
    </EditorialPage>
  );
}

const styles = StyleSheet.create({
  centre: { alignItems: 'center' },
  text: { textAlign: 'center' },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
});
