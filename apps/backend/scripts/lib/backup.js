// What scripts/backupDatabase.js and scripts/restoreDrill.js share.
// docs/architecture/BACKUP_AND_RECOVERY.md explains when to use them.
const { spawn } = require("node:child_process");
const { createHash } = require("node:crypto");
const { createReadStream } = require("node:fs");
const { readdir } = require("node:fs/promises");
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
  const env = {
    PGHOST: url.hostname.replace(/^\[|\]$/g, ""),
    PGPORT: url.port || "5432",
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
    PGSSLMODE: url.searchParams.get("sslmode"),
    PGCHANNELBINDING: url.searchParams.get("channel_binding"),
    PGCONNECT_TIMEOUT: url.searchParams.get("connect_timeout") ?? "15",
  };
  return Object.fromEntries(Object.entries(env).filter(([, value]) => value));
}

/** Runs one of PostgreSQL's own programs. PG_BIN says where they are when the shell cannot find them. */
function run(program, args, env) {
  const command = process.env.PG_BIN ? path.join(process.env.PG_BIN, program) : program;
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { env: { ...process.env, ...env }, stdio: ["ignore", "ignore", "pipe"] });
    let problems = "";
    child.stderr.setEncoding("utf8").on("data", (text) => (problems += text));
    child.on("error", (err) => {
      const missing = `${program} was not found. Install PostgreSQL's client programs, or set PG_BIN to their folder`;
      reject(err.code === "ENOENT" ? new Error(missing) : err);
    });
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`${program} failed: ${problems.trim()}`))));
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

/** The names of all finished backups in a folder, the newest first. */
async function listBackups(dir) {
  return (await readdir(dir)).filter((name) => NAME.test(name)).sort().reverse();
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
  connectionEnv,
  countRows,
  listBackups,
  manifestOf,
  newestOrder,
  outdated,
  run,
  sha256,
  withDatabase,
};
