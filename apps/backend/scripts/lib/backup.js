// What backupDatabase.js, restoreDrill.js and restoreBackup.js (one folder up) share.
// docs/architecture/BACKUP_AND_RECOVERY.md explains when to use them.
const { spawn } = require("node:child_process");
const { createHash } = require("node:crypto");
const { createReadStream } = require("node:fs");
const { readFile, readdir } = require("node:fs/promises");
const path = require("node:path");
const { pipeline } = require("node:stream/promises");
const { PrismaClient } = require("@prisma/client");

const REPOSITORY = path.resolve(__dirname, "../../../..");
const NAME = /^eco-(\d{4}-\d{2}-\d{2})T\d{6}Z\.dump$/;

/** The address of a database as pg_dump and its relatives read it, so that no password shows up in the list of processes. */
function connectionEnv(address) {
  const url = new URL(address);
  if (url.hostname.includes("-pooler")) {
    throw new Error("This is the address of the connection pool. pg_dump needs the direct one (DIRECT_URL)");
  }
  const sslmode = url.searchParams.get("sslmode");
  const env = {
    PGHOST: url.hostname.replace(/^\[|\]$/g, ""),
    PGPORT: url.port || "5432",
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
    PGSSLMODE: sslmode,
    // Whom to trust when the server's certificate is checked: those this computer trusts.
    PGSSLROOTCERT: url.searchParams.get("sslrootcert") ?? (sslmode === "verify-full" ? "system" : null),
    PGCHANNELBINDING: url.searchParams.get("channel_binding"),
    PGCONNECT_TIMEOUT: url.searchParams.get("connect_timeout") ?? "15",
  };
  return Object.fromEntries(Object.entries(env).filter(([, value]) => value));
}

/**
 * Runs one of PostgreSQL's own programs and returns what it prints. PG_BIN says where
 * they are when the shell cannot find them.
 */
function run(program, args, env, input = "") {
  const command = process.env.PG_BIN ? path.join(process.env.PG_BIN, program) : program;
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { env: { ...process.env, ...env } });
    let printed = "";
    let problems = "";
    child.stdout.setEncoding("utf8").on("data", (text) => (printed += text));
    child.stderr.setEncoding("utf8").on("data", (text) => (problems += text));
    // A program that stops early does not read the rest. Its exit code says why.
    child.stdin.on("error", () => {}).end(input);
    child.on("error", (err) => {
      const missing = `${program} was not found. Install PostgreSQL's client programs, or set PG_BIN to their folder`;
      reject(err.code === "ENOENT" ? new Error(missing) : err);
    });
    child.on("close", (code) =>
      code === 0 ? resolve(printed) : reject(new Error(`${program} failed: ${problems.trim()}`)),
    );
  });
}

async function withDatabase(url, work) {
  const prisma = new PrismaClient({ datasourceUrl: url, errorFormat: "minimal" });
  try {
    return await work(prisma);
  } finally {
    await prisma.$disconnect();
  }
}

/** { "public.orders": 150, … }: every table a backup contains. The job queue is not one of them. */
async function countRows(db) {
  const tables = await db.$queryRaw`
    SELECT format('%I.%I', schemaname, tablename) AS name,
           (xpath('/row/n/text()', query_to_xml(
             format('SELECT count(*) AS n FROM %I.%I', schemaname, tablename), false, true, '')))[1]::text::int AS rows
    FROM pg_tables
    WHERE schemaname NOT IN ('pg_catalog', 'information_schema', 'pgboss')
    ORDER BY 1`;
  return Object.fromEntries(tables.map(({ name, rows }) => [name, rows]));
}

/** When the newest order was placed: how much is missing after a restore. */
async function newestOrder(db) {
  const order = await db.order.findFirst({ orderBy: { placedAt: "desc" }, select: { placedAt: true } });
  return order?.placedAt.toISOString() ?? null;
}

async function sha256(file) {
  const hash = createHash("sha256");
  await pipeline(createReadStream(file), hash);
  return hash.digest("hex");
}

const manifestOf = (file) => file.replace(/\.dump$/, ".json");

/** What was noted next to a backup. Fails when the file is not the one that was saved. */
async function readManifest(file) {
  const manifest = JSON.parse(await readFile(manifestOf(file), "utf8"));
  if ((await sha256(file)) !== manifest.sha256) {
    throw new Error("The file is not the one that was saved: its checksum is different");
  }
  return manifest;
}

/**
 * Table definitions without "pg_attver". PostgreSQL 17.12 notes it for itself at the
 * columns it creates, and pg_dump saves it. Servers that know it ignore the saved value,
 * others (18.6) refuse the whole table because of it:
 * https://github.com/postgres/postgres/blob/REL_17_STABLE/src/backend/catalog/README.attver.md
 */
function portable(definitions) {
  return definitions.replace(/^(ALTER TABLE ONLY .+ ALTER COLUMN .+ SET )\((.+)\);$/gm, (_line, command, settings) => {
    const others = settings.split(", ").filter((setting) => !setting.startsWith("pg_attver="));
    return others.length ? `${command}(${others.join(", ")});` : "";
  });
}

/**
 * Puts a backup into an empty database and compares every table with what was noted
 * when it was made. Only the definitions pass through here; pg_restore loads the
 * customers' data itself.
 */
async function restore({ file, manifest, address }) {
  const env = connectionEnv(address);
  const target = `--dbname=${env.PGDATABASE}`;
  const plain = ["--no-owner", "--no-privileges"];
  const started = performance.now();
  const definitions = await run("pg_restore", [...plain, "--section=pre-data", "--file=-", file], env);
  await run(
    "psql",
    ["--no-psqlrc", "--quiet", "--single-transaction", "--set=ON_ERROR_STOP=1", "--file=-", target],
    env,
    portable(definitions),
  );
  await run("pg_restore", [...plain, "--section=data", "--section=post-data", "--exit-on-error", target, file], env);
  const seconds = (performance.now() - started) / 1000;

  const [restored, newest] = await withDatabase(address, async (db) => [await countRows(db), await newestOrder(db)]);
  const different = [...new Set([...Object.keys(manifest.tables), ...Object.keys(restored)])]
    .filter((table) => manifest.tables[table] !== restored[table])
    .map((table) => `${table}: ${manifest.tables[table] ?? "none"} saved, ${restored[table] ?? "none"} restored`);
  if (different.length) throw new Error(`These tables are not the same:\n  ${different.join("\n  ")}`);

  return {
    createdAt: manifest.createdAt,
    rows: Object.values(restored).reduce((sum, n) => sum + n, 0),
    tables: Object.keys(restored).length,
    seconds,
    newestOrder: newest,
  };
}

/** What restore() returns, for people. */
const inWords = ({ rows, tables, seconds, newestOrder: newest }) =>
  `all ${rows} rows of ${tables} tables, in ${seconds.toFixed(1)} s. Newest order in it: ${newest ?? "none"}.`;

/** The names of all finished backups in a folder, the newest first. */
async function listBackups(dir) {
  return (await readdir(dir)).filter((name) => NAME.test(name)).sort().reverse();
}

/** The backup named in the command, else the newest one in BACKUP_DIR. */
async function chosenBackup([file] = process.argv.slice(2)) {
  if (file) return path.resolve(file);
  const dir = backupFolder();
  const [newest] = await listBackups(dir);
  if (!newest) throw new Error(`There is no backup in ${dir}`);
  return path.join(dir, newest);
}

function weekOf(day) {
  // Monday of that week.
  const date = new Date(day);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

/**
 * Which backups are no longer needed. Of the last days, weeks and months that
 * have one, the newest is kept. Files with other names are never touched.
 */
function outdated(names, { days = 7, weeks = 4, months = 6 } = {}) {
  const newestFirst = names.filter((name) => NAME.test(name)).sort().reverse();
  const keep = new Set();
  const keepNewest = (count, periodOf) => {
    const seen = new Set();
    for (const name of newestFirst) {
      const period = periodOf(NAME.exec(name)[1]);
      if (seen.has(period)) continue;
      if (seen.size === count) return;
      seen.add(period);
      keep.add(name);
    }
  };
  keepNewest(days, (day) => day);
  keepNewest(weeks, weekOf);
  keepNewest(months, (day) => day.slice(0, 7));
  return newestFirst.filter((name) => !keep.has(name));
}

/** The folder for backups. It must not be inside the project: that is a public repository. */
function backupFolder(dir = process.env.BACKUP_DIR) {
  if (!dir) throw new Error("Set BACKUP_DIR to a private folder outside the project");
  const folder = path.resolve(dir);
  if (!path.relative(REPOSITORY, folder).startsWith("..")) {
    throw new Error("BACKUP_DIR is inside the project. Backups hold customers' data and must never get into git");
  }
  return folder;
}

module.exports = {
  backupFolder,
  chosenBackup,
  connectionEnv,
  countRows,
  inWords,
  listBackups,
  manifestOf,
  newestOrder,
  outdated,
  portable,
  readManifest,
  restore,
  run,
  sha256,
  withDatabase,
};
