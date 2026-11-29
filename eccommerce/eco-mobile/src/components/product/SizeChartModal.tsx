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

const SIZES_DATA = [
  { size: 'XS', chest: '32-34"', waist: '24-26"' },
  { size: 'S', chest: '34-36"', waist: '26-28"' },
  { size: 'M', chest: '38-40"', waist: '30-32"' },
  { size: 'L', chest: '42-44"', waist: '34-36"' },
  { size: 'XL', chest: '46-48"', waist: '38-40"' },
];

interface SizeChartModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function SizeChartModal({ isOpen, onClose }: SizeChartModalProps) {
  const { colors, elevation } = useAppTheme();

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
              <Text style={[styles.title, { color: colors.text.primary }]}>Size Chart</Text>
              <Text style={[styles.subtitle, { color: colors.text.secondary }]}>
                Find your size. If between sizes, recommend sizing up.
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
                <Text style={[styles.colHeader, { color: colors.text.secondary }]}>
                  Size
                </Text>
                <Text style={[styles.colHeader, { color: colors.text.secondary }]}>
                  Chest
                </Text>
                <Text style={[styles.colHeader, { color: colors.text.secondary }]}>
                  Waist
                </Text>
              </View>

              {SIZES_DATA.map((row) => (
                <View
                  key={row.size}
                  style={[
                    styles.tableRow,
                    { borderBottomColor: colors.border.subtle },
                  ]}
                >
                  <Text style={[styles.cellBold, { color: colors.text.primary }]}>
                    {row.size}
                  </Text>
                  <Text style={[styles.cell, { color: colors.text.secondary }]}>
                    {row.chest}
                  </Text>
                  <Text style={[styles.cell, { color: colors.text.secondary }]}>
                    {row.waist}
                  </Text>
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
