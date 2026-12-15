import type { PoolClient, QueryResultRow } from "pg";

export type MedicalRecordAccessMode = "hospital_contributed" | "patient_shared";
export type MedicalRecordAccessDecision =
  | { allowed: true; mode: MedicalRecordAccessMode; consent: QueryResultRow | null }
  | { allowed: false; reason: "record_not_found" | "verified_link_required" | "active_record_consent_required" };

export function resolveHospitalRecordAccess(input: {
  recordExists: boolean;
  verifiedLink: boolean;
  sourceType: string;
  sourceFacilityId: string | null;
  facilityId: string;
  activeConsent: QueryResultRow | null;
}): MedicalRecordAccessDecision {
  if (!input.recordExists) return { allowed: false, reason: "record_not_found" };
  if (!input.verifiedLink) return { allowed: false, reason: "verified_link_required" };
  if (input.sourceType === "Hospital" && input.sourceFacilityId === input.facilityId) {
    return { allowed: true, mode: "hospital_contributed", consent: null };
  }
  if (input.activeConsent) return { allowed: true, mode: "patient_shared", consent: input.activeConsent };
  return { allowed: false, reason: "active_record_consent_required" };
}

/** Loads a record and resolves the current hospital's access from live link and consent rows. */
export async function authorizeHospitalRecord(
  client: Pick<PoolClient, "query">,
  recordId: number,
  facilityId: string,
  isMock: boolean,
): Promise<{ record: QueryResultRow | null; decision: MedicalRecordAccessDecision }> {
  const found = await client.query(
    `SELECT m.record_id, m.patient_id, m.uploaded_by, m.source_facility_id,
            m.record_title, m.record_category, m.record_date, m.description,
            m.file_name, m.file_type, m.file_size_bytes, m.blob_reference,
            m.storage_status, m.source_type, m.created_at, m.updated_at,
            p.user_id AS patient_user_id, pu.full_name AS patient_name,
            pu.is_active AS patient_active,
            uploader.full_name AS uploaded_by_name,
            source.facility_name AS source_facility_name
     FROM sehatlink.medical_record m
     JOIN sehatlink.patient p ON p.patient_id = m.patient_id
     JOIN sehatlink.app_user pu ON pu.user_id = p.user_id
     LEFT JOIN sehatlink.app_user uploader ON uploader.user_id = m.uploaded_by
     LEFT JOIN sehatlink.healthcare_facility source ON source.facility_id = m.source_facility_id
     WHERE m.record_id = $1 AND m.is_mock = $2 AND pu.is_mock = $2
     FOR SHARE OF m, p, pu`,
    [recordId, isMock],
  );
  if (found.rowCount !== 1 || found.rows[0].patient_active !== true) {
    return { record: null, decision: { allowed: false, reason: "record_not_found" } };
  }

  const record = found.rows[0];
  const link = await client.query(
    `SELECT link_id
     FROM sehatlink.hospital_patient_link
     WHERE patient_id = $1 AND facility_id = $2
       AND verification_status = 'Verified' AND is_mock = $3
     ORDER BY link_id
     LIMIT 1
     FOR SHARE`,
    [record.patient_id, facilityId, isMock],
  );

  let activeConsent: QueryResultRow | null = null;
  if (link.rowCount === 1 && !(record.source_type === "Hospital" && record.source_facility_id === facilityId)) {
    const consent = await client.query(
      `SELECT c.consent_id, c.purpose, c.granted_at, c.expires_at
       FROM sehatlink.consent c
       JOIN sehatlink.consent_record cr
         ON cr.consent_id = c.consent_id AND cr.patient_id = c.patient_id
       WHERE cr.record_id = $1 AND cr.patient_id = $2
         AND c.recipient_facility_id = $3 AND c.status = 'Active'
         AND c.granted_at <= NOW() AND c.revoked_at IS NULL
         AND c.expires_at IS NOT NULL AND c.expires_at > NOW()
         AND c.is_mock = $4
       ORDER BY c.granted_at DESC, c.consent_id DESC
       LIMIT 1
       FOR SHARE OF c`,
      [recordId, record.patient_id, facilityId, isMock],
    );
    activeConsent = consent.rows[0] ?? null;
  }

  return {
    record,
    decision: resolveHospitalRecordAccess({
      recordExists: true,
      verifiedLink: link.rowCount === 1,
      sourceType: record.source_type,
      sourceFacilityId: record.source_facility_id,
      facilityId,
      activeConsent,
    }),
  };
}

export async function writeMedicalRecordAudit(
  client: Pick<PoolClient, "query">,
  actorUserId: number,
  recordId: number,
  facilityId: string,
  action: string,
  outcome: "Success" | "Denied" | "Failed",
  isMock: boolean,
  reason?: string,
) {
  await client.query(
    `INSERT INTO sehatlink.audit_log
       (actor_user_id, action, entity_type, entity_id, outcome, description, is_mock)
     VALUES ($1, $2, 'MEDICAL_RECORD', $3, $4, $5, $6)`,
    [actorUserId, action, String(recordId), outcome, `facility_id=${facilityId}${reason ? `; reason=${reason}` : ""}`, isMock],
  );
}

export function consentDisplayStatus(consent: {
  status: string | null;
  revoked_at: Date | string | null;
  expires_at: Date | string | null;
}, now = Date.now()): "Active" | "Revoked" | "Expired" | "Unavailable" {
  if (consent.revoked_at || consent.status === "Revoked") return "Revoked";
  if (consent.status === "Expired") return "Expired";
  if (consent.status !== "Active") return "Unavailable";
  if (!consent.expires_at || new Date(consent.expires_at).getTime() <= now) return "Expired";
  return "Active";
}
