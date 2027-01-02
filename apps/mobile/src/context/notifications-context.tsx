import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { useAuth } from '@/context/auth-context';
import { connectLive } from '@/services/live';
import { LIVE_ADDRESS, notificationsApi, type AppNotification } from '@/services/notifications-api';

// Without the live connection the count is asked for every minute. With it, now and then, in
// case a message was lost on the way.
const CHECK_MS = 60_000;
const CHECKS_SKIPPED_LIVE = 5;

type LiveMessage = {
  type: 'notification' | 'changed' | 'ready' | 'ping';
  notification?: AppNotification;
  unread?: number;
  unreadIn?: { shop?: number };
};

type NotificationsContextType = {
  unread: number;
  setUnread: (unread: number) => void;
  /** Goes up when something arrived or changed elsewhere: an open list loads again. */
  revision: number;
  /** The last one that arrived while the app was open, for the banner. */
  news: AppNotification | null;
  dismissNews: () => void;
};

const NotificationsContext = createContext<NotificationsContextType>({
  unread: 0,
  setUnread: () => {},
  revision: 0,
  news: null,
  dismissNews: () => {},
});

/** Counts unread notifications and listens for new ones while somebody is signed in and the app is open. */
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated } = useAuth();
  const userId = isAuthenticated ? user?.id : undefined;
  // Kept with the account it belongs to: never show one shopper's news to the next one on this phone.
  const [count, setCount] = useState<{ userId?: string; unread: number }>({ unread: 0 });
  const [latest, setLatest] = useState<{ userId: string; item: AppNotification } | null>(null);
  const [revision, setRevision] = useState(0);

  const current = useRef(userId);
  useEffect(() => {
    current.current = userId;
  }, [userId]);

  const setUnread = useCallback((unread: number) => setCount({ userId: current.current, unread }), []);
  const dismissNews = useCallback(() => setLatest(null), []);

  useEffect(() => {
    if (!userId) return;
    let ended = false;
    let live = false;
    let skipped = 0;
    let disconnect: (() => void) | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;

    const count = (unread: number | undefined) => {
      if (!ended && unread !== undefined) setCount({ userId, unread });
    };
    const check = () => {
      notificationsApi.unreadCount().then((data) => count(data.unread), () => {});
    };

    const start = () => {
      if (disconnect) return;
      check();
      setRevision((n) => n + 1);
      skipped = 0;
      timer = setInterval(() => {
        skipped += 1;
        if (live && skipped < CHECKS_SKIPPED_LIVE) return;
        skipped = 0;
        check();
      }, CHECK_MS);
      disconnect = connectLive<LiveMessage>({
        getTicket: notificationsApi.liveTicket,
        address: LIVE_ADDRESS,
        onChange: (now) => {
          live = now;
          // What happened while nobody was listening.
          if (now) {
            check();
            setRevision((n) => n + 1);
          }
        },
        onMessage: (message) => {
          count(message.unreadIn?.shop ?? message.unread);
          setRevision((n) => n + 1);
          // "changed": read or deleted on another device. An admin's news shows in the admin.
          if (message.type !== 'notification' || !message.notification || message.notification.app === 'admin') return;
          setLatest({ userId, item: message.notification });
        },
      });
    };
    // The phone freezes an app in the background, and its connection with it.
    const stop = () => {
      disconnect?.();
      disconnect = undefined;
      live = false;
      clearInterval(timer);
    };

    if (AppState.currentState !== 'background') start();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') start();
      else if (state === 'background') stop();
    });
    return () => {
      ended = true;
      subscription.remove();
      stop();
    };
  }, [userId]);

  const unread = userId && count.userId === userId ? count.unread : 0;
  const news = userId && latest?.userId === userId ? latest.item : null;
  const value = useMemo(() => ({ unread, setUnread, revision, news, dismissNews }), [unread, setUnread, revision, news, dismissNews]);
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export const useNotifications = () => useContext(NotificationsContext);
