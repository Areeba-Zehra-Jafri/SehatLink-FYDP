import { pool } from "../src/config/db";

// Read-only catalog inspection through the same pool and .env as the backend.
// Prints schema metadata only; never prints connection details or row contents.
async function main() {
  const tables = [
    "app_user", "patient", "hospital_staff", "healthcare_facility",
    "medical_record", "consent", "consent_record", "hospital_patient_link", "audit_log"
  ];
  const [columns, constraints] = await Promise.all([
    pool.query(
      `SELECT table_name, column_name, data_type, is_nullable
       FROM information_schema.columns
       WHERE table_schema = 'sehatlink' AND table_name = ANY($1::text[])
       ORDER BY table_name, ordinal_position`,
      [tables]
    ),
    pool.query(
      `SELECT c.conrelid::regclass::text AS table_name, c.conname AS constraint_name,
              pg_get_constraintdef(c.oid) AS definition
       FROM pg_constraint c
       JOIN pg_namespace n ON n.oid = c.connamespace
       WHERE n.nspname = 'sehatlink'
         AND c.conrelid = ANY(ARRAY[
           to_regclass('sehatlink.app_user'), to_regclass('sehatlink.patient'),
           to_regclass('sehatlink.hospital_staff'), to_regclass('sehatlink.healthcare_facility'),
           to_regclass('sehatlink.medical_record'), to_regclass('sehatlink.consent'),
           to_regclass('sehatlink.consent_record'), to_regclass('sehatlink.hospital_patient_link'),
           to_regclass('sehatlink.audit_log')
         ])
       ORDER BY 1, 2`
    )
  ]);
  console.log(JSON.stringify({ columns: columns.rows, constraints: constraints.rows }, null, 2));
}

main()
  .catch(error => {
    const code = typeof error?.code === "string" ? error.code : "query failed";
    console.error(`Read-only schema inspection failed (${code}).`);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
