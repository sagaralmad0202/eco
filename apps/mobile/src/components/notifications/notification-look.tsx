import { Ionicons } from '@expo/vector-icons';
import type { Href } from 'expo-router';
import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

import { useEditorialLayout } from '@/components/home/editorial/primitives';
import type { AppNotification } from '@/services/notifications-api';
import { useAppTheme } from '@/theme';

type Tone = 'success' | 'warning' | 'danger' | 'info' | 'plain';

// The names of the server's catalogue (backend: services/notifications/catalogue.js).
const TYPES: Record<string, [ComponentProps<typeof Ionicons>['name'], Tone]> = {
  INFO: ['information-circle-outline', 'info'],
  SUCCESS: ['checkmark-circle-outline', 'success'],
  WARNING: ['warning-outline', 'warning'],
  ERROR: ['close-circle-outline', 'danger'],
  SYSTEM: ['shield-checkmark-outline', 'plain'],
  TASK: ['clipboard-outline', 'success'],
  USER: ['person-outline', 'info'],
  APPROVAL: ['help-circle-outline', 'warning'],
  REMINDER: ['time-outline', 'info'],
};

/** The round icon of a notification. A type this version does not know yet still gets a bell. */
export function NotificationIcon({ type }: { type: string }) {
  const { colors } = useAppTheme();
  const { s } = useEditorialLayout();
  const [name, tone] = TYPES[type] ?? ['notifications-outline', 'plain'];
  const { text, surface } = tone === 'plain' ? { text: colors.editorial.body, surface: colors.editorial.chip } : colors.status[tone];
  const size = s(40);
  return (
    <View style={[styles.icon, { width: size, height: size, borderRadius: size / 2, backgroundColor: surface }]}>
      <Ionicons name={name} size={s(20)} color={text} />
    </View>
  );
}

/** The screen a notification opens, from its address in the web shop; null when there is none here. */
export function linkOf(item: AppNotification): Href | null {
  if (item.app === 'admin') return null;
  if (item.event === 'account.password_changed') return '/change-password';
  const order = item.actionUrl?.match(/^\/orders\/([\w-]+)$/);
  if (order) return { pathname: '/orders/[orderId]', params: { orderId: order[1] } };
  if (item.actionUrl === '/cart') return '/bag';
  if (item.actionUrl === '/shop') return '/shop';
  return null;
}

const styles = StyleSheet.create({
  icon: { alignItems: 'center', justifyContent: 'center' },
});
