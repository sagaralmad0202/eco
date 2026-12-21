import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { useAppTheme } from '@/theme';

import { DiamondRule, headingFace, serifItalic, useEditorialLayout } from './primitives';

/**
 * Kit brand strip: wordmarks between two diamond rules. The kit shows third-party luxury logos;
 * eco shows the brands it actually stocks (from the catalogue's brand facet), set as type,
 * three to a row. Each opens Shop searching that brand.
 */
export function BrandRow({ brands, onOpenBrand }: { brands: string[]; onOpenBrand: (brand: string) => void }) {
  const { colors } = useAppTheme();
  const { width, s, fs, gutter } = useEditorialLayout();
  if (brands.length === 0) return null;
  const perRow = Math.min(3, brands.length);
  const cellWidth = (width - gutter * 2) / perRow;

  return (
    <View style={{ paddingVertical: s(12), gap: s(20) }} accessibilityLabel="Our brands">
      <DiamondRule color={colors.editorial.muted} />
      <View style={[styles.grid, { paddingHorizontal: gutter, rowGap: s(16) }]}>
        {brands.slice(0, 6).map((brand, index) => (
          <Touchable
            key={brand}
            accessibilityRole="button"
            accessibilityLabel={`Shop ${brand}`}
            activeOpacity={0.6}
            onPress={() => onOpenBrand(brand)}
            style={[styles.cell, { width: cellWidth }]}
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={1.3}
              style={[
                // Alternate faces, like the kit's mix of serif and spaced sans logos.
                index % 2 === 0 ? styles.sans : serifItalic,
                {
                  color: colors.editorial.body,
                  fontSize: index % 2 === 0 ? fs(15) : fs(20),
                  letterSpacing: index % 2 === 0 ? fs(4) : 0.5,
                },
              ]}
            >
              {index % 2 === 0 ? brand.toUpperCase() : brand}
            </Text>
          </Touchable>
        ))}
      </View>
      <DiamondRule color={colors.editorial.muted} />
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  cell: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  sans: { ...headingFace },
});
