import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { KitButton } from '@/components/auth/kit-auth';
import { BlogTags, BookmarkButton } from '@/components/editorial/blog-parts';
import { EditorialPage } from '@/components/editorial/editorial-page';
import { DiamondDots, headingFace, SectionTitle, useEditorialLayout } from '@/components/home/editorial/primitives';
import { Text } from '@/components/ui/text';
import { BLOG_POSTS, postDate } from '@/constants/blog';
import { useBackTo } from '@/hooks/use-back-to';
import { useAppTheme } from '@/theme';
import { useSavedPosts } from '@/utils/saved-posts';

/** One post (Figma 417:615, "Blog post"): photo, title, text, swipeable photos, text, tags. */
export default function BlogPostScreen() {
  const router = useRouter();
  const goBack = useBackTo('/blog');
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const post = BLOG_POSTS.find((item) => item.slug === slug);
  const { colors } = useAppTheme();
  const { width, s, fs, gutter } = useEditorialLayout();
  const { slugs, toggle } = useSavedPosts();
  const scroll = useRef<ScrollView>(null);
  const { ink, body, label, price } = colors.editorial;

  // The screen stays mounted between posts: each one opens at its top.
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [slug]);

  const back = { label: 'Back to the blog', onPress: goBack };
  if (!post) {
    return (
      <EditorialPage white back={back}>
        <View style={{ paddingTop: s(16), paddingHorizontal: gutter, gap: s(24), paddingBottom: s(48) }}>
          <SectionTitle>Blog</SectionTitle>
          <Text style={[headingFace, styles.center, { color: body, fontSize: fs(14) }]}>This post isn’t available any more.</Text>
          <KitButton label="See all posts" onPress={goBack} />
        </View>
      </EditorialPage>
    );
  }

  const copy = [headingFace, { color: body, fontSize: fs(14), lineHeight: fs(24), marginRight: s(28.6) }];
  return (
    <EditorialPage white back={back} scrollRef={scroll}>
      <View style={{ marginTop: s(11.4) }}>
        <Image source={post.cover} style={{ width, height: width * (222 / 375) }} contentFit="cover" contentPosition={post.focus ?? 'top'} accessible={false} />
        <View style={[styles.bookmark, { top: s(19.7) - 24, right: s(33) - 24 }]}>
          <BookmarkButton saved={slugs.includes(post.slug)} title={post.title} onPress={() => void toggle(post.slug)} color={colors.editorial.onPhoto} />
        </View>
      </View>
      <View style={{ paddingHorizontal: gutter, paddingTop: s(15.6), paddingBottom: s(32.7) }}>
          <Text accessibilityRole="header" style={[headingFace, { color: ink, fontSize: fs(14), lineHeight: fs(22), marginRight: s(-6), marginBottom: s(9) }]}>{post.title.toUpperCase()}</Text>
        <Text style={copy}>{post.intro}</Text>
        <Photos key={post.slug} photos={post.photos} width={width - gutter * 2} />
        <Text style={copy}>
          {post.outro.before}
          <Text accessibilityRole="link" onPress={() => router.push({ pathname: '/shop', params: { search: post.outro.search, searchAt: String(Date.now()) } })} style={{ color: price }}>{post.outro.link}</Text>
          {post.outro.after}
        </Text>
        <Text style={[headingFace, { color: label, fontSize: fs(14), lineHeight: fs(24), marginTop: s(38), marginBottom: s(8.6) }]}>Posted by eco |  {postDate(post.date)}</Text>
        <BlogTags tags={post.tags} large />
      </View>
    </EditorialPage>
  );
}

function Photos({ photos, width }: { photos: ImageSourcePropType[]; width: number }) {
  const { colors } = useAppTheme();
  const { s } = useEditorialLayout();
  const [active, setActive] = useState(0);
  const height = width * (450.12 / 342.59);
  return (
    <View style={{ marginTop: s(17.2), marginBottom: s(13.7) }}>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={(event) => setActive(Math.min(photos.length - 1, Math.max(0, Math.round(event.nativeEvent.contentOffset.x / width))))}
        style={{ width, height }}
      >
        {photos.map((photo, index) => (
          <Image key={index} source={photo} style={{ width, height }} contentFit="cover" contentPosition="top" accessible={false} />
        ))}
      </ScrollView>
      <View style={{ marginTop: s(16) }}>
        <DiamondDots count={photos.length} active={active} color={colors.editorial.muted} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  bookmark: { position: 'absolute' },
});
