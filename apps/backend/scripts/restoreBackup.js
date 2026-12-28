// Puts a backup into a new, empty database:
//
//   npm run db:restore              the newest backup in BACKUP_DIR
//   npm run db:restore -- <file>    this one
//
// Settings (environment or apps/backend/.env):
//   RESTORE_URL         the new database, not through the connection pool
//   BACKUP_DIR, PG_BIN  as in scripts/backupDatabase.js
//
// It refuses a database that already has tables, so it cannot overwrite the shop.
// What to do before and after: docs/architecture/BACKUP_AND_RECOVERY.md.
const path = require("node:path");

const backup = require("./lib/backup");

async function restoreInto({ file, address }) {
  const manifest = await backup.readManifest(file);
  const [table] = await backup.withDatabase(
    address,
    (db) => db.$queryRaw`
      SELECT tablename::text FROM pg_tables WHERE schemaname NOT IN ('pg_catalog', 'information_schema') LIMIT 1`,
  );
  if (table) throw new Error("This database already has tables. A backup goes into a new, empty one");
  return backup.restore({ file, manifest, address });
}

async function main() {
  if (!process.env.RESTORE_URL) throw new Error("Set RESTORE_URL to the address of a new, empty database");
  const result = await restoreInto({ file: await backup.chosenBackup(), address: process.env.RESTORE_URL });
  console.log(`The backup of ${result.createdAt} was restored: ${backup.inWords(result)}`);
}

if (require.main === module) {
  require("dotenv").config({ path: path.resolve(__dirname, "../.env"), quiet: true });
  main().catch((err) => {
    console.error(`The backup was not restored. ${err.message}`);
    process.exitCode = 1;
  });
}

module.exports = { restoreInto };
