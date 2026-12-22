import { useCallback, useRef } from 'react';
import { ScrollView, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter, type Href } from 'expo-router';

import { CollectionHero, collectionMonth } from '@/components/editorial/collection-hero';
import { EditorialPage } from '@/components/editorial/editorial-page';
import { headingFace, useEditorialLayout } from '@/components/home/editorial/primitives';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { useBackTo } from '@/hooks/use-back-to';
import { darkColors } from '@/theme';

const BLACK = require('@/assets/images/editorial/collection-black.jpg');
const PAIR = require('@/assets/images/editorial/collection-pair.jpg');
const ink = darkColors.editorial;

const search = (words: string): Href => ({ pathname: '/shop', params: { search: words, searchAt: String(Date.now()) } });

/** The collection's lookbook (Figma 417:615, the dark "Collection" with large photos): opened from Home's month banner; its first entry opens the collection. */
export default function LookbookScreen() {
  const router = useRouter();
  const goBack = useBackTo('/');
  const scroll = useRef<ScrollView>(null);
  const { s } = useEditorialLayout();
  const { month, numeral } = collectionMonth();

  // The screen stays mounted: each visit starts at the top.
  useFocusEffect(useCallback(() => () => scroll.current?.scrollTo({ y: 0, animated: false }), []));

  return (
    <EditorialPage dark back={{ label: 'Back to home', onPress: goBack }} scrollRef={scroll}>
      <Entry number="01" name={`${month} collection`} top={7.6} below={34.2} onPress={() => router.navigate('/collection')}>
        <CollectionHero month={month} numeral={numeral} />
      </Entry>
      <Entry number="02" name="Black collection" photo={BLACK} below={53.5} onPress={() => router.push(search('black'))} />
      {/* TODO before release: "Hae by Haekim" is the UI kit's sample brand. */}
      <Entry number="03" name="Hae by Haekim" photo={PAIR} below={59} onPress={() => router.push(search('dress'))} />
    </EditorialPage>
  );
}

/** A 343 × 456.62 photo over its number, a short line and its name. `top` and `below` are the caption's kit distances. */
function Entry({ number, name, photo, children, top = 8.9, below, onPress }: { number: string; name: string; photo?: ImageSourcePropType; children?: React.ReactNode; top?: number; below: number; onPress: () => void }) {
  const { width, s, fs, gutter } = useEditorialLayout();
  const inner = width - gutter * 2;
  const text = { color: ink.onPhoto, fontSize: fs(12.93), lineHeight: fs(29.1), letterSpacing: s(2) };
  return (
    <Touchable accessibilityRole="button" accessibilityLabel={name} accessibilityHint="Shows these styles" activeOpacity={0.9} onPress={onPress} style={{ marginBottom: s(below) }}>
      {photo ? <Image source={photo} style={{ width: inner, height: inner * (456.62 / 343), marginLeft: gutter }} contentFit="cover" accessible={false} /> : children}
      <View style={[styles.caption, { marginHorizontal: gutter, marginTop: s(top), minHeight: s(30) }]}>
        <Text maxFontSizeMultiplier={1.3} style={[styles.number, text, { minWidth: s(29.7) }]}>{number}</Text>
        <View style={[styles.line, { width: s(109.25) }]} />
        <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[headingFace, styles.name, text]}>{name.toUpperCase()}</Text>
      </View>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  caption: { flexDirection: 'row', alignItems: 'center' },
  number: { fontFamily: 'BodoniModa_900Black', includeFontPadding: false },
  // The line gives way first, so a long month still fits on a narrow phone.
  line: { flexShrink: 1000, height: 1, backgroundColor: '#FFFFFF', opacity: 0.1 },
  name: { flexGrow: 1, flexShrink: 1, textAlign: 'right' },
});
