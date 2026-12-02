import React from 'react';
import {
  Modal,
  StyleSheet,
  View,
  ScrollView,
} from 'react-native';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { Ionicons } from '@expo/vector-icons';
import { font, typography, useAppTheme } from '@/theme';
import type { SizeChart } from '@/services/products-api';

interface SizeChartModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** The supplier's chart for this style. The modal is only offered when there is one. */
  chart: SizeChart;
}

/** The supplier's own chart, labelled with what is measured and in which unit. */
export default function SizeChartModal({ isOpen, onClose, chart }: SizeChartModalProps) {
  const { colors, elevation } = useAppTheme();
  const basis = chart.basis === 'body' ? 'Body measurements' : 'Garment measurements';

  return (
    <Modal
      visible={isOpen}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={[styles.backdrop, { backgroundColor: colors.overlay.scrim }]}>
        <Touchable
          style={styles.backdropTouch}
          activeOpacity={1}
          scaleTo={1}
          accessibilityLabel="Close size chart"
          onPress={onClose}
        />
        <View
          style={[
            styles.dialog,
            elevation.xl,
            {
              backgroundColor: colors.surface.raised,
              borderColor: colors.border.default,
            },
          ]}
        >
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={[styles.title, { color: colors.text.primary }]}>Size chart</Text>
              <Text style={[styles.subtitle, { color: colors.text.secondary }]}>
                {basis} in {chart.unit === 'cm' ? 'centimetres' : 'inches'}
              </Text>
            </View>
            <Touchable
              onPress={onClose}
              style={[
                styles.closeBtn,
                { backgroundColor: colors.surface.muted },
              ]}
              hitSlop={8}
            >
              <Ionicons name="close" size={18} color={colors.text.primary} />
            </Touchable>
          </View>

          {/* Table */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.table}>
              <View
                style={[
                  styles.tableRow,
                  styles.tableHeaderRow,
                  { borderBottomColor: colors.border.default },
                ]}
              >
                <Text style={[styles.colHeader, { color: colors.text.secondary }]}>Size</Text>
                {chart.columns.map((column) => (
                  <Text key={column} style={[styles.colHeader, { color: colors.text.secondary }]}>
                    {column}
                  </Text>
                ))}
              </View>

              {chart.rows.map((row) => (
                <View key={row.size} style={[styles.tableRow, { borderBottomColor: colors.border.subtle }]}>
                  <Text style={[styles.cellBold, { color: colors.text.primary }]}>{row.size}</Text>
                  {chart.columns.map((column, index) => (
                    <Text key={column} style={[styles.cell, { color: colors.text.secondary }]}>
                      {row.values[index] ?? '—'}
                    </Text>
                  ))}
                </View>
              ))}
            </View>
          </ScrollView>

          {/* Close button */}
          <Touchable
            style={[styles.doneBtn, { backgroundColor: colors.action.primary }]}
            onPress={onClose}
            activeOpacity={0.85}
          >
            <Text style={[styles.doneBtnText, { color: colors.action.onPrimary }]}>
              Close
            </Text>
          </Touchable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  backdropTouch: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  dialog: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 24,
    padding: 22,
    borderWidth: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  title: {
    ...typography.title,
  },
  subtitle: {
    ...typography.caption,
    marginTop: 3,
    maxWidth: 260,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  table: {
    minWidth: 320,
    marginVertical: 8,
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 12,
    borderBottomWidth: 1,
    alignItems: 'center',
  },
  tableHeaderRow: {
    paddingBottom: 8,
  },
  colHeader: {
    ...typography.labelSmall,
    ...font('semibold'),
    flex: 1,
    textTransform: 'uppercase',
  },
  cellBold: {
    ...typography.label,
    ...font('semibold'),
    flex: 1,
  },
  cell: {
    ...typography.bodySmall,
    flex: 1,
  },
  doneBtn: {
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
  },
  doneBtnText: {
    ...typography.label,
    ...font('semibold'),
  },
});
