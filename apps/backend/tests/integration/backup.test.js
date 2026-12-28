const { spawnSync } = require("node:child_process");
const { mkdtemp, readFile, readdir, rm, writeFile } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const path = require("node:path");

const { backUp, removeOutdated } = require("../../scripts/backupDatabase");
const { manifestOf } = require("../../scripts/lib/backup");
const { drill } = require("../../scripts/restoreDrill");
const { emptyDatabase, prisma } = require("./helpers/app");
const { createProduct, createUser } = require("./helpers/data");

const server = process.env.DATABASE_URL;
const { error: missing } = spawnSync(path.join(process.env.PG_BIN ?? "", "pg_dump"), ["--version"]);

const drillDatabases = async () =>
  (await prisma.$queryRaw`SELECT datname::text FROM pg_database WHERE datname LIKE ${`eco_restore_drill_${process.pid}_%`}`)
    .length;

const createOrder = () =>
  prisma.order.create({
    data: {
      orderNumber: "ORD-2026-000001",
      subtotal: 100,
      total: 100,
      shippingName: "Asha Rao",
      shippingPhone: "9876543210",
      shippingLine1: "12 MG Road",
      shippingCity: "Bengaluru",
      shippingState: "Karnataka",
      shippingPostalCode: "560001",
    },
  });

(missing ? describe.skip : describe)("backups (needs pg_dump, see PG_BIN in docs/TESTING.md)", () => {
  let dir;
  beforeEach(async () => {
    await emptyDatabase();
    dir = await mkdtemp(path.join(tmpdir(), "eco-backup-"));
    await createProduct({ sizes: [{ size: "S" }, { size: "M" }] });
    await createUser();
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  test("a backup can be restored, with every row", async () => {
    const order = await createOrder();
    const { file, manifest } = await backUp({ url: server, dir });
    expect(manifest.newestOrder).toBe(order.placedAt.toISOString());
    expect(manifest.tables).toMatchObject({ "public.products": 1, "public.product_variants": 2, "public.users": 1 });
    // The queue holds emails that were sent already.
    expect(Object.keys(manifest.tables).filter((table) => table.startsWith("pgboss"))).toEqual([]);

    await expect(drill({ file, server })).resolves.toMatchObject({
      manifest: { tables: manifest.tables },
      newestOrder: order.placedAt.toISOString(),
    });
    expect(await drillDatabases()).toBe(0);
  });

  test("it shows one moment, although customers go on", async () => {
    let busy = true;
    const customers = (async () => {
      while (busy) await createUser();
    })();
    const { file } = await backUp({ url: server, dir });
    busy = false;
    await customers;
    await expect(drill({ file, server })).resolves.toBeDefined();
  });

  test("a damaged file and a missing row are noticed, and nothing is left behind", async () => {
    const { file, manifest } = await backUp({ url: server, dir });

    await writeFile(manifestOf(file), JSON.stringify({ ...manifest, tables: { ...manifest.tables, "public.users": 2 } }));
    await expect(drill({ file, server })).rejects.toThrow("public.users: 2 saved, 1 restored");

    const bytes = await readFile(file);
    bytes[bytes.length - 100] ^= 1;
    await writeFile(file, bytes);
    await expect(drill({ file, server })).rejects.toThrow("checksum");
    expect(await drillDatabases()).toBe(0);
  });

  test("a backup that fails leaves no file that looks like one", async () => {
    const gone = new URL(server);
    gone.pathname = "/no_such_test_database";
    await expect(backUp({ url: gone.href, dir })).rejects.toThrow();
    expect(await readdir(dir)).toEqual([]);
  });

  test("outdated ones go together with their description", async () => {
    const at = (day, hour) => new Date(Date.UTC(2026, 11, day, hour));
    await backUp({ url: server, dir, now: at(24, 2) });
    await backUp({ url: server, dir, now: at(24, 20) });
    await writeFile(path.join(dir, "notes.txt"), "mine");
    expect(await removeOutdated(dir)).toEqual(["eco-2026-12-24T020000Z.dump"]);
    expect((await readdir(dir)).sort()).toEqual([
      "eco-2026-12-24T200000Z.dump",
      "eco-2026-12-24T200000Z.json",
      "notes.txt",
    ]);
  });
});
