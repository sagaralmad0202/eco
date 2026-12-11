import React, { useContext, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { font, typography } from '@/theme';
import { Ionicons } from '@expo/vector-icons';
import { ThemeContext } from '@ant-design/react-native/lib/style';
import { ORDER_STATUS_NOTE, RETURNS_DETAIL, RETURNS_NOTE, SHIPPING_NOTE } from '@/constants/store-policy';

interface ProductAccordionProps {
  /** The supplier's care instructions, when given. */
  careInstructions?: string | null;
}

export default function ProductAccordion({ careInstructions }: ProductAccordionProps) {
  const ui = useContext(ThemeContext);
  const [openStates, setOpenStates] = useState<Record<string, boolean>>({
    'Shipping & Delivery': false,
    'Returns & Exchanges': false,
    'Care & Maintenance': false,
  });

  const toggle = (title: string) => {
    setOpenStates((prev) => ({ ...prev, [title]: !prev[title] }));
  };

  // Never guess care: a wrong instruction can ruin a garment.
  const careText = careInstructions?.trim() || 'Follow the care label sewn into the garment.';

  const sections = [
    {
      title: 'Shipping & delivery',
      icon: 'airplane-outline' as const,
      content: [`• ${SHIPPING_NOTE}`, `• ${ORDER_STATUS_NOTE}`],
    },
    {
      title: 'Returns & exchanges',
      icon: 'swap-horizontal-outline' as const,
      content: [`• ${RETURNS_NOTE} ${RETURNS_DETAIL}`],
    },
    {
      title: 'Care & Maintenance',
      icon: 'sparkles-outline' as const,
      content: [careText],
    },
  ];

  return (
    <View style={styles.container}>
      {sections.map((item) => {
        const isOpen = !!openStates[item.title];
        return (
          <View
            key={item.title}
            style={[
              styles.itemWrap,
              {
                backgroundColor: ui.fill_base,
                borderColor: ui.border_color_base,
                borderRadius: ui.radius_md,
              },
            ]}
          >
            <Touchable
              accessibilityRole="button"
              accessibilityState={{ expanded: isOpen }}
              style={styles.headerBtn}
              onPress={() => toggle(item.title)}
              activeOpacity={0.75}
            >
              <View style={styles.headerLeft}>
                <Ionicons name={item.icon} size={18} color={ui.color_text_caption} />
                <Text style={[styles.itemTitle, { color: ui.color_text_base }]}>
                  {item.title}
                </Text>
              </View>
              <Ionicons
                name={isOpen ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={ui.color_text_caption}
              />
            </Touchable>

            {isOpen && (
              <View style={[styles.contentBox, { borderTopColor: ui.border_color_base }]}>
                {item.content.map((paragraph, idx) => (
                  <Text
                    key={idx}
                    style={[styles.contentText, { color: ui.color_text_caption }]}
                  >
                    {paragraph}
                  </Text>
                ))}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  itemWrap: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  headerBtn: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  headerLeft: {
    flex: 1,
    marginRight: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  itemTitle: {
    ...typography.label,
    ...font('semibold'),
    flexShrink: 1,
  },
  contentBox: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
    borderTopWidth: 1,
    gap: 8,
  },
  contentText: {
    ...typography.bodySmall,
  },
});
