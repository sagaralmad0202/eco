-- ============================================================================
-- eco — least-privilege database roles (PostgreSQL / Neon)
--
-- Addresses finding #1 of the SQL-injection assessment: today the app connects
-- with a single role that has full read/write/DDL on the whole database. This
-- script splits that into three roles so the database itself enforces what the
-- "never write with this client" comment in src/lib/adminReads.js only asks for:
--
--   OWNER_ROLE     your existing Neon owner role. Keeps DDL. Runs migrations.
--                  -> stays on DIRECT_URL  (prisma migrate deploy)
--   eco_app        runtime role: DML only, no DDL on the app schema.
--                  -> goes on  DATABASE_URL  (pooled; the Express app + worker)
--   eco_readonly   SELECT only. For the admin-reads client.
--                  -> goes on  ADMIN_READS_URL  (new env var; see note at end)
--
-- HOW TO RUN
--   Run ONCE, connected as OWNER_ROLE (the role in your current DIRECT_URL).
--   Neon SQL Editor or psql both work. This script is idempotent-friendly:
--   re-running it is safe.
--
--   Before running, replace every OWNER_ROLE below with your real owner role
--   name. To find it:   SELECT current_user;   while connected via DIRECT_URL
--   (commonly something like neondb_owner).
--
-- SECRETS
--   The passwords below are PLACEHOLDERS. Replace them with strong secrets, or
--   set them in the Neon console instead. Do NOT commit real passwords — this
--   repository is public.
-- ============================================================================


-- ---------------------------------------------------------------------------
-- 1. Roles
-- ---------------------------------------------------------------------------
-- CREATE ROLE has no IF NOT EXISTS, so guard it so re-runs don't error.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'eco_app') THEN
    CREATE ROLE eco_app LOGIN PASSWORD 'REPLACE_WITH_APP_PASSWORD';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'eco_readonly') THEN
    CREATE ROLE eco_readonly LOGIN PASSWORD 'REPLACE_WITH_READONLY_PASSWORD';
  END IF;
END
$$;

-- Let both roles open the database.
GRANT CONNECT ON DATABASE current_database() TO eco_app, eco_readonly;


-- ---------------------------------------------------------------------------
-- 2. The app schema (public): usage, but never DDL
-- ---------------------------------------------------------------------------
-- USAGE lets a role reference objects in the schema; it does NOT allow
-- creating or dropping them. CREATE is what we withhold — so neither role can
-- add, alter or drop tables. (PostgreSQL 15+ already revokes CREATE on public
-- from PUBLIC; the explicit REVOKE below is a belt-and-braces no-op there.)

GRANT USAGE ON SCHEMA public TO eco_app, eco_readonly;
REVOKE CREATE ON SCHEMA public FROM eco_app, eco_readonly;


-- ---------------------------------------------------------------------------
-- 3. eco_app — runtime: read + write rows, nothing structural
-- ---------------------------------------------------------------------------

-- Existing tables.
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES    IN SCHEMA public TO eco_app;
-- Sequences, for any serial/identity columns and nextval() defaults.
GRANT USAGE, SELECT, UPDATE         ON ALL SEQUENCES  IN SCHEMA public TO eco_app;

-- Tables & sequences created LATER by migrations. Default privileges are tied
-- to the role that creates the object, so this must name OWNER_ROLE — the role
-- `prisma migrate deploy` runs as. If you ever run migrations as a different
-- role, repeat this block FOR that role too.
ALTER DEFAULT PRIVILEGES FOR ROLE OWNER_ROLE IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO eco_app;
ALTER DEFAULT PRIVILEGES FOR ROLE OWNER_ROLE IN SCHEMA public
  GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO eco_app;


-- ---------------------------------------------------------------------------
-- 4. eco_readonly — admin reads: SELECT only
-- ---------------------------------------------------------------------------

GRANT SELECT ON ALL TABLES IN SCHEMA public TO eco_readonly;

ALTER DEFAULT PRIVILEGES FOR ROLE OWNER_ROLE IN SCHEMA public
  GRANT SELECT ON TABLES TO eco_readonly;


-- ---------------------------------------------------------------------------
-- 5. pg-boss job queue (the `pgboss` schema)
-- ---------------------------------------------------------------------------
-- pg-boss connects with DATABASE_URL (i.e. as eco_app) and manages its OWN
-- schema: on first run and on version upgrades it creates and alters tables in
-- `pgboss` (src/lib/jobQueue.js). eco_app must NOT have DDL on `public`, but it
-- DOES need full control of its own queue schema. Pre-create that schema owned
-- by eco_app so pg-boss can manage it without any database-wide CREATE right.
--
-- If the `pgboss` schema already exists (your queue has run before), transfer
-- ownership instead of creating it:
--     ALTER SCHEMA pgboss OWNER TO eco_app;
--     REASSIGN OWNED BY OWNER_ROLE TO eco_app;   -- only if OWNER_ROLE owns the pgboss tables
-- Run those connected as a role that can reassign (the current owner).

CREATE SCHEMA IF NOT EXISTS pgboss AUTHORIZATION eco_app;

-- eco_readonly does not touch the queue; no grant needed there.


-- ---------------------------------------------------------------------------
-- 6. Verify
-- ---------------------------------------------------------------------------
-- eco_app should show arwd (INSERT/SELECT/UPDATE/DELETE) on app tables and
-- NO 'C' anywhere; eco_readonly should show r (SELECT) only.

-- Table privileges per role:
--   SELECT grantee, table_name, string_agg(privilege_type, ',' ORDER BY privilege_type) AS privs
--   FROM information_schema.role_table_grants
--   WHERE table_schema = 'public' AND grantee IN ('eco_app','eco_readonly')
--   GROUP BY grantee, table_name ORDER BY grantee, table_name;

-- Confirm neither role can create in public (should return false):
--   SELECT has_schema_privilege('eco_app','public','CREATE')      AS app_can_create,
--          has_schema_privilege('eco_readonly','public','CREATE') AS ro_can_create;


-- ============================================================================
-- AFTER RUNNING — wire up the connection strings (Render env vars)
--
--   DATABASE_URL     -> connect as eco_app       (pooled endpoint)
--   DIRECT_URL       -> stays as OWNER_ROLE       (unpooled; migrations)
--   ADMIN_READS_URL  -> connect as eco_readonly   (new)
--
-- The admin-reads client (src/lib/adminReads.js) currently reuses the same
-- options as the main client, so it connects as whatever DATABASE_URL is. To
-- get the read-only role enforced by the database, point it at eco_readonly:
-- add an ADMIN_READS_URL env var and pass it to that PrismaClient's datasource,
-- e.g. new PrismaClient({ datasources: { db: { url: env.ADMIN_READS_URL } } }).
-- Falling back to DATABASE_URL when ADMIN_READS_URL is unset keeps local dev
-- working. This is a small code + config change; the role split above is the
-- part the database enforces.
-- ============================================================================
