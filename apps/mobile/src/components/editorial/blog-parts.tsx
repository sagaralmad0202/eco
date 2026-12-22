import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { headingFace, useEditorialLayout } from '@/components/home/editorial/primitives';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { haptics, useAppTheme } from '@/theme';

/** The kit's outlined "#Fashion" pills: 24 high on a card, 32 high (`large`) under a post. */
export function BlogTags({ tags, large = false }: { tags: string[]; large?: boolean }) {
  const { colors, isDark } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  return (
    <View style={[styles.tags, !large && styles.besideDate, { gap: s(large ? 14 : 10) }]}>
      {tags.map((tag) => (
        <View key={tag} style={[styles.tag, { borderColor: isDark ? colors.editorial.rule : '#F5F5F5', minHeight: s(large ? 32 : 24), paddingHorizontal: s(large ? 14 : 5), paddingVertical: 1 }]}>
          <Text maxFontSizeMultiplier={1.4} style={[headingFace, { color: colors.editorial.muted, fontSize: fs(12), lineHeight: fs(20) }]}>#{tag}</Text>
        </View>
      ))}
    </View>
  );
}

/** 18 across, in a 48pt touch area. */
export function BookmarkButton({ saved, title, onPress, color }: { saved: boolean; title: string; onPress: () => void; color: string }) {
  return (
    <Touchable
      accessibilityRole="button"
      accessibilityLabel={saved ? `Remove ${title} from saved posts` : `Save ${title}`}
      accessibilityState={{ selected: saved }}
      activeOpacity={0.6}
      onPress={() => { haptics.selection(); onPress(); }}
      style={styles.bookmark}
    >
      <Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={18} color={color} />
    </Touchable>
  );
}

const styles = StyleSheet.create({
  tags: { flexDirection: 'row', flexWrap: 'wrap' },
  // Takes the room left by the date, so the tags only wrap when they really don't fit.
  besideDate: { flex: 1 },
  tag: { borderWidth: 1, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  bookmark: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
