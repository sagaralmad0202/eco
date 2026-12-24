import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { showNotificationToast } from "../components/notifications/notificationToast";
import { PANEL_ID } from "../components/notifications/types";
import { useAppDispatch } from "../redux/hooks";
import {
  fetchUnread,
  newsArrived,
  refreshNotifications,
  resetNotifications,
  unreadChanged,
} from "../redux/slices/notificationsSlice";
import { connectLive } from "../services/live";
import notificationApi, { liveAddress, unreadHere } from "../services/notificationApi";

// Without the live connection the count is asked for every minute. With it, now
// and then, in case a message was lost on the way.
const CHECK_MS = 60_000;
const CHECKS_SKIPPED_LIVE = 5;

/** Nobody is interrupted while paying, or shown twice what is on the page. */
const QUIET_PAGES = ["/checkout", "/account-notifications"];

/** Listens for as long as somebody is signed in. Used once, in App. */
export function useLiveNotifications(isSignedIn) {
  const dispatch = useAppDispatch();
  const { pathname } = useLocation();
  const path = useRef(pathname);
  useEffect(() => {
    path.current = pathname;
  }, [pathname]);

  useEffect(() => {
    if (!isSignedIn) return undefined;
    let live = false;
    let skipped = 0;
    const check = () => {
      dispatch(fetchUnread());
      dispatch(refreshNotifications());
    };

    dispatch(fetchUnread());
    const timer = setInterval(() => {
      if (document.visibilityState === "hidden") return;
      skipped += 1;
      if (live && skipped < CHECKS_SKIPPED_LIVE) return;
      skipped = 0;
      dispatch(fetchUnread());
    }, CHECK_MS);

    const stop = connectLive({
      getTicket: notificationApi.liveTicket,
      address: liveAddress(),
      onChange: (now) => {
        // What happened while nobody was listening.
        if (now) check();
        live = now;
      },
      onMessage: (message) => {
        dispatch(unreadChanged(unreadHere(message)));
        dispatch(refreshNotifications());
        if (message.type !== "notification") return; // read or deleted in another tab
        if (message.notification.app === "admin") return; // the admin shows that one
        dispatch(newsArrived(message.notification));
        // Only the tab somebody is looking at speaks up.
        if (document.visibilityState === "hidden" || QUIET_PAGES.includes(path.current)) return;
        if (document.getElementById(PANEL_ID)) return; // the open bell shows it
        showNotificationToast(message.notification);
      },
    });

    return () => {
      clearInterval(timer);
      stop();
      dispatch(resetNotifications());
    };
  }, [dispatch, isSignedIn]);
}
