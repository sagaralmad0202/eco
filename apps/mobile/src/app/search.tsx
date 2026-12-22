import { useCallback, useRef, useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, View, type TextInput as NativeTextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useIsFocused, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { KitIcon } from '@/components/home/editorial/kit-icon';
import { headingFace, MAX_CONTENT_WIDTH, useEditorialLayout } from '@/components/home/editorial/primitives';
import { Text, TextInput } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { useBackTo } from '@/hooks/use-back-to';
import { haptics, useAppTheme } from '@/theme';
import { addRecentSearch, removeRecentSearch, useRecentSearches } from '@/utils/recent-searches';

/** The kit's "Popular search terms", kept to words the shop has products for. */
const POPULAR_TERMS = ['Dress', 'Bag', 'T-shirt', 'Shirt', 'Kurta', 'Accessories'];

/**
 * The kit's Search screens: the field with ✕, "Recent search" chips once there are any, and
 * "Popular search terms". Every search opens Shop with its results.
 */
export default function SearchScreen() {
  const router = useRouter();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const goBack = useBackTo((from || '/') as Href);
  const focused = useIsFocused();
  const { colors, isDark } = useAppTheme();
  const { s, fs, gutter } = useEditorialLayout();
  const recent = useRecentSearches();
  const [words, setWords] = useState('');
  const field = useRef<NativeTextInput>(null);
  const { ink, label, muted, logo, sheet } = colors.editorial;

  // This screen stays mounted: each visit starts with an empty field and the keyboard up.
  useFocusEffect(
    useCallback(() => {
      setWords('');
      const timer = setTimeout(() => field.current?.focus(), 250);
      return () => clearTimeout(timer);
    }, []),
  );

  const search = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    Keyboard.dismiss();
    haptics.selection();
    addRecentSearch(clean);
    router.push({ pathname: '/shop', params: { search: clean, category: 'all', searchAt: String(Date.now()) } });
  };

  const heading = [headingFace, { color: muted, fontSize: fs(14), lineHeight: fs(14) * (34 / 14) }];

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.flex, { backgroundColor: sheet }]}>
      {focused ? <StatusBar style={isDark ? 'light' : 'dark'} /> : null}
      <View style={[styles.flex, styles.column]}>
        {/* The line stops 45.5 short of the right edge, under the ✕, as on the frame. */}
        <View style={[styles.row, { marginLeft: gutter, marginRight: s(45.5), paddingTop: s(8.8), height: s(59.3), borderBottomColor: label, borderBottomWidth: 1 }]}>
          <KitIcon name="search" size={s(24)} color={logo} />
          <TextInput
            ref={field}
            accessibilityLabel="Search items"
            placeholder="Search items"
            placeholderTextColor={label}
            value={words}
            onChangeText={setWords}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={100}
            returnKeyType="search"
            onSubmitEditing={() => search(words)}
            style={[headingFace, styles.flex, { color: ink, fontSize: fs(14), height: s(50), marginLeft: s(12) }]}
          />
          <Touchable
            accessibilityRole="button"
            accessibilityLabel={words ? 'Clear search' : 'Close search'}
            hitSlop={12}
            onPress={() => {
              if (words) return setWords('');
              Keyboard.dismiss();
              goBack();
            }}
            style={{ marginTop: s(6) }}
          >
            <Ionicons name="close-circle" size={s(22)} color={label} />
          </Touchable>
        </View>

        <ScrollView
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: gutter, paddingTop: s(10.7), paddingBottom: s(32) }}
        >
          {recent.length > 0 ? (
            <View style={{ marginBottom: s(21.7) }}>
              <Text accessibilityRole="header" style={heading}>Recent search</Text>
              <View style={[styles.wrap, { gap: s(9), marginTop: s(1) }]}>
                {recent.map((term) => (
                  <View key={term} style={[styles.row, styles.chip, { backgroundColor: 'rgba(196,196,196,0.1)', height: s(36) }]}>
                    <Touchable accessibilityRole="button" accessibilityLabel={`Search ${term}`} hitSlop={{ top: 4, bottom: 4 }} onPress={() => search(term)} style={[styles.term, { height: s(36), paddingLeft: s(12) }]}>
                      <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={[headingFace, { color: label, fontSize: fs(13), lineHeight: fs(13) * (15 / 13) }]}>{term}</Text>
                    </Touchable>
                    <Touchable accessibilityRole="button" accessibilityLabel={`Remove ${term} from recent searches`} hitSlop={{ top: 4, bottom: 4, right: 4 }} onPress={() => removeRecentSearch(term)} style={[styles.term, { height: s(36), paddingLeft: s(3), paddingRight: s(12) }]}>
                      <KitIcon name="close" size={s(16)} color={logo} style={{ opacity: 0.5 }} />
                    </Touchable>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          <Text accessibilityRole="header" style={[heading, { marginBottom: s(2.4) }]}>Popular search terms</Text>
          {POPULAR_TERMS.map((term) => (
            <Touchable key={term} accessibilityRole="button" accessibilityLabel={`Search ${term}`} activeOpacity={0.6} onPress={() => search(term)}>
              <Text style={[headingFace, { color: ink, fontSize: fs(16), lineHeight: fs(16) * (36 / 16) }]}>{term}</Text>
            </Touchable>
          ))}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  column: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  chip: { borderRadius: 999, maxWidth: '100%' },
  term: { justifyContent: 'center', flexShrink: 1 },
});
