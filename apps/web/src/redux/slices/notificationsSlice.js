import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import notificationApi from "../../services/notificationApi";

// Two lists of the same notifications: `latest` under the bell and `page` in the
// account. A change (read, delete…) shows in both at once, is taken back if the
// server refuses it, and is followed by a fresh load.

export const LATEST = { limit: 8 };

const emptyView = { query: null, items: null, pagination: null, status: "idle", error: null, request: null };
const initialState = {
  unread: 0,
  latest: emptyView,
  page: emptyView,
  // The last one that arrived live: open pages about the same order load again.
  news: null,
  // requestId → how it looked before a change that the server has not answered yet
  before: {},
};

const message = (error) => error?.userMessage ?? error?.message ?? "Something went wrong.";

export const fetchUnread = createAsyncThunk("notifications/unread", () => notificationApi.unreadCount());

export const fetchNotifications = createAsyncThunk(
  "notifications/fetch",
  async ({ query }, { rejectWithValue }) => {
    try {
      return await notificationApi.list(query);
    } catch (error) {
      return rejectWithValue(message(error));
    }
  },
);

/** Loads again whatever has been opened so far. */
export const refreshNotifications = () => (dispatch, getState) => {
  const { latest, page } = getState().notifications;
  if (latest.query) dispatch(fetchNotifications({ view: "latest", query: latest.query }));
  if (page.query) dispatch(fetchNotifications({ view: "page", query: page.query }));
};

const change = (name, send) =>
  createAsyncThunk(`notifications/${name}`, async (arg, { dispatch, rejectWithValue }) => {
    try {
      return await send(arg);
    } catch (error) {
      return rejectWithValue(message(error));
    } finally {
      // After the answer is in the store.
      setTimeout(() => dispatch(refreshNotifications()));
    }
  });

export const setRead = change("setRead", ({ item, isRead }) => notificationApi.setRead(item.id, isRead));
export const markAllRead = change("markAllRead", () => notificationApi.markAllRead());
export const removeNotification = change("remove", (item) => notificationApi.remove(item.id));
export const clearNotifications = change("clear", () => notificationApi.clear());

/** `edit` changes one notification, or returns null to take it off the lists. */
function showChange(state, requestId, edit, unread) {
  state.before[requestId] = { unread: state.unread, latest: state.latest.items, page: state.page.items };
  for (const view of [state.latest, state.page]) {
    if (view.items) view.items = view.items.map(edit).filter(Boolean);
    // An answer that is on its way does not know about this change.
    view.request = null;
  }
  state.unread = Math.max(0, unread);
}

const only = (id, edit) => (item) => (item.id === id ? edit(item) : item);

const slice = createSlice({
  name: "notifications",
  initialState,
  reducers: {
    unreadChanged: (state, action) => {
      state.unread = action.payload;
    },
    newsArrived: (state, action) => {
      state.news = action.payload;
    },
    resetNotifications: () => initialState,
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchUnread.fulfilled, (state, action) => {
        state.unread = action.payload.unread;
      })
      .addCase(fetchNotifications.pending, (state, { meta }) => {
        const view = state[meta.arg.view];
        view.query = meta.arg.query;
        view.request = meta.requestId;
        view.status = "loading";
        view.error = null;
      })
      .addCase(fetchNotifications.fulfilled, (state, { meta, payload }) => {
        const view = state[meta.arg.view];
        if (view.request !== meta.requestId) return;
        Object.assign(view, { items: payload.items, pagination: payload.pagination, status: "succeeded" });
        state.unread = payload.unread;
      })
      .addCase(fetchNotifications.rejected, (state, { meta, payload }) => {
        const view = state[meta.arg.view];
        if (view.request !== meta.requestId) return;
        view.status = "failed";
        view.error = payload ?? "Something went wrong.";
      })
      .addCase(setRead.pending, (state, { meta }) => {
        const { item, isRead } = meta.arg;
        const by = item.isRead === isRead ? 0 : isRead ? -1 : 1;
        showChange(state, meta.requestId, only(item.id, (n) => ({ ...n, isRead })), state.unread + by);
      })
      .addCase(markAllRead.pending, (state, { meta }) => {
        showChange(state, meta.requestId, (n) => ({ ...n, isRead: true }), 0);
      })
      .addCase(removeNotification.pending, (state, { meta }) => {
        const by = meta.arg.isRead ? 0 : -1;
        showChange(state, meta.requestId, only(meta.arg.id, () => null), state.unread + by);
      })
      .addCase(clearNotifications.pending, (state, { meta }) => {
        showChange(state, meta.requestId, () => null, 0);
      })
      .addMatcher(
        ({ type }) => /^notifications\/(setRead|markAllRead|remove|clear)\/fulfilled$/.test(type),
        (state, { meta, payload }) => {
          delete state.before[meta.requestId];
          state.unread = payload.unread;
        },
      )
      .addMatcher(
        ({ type }) => /^notifications\/(setRead|markAllRead|remove|clear)\/rejected$/.test(type),
        (state, { meta }) => {
          const before = state.before[meta.requestId];
          if (!before) return; // signed out meanwhile
          delete state.before[meta.requestId];
          state.unread = before.unread;
          state.latest.items = before.latest;
          state.page.items = before.page;
        },
      );
  },
});

export const { unreadChanged, newsArrived, resetNotifications } = slice.actions;
export const selectUnread = (state) => state.notifications.unread;
export const selectNews = (state) => state.notifications.news;
export const selectLatest = (state) => state.notifications.latest;
export const selectNotificationPage = (state) => state.notifications.page;
export default slice.reducer;
