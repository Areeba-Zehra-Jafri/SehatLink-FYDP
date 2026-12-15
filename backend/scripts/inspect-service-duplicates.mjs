import "dotenv/config";
import db from "../dist/config/db.js";

const pool = db.pool ?? db.default ?? db;
try {
  const client = await pool.connect();
  try {
    await client.query("BEGIN TRANSACTION READ ONLY");
    const catalog = await client.query(`
      SELECT lower(regexp_replace(btrim(service_name), '\\s+', ' ', 'g')) AS normalized_name,
             count(*)::int AS row_count,
             json_agg(json_build_object('service_id', service_id, 'name', service_name, 'description', description) ORDER BY service_id) AS entries
      FROM sehatlink.service
      GROUP BY 1
      HAVING count(*) > 1
      ORDER BY count(*) DESC, 1
      LIMIT 100`);
    const links = await client.query(`
      SELECT s.service_name, fs.facility_id, fs.is_mock, count(*)::int AS duplicate_link_count
      FROM sehatlink.facility_service fs
      JOIN sehatlink.service s USING (service_id)
      GROUP BY s.service_name, fs.facility_id, fs.is_mock
      HAVING count(*) > 1
      ORDER BY count(*) DESC, s.service_name
      LIMIT 100`);
    const examples = await client.query(`
      SELECT s.service_id, s.service_name,
             (SELECT count(DISTINCT fs.facility_id)::int FROM sehatlink.facility_service fs
               JOIN sehatlink.healthcare_facility h USING (facility_id)
               WHERE fs.service_id=s.service_id AND fs.is_mock=false AND h.is_mock=false) AS facility_count
      FROM sehatlink.service s
      WHERE s.service_name ILIKE ANY (ARRAY['%x-ray%','%xray%','%home health%','%urine%','%blood%test%'])
         OR s.service_name ILIKE '%test%'
      ORDER BY lower(s.service_name), s.service_id
      LIMIT 100`);
    const totals = await client.query(`
      SELECT (SELECT count(*)::int FROM sehatlink.service) AS service_rows,
             (SELECT count(DISTINCT lower(regexp_replace(btrim(service_name), '\\s+', ' ', 'g')))::int FROM sehatlink.service) AS normalized_service_names,
             (SELECT count(*)::int FROM sehatlink.facility_service WHERE is_mock=false) AS live_service_links,
             (SELECT count(*)::int FROM (SELECT facility_id,service_id FROM sehatlink.facility_service WHERE is_mock=false GROUP BY facility_id,service_id HAVING count(*)>1) d) AS duplicate_live_facility_service_pairs`);
    const references = await client.query(`
      SELECT tc.table_schema, tc.table_name, kcu.column_name, tc.constraint_name
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu
        ON tc.constraint_name=kcu.constraint_name AND tc.constraint_schema=kcu.constraint_schema
      JOIN information_schema.constraint_column_usage ccu
        ON ccu.constraint_name=tc.constraint_name AND ccu.constraint_schema=tc.constraint_schema
      WHERE tc.constraint_type='FOREIGN KEY' AND ccu.table_schema='sehatlink' AND ccu.table_name='service'
      ORDER BY tc.table_schema, tc.table_name, kcu.column_name`);
    const columns = await client.query(`
      SELECT table_schema, table_name, column_name, data_type, is_nullable, column_default
      FROM information_schema.columns
      WHERE table_schema NOT IN ('information_schema','pg_catalog') AND column_name='service_id'
      ORDER BY table_schema, table_name`);
    const targetColumns = await client.query(`
      SELECT table_schema, table_name, column_name, data_type, is_nullable, column_default
      FROM information_schema.columns
      WHERE table_schema='sehatlink' AND table_name IN ('facility_service','hospital_operational_info')
      ORDER BY table_name, ordinal_position`);
    const targetKeys = await client.query(`
      SELECT tc.table_name, tc.constraint_type, tc.constraint_name,
             string_agg(kcu.column_name, ', ' ORDER BY kcu.ordinal_position) AS columns
      FROM information_schema.table_constraints tc
      LEFT JOIN information_schema.key_column_usage kcu
        ON tc.constraint_name=kcu.constraint_name AND tc.constraint_schema=kcu.constraint_schema
      WHERE tc.table_schema='sehatlink' AND tc.table_name IN ('facility_service','hospital_operational_info')
      GROUP BY tc.table_name,tc.constraint_type,tc.constraint_name
      ORDER BY tc.table_name,tc.constraint_type,tc.constraint_name`);
    const duplicateLinkOverlaps = await client.query(`
      WITH duplicate_names AS (
        SELECT lower(regexp_replace(btrim(service_name), '\\s+', ' ', 'g')) AS n,
               min(service_id) AS canonical_id, array_agg(service_id ORDER BY service_id) AS ids
        FROM sehatlink.service GROUP BY 1 HAVING count(*)>1
      ), mapped AS (
        SELECT d.canonical_id, unnest(d.ids) AS source_id FROM duplicate_names d
      )
      SELECT m.canonical_id, m.source_id, s1.service_name AS canonical_name, s2.service_name AS duplicate_name,
             count(*)::int AS overlapping_facility_links
      FROM mapped m
      JOIN sehatlink.service s1 ON s1.service_id=m.canonical_id
      JOIN sehatlink.service s2 ON s2.service_id=m.source_id
      JOIN sehatlink.facility_service a ON a.service_id=m.canonical_id
      JOIN sehatlink.facility_service b ON b.service_id=m.source_id AND b.facility_id=a.facility_id
      WHERE m.source_id<>m.canonical_id
      GROUP BY m.canonical_id,m.source_id,s1.service_name,s2.service_name`);
    const duplicateLinkDetails = await client.query(`
      WITH name_map AS (
        SELECT lower(regexp_replace(btrim(service_name), '\\s+', ' ', 'g')) AS n,
               min(service_id) AS canonical_id, array_agg(service_id ORDER BY service_id) AS ids
        FROM sehatlink.service GROUP BY 1 HAVING count(*)>1
      ), mapped AS (
        SELECT d.canonical_id, unnest(d.ids) AS source_id FROM name_map d
      )
      SELECT a.facility_id,m.canonical_id,m.source_id,a.is_mock,
             a.verification_status AS canonical_status,b.verification_status AS duplicate_status,
             a.source_url AS canonical_source,b.source_url AS duplicate_source
      FROM mapped m
      JOIN sehatlink.facility_service a ON a.service_id=m.canonical_id
      JOIN sehatlink.facility_service b ON b.service_id=m.source_id AND b.facility_id=a.facility_id AND b.is_mock=a.is_mock
      WHERE m.source_id<>m.canonical_id
      ORDER BY m.canonical_id,a.facility_id`);
    await client.query("COMMIT");
    console.log(JSON.stringify({ totals: totals.rows[0], duplicateCatalogNames: catalog.rows, duplicateFacilityLinks: links.rows, relatedExamples: examples.rows, foreignKeyReferences: references.rows, serviceIdColumns: columns.rows, targetColumns: targetColumns.rows, targetKeys: targetKeys.rows, duplicateLinkOverlaps: duplicateLinkOverlaps.rows, duplicateLinkDetails: duplicateLinkDetails.rows }, null, 2));
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch {}
    throw error;
  } finally {
    client.release();
  }
} finally {
  await pool.end();
}
