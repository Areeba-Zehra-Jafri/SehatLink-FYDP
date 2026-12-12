import { Pool } from "pg";
import { readFileSync } from "node:fs";
import dotenv from "dotenv";

dotenv.config();

const useSSL = process.env.DB_SSL === "true";

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,

  ssl: useSSL
    ? {
        rejectUnauthorized: true,
        ca: readFileSync(process.env.DB_SSL_CA!, "utf8"),
      }
    : false,

  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 15000,
});

// Test database connection
async function testDatabaseConnection(): Promise<void> {
  const result = await pool.query(`
    SELECT
      current_database() AS database,
      current_user AS username,
      inet_server_addr() AS server_address,
      inet_server_port() AS port
  `);

  console.log("Database connected successfully!");
  console.log(result.rows[0]);
}

// Preserve existing exports
export { pool, testDatabaseConnection };
export default pool;