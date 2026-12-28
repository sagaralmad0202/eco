// Proves that a backup can be restored:
//
//   npm run db:restore-drill              the newest backup in BACKUP_DIR
//   npm run db:restore-drill -- <file>    this one
//
// Settings (environment or apps/backend/.env):
//   RESTORE_DRILL_URL   a PostgreSQL server on this computer, such as
//                       postgresql://postgres:password@localhost:5432/postgres
//   BACKUP_DIR, PG_BIN  as in scripts/backupDatabase.js
//
// It restores into a new database there, in the same way as restoreBackup.js, compares
// every table with what the backup says, and deletes that database again. It never
// touches any other database, and refuses servers that are not on this computer.
const path = require("node:path");

const backup = require("./lib/backup");

const THIS_COMPUTER = ["localhost", "127.0.0.1", "[::1]"];

async function drill({ file, server }) {
  const url = new URL(server);
  if (!THIS_COMPUTER.includes(url.hostname)) {
    throw new Error("RESTORE_DRILL_URL must be a server on this computer");
  }
  const manifest = await backup.readManifest(file);
  const env = backup.connectionEnv(server);
  const name = `eco_restore_drill_${process.pid}_${Date.now()}`;
  await backup.run("createdb", ["--template=template0", name], env);
  try {
    url.pathname = `/${name}`;
    return await backup.restore({ file, manifest, address: url.href });
  } finally {
    await backup.run("dropdb", ["--if-exists", "--force", name], env);
  }
}

async function main() {
  if (!process.env.RESTORE_DRILL_URL) {
    throw new Error("Set RESTORE_DRILL_URL to a PostgreSQL server on this computer");
  }
  const result = await drill({ file: await backup.chosenBackup(), server: process.env.RESTORE_DRILL_URL });
  console.log(`The backup of ${result.createdAt} can be restored: ${backup.inWords(result)}`);
}

if (require.main === module) {
  require("dotenv").config({ path: path.resolve(__dirname, "../.env"), quiet: true });
  main().catch((err) => {
    console.error(`The drill failed. ${err.message}`);
    process.exitCode = 1;
  });
}

module.exports = { drill };
