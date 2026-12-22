import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EcoLogo, headingFace, useEditorialLayout } from '@/components/home/editorial/primitives';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { useCart } from '@/context/cart-context';
import { useAppTheme } from '@/theme';

/** The kit header as checkout shows it: back, eco, bag. Used by the order screens. */
export function KitHeader({ backLabel, onBack }: { backLabel: string; onBack: () => void }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const { cartCount } = useCart();
  const { s } = useEditorialLayout();
  const { header, logo, accent } = colors.editorial;

  return (
    <View style={{ backgroundColor: header, paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }}>
      <View style={[styles.bar, { height: Math.max(48, s(48)) }]}>
        <Touchable accessibilityRole="button" accessibilityLabel={backLabel} activeOpacity={0.6} onPress={onBack} style={[styles.icon, { left: s(28) - 24 }]}>
          <Ionicons name="arrow-back-outline" size={Math.max(22, s(23))} color={logo} />
        </Touchable>
        <EcoLogo scale={0.76} />
        <Touchable
          accessibilityRole="button"
          accessibilityLabel={cartCount > 0 ? `Open bag, ${cartCount} ${cartCount === 1 ? 'item' : 'items'}` : 'Open bag'}
          activeOpacity={0.6}
          onPress={() => router.push('/bag')}
          style={[styles.icon, { right: s(35) - 24 }]}
        >
          <Ionicons name="bag-outline" size={Math.max(20, s(21))} color={logo} />
          {cartCount > 0 ? (
            <View style={[styles.badge, { backgroundColor: accent }]}>
              <Text maxFontSizeMultiplier={1} style={[headingFace, { color: '#FFFFFF', fontSize: 10 }]}>{cartCount > 99 ? '99+' : cartCount}</Text>
            </View>
          ) : null}
        </Touchable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { alignItems: 'center', justifyContent: 'center' },
  icon: { position: 'absolute', top: 0, bottom: 0, width: 48, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 5, right: 3, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
});
