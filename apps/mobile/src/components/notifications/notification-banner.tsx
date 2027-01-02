import { usePathname, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KitIcon } from '@/components/home/editorial/kit-icon';
import { headingFace, useEditorialLayout } from '@/components/home/editorial/primitives';
import { Text } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { useNotifications } from '@/context/notifications-context';
import { notificationsApi } from '@/services/notifications-api';
import { duration, haptics, useAppTheme } from '@/theme';

import { linkOf, NotificationIcon } from './notification-look';

const SHOWN_MS = 7000;
/** Nobody is interrupted while paying, or shown twice what is on the page. */
const QUIET_PAGES = ['/checkout', '/notifications'];

const ENTER = FadeInUp.duration(duration.normal).reduceMotion(ReduceMotion.System);
const EXIT = FadeOutUp.duration(duration.fast).reduceMotion(ReduceMotion.System);

/** News that arrives while the app is open, over the top of the screen for a few seconds. */
export function NotificationBanner() {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const { s, fs, gutter } = useEditorialLayout();
  const { news, dismissNews, setUnread } = useNotifications();
  const quiet = QUIET_PAGES.includes(pathname);

  useEffect(() => {
    if (!news) return;
    if (quiet) {
      dismissNews();
      return;
    }
    haptics.light();
    AccessibilityInfo.announceForAccessibility(`${news.title}. ${news.message}`);
    const timer = setTimeout(dismissNews, SHOWN_MS);
    return () => clearTimeout(timer);
  }, [news, quiet, dismissNews]);

  if (!news || quiet) return null;

  const open = () => {
    dismissNews();
    notificationsApi.setRead(news.id, true).then((data) => setUnread(data.unread), () => {});
    router.push(linkOf(news) ?? '/notifications');
  };

  return (
    <View pointerEvents="box-none" style={[styles.place, { top: insets.top + s(8), paddingHorizontal: gutter }]}>
      <Animated.View
        key={news.id}
        entering={ENTER}
        exiting={EXIT}
        style={[styles.card, { backgroundColor: colors.editorial.sheet, borderColor: colors.editorial.rule, paddingLeft: s(12) }]}
      >
        <Touchable accessibilityRole="button" accessibilityLabel={`${news.title}. ${news.message}`} activeOpacity={0.7} onPress={open} style={[styles.main, { gap: s(12), paddingVertical: s(12) }]}>
          <NotificationIcon type={news.type} />
          <View style={styles.text}>
            <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={[headingFace, { color: colors.editorial.ink, fontSize: fs(15), lineHeight: fs(20) }]}>{news.title}</Text>
            <Text numberOfLines={2} maxFontSizeMultiplier={1.4} style={[headingFace, { color: colors.editorial.label, fontSize: fs(13), lineHeight: fs(18), marginTop: s(2) }]}>{news.message}</Text>
          </View>
        </Touchable>
        <Touchable accessibilityRole="button" accessibilityLabel="Close notification" activeOpacity={0.6} onPress={dismissNews} style={styles.close}>
          <KitIcon name="close" size={s(18)} color={colors.editorial.label} />
        </Touchable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  place: { position: 'absolute', left: 0, right: 0, zIndex: 10, elevation: 10, alignItems: 'center' },
  card: {
    width: '100%',
    maxWidth: 480,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000000',
    shadowOpacity: 0.14,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  text: { flex: 1, minWidth: 0 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
