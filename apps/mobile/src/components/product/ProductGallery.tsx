import { useContext, useEffect, useRef, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { FadeImage } from '@/components/ui/fade-image';
import { useReducedMotion } from 'react-native-reanimated';
import { prefetchImages } from '@/utils/sized-image';
import { ThemeContext } from '@ant-design/react-native/lib/style';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KitIcon } from '@/components/home/editorial/kit-icon';
import { Diamond, useEditorialLayout } from '@/components/home/editorial/primitives';
import { darkColors, duration, haptics, useAppTheme } from '@/theme';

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
  /** Drawn width in points, so only a copy that size is downloaded. */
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
      resizeMode="cover"
      displayWidth={slotWidth}
      // A new colour cross-dissolves over the previous photo instead of flashing empty.
      transition={reduceMotion ? 0 : { duration: duration.slow, effect: 'cross-dissolve', timing: 'ease-in-out' }}
      onError={() => setFailed(true)}
      accessible={false}
    />
  );
}

/**
 * The kit's product photos: a 343 × 460 photo with diamonds under it, or (Product Detail_Layout2)
 * a square one with 77pt thumbnails, the chosen one underlined with a diamond.
 */
export default function ProductGallery({ images, productName, square = false }: { images: string[]; productName: string; square?: boolean }) {
  const { colors } = useAppTheme();
  const { s } = useEditorialLayout();
  const thumb = s(77);
  const [width, setWidth] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [preview, setPreview] = useState<number | null>(null);
  const slides = useRef<ScrollView>(null);
  const thumbnails = useRef<ScrollView>(null);
  const selectedIndex = useRef(0);
  const hasPhotos = images.length > 1;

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
    thumbnails.current?.scrollTo({ x: Math.max(0, (index - 1) * s(89)), animated: true });
  }

  function finishSwipe(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (!width) return;
    const index = Math.round(event.nativeEvent.contentOffset.x / width);
    if (index >= 0 && index < images.length) selectImage(index);
  }

  return (
    <View>
        <View style={[styles.stage, { aspectRatio: square ? 1 : 343 / 460, backgroundColor: colors.surface.muted }]} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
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
                  onPress={() => setPreview(index)}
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
          {images.length > 0 ? (
            <Touchable accessibilityRole="button" accessibilityLabel="View photos full screen" activeOpacity={0.8} onPress={() => setPreview(activeIndex)} hitSlop={8} style={[styles.expand, { right: s(square ? 13 : 12), bottom: s(square ? 13 : 12), width: s(36), height: s(36), borderRadius: s(18) }]}>
              <KitIcon name="resize" size={s(24)} color="#FCFCFC" />
            </Touchable>
          ) : null}
        </View>
      {hasPhotos && !square ? (
        <View style={[styles.dots, { gap: s(14) - 5.66, marginTop: s(10.2) }]}>
          {images.map((_, index) => (
            <Touchable
              key={index}
              accessibilityRole="button"
              accessibilityLabel={`Show photo ${index + 1} of ${images.length}`}
              accessibilityState={{ selected: activeIndex === index }}
              hitSlop={{ top: 16, bottom: 16, left: 4, right: 4 }}
              onPress={() => {
                if (activeIndex !== index) haptics.selection();
                selectImage(index);
                slides.current?.scrollTo({ x: index * width, animated: true });
              }}
            >
              <Diamond filled={activeIndex === index} color={colors.editorial.muted} />
            </Touchable>
          ))}
        </View>
      ) : null}
      {hasPhotos && square ? (
        <ScrollView ref={thumbnails} horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: s(13.7), marginBottom: -4 }} contentContainerStyle={{ gap: s(12), paddingBottom: 4 }}>
          {images.map((uri, index) => (
            <Touchable
              key={index}
              accessibilityRole="button"
              accessibilityLabel={`Show photo ${index + 1}`}
              accessibilityState={{ selected: activeIndex === index }}
              activeOpacity={0.8}
              style={{ width: thumb, height: thumb, backgroundColor: colors.surface.muted }}
              onPress={() => {
                if (activeIndex !== index) haptics.selection();
                selectImage(index);
                slides.current?.scrollTo({ x: index * width, animated: false });
              }}
            >
              <View style={[StyleSheet.absoluteFill, styles.clip]}><GalleryImage uri={uri} thumbnail slotWidth={thumb} /></View>
              {activeIndex === index ? (
                <View style={styles.chosen}>
                  <View style={[styles.chosenLine, { backgroundColor: colors.editorial.accent }]} />
                  <Diamond color={colors.editorial.accent} />
                </View>
              ) : null}
            </Touchable>
          ))}
        </ScrollView>
      ) : null}
      {preview !== null ? <FullScreenPhotos images={images} productName={productName} start={preview} onClose={() => setPreview(null)} /> : null}
    </View>
  );
}

/**
 * The kit's Full screen: 375 × 500 photos down the page, 12 apart, on 90% black over the product;
 * ✕ at 327,21, diamonds down the right side and a warm fade at the foot.
 */
function FullScreenPhotos({ images, productName, start, onClose }: { images: string[]; productName: string; start: number; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { s } = useEditorialLayout();
  const photoHeight = Math.round(Math.min(width * (500 / 375), height * 0.85));
  const gap = s(12);
  const step = photoHeight + gap;
  const top = insets.top + s(78);
  const list = useRef<ScrollView>(null);
  const placed = useRef(false);
  const [current, setCurrent] = useState(start);

  return (
    <Modal visible transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={onClose}>
      <View accessibilityViewIsModal style={styles.fullscreen}>
        <ScrollView
          ref={list}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={32}
          contentContainerStyle={{ paddingTop: top, paddingBottom: insets.bottom + s(48) }}
          onContentSizeChange={() => {
            // Opens at the photo that was showing.
            if (placed.current) return;
            placed.current = true;
            list.current?.scrollTo({ y: start * step, animated: false });
          }}
          onScroll={({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) => {
            const atEnd = contentOffset.y > 0 && contentOffset.y + layoutMeasurement.height >= contentSize.height - 4;
            setCurrent(atEnd ? images.length - 1 : Math.max(0, Math.min(images.length - 1, Math.round(contentOffset.y / step))));
          }}
        >
          {images.map((uri, index) => (
            <View key={index} accessible accessibilityRole="image" accessibilityLabel={`Photo ${index + 1} of ${images.length}, ${productName}`} style={[styles.viewerPhoto, { height: photoHeight, marginBottom: index < images.length - 1 ? gap : 0 }]}>
              <GalleryImage uri={uri} expanded slotWidth={width} />
            </View>
          ))}
        </ScrollView>
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(168,113,90,0)', 'rgba(168,113,90,0.082)', 'rgba(168,113,90,0.332)', 'rgba(168,113,90,0.668)', 'rgba(168,113,90,0.918)', '#A8715A']}
          locations={[0, 0.21, 0.42, 0.64, 0.85, 1]}
          style={[styles.viewerFade, { height: s(129.7) }]}
        />
        {images.length > 1 ? (
          <View pointerEvents="none" style={[styles.viewerDots, { right: s(16), gap: s(14) - 5.66 }]}>
            {images.map((_, index) => (
              <Diamond key={index} color={index === current ? '#A8715A' : '#F9F9F9'} style={styles.viewerDot} />
            ))}
          </View>
        ) : null}
        <Touchable accessibilityRole="button" accessibilityLabel="Close photo preview" hitSlop={8} onPress={onClose} style={[styles.closePhoto, { top: insets.top + s(21), right: insets.right + s(16) }]}>
          <KitIcon name="close" size={s(32)} color="#FCFCFC" />
        </Touchable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  stage: { width: '100%' },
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
  clip: { overflow: 'hidden' },
  chosen: { position: 'absolute', left: 0, right: 0, bottom: -4, height: 8, alignItems: 'center', justifyContent: 'center' },
  chosenLine: { position: 'absolute', left: 0, right: 0, height: 1 },
  fullscreen: { flex: 1, backgroundColor: 'rgba(0,0,0,0.9)' },
  viewerFade: { position: 'absolute', left: 0, right: 0, bottom: 0, mixBlendMode: 'multiply' },
  viewerPhoto: { width: '100%', alignItems: 'center', justifyContent: 'center' },
  viewerDots: { position: 'absolute', top: 0, height: '92%', justifyContent: 'center' },
  // A thin shadow keeps the white diamonds visible over a white photo.
  viewerDot: { boxShadow: '0px 0px 3px rgba(0,0,0,0.55)' },
  closePhoto: { position: 'absolute' },
  expand: { position: 'absolute', backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
});
