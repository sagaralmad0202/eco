import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DiamondRule, headingFace, MAX_CONTENT_WIDTH, useEditorialLayout, kitBarHeight } from '@/components/home/editorial/primitives';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { productsApi, type CatalogueQuery, type Facets } from '@/services/products-api';
import { haptics, useAppTheme } from '@/theme';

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
 * Filters for the shop list, drawn in the HiFashion kit's style like its cart and menu
 * (Figma 969:9325, 969:9278): ✕ and a tracked "FILTER" title, tracked section titles, round
 * size buttons, colour dots, outlined chips, and a black bar at the bottom. Choices are a draft
 * until the bar is tapped, and every option shows how many styles it would leave, recounted as
 * the draft changes. Options with nothing to show are left out.
 */
export function FilterSheet({ visible, baseQuery, selection, onApply, onClose }: Props) {
  const { colors } = useAppTheme();
  const { s, fs, gutter } = useEditorialLayout();
  const [draft, setDraft] = useState(selection);
  const [facets, setFacets] = useState<Facets | null>(null);
  const [counting, setCounting] = useState(false);
  const request = useRef(0);
  const ink = colors.editorial.ink;
  const body = colors.editorial.body;
  const muted = colors.editorial.muted;
  const rule = colors.editorial.rule;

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

  const update = (next: FilterSelection) => { haptics.selection(); setDraft(next); };
  const total = facets?.total ?? null;
  const priceCount = (id: string) => facets?.price.buckets.find((b) => b.id === id)?.count ?? 0;
  const discountCount = (min: number) => facets?.discounts.find((d) => d.min === min)?.count ?? 0;
  const chosen = selectionCount(draft);
  const barLabel = total === null ? 'SHOW PRODUCTS' : total === 0 ? 'NO PRODUCTS' : `SHOW ${total} ${total === 1 ? 'PRODUCT' : 'PRODUCTS'}`;
  const circle = Math.max(36, s(36));

  /** An outlined pill like the shop's applied-filter chips; dark when chosen. */
  const pill = (key: string, label: string, count: number, selected: boolean, onPress: () => void) => (
    <Touchable
      key={key}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${label}, ${count} ${count === 1 ? 'style' : 'styles'}`}
      activeOpacity={0.65}
      onPress={onPress}
      style={[styles.row, styles.pill, {
        minHeight: Math.max(34, s(34)),
        paddingHorizontal: s(14),
        gap: s(6),
        borderColor: selected ? colors.editorial.button : rule,
        backgroundColor: selected ? colors.editorial.button : 'transparent',
      }]}
    >
      <Text style={[headingFace, { color: selected ? colors.editorial.onButton : ink, fontSize: fs(13) }]}>{label}</Text>
      <Text style={[headingFace, { color: selected ? colors.editorial.onButton : muted, fontSize: fs(11), opacity: selected ? 0.75 : 1 }]}>{count}</Text>
    </Touchable>
  );

  const section = (title: string, children: React.ReactNode) => (
    <View style={{ gap: s(14) }}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.4} style={[headingFace, { color: ink, fontSize: fs(14), letterSpacing: fs(14) * 0.25 }]}>
        {title.toUpperCase()}
      </Text>
      {children}
    </View>
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <SafeAreaView edges={['top', 'bottom']} style={[styles.flex, { backgroundColor: colors.editorial.page }]}>
        <View style={[styles.flex, styles.page]} accessibilityViewIsModal>
          <View style={{ paddingHorizontal: gutter }}>
            <Touchable accessibilityRole="button" accessibilityLabel="Close filters" onPress={onClose} hitSlop={8} style={styles.close}>
              <Ionicons name="close" size={24} color={ink} />
            </Touchable>
            <Text
              accessibilityRole="header"
              maxFontSizeMultiplier={1.4}
              style={[headingFace, { color: ink, fontSize: fs(18), letterSpacing: fs(18) * 0.25, marginTop: s(2), marginBottom: s(16) }]}
            >
              FILTER
            </Text>
          </View>

          <ScrollView contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: s(24), gap: s(28) }} showsVerticalScrollIndicator={false}>
            {!facets ? (
              <ActivityIndicator style={{ paddingVertical: s(48) }} color={muted} accessibilityLabel="Loading filters" />
            ) : (
              <>
                {facets.sizes.map((group) => (
                  <View key={group.system}>
                    {section(group.system === 'ALPHA' ? 'Size' : group.label, (
                      <View style={[styles.wrap, { gap: s(10) }]}>
                        {group.values.map((v) => {
                          const selected = draft.sizes.includes(v.value);
                          return (
                            <Touchable
                              key={v.value}
                              accessibilityRole="checkbox"
                              accessibilityState={{ checked: selected }}
                              accessibilityLabel={`Size ${v.label}, ${v.count} ${v.count === 1 ? 'style' : 'styles'}`}
                              activeOpacity={0.7}
                              onPress={() => update({ ...draft, sizes: toggle(draft.sizes, v.value) })}
                              style={[styles.circle, {
                                minWidth: circle,
                                height: circle,
                                borderRadius: circle / 2,
                                borderColor: selected ? colors.editorial.button : rule,
                                backgroundColor: selected ? colors.editorial.button : 'transparent',
                              }]}
                            >
                              <Text style={[headingFace, { color: selected ? colors.editorial.onButton : body, fontSize: fs(12) }]}>{v.label}</Text>
                            </Touchable>
                          );
                        })}
                      </View>
                    ))}
                  </View>
                ))}

                {facets.colors.length > 0 && section('Color', (
                  <View style={[styles.wrap, { gap: s(14) }]}>
                    {facets.colors.map((c) => {
                      const selected = draft.colors.includes(c.id);
                      return (
                        <Touchable
                          key={c.id}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: selected }}
                          accessibilityLabel={`${c.label}, ${c.count} ${c.count === 1 ? 'style' : 'styles'}`}
                          activeOpacity={0.7}
                          onPress={() => update({ ...draft, colors: toggle(draft.colors, c.id) })}
                          style={[styles.colour, { width: s(56), gap: s(6) }]}
                        >
                          <View style={[styles.ring, { borderColor: selected ? ink : 'transparent' }]}>
                            {c.id === 'multicolour' && !c.hex ? (
                              <View style={[styles.dot, styles.multi, { borderColor: rule }]}>
                                {['#C0392B', '#E6B422', '#2E86C1', '#27AE60'].map((hex) => <View key={hex} style={[styles.flex, { backgroundColor: hex }]} />)}
                              </View>
                            ) : (
                              <View style={[styles.dot, { backgroundColor: c.hex ?? '#B8B8B8', borderColor: rule }]} />
                            )}
                          </View>
                          <Text numberOfLines={1} style={[headingFace, { color: selected ? ink : body, fontSize: fs(11) }]}>{c.label}</Text>
                        </Touchable>
                      );
                    })}
                  </View>
                ))}

                {facets.price.buckets.length > 0 && section('Price', (
                  <View style={[styles.wrap, { gap: s(8) }]}>
                    {PRICE_BUCKETS.filter((b) => priceCount(b.id) > 0 || draft.price === b.id).map((b) =>
                      pill(b.id, b.label, priceCount(b.id), draft.price === b.id, () => update({ ...draft, price: draft.price === b.id ? null : b.id })),
                    )}
                  </View>
                ))}

                {facets.discounts.length > 0 && section('Discount', (
                  <View style={[styles.wrap, { gap: s(8) }]}>
                    {DISCOUNT_STEPS.filter((d) => discountCount(d) > 0 || draft.minDiscount === d).map((d) =>
                      pill(String(d), `${d}% or more`, discountCount(d), draft.minDiscount === d, () => update({ ...draft, minDiscount: draft.minDiscount === d ? null : d })),
                    )}
                  </View>
                ))}

                <DiamondRule color={rule} />
              </>
            )}
          </ScrollView>

          <View style={[styles.row, { justifyContent: 'center', paddingVertical: s(6) }]}>
            <Touchable
              accessibilityRole="button"
              accessibilityState={{ disabled: chosen === 0 }}
              disabled={chosen === 0}
              activeOpacity={0.65}
              onPress={() => update(EMPTY_SELECTION)}
              style={styles.clear}
            >
              <Text style={[headingFace, { color: chosen === 0 ? muted : ink, fontSize: fs(13), letterSpacing: fs(13) * 0.2, textDecorationLine: chosen === 0 ? 'none' : 'underline' }]}>
                CLEAR ALL{chosen ? ` (${chosen})` : ''}
              </Text>
            </Touchable>
          </View>

          {/* The kit's black bar, as on the cart's BUY NOW. */}
          <Touchable
            accessibilityRole="button"
            accessibilityState={{ disabled: total === 0, busy: counting }}
            accessibilityLabel={barLabel.toLowerCase()}
            disabled={total === 0}
            activeOpacity={0.85}
            onPress={() => onApply(draft)}
            style={[styles.row, styles.bar, { backgroundColor: colors.editorial.button, minHeight: kitBarHeight(s), gap: s(12), opacity: total === 0 ? 0.5 : 1 }]}
          >
            {counting && total === null ? (
              <ActivityIndicator color={colors.editorial.onButton} />
            ) : (
              <Ionicons name="checkmark" size={20} color={colors.editorial.onButton} />
            )}
            <Text style={[headingFace, { color: colors.editorial.onButton, fontSize: fs(16), letterSpacing: fs(16) * 0.2 }]}>{barLabel}</Text>
          </Touchable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  page: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  close: { width: 44, height: 44, alignItems: 'flex-start', justifyContent: 'center' },
  pill: { borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: 999 },
  circle: { borderWidth: StyleSheet.hairlineWidth * 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  colour: { alignItems: 'center' },
  ring: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 24, height: 24, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth * 2, overflow: 'hidden' },
  multi: { flexDirection: 'row' },
  clear: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  bar: { justifyContent: 'center' },
});
