import { Ionicons } from '@expo/vector-icons';
import { Image, ScrollView, StyleSheet, View } from 'react-native';

import { Float } from '@/components/ui/motion';
import { PressableScale } from '@/components/ui/pressable';
import { Text } from '@/components/ui/text';
import type { CategoryNode } from '@/services/products-api';
import { font, pressScale, shape, typography, useAppTheme } from '@/theme';

import { gradient } from './gradient';

/** Card size from the design (280 × 230); narrower phones shrink it so the next card peeks. */
const CARD_MAX_WIDTH = 280;
const CARD_HEIGHT = 230;
const CARD_GAP = 16;
/** How far the hero illustration drifts, in points. */
const HERO_DRIFT = 5;

type PromoCarouselProps = {
  contentWidth: number;
  /** Page margin; the rail runs to the screen edge but its first card lines up with it. */
  pageMargin: number;
  departments: CategoryNode[];
  onOpenHero: () => void;
  onOpenDepartment: (department: CategoryNode) => void;
};

/**
 * The design's swipeable promo row: a lead campaign card (the design's blue "best deals" card,
 * now eco green) followed by one soft-green card per department, from the live category tree.
 */
export function PromoCarousel({ contentWidth, pageMargin, departments, onOpenHero, onOpenDepartment }: PromoCarouselProps) {
  const cardWidth = Math.min(CARD_MAX_WIDTH, contentWidth - pageMargin * 2 - 32);

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      decelerationRate="fast"
      snapToInterval={cardWidth + CARD_GAP}
      snapToAlignment="start"
      contentContainerStyle={[styles.rail, { paddingHorizontal: pageMargin }]}
    >
      <HeroCard width={cardWidth} onPress={onOpenHero} />
      {departments.map((department) => (
        <DepartmentCard key={department.id} width={cardWidth} department={department} onPress={() => onOpenDepartment(department)} />
      ))}
    </ScrollView>
  );
}

/** Lead card: green band with a curved bottom edge; the photo spills out over it. */
function HeroCard({ width, onPress }: { width: number; onPress: () => void }) {
  const { colors, elevation } = useAppTheme();
  return (
    <PressableScale
      scaleTo={pressScale.card}
      accessibilityRole="button"
      accessibilityLabel="New in women’s clothing. Tops and shirts for every day. Shop tops"
      onPress={onPress}
      style={[styles.card, elevation.glow, { width, backgroundColor: colors.surface.default }]}
    >
      <View style={[styles.heroBand, gradient(colors.promo.start, colors.promo.end, '160deg')]} />
      <View style={styles.heroCopy}>
        <Text style={[styles.heroEyebrow, { color: colors.promo.onPromoMuted }]}>NEW IN WOMEN’S CLOTHING</Text>
        <Text maxFontSizeMultiplier={1.2} style={[styles.heroTitle, { color: colors.promo.onPromo }]}>
          Tops & shirts{'\n'}for every day.
        </Text>
      </View>
      <View style={styles.heroCta}>
        <Text style={[styles.ctaText, { color: colors.text.primary }]}>Shop tops</Text>
        <Ionicons name="arrow-forward" size={14} color={colors.icon.primary} />
      </View>
      {/* Drifts slowly so the first screen feels alive without asking for attention. */}
      <Float style={styles.heroFloat} distance={HERO_DRIFT}>
        <Image source={require('@/assets/images/hero-right-4.webp')} style={styles.heroImg} resizeMode="contain" accessible={false} />
      </Float>
    </PressableScale>
  );
}

/** A department card (the design's "Men's fashion" card): soft green, name and a way in. */
function DepartmentCard({ width, department, onPress }: { width: number; department: CategoryNode; onPress: () => void }) {
  const { colors, elevation } = useAppTheme();
  const count = department.productCount;
  const detail = count > 0 ? `Explore ${count} ${count === 1 ? 'style' : 'styles'}` : 'See what’s new';
  return (
    <PressableScale
      scaleTo={pressScale.card}
      accessibilityRole="button"
      accessibilityLabel={`${department.name}. ${detail}`}
      onPress={onPress}
      style={[styles.card, styles.deptCard, elevation.tile, { width }, gradient(colors.promo.softStart, colors.promo.softEnd, '160deg')]}
    >
      <Text numberOfLines={2} maxFontSizeMultiplier={1.2} style={[styles.deptName, { color: colors.promo.onSoft }]}>
        {department.name.toUpperCase()}
      </Text>
      <Text style={[styles.deptDetail, { color: colors.promo.onSoftMuted }]}>{detail}</Text>
      <View style={[styles.deptArrow, { backgroundColor: colors.promo.start }]}>
        <Ionicons name="arrow-forward" size={18} color={colors.promo.onPromo} />
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  rail: { gap: CARD_GAP, paddingTop: 8, paddingBottom: 20 },
  card: { height: CARD_HEIGHT, borderRadius: shape.card, overflow: 'hidden' },

  // ─── Hero ────────────────────────────────────────
  /** Wider than the card with big bottom radii, so its lower edge reads as a gentle curve. */
  heroBand: {
    position: 'absolute',
    top: 0,
    left: -40,
    right: -40,
    height: 150,
    borderBottomLeftRadius: 200,
    borderBottomRightRadius: 200,
  },
  heroCopy: { paddingTop: 24, paddingHorizontal: 24, zIndex: 2 },
  heroEyebrow: { ...typography.overline, marginBottom: 8 },
  heroTitle: { ...typography.titleLarge, ...font('semibold'), letterSpacing: -0.6 },
  heroCta: { position: 'absolute', left: 24, bottom: 20, flexDirection: 'row', alignItems: 'center', gap: 6, zIndex: 2 },
  ctaText: { ...typography.labelSmall, ...font('semibold') },
  heroFloat: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 1, pointerEvents: 'none' },
  heroImg: { position: 'absolute', right: -8, bottom: -HERO_DRIFT, width: 150, height: 170 },

  // ─── Department ──────────────────────────────────
  deptCard: { padding: 24, justifyContent: 'flex-end' },
  deptName: { ...typography.titleLarge, letterSpacing: -0.4 },
  deptDetail: { ...typography.bodySmall, ...font('medium'), marginTop: 6 },
  deptArrow: {
    position: 'absolute',
    top: 20,
    right: 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
