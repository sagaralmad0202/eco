import { Ionicons } from '@expo/vector-icons';
import { ActionSheet, Modal, Toast } from '@ant-design/react-native';
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';

import { KitButton } from '@/components/auth/kit-auth';
import { MAX_CONTENT_WIDTH, SectionTitle, headingFace, useEditorialLayout } from '@/components/home/editorial/primitives';
import { StoreHeader } from '@/components/home/editorial/store-header';
import { linkOf, NotificationIcon } from '@/components/notifications/notification-look';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { useAuth } from '@/context/auth-context';
import { useNotifications } from '@/context/notifications-context';
import { useBackTo } from '@/hooks/use-back-to';
import { notificationsApi, type AppNotification } from '@/services/notifications-api';
import { haptics, useAppTheme } from '@/theme';
import { timeAgo } from '@/utils/time-ago';

/** Everything eco told the shopper: orders, payments and the account. Opened with the bell. */
export default function NotificationsScreen() {
  const router = useRouter();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const goBack = useBackTo((from?.startsWith('/') ? from : '/profile') as Href);
  const { colors, isDark } = useAppTheme();
  const { s, fs } = useEditorialLayout();
  const { user, isAuthenticated, isLoading } = useAuth();

  return (
    <View style={[styles.flex, { backgroundColor: colors.editorial.sheet }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <StoreHeader back={{ label: 'Go back', onPress: goBack }} />
      {isAuthenticated && user ? (
        // A new account starts with a new, empty list.
        <NotificationList key={user.id} />
      ) : isLoading ? null : (
        <View style={[styles.message, { gap: s(24), paddingHorizontal: s(32) }]}>
          <Text style={[headingFace, styles.center, { color: colors.editorial.body, fontSize: fs(14), lineHeight: fs(22) }]}>Sign in to see news about your orders.</Text>
          <KitButton label="Sign in" onPress={() => router.push('/login')} />
        </View>
      )}
    </View>
  );
}

function NotificationList() {
  const router = useRouter();
  const { colors, isDark } = useAppTheme();
  const { s, fs, gutter } = useEditorialLayout();
  const { unread, setUnread, revision } = useNotifications();
  const { ink, body, label, muted, rule, accent } = colors.editorial;

  const [unreadOnly, setUnreadOnly] = useState(false);
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [more, setMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const page = useRef(1);
  const loadingMore = useRef(false);
  // Only the newest answer counts; a change made meanwhile makes the ones on their way old.
  const request = useRef(0);

  const load = useCallback(async () => {
    const id = ++request.current;
    loadingMore.current = false;
    try {
      const data = await notificationsApi.list(1, unreadOnly);
      if (id !== request.current) return;
      page.current = 1;
      setItems(data.items);
      setMore(data.pagination.totalPages > 1);
      setUnread(data.unread);
      setFailed(false);
    } catch {
      if (id === request.current) setFailed(true);
    }
  }, [unreadOnly, setUnread]);

  // Again whenever the page comes into view, and when something arrives while it is open.
  useFocusEffect(
    useCallback(() => {
      void load();
      // eslint-disable-next-line react-hooks/exhaustive-deps -- `revision` is the reason to load again
    }, [load, revision]),
  );

  const loadMore = async () => {
    if (!more || loadingMore.current) return;
    loadingMore.current = true;
    const id = request.current;
    try {
      const next = page.current + 1;
      const data = await notificationsApi.list(next, unreadOnly);
      if (id !== request.current) return;
      page.current = next;
      // One that arrived meanwhile moves the pages along: never list a notification twice.
      setItems((old) => [...(old ?? []), ...data.items.filter((item) => !old?.some((o) => o.id === item.id))]);
      setMore(data.pagination.totalPages > next);
    } catch {
      // The end of the list asks again when it is next reached.
    } finally {
      if (id === request.current) loadingMore.current = false;
    }
  };

  /** Shows a change at once; if the server refuses it, the list is loaded as it really is. */
  const change = async (edit: (list: AppNotification[]) => AppNotification[], send: () => Promise<{ unread: number }>, problem: string) => {
    request.current += 1;
    loadingMore.current = false;
    setItems((list) => list && edit(list));
    try {
      setUnread((await send()).unread);
    } catch {
      haptics.error();
      Toast.fail(problem, 2);
      void load();
    }
  };

  const setRead = (item: AppNotification, isRead: boolean) => {
    if (item.isRead === isRead) return;
    void change(
      (list) => list.map((n) => (n.id === item.id ? { ...n, isRead } : n)),
      () => notificationsApi.setRead(item.id, isRead),
      'Couldn’t change the notification',
    );
  };
  const remove = (item: AppNotification) =>
    void change((list) => list.filter((n) => n.id !== item.id), () => notificationsApi.remove(item.id), 'Couldn’t delete the notification');
  const markAllRead = () =>
    void change((list) => list.map((n) => ({ ...n, isRead: true })), notificationsApi.markAllRead, 'Couldn’t mark them as read');
  const clearAll = () =>
    Modal.alert('Delete all notifications?', 'This can’t be undone. Your orders stay as they are.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete all',
        style: { color: colors.status.danger.text },
        onPress: () => {
          setMore(false);
          void change(() => [], notificationsApi.clear, 'Couldn’t delete them');
        },
      },
    ]);

  const sheet = { tintColor: colors.text.primary, userInterfaceStyle: isDark ? ('dark' as const) : ('light' as const) };
  const showItemMenu = (item: AppNotification) => {
    haptics.selection();
    ActionSheet.showActionSheetWithOptions(
      { ...sheet, title: item.title, options: [item.isRead ? 'Mark as unread' : 'Mark as read', 'Delete', 'Cancel'], destructiveButtonIndex: 1, cancelButtonIndex: 2 },
      (index) => {
        if (index === 0) setRead(item, !item.isRead);
        if (index === 1) remove(item);
      },
    );
  };
  const openSettings = () => router.push({ pathname: '/notification-settings', params: { from: '/notifications' } });
  const showPageMenu = () => {
    haptics.selection();
    const actions = [
      ...(unread > 0 ? [{ label: 'Mark all as read', run: markAllRead }] : []),
      { label: 'Notification settings', run: openSettings },
      ...(items?.length ? [{ label: 'Delete all', run: clearAll }] : []),
    ];
    ActionSheet.showActionSheetWithOptions(
      {
        ...sheet,
        title: 'Notifications',
        options: [...actions.map((action) => action.label), 'Cancel'],
        destructiveButtonIndex: items?.length ? actions.length - 1 : undefined,
        cancelButtonIndex: actions.length,
      },
      (index) => actions[index]?.run(),
    );
  };

  const open = (item: AppNotification) => {
    setRead(item, true);
    const to = linkOf(item);
    if (to) router.push(to);
  };

  const filter = (text: string, value: boolean) => {
    const selected = unreadOnly === value;
    return (
      <Touchable
        accessibilityRole="button"
        accessibilityState={{ selected }}
        activeOpacity={0.65}
        hitSlop={{ top: 4, bottom: 4 }}
        onPress={() => {
          if (selected) return;
          haptics.selection();
          setItems(null);
          setFailed(false);
          setUnreadOnly(value);
        }}
        style={[styles.pill, { minHeight: s(36), paddingHorizontal: s(16), backgroundColor: selected ? colors.editorial.button : colors.editorial.chip }]}
      >
        <Text maxFontSizeMultiplier={1.4} style={[headingFace, { color: selected ? colors.editorial.onButton : label, fontSize: fs(14) }]}>{text}</Text>
      </Touchable>
    );
  };

  const header = (
    <View style={{ paddingTop: s(29.5), paddingBottom: s(12) }}>
      <SectionTitle ruleTop={32.6}>Notifications</SectionTitle>
      <View style={[styles.row, { gap: s(8), marginTop: s(20) }]}>
        {filter('All', false)}
        {filter(unread > 0 ? `Unread (${unread})` : 'Unread', true)}
        <View style={styles.flex} />
        <Touchable accessibilityRole="button" accessibilityLabel="More options" activeOpacity={0.6} onPress={showPageMenu} style={styles.more}>
          <Ionicons name="ellipsis-horizontal" size={s(20)} color={body} />
        </Touchable>
      </View>
    </View>
  );

  const empty = (
    <View style={[styles.message, { gap: s(16), paddingVertical: s(56) }]}>
      {failed ? (
        <>
          <Ionicons name="cloud-offline-outline" size={s(32)} color={muted} />
          <Text style={[headingFace, styles.center, { color: body, fontSize: fs(14), lineHeight: fs(22) }]}>Couldn’t load your notifications. Check your connection.</Text>
          <KitButton
            label="Try again"
            onPress={() => {
              setFailed(false);
              void load();
            }}
          />
        </>
      ) : items === null ? (
        <ActivityIndicator color={muted} accessibilityLabel="Loading notifications" />
      ) : (
        <>
          <Ionicons name="notifications-outline" size={s(32)} color={muted} />
          <Text style={[headingFace, styles.center, { color: ink, fontSize: fs(16) }]}>{unreadOnly ? 'You’ve read everything' : 'No notifications yet'}</Text>
          <Text style={[headingFace, styles.center, { color: body, fontSize: fs(14), lineHeight: fs(22) }]}>News about your orders and payments shows up here.</Text>
        </>
      )}
    </View>
  );

  return (
    <FlatList
      data={items ?? []}
      keyExtractor={(item) => item.id}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      onEndReached={() => void loadMore()}
      onEndReachedThreshold={0.4}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[styles.list, { paddingHorizontal: gutter, paddingBottom: s(40) }]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={muted}
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }}
        />
      }
      renderItem={({ item }) => (
        <View style={[styles.row, styles.item, { borderTopColor: rule }]}>
          <Touchable
            accessibilityRole="button"
            accessibilityLabel={`${item.isRead ? '' : 'Unread. '}${item.title}. ${item.message}. ${timeAgo(item.createdAt)}`}
            activeOpacity={0.6}
            onPress={() => open(item)}
            onLongPress={() => showItemMenu(item)}
            style={[styles.row, styles.main, { gap: s(12), paddingVertical: s(14) }]}
          >
            <NotificationIcon type={item.type} />
            <View style={styles.text}>
              <View style={[styles.row, { gap: s(6) }]}>
                <Text style={[headingFace, styles.shrink, { color: item.isRead ? label : ink, fontSize: fs(16), lineHeight: fs(21) }]}>{item.title}</Text>
                {item.isRead ? null : <View style={[styles.dot, { backgroundColor: accent }]} />}
              </View>
              <Text style={[headingFace, { color: item.isRead ? muted : label, fontSize: fs(14), lineHeight: fs(20), marginTop: s(2) }]}>{item.message}</Text>
              <Text style={[headingFace, { color: muted, fontSize: fs(12), lineHeight: fs(16), marginTop: s(4) }]}>{timeAgo(item.createdAt)}</Text>
            </View>
          </Touchable>
          <Touchable accessibilityRole="button" accessibilityLabel={`Options for ${item.title}`} activeOpacity={0.6} onPress={() => showItemMenu(item)} style={styles.more}>
            <Ionicons name="ellipsis-vertical" size={s(16)} color={muted} />
          </Touchable>
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  message: { alignItems: 'center', justifyContent: 'center', paddingTop: 48 },
  list: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center', flexGrow: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  item: { alignItems: 'flex-start', borderTopWidth: StyleSheet.hairlineWidth },
  main: { flex: 1, alignItems: 'flex-start' },
  text: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  pill: { borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  more: { width: 44, height: 44, marginRight: -12, alignItems: 'center', justifyContent: 'center' },
});
