
import bcrypt from "bcryptjs";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { z } from "zod";
import { pool } from "../src/config/db";

const CONFIRMATION_LOCAL =
  "PROVISION MOCK HOSPITAL ADMIN FOR DEVELOPMENT";

const CONFIRMATION_AZURE =
  "PROVISION MOCK HOSPITAL ADMIN IN AZURE DEVELOPMENT DATABASE";

const AZURE_DEV_HOST =
  "sehatlink-dev-db01.postgres.database.azure.com";

const AZURE_DEV_DATABASE = "sehatlink";

const inputSchema = z.object({
  full_name: z.string().trim().min(2).max(150),
  email: z.string().trim().email().max(250),
  phone: z.string().trim().min(7).max(30).regex(/^\+?[0-9().\s-]+$/),
  password: z
    .string()
    .min(12)
    .refine(value => Buffer.byteLength(value, "utf8") <= 72),
  facility_id: z.string().trim().min(1).max(30),
});

function isLoopback(address: string | null | undefined): boolean {
  if (!address) return false;

  const normalized = address.toLowerCase().replace(/^\[|\]$/g, "");

  return (
    normalized === "::1" ||
    normalized === "0:0:0:0:0:0:0:1" ||
    normalized === "localhost" ||
    /^127(?:\.\d{1,3}){3}$/.test(normalized)
  );
}

async function ask(label: string): Promise<string> {
  const rl = createInterface({ input: stdin, output: stdout });

  try {
    return (await rl.question(label)).trim();
  } finally {
    rl.close();
  }
}

async function askHidden(label: string): Promise<string> {
  if (!stdin.isTTY || typeof stdin.setRawMode !== "function") {
    throw new Error(
      "Run this command in an interactive terminal so the password is not echoed."
    );
  }

  stdout.write(label);
  stdin.setEncoding("utf8");
  stdin.setRawMode(true);
  stdin.resume();

  return new Promise((resolve, reject) => {
    let value = "";

    const cleanup = () => {
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write("\n");
    };

    const onData = (chunk: string) => {
      for (const character of chunk) {
        if (character === "\u0003") {
          cleanup();
          reject(new Error("Provisioning cancelled."));
          return;
        }

        if (character === "\r" || character === "\n") {
          cleanup();
          resolve(value);
          return;
        }

        if (character === "\u0008" || character === "\u007f") {
          value = Array.from(value).slice(0, -1).join("");
          continue;
        }

        if (character >= " ") {
          value += character;
        }
      }
    };

    stdin.on("data", onData);
  });
}

async function main(): Promise<void> {
  if (process.env.NODE_ENV !== "development") {
    throw new Error(
      "Refusing to run: NODE_ENV must be exactly 'development'."
    );
  }

  const configuredHost = process.env.DB_HOST
    ?.toLowerCase()
    .replace(/^\[|\]$/g, "");

  if (!configuredHost) {
    throw new Error("DB_HOST is missing.");
  }

  const isLocal =
    configuredHost === "localhost" ||
    configuredHost === "::1" ||
    /^127(?:\.\d{1,3}){3}$/.test(configuredHost);

  const isAzureDev = configuredHost === AZURE_DEV_HOST;

  if (!isLocal && !isAzureDev) {
    throw new Error("Refusing to run against an unapproved database host.");
  }

  if (
    isAzureDev &&
    process.env.ALLOW_AZURE_DEV_PROVISIONING !== "true"
  ) {
    throw new Error(
      "Azure provisioning requires ALLOW_AZURE_DEV_PROVISIONING=true."
    );
  }

  const server = await pool.query<{
    server_address: string | null;
    database_name: string;
    ssl_enabled: boolean;
  }>(`
    SELECT
      inet_server_addr()::text AS server_address,
      current_database() AS database_name,
      (
        SELECT ssl
        FROM pg_stat_ssl
        WHERE pid = pg_backend_pid()
      ) AS ssl_enabled
  `);

  const db = server.rows[0];

  if (!db) {
    throw new Error("Could not verify the connected database.");
  }

  if (isLocal && !isLoopback(db.server_address)) {
    throw new Error(
      "Connected PostgreSQL server is not on loopback."
    );
  }

  if (isAzureDev) {
    if (db.database_name !== AZURE_DEV_DATABASE) {
      throw new Error(
        "Connected database is not the approved SehatLink development database."
      );
    }

    if (!db.server_address || isLoopback(db.server_address)) {
      throw new Error("Unexpected Azure database server address.");
    }

    if (db.ssl_enabled !== true) {
      throw new Error(
        "Refusing Azure provisioning without an SSL connection."
      );
    }

    stdout.write(
      "Verified approved Azure development host, database and SSL connection.\n\n"
    );
  } else {
    stdout.write("Local development database confirmed.\n\n");
  }

  const full_name = await ask("Full name: ");
  const email = (await ask("Email: ")).toLowerCase();
  const phone = await ask("Phone: ");
  const facility_id = await ask("Existing hospital facility ID: ");

  const password = await askHidden(
    "Password (hidden, minimum 12 characters): "
  );

  const passwordAgain = await askHidden("Confirm password: ");

  if (password !== passwordAgain) {
    throw new Error("Passwords did not match.");
  }

  const parsed = inputSchema.safeParse({
    full_name,
    email,
    phone,
    facility_id,
    password,
  });

  if (!parsed.success) {
    const messages = parsed.error.issues
      .map(issue => issue.message)
      .join("; ");

    throw new Error(`Input validation failed: ${messages}`);
  }

  const values = parsed.data;

  const facility = await pool.query<{
    facility_id: string;
    facility_name: string;
  }>(
    `SELECT facility_id, facility_name
     FROM sehatlink.healthcare_facility
     WHERE facility_id = $1`,
    [values.facility_id]
  );

  if (facility.rows.length !== 1) {
    throw new Error(
      "The specified facility ID does not exist in this database."
    );
  }

  stdout.write(
    `\nAccount: ${values.full_name} <${values.email}>\n` +
      `Hospital: ${facility.rows[0].facility_name} (${facility.rows[0].facility_id})\n`
  );

  const requiredConfirmation = isAzureDev
    ? CONFIRMATION_AZURE
    : CONFIRMATION_LOCAL;

  const confirmation = await ask(
    `\nTo continue, type exactly:\n${requiredConfirmation}\nConfirmation: `
  );

  if (confirmation !== requiredConfirmation) {
    throw new Error(
      "Confirmation did not match. No account was created."
    );
  }

  const passwordHash = await bcrypt.hash(values.password, 12);

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext($1))",
      [values.email]
    );

    const duplicate = await client.query(
      `SELECT 1 FROM sehatlink.app_user
       WHERE LOWER(email) = $1`,
      [values.email]
    );

    if (duplicate.rowCount) {
      throw new Error(
        "An account with this email already exists. No changes were made."
      );
    }

    const verifiedFacility = await client.query(
      `SELECT facility_id
       FROM sehatlink.healthcare_facility
       WHERE facility_id = $1
       FOR SHARE`,
      [values.facility_id]
    );

    if (verifiedFacility.rowCount !== 1) {
      throw new Error(
        "The facility no longer exists. No changes were made."
      );
    }

    const role = await client.query(
      `SELECT role_id
       FROM sehatlink.role
       WHERE UPPER(role_name) = 'HOSPITAL_ADMIN'`
    );

    if (role.rows.length !== 1) {
      throw new Error(
        "HOSPITAL_ADMIN role configuration is missing or ambiguous."
      );
    }

    const user = await client.query(
      `INSERT INTO sehatlink.app_user
        (role_id, full_name, email, phone, password_hash, is_active, is_mock)
       VALUES ($1, $2, $3, $4, $5, true, true)
       RETURNING user_id`,
      [
        role.rows[0].role_id,
        values.full_name,
        values.email,
        values.phone,
        passwordHash,
      ]
    );

    const staff = await client.query(
      `INSERT INTO sehatlink.hospital_staff
        (user_id, facility_id, designation, employee_code, is_authorized)
       VALUES ($1, $2, 'Hospital Administrator', NULL, true)
       RETURNING staff_id`,
      [user.rows[0].user_id, values.facility_id]
    );

    await client.query(
      `INSERT INTO sehatlink.audit_log
        (actor_user_id, action, entity_type, entity_id, outcome, description, is_mock)
       VALUES (NULL, 'PROVISION_HOSPITAL_ADMIN', 'HOSPITAL_STAFF', $1,
               'Success', 'Development test administrator provisioned', true)`,
      [String(staff.rows[0].staff_id)]
    );

    await client.query("COMMIT");

    stdout.write(
      `\nSuccessfully provisioned ${values.email} as HOSPITAL_ADMIN.\n`
    );
    stdout.write(
      `Hospital: ${facility.rows[0].facility_name}\n`
    );
    stdout.write("Password was not displayed or logged.\n");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

main()
  .catch(error => {
    const message =
      error instanceof Error ? error.message : "Provisioning failed.";

    console.error(`Provisioning stopped: ${message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
