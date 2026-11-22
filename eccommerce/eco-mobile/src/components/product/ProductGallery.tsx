import { useContext, useEffect, useRef, useState } from 'react';
import {
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { Card } from '@ant-design/react-native';
import { ThemeContext } from '@ant-design/react-native/lib/style';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';

function GalleryImage({
  uri,
  thumbnail = false,
  expanded = false,
}: {
  uri?: string;
  thumbnail?: boolean;
  expanded?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const ui = useContext(ThemeContext);

  if (!uri || failed) {
    return (
      <View style={styles.placeholder}>
        <Ionicons name="image-outline" size={thumbnail ? 18 : 32} color={expanded ? "#FFFFFF" : ui.color_text_caption} />
        {!thumbnail && <Text style={{ color: expanded ? "#FFFFFF" : ui.color_text_caption }}>Image unavailable</Text>}
      </View>
    );
  }

  return (
    <Image
      source={{ uri }}
      style={styles.image}
      resizeMode={expanded ? 'contain' : 'cover'}
      onError={() => setFailed(true)}
      accessible={false}
    />
  );
}

export default function ProductGallery({
  images,
  productName,
  tag,
}: {
  images: string[];
  productName: string;
  tag?: string | null;
}) {
  const ui = useContext(ThemeContext);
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
        <View style={styles.stage} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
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
                <TouchableOpacity
                  key={`${uri}-${index}`}
                  style={[styles.slide, { width }]}
                  onPress={() => setPreview(uri)}
                  disabled={!uri}
                  activeOpacity={0.94}
                  accessibilityRole={uri ? 'button' : undefined}
                  accessibilityLabel={uri ? `Enlarge photo ${index + 1} of ${productName}` : undefined}
                >
                  <GalleryImage uri={uri} />
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}
          <View pointerEvents="none" style={styles.overlays}>
            {badge ? <Text style={[styles.badge, styles.tag]}>{badge}</Text> : <View />}
            {hasPhotos && (
              <Text style={styles.badge} accessibilityLabel={`Photo ${activeIndex + 1} of ${images.length}`}>
                {activeIndex + 1} / {images.length}
              </Text>
            )}
          </View>
        </View>
      </Card>
      {hasPhotos && (
        <ScrollView
          ref={thumbnails}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.thumbnails}
        >
          {images.map((uri, index) => (
            <TouchableOpacity
              key={`${uri}-${index}`}
              accessibilityRole="button"
              accessibilityLabel={`Show photo ${index + 1}`}
              accessibilityState={{ selected: activeIndex === index }}
              activeOpacity={0.8}
              style={[styles.thumbnail, { borderColor: activeIndex === index ? ui.brand_primary : ui.border_color_base }]}
              onPress={() => {
                selectImage(index);
                slides.current?.scrollTo({ x: index * width, animated: false });
              }}
            >
              <GalleryImage uri={uri} thumbnail />
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
      <Modal visible={!!preview} animationType="fade" onRequestClose={() => setPreview(undefined)}>
        <SafeAreaView style={styles.fullscreen}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Close photo preview"
            style={styles.closePhoto}
            onPress={() => setPreview(undefined)}
          >
            <Ionicons name="close" size={24} color="#fff" />
          </TouchableOpacity>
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
  stage: { aspectRatio: 1.12, backgroundColor: '#F1F1F1' },
  slide: { height: '100%' },
  image: { width: '100%', height: '100%' },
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
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    color: '#272727',
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  tag: { textTransform: 'uppercase', letterSpacing: 0.7, flexShrink: 1 },
  thumbnails: { gap: 8 },
  thumbnail: {
    width: 60,
    height: 58,
    borderRadius: 10,
    borderWidth: 2,
    overflow: 'hidden',
    backgroundColor: '#F1F1F1',
  },
  fullscreen: { flex: 1, backgroundColor: '#151515' },
  previewFrame: { flex: 1, padding: 12 },
  closePhoto: {
    alignSelf: 'flex-end',
    width: 44,
    height: 44,
    margin: 12,
    borderRadius: 22,
    backgroundColor: '#333333',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
});
