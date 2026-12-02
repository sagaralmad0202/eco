import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { ColorDot } from '@/components/ui/color-dot';
import { IconButton } from '@/components/ui/icon-button';
import { PressableScale } from '@/components/ui/pressable';
import { Text } from '@/components/ui/text';
import { productsApi, type CatalogueQuery, type Facets } from '@/services/products-api';
import { haptics, shape, spacing, useAppTheme } from '@/theme';

import { EMPTY_SELECTION, PRICE_BUCKETS, selectionCount, selectionQuery, toggle, type FilterSelection } from './filters';

type Props = {
  visible: boolean;
  /** Category, collection and search the list is already narrowed to. */
  baseQuery: CatalogueQuery;
  selection: FilterSelection;
  onApply: (selection: FilterSelection) => void;
  onClose: () => void;
};

const DISCOUNT_STEPS = [10, 20, 30, 40, 50];

/**
 * Filters for the shop list. Choices are a draft until "Show N products", and
 * every option shows how many styles it would leave, recounted as the draft
 * changes. Options with nothing to show are left out.
 */
export function FilterSheet({ visible, baseQuery, selection, onApply, onClose }: Props) {
  const { colors, elevation } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState(selection);
  const [facets, setFacets] = useState<Facets | null>(null);
  const [counting, setCounting] = useState(false);
  const request = useRef(0);

  useEffect(() => {
    if (visible) setDraft(selection);
  }, [visible, selection]);

  // Recount whenever the draft changes. Only the latest answer is kept.
  useEffect(() => {
    if (!visible) return;
    const id = ++request.current;
    setCounting(true);
    const timer = setTimeout(() => {
      productsApi
        .facets({ ...baseQuery, ...selectionQuery(draft) })
        .then((next) => { if (id === request.current) setFacets(next); })
        .catch(() => {})
        .finally(() => { if (id === request.current) setCounting(false); });
    }, 180);
    return () => clearTimeout(timer);
  }, [visible, baseQuery, draft]);

  const update = (next: FilterSelection) => setDraft(next);
  const total = facets?.total ?? null;
  const priceCount = (id: string) => facets?.price.buckets.find((b) => b.id === id)?.count ?? 0;
  const discountCount = (min: number) => facets?.discounts.find((d) => d.min === min)?.count ?? 0;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: colors.overlay.scrim }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close filters" />
        <View
          accessibilityViewIsModal
          style={[styles.sheet, elevation.xl, { backgroundColor: colors.surface.raised, paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
          <View style={[styles.header, { borderBottomColor: colors.border.subtle }]}>
            <Text variant="titleLarge" accessibilityRole="header">Filters</Text>
            <IconButton icon="close" accessibilityLabel="Close filters" onPress={onClose} />
          </View>

          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            {!facets ? (
              <ActivityIndicator style={styles.loading} color={colors.icon.secondary} accessibilityLabel="Loading filters" />
            ) : (
              <>
                {facets.sizes.map((group) => (
                  <Section key={group.system} title={group.system === 'ALPHA' ? 'Size' : group.label}>
                    <View style={styles.wrap}>
                      {group.values.map((v) => (
                        <Chip
                          key={v.value}
                          label={v.label}
                          count={v.count}
                          selected={draft.sizes.includes(v.value)}
                          accessibilityLabel={`Size ${v.label}, ${v.count} ${v.count === 1 ? 'style' : 'styles'}`}
                          onPress={() => update({ ...draft, sizes: toggle(draft.sizes, v.value) })}
                        />
                      ))}
                    </View>
                  </Section>
                ))}

                {facets.colors.length > 0 && (
                  <Section title="Colour">
                    <View style={styles.wrap}>
                      {facets.colors.map((c) => {
                        const selected = draft.colors.includes(c.id);
                        return (
                          <PressableScale
                            key={c.id}
                            haptic="selection"
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: selected }}
                            accessibilityLabel={`${c.label}, ${c.count} ${c.count === 1 ? 'style' : 'styles'}`}
                            onPress={() => update({ ...draft, colors: toggle(draft.colors, c.id) })}
                            style={[styles.colour, {
                              borderRadius: shape.chip,
                              borderColor: selected ? colors.border.focus : colors.border.default,
                              backgroundColor: selected ? colors.surface.muted : colors.surface.default,
                            }]}>
                            <ColorDot color={c.hex ?? (c.id === 'multicolour' ? 'multicolour' : '#B8B8B8')} size={16} />
                            <Text variant="label" weight={selected ? 'semibold' : 'medium'}>{c.label}</Text>
                            <Text variant="labelSmall" tone="tertiary">{c.count}</Text>
                          </PressableScale>
                        );
                      })}
                    </View>
                  </Section>
                )}

                {facets.price.buckets.length > 0 && (
                  <Section title="Price">
                    <View style={styles.wrap}>
                      {PRICE_BUCKETS.filter((b) => priceCount(b.id) > 0 || draft.price === b.id).map((b) => (
                        <Chip
                          key={b.id}
                          label={b.label}
                          count={priceCount(b.id)}
                          selected={draft.price === b.id}
                          onPress={() => update({ ...draft, price: draft.price === b.id ? null : b.id })}
                        />
                      ))}
                    </View>
                  </Section>
                )}

                {facets.discounts.length > 0 && (
                  <Section title="Discount">
                    <View style={styles.wrap}>
                      {DISCOUNT_STEPS.filter((d) => discountCount(d) > 0 || draft.minDiscount === d).map((d) => (
                        <Chip
                          key={d}
                          label={`${d}% or more`}
                          count={discountCount(d)}
                          selected={draft.minDiscount === d}
                          onPress={() => update({ ...draft, minDiscount: draft.minDiscount === d ? null : d })}
                        />
                      ))}
                    </View>
                  </Section>
                )}

                <View style={[styles.switchRow, { borderTopColor: colors.border.subtle }]}>
                  <View style={styles.flex}>
                    <Text variant="label" weight="semibold">In stock only</Text>
                    <Text variant="bodySmall" tone="secondary">Hide sizes and colours that are sold out</Text>
                  </View>
                  <Switch
                    accessibilityLabel="In stock only"
                    value={draft.inStock}
                    onValueChange={(inStock) => { haptics.selection(); update({ ...draft, inStock }); }}
                    trackColor={{ true: colors.action.primary, false: colors.border.default }}
                  />
                </View>
              </>
            )}
          </ScrollView>

          <View style={[styles.footer, { borderTopColor: colors.border.subtle }]}>
            <Button
              title="Clear all"
              variant="outline"
              disabled={selectionCount(draft) === 0}
              onPress={() => update(EMPTY_SELECTION)}
              style={styles.clear}
            />
            <Button
              title={total === null ? 'Show products' : total === 0 ? 'No products' : `Show ${total} ${total === 1 ? 'product' : 'products'}`}
              loading={counting && total === null}
              disabled={total === 0}
              onPress={() => onApply(draft)}
              style={styles.flex}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="label" weight="semibold" accessibilityRole="header">{title}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '88%', borderTopLeftRadius: shape.sheet, borderTopRightRadius: shape.sheet },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: spacing.xl,
    paddingRight: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  body: { paddingHorizontal: spacing.xl, paddingTop: spacing.lg, paddingBottom: spacing.xl, gap: spacing.xl },
  loading: { paddingVertical: spacing['3xl'] },
  section: { gap: spacing.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  colour: {
    minHeight: 40,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    paddingTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  flex: { flex: 1 },
  footer: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  clear: { minWidth: 112 },
});
