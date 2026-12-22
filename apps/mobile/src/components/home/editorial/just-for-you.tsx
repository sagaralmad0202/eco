import { useRef, useState } from 'react';
import { FlatList, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { Bone, Skeleton } from '@/components/ui/skeleton';
import { useAppTheme } from '@/theme';
import type { CardProduct } from '@/services/products-api';

import { EditorialProductCard } from './editorial-product-card';
import { DiamondDots, SectionTitle, useEditorialLayout } from './primitives';

const IMAGE_RATIO = 312 / 255;

/**
 * Kit "Just for You": a sideways carousel of large cards (255 wide on the 375 frame, so the
 * next one peeks in) that snaps card by card, with diamond page dots under it.
 */
export function JustForYou({
  products,
  loading,
  onOpenProduct,
}: {
  products: CardProduct[];
  loading: boolean;
  onOpenProduct: (product: CardProduct) => void;
}) {
  const { colors } = useAppTheme();
  const { width, s, gutter } = useEditorialLayout();
  const [page, setPage] = useState(0);
  const listRef = useRef<FlatList<CardProduct>>(null);
  // Never wider than ~70% of the page, so a second card always shows that the row scrolls.
  const cardWidth = Math.min(s(255), width * 0.7);
  const gap = s(10);
  const interval = cardWidth + gap;

  if (!loading && products.length === 0) return null;

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(event.nativeEvent.contentOffset.x / interval);
    if (next !== page) setPage(Math.max(0, Math.min(products.length - 1, next)));
  };

  return (
    <View style={{ paddingTop: s(23), paddingBottom: s(22.5) }}>
      <SectionTitle>Just for You</SectionTitle>
      {loading && products.length === 0 ? (
        <Skeleton label="Loading picks for you" style={{ paddingHorizontal: gutter, marginTop: s(20) }}>
          <View style={styles.row}>
            <Bone width={cardWidth} height={cardWidth * IMAGE_RATIO} />
            <Bone width={cardWidth * 0.4} height={cardWidth * IMAGE_RATIO} />
          </View>
        </Skeleton>
      ) : (
        <>
          <FlatList
            ref={listRef}
            data={products}
            keyExtractor={(item) => item.id}
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={interval}
            snapToAlignment="start"
            decelerationRate="fast"
            disableIntervalMomentum
            onScroll={onScroll}
            scrollEventThrottle={32}
            contentContainerStyle={{ paddingHorizontal: gutter, gap, paddingTop: s(22.6) }}
            renderItem={({ item }) => (
              <EditorialProductCard product={item} width={cardWidth} imageRatio={IMAGE_RATIO} nameSize={16} variant="home" onOpen={onOpenProduct} />
            )}
          />
          <DiamondDots count={Math.min(products.length, 8)} active={Math.min(page, 7)} color={colors.editorial.muted} gap={s(13.1) - 5.66} style={{ marginTop: s(15.6) }} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, overflow: 'hidden' },
});
