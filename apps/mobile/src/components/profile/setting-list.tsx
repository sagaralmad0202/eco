import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { headingFace, useEditorialLayout } from '@/components/home/editorial/primitives';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { useAppTheme } from '@/theme';

export type SettingRow = {
  title: string;
  /** Smaller lines under the title. */
  lines?: string[];
  route?: Href;
  onPress?: () => void;
  danger?: boolean;
  disabled?: boolean;
};

/** The kit's Setting list (Figma 417:615, "Setting"): a title, its details and a chevron, ruled with hairlines. */
export function SettingList({ rows }: { rows: SettingRow[] }) {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const { ink, body, muted, rule } = colors.editorial;
  return (
    <View>
      {rows.map(({ title, lines = [], route, onPress, danger, disabled }, index) => (
        <Touchable
          key={title}
          accessibilityRole="button"
          accessibilityLabel={[title, ...lines].join(', ')}
          accessibilityState={{ disabled: Boolean(disabled) }}
          activeOpacity={0.6}
          disabled={disabled}
          onPress={onPress ?? (() => { if (route) router.push(route); })}
          style={[styles.row, { minHeight: 56, gap: s(12), paddingVertical: s(16), paddingHorizontal: s(16), borderTopColor: rule, borderTopWidth: index ? StyleSheet.hairlineWidth : 0 }]}
        >
          <View style={[styles.text, { gap: s(3) }]}>
            <Text style={[headingFace, { color: danger ? colors.status.danger.text : ink, fontSize: fs(16), lineHeight: fs(16) * 1.4 }]}>{title}</Text>
            {lines.map((line) => (
              <Text key={line} style={[headingFace, { color: body, fontSize: fs(13), lineHeight: fs(13) * 1.5 }]}>{line}</Text>
            ))}
          </View>
          {danger ? null : <Ionicons name="chevron-forward" size={18} color={muted} />}
        </Touchable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  text: { flex: 1, minWidth: 0 },
});
