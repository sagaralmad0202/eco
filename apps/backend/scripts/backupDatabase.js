// Saves the database to a file:
//
//   npm run db:backup
//
// Settings (environment or apps/backend/.env):
//   DIRECT_URL   the database, not through the connection pool
//   BACKUP_DIR   a private folder outside the project
//   PG_BIN       where pg_dump is, when the shell cannot find it
//
// It only reads the database, all of it as it was at one moment, while the shop
// goes on. Next to the file it writes how many rows each table had;
// scripts/restoreDrill.js compares them after restoring. Afterwards it removes
// its own older files: 7 daily, 4 weekly and 6 monthly ones stay.
//
// The job queue (schema pgboss) is left out: after a restore, emails that were
// already sent would go out again.
const { mkdir, rename, rm, stat, writeFile } = require("node:fs/promises");
const path = require("node:path");

const backup = require("./lib/backup");

const HALF_AN_HOUR = 30 * 60_000;

async function backUp({ url, dir, now = new Date() }) {
  const env = backup.connectionEnv(url);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, `eco-${now.toISOString().slice(0, 19).replace(/:/g, "")}Z.dump`);
  const unfinished = `${file}.unfinished`;

  try {
    const about = await backup.withDatabase(url, (prisma) =>
      prisma.$transaction(
        async (db) => {
          await db.$executeRaw`SET TRANSACTION READ ONLY`;
          await db.$executeRaw`SET LOCAL idle_in_transaction_session_timeout = 0`;
          // pg_dump sees exactly what this transaction sees, so the numbers match.
          const [{ snapshot }] = await db.$queryRaw`SELECT pg_export_snapshot() AS snapshot`;
          const [{ version }] = await db.$queryRaw`SELECT current_setting('server_version') AS version`;
          const tables = await backup.countRows(db);
          const newestOrder = await backup.newestOrder(db);
          await backup.run(
            "pg_dump",
            [
              "--format=custom",
              "--exclude-schema=pgboss",
              "--lock-wait-timeout=30s",
              `--snapshot=${snapshot}`,
              `--file=${unfinished}`,
            ],
            env,
          );
          return { createdAt: now.toISOString(), postgres: version, newestOrder, tables };
        },
        { isolationLevel: "RepeatableRead", maxWait: 20_000, timeout: HALF_AN_HOUR },
      ),
    );
    const { size } = await stat(unfinished);
    const manifest = { ...about, bytes: size, sha256: await backup.sha256(unfinished) };
    await writeFile(backup.manifestOf(file), `${JSON.stringify(manifest, null, 2)}\n`);
    await rename(unfinished, file);
    return { file, manifest };
  } catch (err) {
    await rm(unfinished, { force: true });
    throw err;
  }
}

async function removeOutdated(dir) {
  const names = backup.outdated(await backup.listBackups(dir));
  for (const name of names) {
    await rm(path.join(dir, name));
    await rm(backup.manifestOf(path.join(dir, name)), { force: true });
  }
  return names;
}

async function main() {
  // Only the owner of this account may read the files.
  process.umask(0o077);
  if (!process.env.DIRECT_URL) throw new Error("Set DIRECT_URL to the address of the database");
  const dir = backup.backupFolder();
  const started = Date.now();
  const { file, manifest } = await backUp({ url: process.env.DIRECT_URL, dir });
  const rows = Object.values(manifest.tables).reduce((sum, n) => sum + n, 0);
  const seconds = Math.round((Date.now() - started) / 1000);
  console.log(`Saved ${rows} rows of ${Object.keys(manifest.tables).length} tables in ${seconds} s:\n${file}`);
  const removed = await removeOutdated(dir);
  if (removed.length) console.log(`Removed ${removed.length} older backups that are no longer needed.`);
}

if (require.main === module) {
  require("dotenv").config({ path: path.resolve(__dirname, "../.env"), quiet: true });
  main().catch((err) => {
    console.error(`No backup was made. ${err.message}`);
    process.exitCode = 1;
  });
}

module.exports = { backUp, removeOutdated };
