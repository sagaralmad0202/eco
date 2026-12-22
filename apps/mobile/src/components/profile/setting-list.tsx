import { useRouter, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { KitIcon } from '@/components/home/editorial/kit-icon';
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
  const { colors, isDark } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const { ink, body, label, rule } = colors.editorial;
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
          style={[styles.row, { minHeight: s(76.84), gap: s(12), paddingTop: s(lines.length ? 18 : 16), paddingBottom: s(lines.length > 2 ? 22.3 : lines.length ? 18 : 16), paddingLeft: s(18), paddingRight: s(13.3), borderTopColor: isDark ? rule : 'rgba(0,0,0,0.1)', borderTopWidth: index ? 1 : 0 }]}
        >
          <View style={styles.text}>
            <Text style={[headingFace, { color: danger ? colors.status.danger.text : ink, fontSize: fs(18), lineHeight: fs(21), marginVertical: -s(2.5) }]}>{title}</Text>
            {lines.map((line, at) => (
              <Text key={line} style={[headingFace, { color: label, fontSize: fs(14), lineHeight: fs(22), marginTop: at === 0 ? s(6.85) : at === 2 ? s(2.85) : 0 }]}>{line}</Text>
            ))}
          </View>
          {danger ? null : <KitIcon name="chevron-right" size={s(20)} color={body} />}
        </Touchable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  text: { flex: 1, minWidth: 0 },
});
