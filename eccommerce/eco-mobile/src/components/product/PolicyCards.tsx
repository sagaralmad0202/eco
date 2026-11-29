import { useContext } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { font, typography } from '@/theme';
import { Ionicons } from '@expo/vector-icons';
import { ThemeContext } from '@ant-design/react-native/lib/style';

const TRUST_PERKS = [
  {
    icon: 'cube-outline' as const,
    title: 'Free Shipping',
    desc: 'Complimentary delivery on orders over ₹50',
  },
  {
    icon: 'refresh-outline' as const,
    title: '30-Day Free Returns',
    desc: 'Hassle-free exchanges & returns guaranteed',
  },
  {
    icon: 'shield-checkmark-outline' as const,
    title: 'Authenticity Guarantee',
    desc: '100% verified genuine brand product',
  },
  {
    icon: 'lock-closed-outline' as const,
    title: 'Secure Checkout',
    desc: 'Encrypted end-to-end payment protection',
  },
];

export default function PolicyCards() {
  const ui = useContext(ThemeContext);

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: ui.fill_tap,
          borderColor: ui.border_color_base,
          borderRadius: ui.radius_md,
        },
      ]}
    >
      <View style={styles.grid}>
        {TRUST_PERKS.map((item, index) => (
          <View key={index} style={styles.perkItem}>
            <View
              style={[
                styles.iconWrap,
                {
                  backgroundColor: ui.fill_base,
                  borderColor: ui.border_color_base,
                },
              ]}
            >
              <Ionicons name={item.icon} size={18} color={ui.color_text_base} />
            </View>
            <View style={styles.textWrap}>
              <Text style={[styles.title, { color: ui.color_text_base }]}>{item.title}</Text>
              <Text style={[styles.desc, { color: ui.color_text_caption }]}>
                {item.desc}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    padding: 16,
  },
  grid: {
    gap: 14,
  },
  perkItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...typography.bodySmall,
    ...font('semibold'),
  },
  desc: {
    ...typography.caption,
  },
});
