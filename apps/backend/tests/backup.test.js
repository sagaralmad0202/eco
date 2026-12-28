const path = require("node:path");

const { backupFolder, connectionEnv, outdated, portable } = require("../scripts/lib/backup");
const { drill } = require("../scripts/restoreDrill");

test("gives pg_dump the address without its password being visible in the list of processes", () => {
  expect(
    connectionEnv("postgresql://owner:p%40ss%2Fword@ep-1.example.test:5433/shop?sslmode=require&channel_binding=require"),
  ).toEqual({
    PGHOST: "ep-1.example.test",
    PGPORT: "5433",
    PGUSER: "owner",
    PGPASSWORD: "p@ss/word",
    PGDATABASE: "shop",
    PGSSLMODE: "require",
    PGCHANNELBINDING: "require",
    PGCONNECT_TIMEOUT: "15",
  });
  expect(connectionEnv("postgresql://eco@127.0.0.1/shop?schema=public&connection_limit=5")).toEqual({
    PGHOST: "127.0.0.1",
    PGPORT: "5432",
    PGUSER: "eco",
    PGDATABASE: "shop",
    PGCONNECT_TIMEOUT: "15",
  });
});

test("when the server's certificate is checked, trusts whom this computer trusts", () => {
  const address = "postgresql://owner@ep-1.example.test/shop?sslmode=verify-full";
  expect(connectionEnv(address)).toMatchObject({ PGSSLMODE: "verify-full", PGSSLROOTCERT: "system" });
  expect(connectionEnv(`${address}&sslrootcert=/etc/own.crt`)).toMatchObject({ PGSSLROOTCERT: "/etc/own.crt" });
});

test("leaves out what PostgreSQL 17.12 notes for itself, which other servers refuse", () => {
  const table = `CREATE TABLE public.products (
    id uuid NOT NULL,
    "sizeSystems" text[] DEFAULT ARRAY[]::text[]
);
`;
  const external = `ALTER TABLE ONLY public.products ALTER COLUMN "sizeSystems" SET STORAGE EXTERNAL;
`;
  expect(
    portable(`${table}ALTER TABLE ONLY public.products ALTER COLUMN id SET (n_distinct=-1, pg_attver=79563248);
ALTER TABLE ONLY public.products ALTER COLUMN "sizeSystems" SET (pg_attver=81794640);
${external}`),
  ).toBe(`${table}ALTER TABLE ONLY public.products ALTER COLUMN id SET (n_distinct=-1);

${external}`);
});

test("refuses the connection pool, which pg_dump cannot use", () => {
  expect(() => connectionEnv("postgresql://owner:x@ep-1-pooler.example.test/shop")).toThrow("DIRECT_URL");
});

test("refuses to save customers' data inside the project", () => {
  const project = path.resolve(__dirname, "../../..");
  expect(() => backupFolder(project)).toThrow("inside the project");
  expect(() => backupFolder(path.join(project, "apps/backend/backups"))).toThrow("inside the project");
  expect(() => backupFolder("")).toThrow("Set BACKUP_DIR");
  expect(backupFolder("/var/backups/eco")).toBe("/var/backups/eco");
});

test("restores only on this computer", async () => {
  for (const server of ["postgresql://a@db.example.test/postgres", "postgresql://a@10.0.0.5/postgres"]) {
    await expect(drill({ file: "eco.dump", server })).rejects.toThrow("on this computer");
  }
});

describe("which backups are removed", () => {
  const name = (day, time = "020000") => `eco-${day}T${time}Z.dump`;
  const daysBefore = (count, from = "2026-12-25") =>
    Array.from({ length: count }, (_, i) => new Date(Date.parse(from) - i * 86_400_000).toISOString().slice(0, 10));

  test("of a year of nights, 7 days, 4 weeks and 6 months stay", () => {
    const names = daysBefore(365).map((day) => name(day));
    const gone = new Set(outdated(names));
    const kept = names.filter((file) => !gone.has(file)).map((file) => file.slice(4, 14));
    expect(kept).toEqual([
      ...["2026-12-25", "2026-12-24", "2026-12-23", "2026-12-22", "2026-12-21", "2026-12-20", "2026-12-19"],
      // The last one of the two weeks before (Sundays), then of the months before.
      ...["2026-12-13", "2026-12-06", "2026-11-30", "2026-10-31", "2026-09-30", "2026-08-31", "2026-07-31"],
    ]);
  });

  test("of several on one day, the last one stays", () => {
    expect(outdated([name("2026-12-25", "020000"), name("2026-12-25", "180000"), name("2026-12-25", "090000")])).toEqual([
      name("2026-12-25", "090000"),
      name("2026-12-25", "020000"),
    ]);
  });

  test("old ones stay when there are no newer ones", () => {
    expect(outdated(["2024-01-01", "2024-03-01", "2025-06-01"].map((day) => name(day)))).toEqual([]);
  });

  test("files with other names are never touched", () => {
    expect(outdated(["photo.jpg", "eco-by-hand.dump", `${name("2020-01-01")}.unfinished`, ".DS_Store"])).toEqual([]);
  });
});
