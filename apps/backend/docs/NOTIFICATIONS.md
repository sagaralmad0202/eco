# Notifications

What happens in the shop reaches the person it is for in three ways: on the bell
(live), in the notification centre, and by email. Customers see theirs in the shop,
admins theirs in the admin. The mobile app shows customers the same ones while it is
open; it gets no push messages when it is closed.

## How it flows

```mermaid
flowchart LR
  subgraph Happens["Something happens"]
    P[Payment] --> E
    O[Order status or dates] --> E
    M[Message, review, new account, password] --> E
  end
  E["events.js<br/>who is told, in which words"] --> N["notification.service.js<br/>preferences, no doubles"]
  N --> T[("notifications")]
  N -->|after saving| L["live.js<br/>WebSocket"]
  N --> Q[("email queue<br/>pg-boss")]
  L -. "Redis channel eco:live, with more than one server" .- L
  L --> B["Bell and message<br/>in that person's tabs"]
  T --> R["REST API"] --> B
  R --> C["Notification centre"]
  Q --> W["emailWorker.js"] --> X["Mailbox"]
```

1. A service saves its change first (an order is packed). Then it calls `events.js`,
   which runs in the background: a notification that fails never fails the order.
2. `events.js` decides who is told and writes the words.
3. `notification.service.js` leaves out what the person switched off, saves one row
   per person, and only then publishes. `dedupeKey` is unique per person, so a payment
   webhook that arrives twice tells them once.
4. `live.js` sends the row to that person's open tabs. The email goes to a queue, and
   is tried again when the mailbox is away.

## What people are told

| For | Notifications |
|---|---|
| Customer | Order confirmed, packed, shipped, delivered, cancelled, returned; new delivery dates; payment failed; refund due; welcome; password changed |
| Admins | New order; refund to check; low stock; sold out; new message; new review; new customer |

There is no courier or tracking number in the shop's data, so "tracking" is the
order's steps with the expected dates. If a courier is added, add an event for it.

**To add one:** add a line to `EVENTS` in `src/services/notifications/catalogue.js`
and its words in `events.js`, then call it after the change is saved. A new type or
category also goes in the catalogue. The database stores plain text, so none of this
needs a migration. A type gets its icon in `components/notifications/types.js` of each
app; until then it shows a bell.

Types: `INFO`, `SUCCESS`, `WARNING`, `ERROR`, `SYSTEM`, `TASK`, `USER`, `APPROVAL`,
`REMINDER` (no event uses `REMINDER` yet).

## Tables

`notifications`: one row per person and event.

| Column | |
|---|---|
| `id`, `userId` | Whose it is. Deleted with the account |
| `event`, `type`, `category` | Names from the catalogue |
| `title`, `message`, `actionUrl` | What it says, and the page it opens |
| `entityType`, `entityId`, `metadata` | What it is about |
| `actorId` | Who caused it, if anybody. Emptied when that account is deleted |
| `readAt` | Empty: unread. The API's `isRead` comes from this, so the two cannot disagree |
| `dedupeKey` | Unique with `userId` |
| `inApp` | False: only sent by email |
| `emailedAt`, `createdAt`, `updatedAt` | |

Indexes: `(userId, createdAt)` for the list, `(userId, readAt, createdAt)` for unread
ones and the count, `createdAt` for the clean-up, `actorId`. Notifications older than
180 days are deleted by the daily clean-up.

`notification_preferences`: `(userId, category)` with `inApp` and `email`. No row means
the usual setting.

Migration: `prisma/migrations/20261224130000_add_notifications`. It only adds.

## REST API

All need a signed-in user, and only ever touch that user's rows. The user comes from
the session; no call accepts a user id. Somebody else's notification answers 404, the
same as one that does not exist. The full contract is at `/docs` on the running server.

| | |
|---|---|
| `GET /api/notifications` | `page`, `limit` (up to 50), `status` = all, unread, read, `type`, `category`, `sort` = newest, oldest |
| `GET /api/notifications/unread-count` | |
| `GET /api/notifications/:id` | |
| `PATCH /api/notifications/:id/read`, `/:id/unread` | |
| `PATCH /api/notifications/read-all` | |
| `DELETE /api/notifications/:id` | |
| `DELETE /api/notifications` | All of them |
| `GET`, `PATCH /api/notifications/preferences` | |
| `POST /api/notifications/live-ticket` | A ticket for the live connection |

All of these but `GET /:id` take `?app=shop` or `?app=admin`: the app that is asking.
It leaves out what belongs to the other one, so an admin who also shops reads about
their own orders in the shop and about the shop's work in the admin. It never decides
whose notifications they are; that comes from the session.

## Live connection

`wss://…/api/notifications/live`. The first message must be
`{ "type": "auth", "ticket": "…" }` within 5 seconds. The ticket comes from
`POST /live-ticket`, works once and lasts 30 seconds. It is sent inside the
connection, not in the address, because addresses end up in logs. Pages from other
websites are refused. A person has at most 10 connections. Nothing a client sends
afterwards is listened to, so nobody can subscribe to somebody else.

| Server sends | |
|---|---|
| `ready` | Signed in |
| `notification` | `notification`, the new `unread`, and `unreadIn: { shop, admin }` |
| `changed` | Read or deleted in another tab, with `unread` and `unreadIn` |
| `ping` | Every 25 seconds |

| Closed with | |
|---|---|
| 4000 | After about 30 minutes: connect again with a new ticket |
| 4401 | Ticket missing, used or too old |
| 4403 | Signed out everywhere, switched off or deleted |
| 4409 | Too many connections |
| 1012 | The server restarts |

The client (`live.js` in both apps, the same file) connects again by itself: after 1
second, then 2, 4 and so on up to a minute, with some chance in it, and at once when
the network or the tab comes back. After 70 quiet seconds it treats the connection as
dead. Once back, it loads what it missed. While it is away the count is asked for
every minute, so the bell still works without a live connection.

The admin's address on Netlify passes `/api` on to Render, but cuts requests after 26
seconds. The ticket therefore names Render's own address (`RENDER_EXTERNAL_URL`, which
Render sets) and the browser connects there directly.

## Emails

Sent only to a confirmed address, and only for what the person left switched on.
Account and security news cannot be switched off. Without SMTP settings the text is
written to the log instead. Only a server that has a mailbox takes jobs from the
shared queue, so a developer's computer without one cannot swallow them.

Customers' emails about an order are a receipt: pictures, delivery dates, how far it
is, totals and the address (`customerOrderMail` in `events.js`, drawn by
`lib/emailTemplate.js`). The address is read when the email is sent, so it is never
stored in the queue. Admins get a short list to pack from instead (`shopOrderMail`).

## Settings

| Variable | |
|---|---|
| `CLIENT_ORIGIN` | Existing. The **first** address must be the shop: it is used in customers' emails. All of them may open a live connection |
| `ADMIN_ORIGIN` | New, optional. The admin's address, for the buttons in admins' emails |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Existing. Needed for emails |
| `REDIS_URL` | Existing. Needed for live delivery with more than one server (with `CACHE_ENABLED` or `RATE_LIMIT_ENABLED` on) |
| `RENDER_EXTERNAL_URL` | Set by Render itself. On another host, `PUBLIC_API_ORIGIN` is used in production |

The two websites need no new settings.

## In the apps

`NotificationBell` › `NotificationBadge`, `NotificationDropdown` › `NotificationList` ›
`NotificationItem`; `NotificationCenter` uses the same list; `NotificationPreferences`
stands alone. They are in `src/components/notifications` of each app. The admin keeps
its data in TanStack Query (`src/lib/notifications.js`), the shop in Redux
(`src/redux/slices/notificationsSlice.js`, `src/hooks/useLiveNotifications.js`).

The mobile app has the bell in its header, a banner for news, and the screens
`src/app/notifications.tsx` and `notification-settings.tsx`. The count and the live
connection are in `src/context/notifications-context.tsx`; its own `src/services/live.ts`
disconnects in the background and connects again when the app is opened. `linkOf` in
`src/components/notifications/notification-look.tsx` turns an `actionUrl` into a screen:
a new kind of link must be added there.

## Try it

1. `npx prisma migrate deploy`, then `npm run dev` here and in `apps/admin` and `apps/web`.
2. Sign in to the shop as a customer with a paid order, and to the admin in another window.
3. In the admin, set the order to packed. The shop shows a message at once and the
   number on the bell goes up.
4. Stop the backend and start it again. Change the order once more: it still arrives.
5. Send something from the shop's contact page: the admin's bell shows it.

Tests: `npx jest tests/notifications tests/live tests/emailQueue` here, `npm test` in
`apps/admin` and `apps/web`.
