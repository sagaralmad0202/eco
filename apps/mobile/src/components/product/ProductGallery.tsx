import { useContext, useEffect, useRef, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { FadeImage } from '@/components/ui/fade-image';
import { useReducedMotion } from 'react-native-reanimated';
import { prefetchImages } from '@/utils/sized-image';
import { Card } from '@ant-design/react-native';
import { ThemeContext } from '@ant-design/react-native/lib/style';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';

import { darkColors, duration, font, haptics, typography, useAppTheme } from '@/theme';

/** Thumbnail strip photo size in points (matches styles.thumbnail). */
const THUMBNAIL_SIZE = 60;

/** The photo viewer is always dark, whatever the app's colour scheme. */
const VIEWER = darkColors;

const isFabricPhoto = (uri?: string) =>
  Boolean(uri && /\/media\/products\/women-tops-shirts\/[^/?#]+-detail-model(?:-[a-z0-9-]+)?\.jpg(?=[?#]|$)/i.test(uri));

function freshFabricPhotoUrl(uri: string) {
  const [path, fragment] = uri.split('#', 2);
  const separator = path.includes('?') ? '&' : '?';
  return `${path}${separator}v=fabric-detail-2${fragment === undefined ? '' : `#${fragment}`}`;
}

function GalleryImage({
  uri,
  thumbnail = false,
  expanded = false,
  slotWidth,
}: {
  uri?: string;
  thumbnail?: boolean;
  expanded?: boolean;
  /** Drawn width in points; left out in the zoomed viewer, which keeps the full-size photo. */
  slotWidth?: number;
}) {
  const [failed, setFailed] = useState(false);
  const ui = useContext(ThemeContext);
  const reduceMotion = useReducedMotion();
  // Slides stay mounted when the colour changes, so a new photo can retry after an old failure.
  useEffect(() => setFailed(false), [uri]);

  if (!uri || failed) {
    return (
      <View style={styles.placeholder}>
        <Ionicons name="image-outline" size={thumbnail ? 18 : 32} color={expanded ? VIEWER.icon.secondary : ui.color_text_caption} />
        {!thumbnail && <Text variant="bodySmall" style={{ color: expanded ? VIEWER.text.secondary : ui.color_text_caption }}>Image unavailable</Text>}
      </View>
    );
  }

  if (isFabricPhoto(uri)) {
    return (
      <View style={[styles.fabricFrame, expanded && styles.fabricPreview]}>
        <FadeImage
          source={{ uri: freshFabricPhotoUrl(uri) }}
          style={styles.fabricImage}
          resizeMode="cover"
          contentPosition="center"
          onError={() => setFailed(true)}
          accessible={false}
        />
      </View>
    );
  }

  return (
    <FadeImage
      source={{ uri }}
      style={styles.image}
      resizeMode={expanded ? 'contain' : 'cover'}
      displayWidth={expanded ? undefined : slotWidth}
      // A new colour cross-dissolves over the previous photo instead of flashing empty.
      transition={reduceMotion ? 0 : { duration: duration.slow, effect: 'cross-dissolve', timing: 'ease-in-out' }}
      onError={() => setFailed(true)}
      accessible={false}
    />
  );
}

export default function ProductGallery({
  images,
  productName,
  tag,
  dots = false,
}: {
  images: string[];
  productName: string;
  tag?: string | null;
  /** The HiFashion kit's look: small dots under the photo instead of thumbnails and the "1 / 4" counter. */
  dots?: boolean;
}) {
  const ui = useContext(ThemeContext);
  const { colors } = useAppTheme();
  const badgeColors = { backgroundColor: colors.surface.default, color: colors.text.primary };
  const [width, setWidth] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [preview, setPreview] = useState<string>();
  const slides = useRef<ScrollView>(null);
  const thumbnails = useRef<ScrollView>(null);
  const selectedIndex = useRef(0);
  const hasPhotos = images.length > 1;
  const badge = tag?.replace('🔥', '').replace(/hot/i, 'Popular').trim();

  useEffect(() => {
    slides.current?.scrollTo({ x: selectedIndex.current * width, animated: false });
  }, [width]);

  // Download every photo in the gallery up front (at the slide size), so swiping to the
  // next one shows it at once instead of waiting for it to load.
  useEffect(() => {
    if (width > 0) prefetchImages(images, width);
  }, [images, width]);

  useEffect(() => {
    // A new colour glides back to its first photo rather than jumping.
    selectedIndex.current = 0;
    setActiveIndex(0);
    slides.current?.scrollTo({ x: 0, animated: true });
    thumbnails.current?.scrollTo({ x: 0, animated: true });
  }, [images]);

  function selectImage(index: number) {
    selectedIndex.current = index;
    setActiveIndex(index);
    thumbnails.current?.scrollTo({ x: Math.max(0, (index - 1) * 68), animated: true });
  }

  function finishSwipe(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (!width) return;
    const index = Math.round(event.nativeEvent.contentOffset.x / width);
    if (index >= 0 && index < images.length) selectImage(index);
  }

  return (
    <View style={styles.gallery}>
      <Card style={{ borderRadius: ui.radius_lg, overflow: 'hidden', paddingBottom: 0 }}>
        <View style={[styles.stage, { backgroundColor: colors.surface.muted }]} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
          {width > 0 && (
            <ScrollView
              ref={slides}
              horizontal
              pagingEnabled
              scrollEnabled={hasPhotos}
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={finishSwipe}
              style={StyleSheet.absoluteFill}
            >
              {(images.length ? images : [undefined]).map((uri, index) => (
                <Touchable
                  // Keyed by position, not URL: the same image view swaps to the new colour's photo
                  // and cross-fades, instead of being torn down and fading in from blank.
                  key={index}
                  style={[styles.slide, { width }]}
                  onPress={() => setPreview(uri)}
                  disabled={!uri}
                  activeOpacity={0.94}
                  scaleTo={1}
                  accessibilityRole={uri ? 'button' : undefined}
                  accessibilityLabel={isFabricPhoto(uri)
                    ? `Enlarge fabric detail of ${productName}`
                    : uri ? `Enlarge photo ${index + 1} of ${productName}` : undefined}
                >
                  <GalleryImage uri={uri} slotWidth={width} />
                </Touchable>
              ))}
            </ScrollView>
          )}
          <View pointerEvents="none" style={styles.overlays}>
            {badge ? <Text style={[styles.badge, styles.tag, badgeColors]}>{badge}</Text> : <View />}
            {hasPhotos && !dots && (
              <Text style={[styles.badge, badgeColors]} accessibilityLabel={`Photo ${activeIndex + 1} of ${images.length}`}>
                {activeIndex + 1} / {images.length}
              </Text>
            )}
          </View>
        </View>
      </Card>
      {hasPhotos && dots && (
        <View style={styles.dots}>
          {images.map((_, index) => (
            <Touchable
              key={index}
              accessibilityRole="button"
              accessibilityLabel={`Show photo ${index + 1} of ${images.length}`}
              accessibilityState={{ selected: activeIndex === index }}
              hitSlop={8}
              onPress={() => {
                if (activeIndex !== index) haptics.selection();
                selectImage(index);
                slides.current?.scrollTo({ x: index * width, animated: true });
              }}
            >
              <View style={[styles.dot, activeIndex === index
                ? { backgroundColor: colors.text.primary, borderColor: colors.text.primary }
                : { backgroundColor: 'transparent', borderColor: colors.text.tertiary }]} />
            </Touchable>
          ))}
        </View>
      )}
      {hasPhotos && !dots && (
        <ScrollView
          ref={thumbnails}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.thumbnails}
        >
          {images.map((uri, index) => (
            <Touchable
              key={index}
              accessibilityRole="button"
              accessibilityLabel={`Show photo ${index + 1}`}
              accessibilityState={{ selected: activeIndex === index }}
              activeOpacity={0.8}
              style={[styles.thumbnail, { backgroundColor: colors.surface.muted, borderColor: activeIndex === index ? colors.border.focus : colors.border.default }]}
              onPress={() => {
                if (activeIndex !== index) haptics.selection();
                selectImage(index);
                slides.current?.scrollTo({ x: index * width, animated: false });
              }}
            >
              <GalleryImage uri={uri} thumbnail slotWidth={THUMBNAIL_SIZE} />
            </Touchable>
          ))}
        </ScrollView>
      )}
      <Modal visible={!!preview} animationType="fade" onRequestClose={() => setPreview(undefined)}>
        <SafeAreaView style={styles.fullscreen}>
          <Touchable
            accessibilityRole="button"
            accessibilityLabel="Close photo preview"
            style={styles.closePhoto}
            onPress={() => setPreview(undefined)}
          >
            <Ionicons name="close" size={24} color={VIEWER.icon.primary} />
          </Touchable>
          <View style={styles.previewFrame}>
            {preview && <GalleryImage key={preview} uri={preview} expanded />}
          </View>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  gallery: { gap: 12 },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10, paddingVertical: 4 },
  dot: { width: 7, height: 7, borderRadius: 3.5, borderWidth: 1 },
  // Same 2:3 shape as the product photos, so the whole outfit shows uncropped.
  stage: { aspectRatio: 2 / 3 },
  slide: { height: '100%' },
  image: { width: '100%', height: '100%' },
  fabricFrame: { width: '100%', height: '100%', overflow: 'hidden' },
  fabricPreview: { height: undefined, maxHeight: '100%', aspectRatio: 3 / 4 },
  // Frame the neckline and upper chest within the original 2:3 portrait.
  fabricImage: {
    position: 'absolute',
    top: 0,
    left: '-57.5%',
    width: '215%',
    aspectRatio: 2 / 3,
    transform: [{ translateY: '-11%' }],
  },
  placeholder: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 8 },
  overlays: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  badge: {
    ...typography.labelSmall,
    ...font('semibold'),
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  tag: { textTransform: 'uppercase', letterSpacing: 0.7, flexShrink: 1 },
  thumbnails: { gap: 8 },
  thumbnail: {
    width: 60,
    height: 58,
    borderRadius: 10,
    borderWidth: 2,
    overflow: 'hidden',
  },
  fullscreen: { flex: 1, backgroundColor: VIEWER.background.canvas },
  previewFrame: { flex: 1, justifyContent: 'center', padding: 12 },
  closePhoto: {
    alignSelf: 'flex-end',
    width: 44,
    height: 44,
    margin: 12,
    borderRadius: 22,
    backgroundColor: VIEWER.surface.raised,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
});
