import "dotenv/config";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import db from "../dist/config/db.js";

const pool = db.pool ?? db.default ?? db;
const apply = process.argv.includes("--apply");
const migrationPath = resolve("migrations/002_deduplicate_service_catalog.sql");
const migration = await readFile(migrationPath, "utf8");

const ownership = await pool.query(`
  SELECT current_user AS connected_role,
         bool_or(r.rolsuper) AS is_superuser,
         string_agg(c.relname, ', ' ORDER BY c.relname) FILTER (WHERE pg_get_userbyid(c.relowner)=current_user) AS owned_tables,
         string_agg(c.relname, ', ' ORDER BY c.relname) FILTER (WHERE pg_get_userbyid(c.relowner)<>current_user) AS tables_owned_by_another_role
  FROM pg_class c
  JOIN pg_namespace n ON n.oid=c.relnamespace
  JOIN pg_roles r ON r.rolname=current_user
  WHERE n.nspname='sehatlink' AND c.relname IN ('service','facility_service','hospital_operational_info')
    AND c.relkind IN ('r','p')`);
if (!ownership.rows[0].is_superuser && ownership.rows[0].tables_owned_by_another_role?.length) {
  console.error(`Migration requires table ownership. Existing pool role ${ownership.rows[0].connected_role} does not own: ${ownership.rows[0].tables_owned_by_another_role}. No rows were changed.`);
  await pool.end();
  process.exit(1);
}

const client = await pool.connect();
try {
  await client.query("BEGIN");
  const before = await client.query(`
    SELECT count(*)::int AS service_rows,
           count(DISTINCT lower(regexp_replace(btrim(service_name), '\\s+', ' ', 'g')))::int AS normalized_names
    FROM sehatlink.service`);
  const beforeLinks = await client.query("SELECT count(*)::int AS rows FROM sehatlink.facility_service");
  const beforeOperational = await client.query("SELECT count(*)::int AS rows FROM sehatlink.hospital_operational_info WHERE service_id IS NOT NULL");
  await client.query(migration);
  const mergeMap = await client.query("SELECT count(*)::int AS merged_service_rows FROM service_catalog_merge_map");
  const after = await client.query(`
    SELECT count(*)::int AS service_rows,
           count(DISTINCT lower(regexp_replace(btrim(service_name), '\\s+', ' ', 'g')))::int AS normalized_names
    FROM sehatlink.service`);
  const afterLinks = await client.query("SELECT count(*)::int AS rows FROM sehatlink.facility_service");
  const afterOperational = await client.query("SELECT count(*)::int AS rows FROM sehatlink.hospital_operational_info WHERE service_id IS NOT NULL");
  const verify = await client.query(`
    SELECT
      (SELECT count(*)::int FROM sehatlink.facility_service fs LEFT JOIN sehatlink.service s USING(service_id) WHERE s.service_id IS NULL) AS orphan_facility_links,
      (SELECT count(*)::int FROM sehatlink.hospital_operational_info oi LEFT JOIN sehatlink.service s USING(service_id) WHERE oi.service_id IS NOT NULL AND s.service_id IS NULL) AS orphan_operational_rows,
      (SELECT count(*)::int FROM (SELECT facility_id,service_id FROM sehatlink.facility_service GROUP BY facility_id,service_id HAVING count(*)>1) d) AS duplicate_facility_service_pairs`);
  const summary = {
    mode: apply ? "apply" : "dry-run",
    before: before.rows[0],
    mergeRows: mergeMap.rows[0].merged_service_rows,
    after: after.rows[0],
    facilityServiceRows: { before: beforeLinks.rows[0].rows, after: afterLinks.rows[0].rows },
    operationalRows: { before: beforeOperational.rows[0].rows, after: afterOperational.rows[0].rows },
    verification: verify.rows[0],
  };
  if (Object.values(verify.rows[0]).some((value) => value !== 0)) {
    throw new Error("Post-migration integrity verification failed");
  }
  if (apply) await client.query("COMMIT");
  else await client.query("ROLLBACK");
  console.log(JSON.stringify(summary, null, 2));
} catch (error) {
  try { await client.query("ROLLBACK"); } catch {}
  const code = error && typeof error === "object" && "code" in error ? String(error.code) : "MigrationError";
  console.error(`Service catalog migration ${code}: ${error instanceof Error ? error.message : "failed"}. Transaction rolled back.`);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
