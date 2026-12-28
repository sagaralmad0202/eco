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
// It restores into a new database there, compares every table with what the
// backup says, and deletes that database again. It never touches any other
// database, and refuses servers that are not on this computer.
//
// Restoring the real shop is described in docs/architecture/BACKUP_AND_RECOVERY.md.
const { readFile } = require("node:fs/promises");
const path = require("node:path");

const backup = require("./lib/backup");

const THIS_COMPUTER = ["localhost", "127.0.0.1", "[::1]"];

async function drill({ file, server }) {
  const url = new URL(server);
  if (!THIS_COMPUTER.includes(url.hostname)) {
    throw new Error("RESTORE_DRILL_URL must be a server on this computer");
  }
  const manifest = JSON.parse(await readFile(backup.manifestOf(file), "utf8"));
  if ((await backup.sha256(file)) !== manifest.sha256) {
    throw new Error("The file is not the one that was saved: its checksum is different");
  }

  const env = backup.connectionEnv(server);
  const name = `eco_restore_drill_${process.pid}_${Date.now()}`;
  await backup.run("createdb", ["--template=template0", name], env);
  try {
    const started = performance.now();
    await backup.run(
      "pg_restore",
      ["--no-owner", "--no-privileges", "--exit-on-error", `--dbname=${name}`, file],
      env,
    );
    const seconds = (performance.now() - started) / 1000;
    url.pathname = `/${name}`;
    const { restored, newestOrder } = await backup.withDatabase(url.href, async (db) => ({
      restored: await backup.countRows(db),
      newestOrder: await backup.newestOrder(db),
    }));
    const tables = new Set([...Object.keys(manifest.tables), ...Object.keys(restored)]);
    const different = [...tables]
      .filter((table) => manifest.tables[table] !== restored[table])
      .map((table) => `${table}: ${manifest.tables[table] ?? "none"} saved, ${restored[table] ?? "none"} restored`);
    if (different.length) throw new Error(`These tables are not the same:\n  ${different.join("\n  ")}`);
    return { manifest, seconds, newestOrder };
  } finally {
    await backup.run("dropdb", ["--if-exists", "--force", name], env);
  }
}

async function main() {
  if (!process.env.RESTORE_DRILL_URL) {
    throw new Error("Set RESTORE_DRILL_URL to a PostgreSQL server on this computer");
  }
  let [file] = process.argv.slice(2);
  if (!file) {
    const dir = backup.backupFolder();
    const [newest] = await backup.listBackups(dir);
    if (!newest) throw new Error(`There is no backup in ${dir}`);
    file = path.join(dir, newest);
  }
  const { manifest, seconds, newestOrder } = await drill({ file: path.resolve(file), server: process.env.RESTORE_DRILL_URL });
  const rows = Object.values(manifest.tables).reduce((sum, n) => sum + n, 0);
  console.log(
    `The backup of ${manifest.createdAt} can be restored: all ${rows} rows of ` +
      `${Object.keys(manifest.tables).length} tables, in ${seconds.toFixed(1)} s. ` +
      `Newest order in it: ${newestOrder ?? "none"}.`,
  );
}

if (require.main === module) {
  require("dotenv").config({ path: path.resolve(__dirname, "../.env"), quiet: true });
  main().catch((err) => {
    console.error(`The drill failed. ${err.message}`);
    process.exitCode = 1;
  });
}

module.exports = { drill };
