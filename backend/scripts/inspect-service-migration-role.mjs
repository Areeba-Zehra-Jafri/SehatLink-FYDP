import "dotenv/config";
import db from "../dist/config/db.js";

const pool = db.pool ?? db.default ?? db;
try {
  const result = await pool.query(`
    SELECT current_user AS connected_role,
           r.rolname AS possible_owner_role,
           pg_has_role(current_user, r.oid, 'MEMBER') AS is_member,
           pg_has_role(current_user, r.oid, 'USAGE') AS can_use_role
    FROM pg_roles r
    WHERE r.rolname ILIKE '%owner%'
    ORDER BY r.rolname`);
  console.log(JSON.stringify(result.rows, null, 2));
} finally {
  await pool.end();
}
