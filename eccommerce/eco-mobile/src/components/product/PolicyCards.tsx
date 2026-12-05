import { useContext } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { font, typography } from '@/theme';
import { Ionicons } from '@expo/vector-icons';
import { ThemeContext } from '@ant-design/react-native/lib/style';

// The same four cards as the web product page (eccommerce/src/components/product/PolicyCards.jsx).
// Only promises the store actually keeps: amounts come from the cart quote, and there is no
// returns-policy setting yet (constants/store-policy.ts).
const TRUST_PERKS = [
  {
    icon: 'cube-outline' as const,
    title: 'Shipping charges',
    desc: 'Shown before payment',
  },
  {
    icon: 'refresh-outline' as const,
    title: 'Returns & exchanges',
    desc: 'Contact us about eligibility',
  },
  {
    icon: 'receipt-outline' as const,
    title: 'Order status',
    desc: 'View updates in My Orders',
  },
  {
    icon: 'card-outline' as const,
    title: 'Payment options',
    desc: 'Shown at checkout',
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
