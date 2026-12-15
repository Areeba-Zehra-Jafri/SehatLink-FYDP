import type { PoolClient } from "pg";
import { pool } from "../config/db";
import { isMockMode } from "../middleware/auth.middleware";

type Queryable = Pick<PoolClient, "query">;

/** Columns visible to the applicant and (as a base) to reviewers. Dates are returned as ISO strings. */
export const APPLICATION_FIELDS_SQL = `
  a.reference_no, a.status, a.facility_name, a.facility_type, a.address, a.city, a.district, a.province,
  a.phone, a.email, a.website, a.latitude, a.longitude,
  a.shcc_number, a.shcc_license_category, a.shcc_license_status,
  to_char(a.shcc_issue_date,'YYYY-MM-DD') AS shcc_issue_date,
  to_char(a.shcc_expiry_date,'YYYY-MM-DD') AS shcc_expiry_date,
  a.cmo_name, a.cmo_designation, a.pmdc_number, a.cmo_phone, a.cmo_email,
  a.rep_name, a.rep_designation, a.rep_email, a.rep_phone,
  (a.rep_email_verified_at IS NOT NULL) AS rep_email_verified,
  a.submitted_at, a.created_at, a.updated_at`;

export type EventInput = {
  type: string;
  from?: string | null;
  to?: string | null;
  actorUserId?: number | null;
  kind?: "APPLICANT" | "REVIEWER" | "SYSTEM";
  message?: string | null;
  details?: Record<string, unknown>;
};

export async function recordEvent(db: Queryable, applicationId: number | string, event: EventInput) {
  await db.query(
    `INSERT INTO sehatlink.hospital_application_event(application_id,event_type,from_status,to_status,actor_user_id,actor_kind,message,details)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb)`,
    [applicationId, event.type, event.from ?? null, event.to ?? null, event.actorUserId ?? null, event.kind ?? "SYSTEM", event.message ?? null, JSON.stringify(event.details ?? {})],
  );
}

export async function writeAudit(db: Queryable, actorUserId: number | null, action: string, referenceNo: string, outcome: "Success" | "Denied" | "Failed" = "Success", description?: string) {
  await db.query(
    `INSERT INTO sehatlink.audit_log(actor_user_id,action,entity_type,entity_id,outcome,description,is_mock)
     VALUES($1,$2,'HOSPITAL_APPLICATION',$3,$4,$5,$6)`,
    [actorUserId, action, referenceNo, outcome, description ?? null, isMockMode()],
  );
}

/** Audit entry that must not depend on a business transaction (e.g. denied access). */
export const auditDirect = (actorUserId: number | null, action: string, referenceNo: string, outcome: "Success" | "Denied" | "Failed", description?: string) =>
  writeAudit(pool, actorUserId, action, referenceNo, outcome, description).catch(() => undefined);

export async function currentDocuments(db: Queryable, applicationId: number | string) {
  const result = await db.query(
    `SELECT public_id, document_type, original_name, content_type, size_bytes, uploaded_at
     FROM sehatlink.hospital_application_document
     WHERE application_id=$1 AND superseded_at IS NULL ORDER BY uploaded_at`,
    [applicationId],
  );
  return result.rows as Array<{ public_id: string; document_type: string; original_name: string; content_type: string; size_bytes: number; uploaded_at: string }>;
}
