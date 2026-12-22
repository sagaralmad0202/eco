import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';

import { BlogTags, BookmarkButton } from '@/components/editorial/blog-parts';
import { EditorialPage } from '@/components/editorial/editorial-page';
import { KitIcon } from '@/components/home/editorial/kit-icon';
import { headingFace, SectionTitle, useEditorialLayout } from '@/components/home/editorial/primitives';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { BLOG_POSTS, BLOG_TAGS, postDate, type BlogPost } from '@/constants/blog';
import { haptics, useAppTheme } from '@/theme';
import { useSavedPosts } from '@/utils/saved-posts';

const PAGE_SIZE = { grid: 4, list: 6 };
const SAVED = 'Saved';

/** Blog (Figma 417:615, "Blog_Grid view" and "Blog_List view"): the button by the title swaps the two. */
export default function BlogScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { width, s, fs, gutter } = useEditorialLayout();
  const { slugs, toggle } = useSavedPosts();
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [filter, setFilter] = useState<string | null>(null);
  const [pages, setPages] = useState(1);
  const { ink, rule, chip, button, onButton, body } = colors.editorial;

  // "Saved" appears with the first bookmark, and stays while it is the open filter.
  const chips = slugs.length || filter === SAVED ? [...BLOG_TAGS, SAVED] : BLOG_TAGS;
  const posts = BLOG_POSTS.filter((post) => !filter || (filter === SAVED ? slugs.includes(post.slug) : post.tags.includes(filter)));
  const shown = pages * PAGE_SIZE[view];
  const choose = (next: string) => {
    haptics.selection();
    setFilter(filter === next ? null : next);
    setPages(1);
  };

  return (
    <EditorialPage white>
      <View style={{ paddingTop: s(29.5), paddingBottom: s(view === 'grid' ? 34.3 : 33) }}>
        <View>
          <SectionTitle ruleTop={32.6}>Blog</SectionTitle>
          <Touchable
            accessibilityRole="button"
            accessibilityLabel={view === 'grid' ? 'Show as a list' : 'Show as large photos'}
            activeOpacity={0.6}
            onPress={() => { haptics.selection(); setView(view === 'grid' ? 'list' : 'grid'); setPages(1); }}
            style={[styles.view, { right: gutter - 12 }]}
          >
            <Ionicons name={view === 'grid' ? 'list-outline' : 'grid-outline'} size={20} color={ink} />
          </Touchable>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: s(27.7) }} contentContainerStyle={{ paddingHorizontal: gutter, gap: s(12) }}>
          {chips.map((label) => {
            const selected = filter === label;
            return (
              <Touchable
                key={label}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ selected }}
                activeOpacity={0.7}
                hitSlop={{ top: 6, bottom: 6 }}
                onPress={() => choose(label)}
                style={[styles.chip, { minHeight: s(32), paddingHorizontal: s(10), backgroundColor: selected ? button : chip }]}
              >
                <Text maxFontSizeMultiplier={1.4} style={[headingFace, { color: selected ? onButton : body, fontSize: fs(14), letterSpacing: 0.14 }]}>{label === SAVED ? label : `#${label}`}</Text>
              </Touchable>
            );
          })}
        </ScrollView>

        <View style={{ paddingHorizontal: gutter, marginTop: s(view === 'grid' ? 32 : 28), gap: s(view === 'grid' ? 28 : 24) }}>
          {posts.length === 0 ? (
            <Text style={[headingFace, styles.center, { color: body, fontSize: fs(14), paddingVertical: s(40) }]}>No saved posts yet.</Text>
          ) : null}
          {posts.slice(0, shown).map((post) =>
            view === 'grid' ? (
              <GridCard key={post.slug} post={post} width={width - gutter * 2} saved={slugs.includes(post.slug)} onSave={() => void toggle(post.slug)} onOpen={() => router.push(`/blog/${post.slug}`)} />
            ) : (
              <ListRow key={post.slug} post={post} onOpen={() => router.push(`/blog/${post.slug}`)} />
            ),
          )}
        </View>

        {posts.length > shown ? (
          <Touchable
            accessibilityRole="button"
            accessibilityLabel="Load more posts"
            activeOpacity={0.7}
            onPress={() => setPages(pages + 1)}
            style={[styles.more, { marginTop: s(view === 'grid' ? 30.3 : 44), minHeight: Math.max(48, s(48)), paddingHorizontal: s(32), gap: s(16), borderColor: rule }]}
          >
            <Text maxFontSizeMultiplier={1.4} style={[headingFace, { color: ink, fontSize: fs(16) }]}>LOAD MORE</Text>
            <KitIcon name="plus" size={s(24)} color={body} />
          </Touchable>
        ) : null}
      </View>
    </EditorialPage>
  );
}

function GridCard({ post, width, saved, onSave, onOpen }: { post: BlogPost; width: number; saved: boolean; onSave: () => void; onOpen: () => void }) {
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const height = Math.round(width * (200 / 343));
  return (
    <View>
      <Touchable accessibilityRole="button" accessibilityLabel={`${post.title}, ${postDate(post.date)}`} accessibilityHint="Opens the post" activeOpacity={0.9} onPress={onOpen}>
        <View style={[styles.photo, { width, height }]}>
          <Image source={post.cover} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={post.focus ?? 'top'} accessible={false} />
          <LinearGradient
            colors={['rgba(17,17,17,0)', 'rgba(17,17,17,0.082)', 'rgba(17,17,17,0.332)', 'rgba(17,17,17,0.668)', 'rgba(17,17,17,0.918)', '#111111']}
            locations={[0, 0.21, 0.41, 0.6, 0.8, 1]}
            style={[styles.fade, { height: height * (86.6 / 200) }]}
          />
          <Text numberOfLines={2} maxFontSizeMultiplier={1.3} style={[headingFace, { color: colors.editorial.onPhoto, fontSize: fs(14), lineHeight: fs(20), letterSpacing: s(2), marginLeft: s(14), marginRight: s(31), minHeight: fs(40), marginBottom: s(13.8) }]}>
            {post.title.toUpperCase()}
          </Text>
        </View>
      </Touchable>
      <View style={[styles.bookmark, { top: s(19.7) - 24, right: s(17) - 24 }]}>
        <BookmarkButton saved={saved} title={post.title} onPress={onSave} color={colors.editorial.onPhoto} />
      </View>
      <View style={[styles.meta, { marginTop: s(7.7), gap: s(8) }]}>
        <BlogTags tags={post.tags} />
        <Text maxFontSizeMultiplier={1.4} style={[headingFace, { color: colors.editorial.muted, fontSize: fs(12), lineHeight: fs(20) }]}>{postDate(post.date)}</Text>
      </View>
    </View>
  );
}

function ListRow({ post, onOpen }: { post: BlogPost; onOpen: () => void }) {
  const { colors } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const { ink, body, muted } = colors.editorial;
  return (
    <Touchable accessibilityRole="button" accessibilityLabel={`${post.title}, ${postDate(post.date)}`} accessibilityHint="Opens the post" activeOpacity={0.8} onPress={onOpen} style={[styles.row, { gap: s(12) }]}>
      <Image source={post.thumb} style={{ width: s(120), height: s(155) }} contentFit="cover" contentPosition="top" accessible={false} />
      <View style={[styles.flex, { paddingTop: s(10) }]}>
        <Text numberOfLines={2} maxFontSizeMultiplier={1.3} style={[headingFace, { color: ink, fontSize: fs(14), lineHeight: fs(20), letterSpacing: s(2), marginRight: s(4), minHeight: fs(40) }]}>{post.title.toUpperCase()}</Text>
        <Text numberOfLines={3} maxFontSizeMultiplier={1.3} style={[headingFace, { color: body, opacity: 0.8, fontSize: fs(14), lineHeight: fs(24), marginTop: s(8) }]}>{post.excerpt}</Text>
        <Text maxFontSizeMultiplier={1.3} style={[headingFace, { color: muted, fontSize: fs(12), lineHeight: fs(20), marginLeft: s(2), marginTop: s(4.3) }]}>{postDate(post.date)}</Text>
      </View>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row' },
  view: { position: 'absolute', top: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  chip: { borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  photo: { overflow: 'hidden', justifyContent: 'flex-end' },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  bookmark: { position: 'absolute' },
  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  more: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', alignSelf: 'center', borderWidth: 1 },
});
