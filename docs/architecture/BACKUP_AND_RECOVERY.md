# Backup and recovery

What is saved, how often, how to check that it can be restored, and what to do when
something is gone. For a bad deployment without lost data, see
[Deployment and rollback](DEPLOYMENT_AND_ROLLBACK.md).

**Status on 28 December 2026:** the first backup of the real shop was made by hand, and
restored completely on the owner's computer. Nothing is scheduled yet, and there is no
second copy anywhere else: both are for the owner to decide (see [Schedule](#schedule)).

## What there is to save

| What | Where it lives | How it is saved |
|---|---|---|
| Customers, orders, payments, products, reviews | PostgreSQL at Neon | 1. Neon's own history, 2. `npm run db:backup` |
| Product photos, avatars | Cloudinary and the storage bucket | Cloudinary's own backup: off until it is switched on in its console (*Settings → Backup → Enable automatic backup*, and once *back up existing assets*); originals of the studio photos in `local/media` |
| Settings and keys | dashboards of Render and Netlify | a password manager of the owner. Never in git |
| Code | GitHub | every clone |
| Cache, counters of the rate limiter | Redis or memory | not saved; they build up again |
| Jobs waiting for the worker | PostgreSQL, schema `pgboss` | left out on purpose: after a restore, emails that were already sent would go out again |

## Targets

| | Target | What it rests on |
|---|---|---|
| Lost data, noticed in time | none, or seconds | Neon's history: every moment of the last 6 hours on the Free plan, up to 7 days on Launch, up to 30 days on Scale |
| Lost data, noticed later or with Neon gone | at most 24 hours | the nightly backup, once it is scheduled |
| Time until the shop works again | 2 hours | most of it is deciding and checking; restoring itself takes seconds at the present size (12 MB) |

Backups kept: the newest of each of the last **7 days**, **4 weeks** and **6 months**.
The script removes its own older files after every successful backup.

## Make a backup

Needs PostgreSQL's client programs, at least as new as the server (17 at Neon).

```bash
cd apps/backend
BACKUP_DIR="$HOME/eco-backups" npm run db:backup
```

`DIRECT_URL` comes from `apps/backend/.env`. If `pg_dump` is not found, add its folder,
for example `PG_BIN=/Library/PostgreSQL/18/bin`.

It only reads the database, all tables as they were at one moment, while customers go
on shopping. It writes two files that only you can read: `eco-<time>.dump`, and
`eco-<time>.json` with the number of rows of every table, the newest order and a checksum.

**These files contain customers' names, addresses and orders.** Keep them on an
encrypted disk, and a second copy with another company than Neon: a private,
encrypted bucket or drive that only the owner can open. Never in this project's
folder (the script refuses that), never in the bucket for product photos, which is
public, and never as a file or artifact of GitHub Actions: this repository is public,
so anybody could download them.

## Check that it can be restored

A backup that was never restored is a hope. After the first one, and then every
month:

```bash
BACKUP_DIR="$HOME/eco-backups" RESTORE_DRILL_URL="postgresql://postgres@localhost:5432/postgres" npm run db:restore-drill
```

It restores the newest backup into a new database on this computer, with the same steps
as in [the real case](#c-restore-the-last-backup), compares every table row by row count
with what was saved, reports the time it took and the newest order, and deletes that
database again. It refuses servers that are not on this computer. Write the result down:

| Date | Backup of | Rows | Time to restore | Done by |
|---|---|---|---|---|
| 25 Dec 2026 | test data (69 products, 150 orders) | 3,267 | 0.1 s | during development |
| 28 Dec 2026 | the real shop, 31 tables | 4,437 | 0.1 s | on the owner's Mac, PostgreSQL 18 |

## Schedule

Recommended: every night, on a computer or server of the owner that is on at that
time. With cron, at 2:13 at night:

```text
13 2 * * *  cd /path/to/eco/apps/backend && BACKUP_DIR=/private/folder npm run -s db:backup >> /private/folder/backup.log 2>&1
```

The script ends with an error code when no backup was made, so a scheduler that
reports failures (cron by mail, healthchecks.io, Render's cron jobs on a paid plan)
notices a missing one.

On a paid Neon plan, also switch on scheduled snapshots (*Backup & restore* in the
Neon console). They are quicker to restore, but they live with the same company as
the database, so they do not replace the nightly file.

## When data is lost

First decide what happened:

| What happened | What to do |
|---|---|
| A new version misbehaves, the data is fine | [Go back to the version before](DEPLOYMENT_AND_ROLLBACK.md); do not restore anything |
| A few rows were changed or deleted by mistake | [A: look into the past](#a-look-into-the-past) and copy them back |
| Much is wrong since a known moment (a bad migration, a script) | [B: turn the database back](#b-turn-the-database-back) |
| The database or the Neon project is gone, or it happened longer ago than Neon remembers | [C: restore the last backup](#c-restore-the-last-backup) |

Whatever it is: **write down the time**, and stop what is causing it. If the shop must
not take orders meanwhile, suspend the service in Render (at the end of its *Settings*), or
switch on *Maintenance Mode* there (paid plans).

### A: look into the past

1. Neon console → *Backup & restore* → choose a moment shortly before the mistake →
   **Preview data**. This changes nothing.
2. Find the rows there and copy them back by hand, or create a branch from that moment
   (*Branches → New branch → Past data*) and copy them with SQL.

### B: turn the database back

Everything after the chosen moment disappears from the shop, also orders that were
paid. Neon keeps the present state as a branch named `<branch>_old_<time>`.

1. Suspend the service in Render, so that nobody orders meanwhile.
2. Neon console → *Backup & restore* → choose the moment, check it with **Preview
   data**, then **Restore**. The address of the database stays the same.
3. Resume the service. The API connects again by itself.
4. Do [what comes after every restore](#after-every-restore). The branch `…_old_…`
   still has the orders of the time in between.

### C: restore the last backup

Always into a **new, empty** database, never over an existing one.

1. Create a new project or database at Neon and copy its *direct* address.
2. Restore the newest backup into it:

   ```bash
   cd apps/backend && RESTORE_URL="$NEW_DIRECT_URL" BACKUP_DIR="$HOME/eco-backups" npm run db:restore
   ```

   For an older one, name its file at the end: `… npm run db:restore -- ~/eco-backups/eco-<time>.dump`.
   The command refuses a database that already has tables, and at the end compares every
   table with what was saved. Do not use `pg_restore` alone: PostgreSQL 17.12 adds a
   setting to the backup (`pg_attver`) that other servers, such as 18.6, refuse together
   with the whole table. The command leaves it out.

3. Bring the tables up to the version of the code that will run:

   ```bash
   cd apps/backend && DATABASE_URL="$NEW_DIRECT_URL" DIRECT_URL="$NEW_DIRECT_URL" npx prisma migrate deploy
   ```

4. In Render, set `DATABASE_URL` (pooled address) and `DIRECT_URL` (direct address) to
   the new database and deploy.
5. `GET /api/health/ready` must answer 200. Look at the newest order in the admin
   website: that is where the gap begins.
6. Do what comes next.

### After every restore

1. **Payments.** Customers may have paid for orders that are no longer there. In the
   Razorpay dashboard, list the payments since the moment you went back to, and compare
   them with *Transactions* in the admin website. Refund or ship what is missing there.
   Razorpay does not repeat messages that the API had already accepted, so nobody else
   will notice.
2. **If the API was away for long:** Razorpay repeats messages that were not accepted for
   24 hours, then it switches the webhook off. Up to 7 days back they can be sent again:
   Razorpay dashboard → *Developers → Webhooks → Replay events*. The API ignores those it
   already knows.
3. **Stock.** Orders that disappeared had taken pieces out of stock. Correct the
   numbers of what was really shipped.
4. **Customers.** Accounts, addresses and orders made in between are gone; people have
   to sign in again if they did so in that time. Write to those concerned.
5. **Cache.** Empty it if Redis is used, or restart the servers if not. Otherwise old
   products can be shown for up to half an hour.
6. **Personal data.** If somebody else could have read the data, that is a data breach
   with its own duties and deadlines. Get advice the same day.
7. Write down what happened, when it was noticed, how long it took and what would have
   prevented it.

## Sources

Neon: [backup and restore](https://neon.com/docs/guides/backup-restore),
[history window](https://neon.com/docs/postgres/backup-restore/history-window).
Razorpay: [replay webhook events](https://razorpay.com/docs/webhooks/replay-events/).
Cloudinary: [backups](https://cloudinary.com/documentation/backups_and_version_management).
Render: [maintenance mode](https://render.com/docs/maintenance-mode). Read on
25 December 2026.
