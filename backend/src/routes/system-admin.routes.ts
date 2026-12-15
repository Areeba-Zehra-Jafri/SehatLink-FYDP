import { Router, type Response } from "express";
import { z } from "zod";
import { pool } from "../config/db";
import { authenticate, csrfForCookieSessions, isMockMode, requireSystemAdmin, type AuthRequest } from "../middleware/auth.middleware";
import { rateLimit } from "../middleware/rate-limit";
import { emailOtpDeliveryMode } from "../services/email-delivery";
import {
  APPLICATION_STATUSES, REFERENCE_PATTERN, VERIFICATION_RESULTS, canTransition, hashToken, invitationTtlHours, newOpaqueToken,
  type ApplicationStatus,
} from "../services/hospital-application";
import { APPLICATION_FIELDS_SQL, recordEvent, writeAudit, auditDirect } from "../services/hospital-application-db";
import {
  notifyApplicantApproved, notifyApplicantInfoRequested, notifyApplicantInvitation, notifyApplicantRejected, portalBaseUrl,
} from "../services/hospital-application-notifications";
import { readHospitalApplicationDocument, safeBlobErrorCode } from "../services/blob-storage";

// All routes below are SYSTEM_ADMIN only and are never mounted for hospital roles.
const router = Router();
router.use((_req, res, next) => { res.setHeader("Cache-Control", "no-store, private"); next(); });
router.use(authenticate);
router.use(async (req: AuthRequest, res, next) => {
  if (req.user?.role_name.toUpperCase() !== "SYSTEM_ADMIN") {
    await auditDirect(req.user?.user_id ?? null, "SYSTEM_ADMIN_ACCESS_DENIED", `${req.method} ${req.baseUrl}`, "Denied", `role ${req.user?.role_name}`);
  }
  next();
});
router.use(requireSystemAdmin);
router.use(csrfForCookieSessions);
router.use(rateLimit(600, 60 * 60 * 1000, "admin-applications"));

// Admin-only recovery: issue a new referral identifier without changing referral ownership/history.
router.post("/patient-referral-id", async (req: AuthRequest, res) => {
  const parsed = z.object({ user_id: z.number().int().positive() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({success:false,message:"Valid patient user_id is required"});
  try {
    const updated = await pool.query(`UPDATE sehatlink.patient_referral_id i SET referral_id='SLP-'||upper(encode(gen_random_bytes(8),'hex')),updated_at=NOW() FROM sehatlink.patient p WHERE p.patient_id=i.patient_id AND p.user_id=$1 AND i.is_mock=$2 RETURNING i.referral_id`, [parsed.data.user_id, isMockMode()]);
    if (!updated.rowCount) return res.status(404).json({success:false,message:"Patient referral ID not found"});
    await pool.query(`INSERT INTO sehatlink.audit_log(actor_user_id,action,entity_type,entity_id,outcome,is_mock) VALUES($1,'ROTATE_PATIENT_REFERRAL_ID','PATIENT',$2,'Success',$3)`, [actor(req), String(parsed.data.user_id), isMockMode()]);
    return res.json({success:true,data:{referral_id:updated.rows[0].referral_id}});
  } catch { return res.status(503).json({success:false,message:"Unable to change ID. Confirm migration 006_patient_referral_id.sql is applied."}); }
});

const actor = (req: AuthRequest) => req.user!.user_id;
const refParam = (value: unknown) => (typeof value === "string" && REFERENCE_PATTERN.test(value) ? value : null);
const bad = (res: Response, message: string, errors?: unknown) => res.status(400).json({ success: false, message, ...(errors ? { errors } : {}) });
const conflict = (res: Response, message: string) => res.status(409).json({ success: false, message });

const dateField = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v => !Number.isNaN(Date.parse(v)) && v <= new Date().toISOString().slice(0, 10), "Verification date cannot be in the future");

/* ---------- Queue ---------- */

const listQuery = z.object({
  status: z.enum(APPLICATION_STATUSES.filter(s => s !== "Draft") as [ApplicationStatus, ...ApplicationStatus[]]).optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  sort: z.enum(["submitted_desc", "submitted_asc", "name"]).default("submitted_desc"),
}).strict();

router.get("/", async (req, res) => {
  const parsed = listQuery.safeParse(req.query);
  if (!parsed.success) return bad(res, "Invalid query", parsed.error.issues);
  const { status, q, page, limit, sort } = parsed.data;
  const params: unknown[] = [isMockMode()];
  const where = ["a.is_mock=$1", "a.status<>'Draft'"];
  if (status) { params.push(status); where.push(`a.status=$${params.length}`); }
  if (q) { params.push(`%${q.replace(/[%_\\]/g, m => `\\${m}`)}%`); where.push(`(a.reference_no ILIKE $${params.length} OR a.facility_name ILIKE $${params.length} OR a.shcc_number ILIKE $${params.length} OR a.rep_name ILIKE $${params.length} OR a.rep_email ILIKE $${params.length})`); }
  const order = sort === "name" ? "a.facility_name ASC" : sort === "submitted_asc" ? "a.submitted_at ASC NULLS LAST" : "a.submitted_at DESC NULLS LAST";
  try {
    const [rows, total, counts] = await Promise.all([
      pool.query(
        `SELECT a.reference_no,a.facility_name,a.facility_type,a.city,a.status,a.submitted_at,a.shcc_license_status,
                a.shcc_verification_status,a.pmdc_verification_status,r.full_name AS reviewer_name
         FROM sehatlink.hospital_application a LEFT JOIN sehatlink.app_user r ON r.user_id=a.reviewer_user_id
         WHERE ${where.join(" AND ")} ORDER BY ${order} LIMIT ${limit} OFFSET ${(page - 1) * limit}`, params),
      pool.query(`SELECT count(*)::int AS n FROM sehatlink.hospital_application a WHERE ${where.join(" AND ")}`, params),
      pool.query(`SELECT status,count(*)::int AS n FROM sehatlink.hospital_application WHERE is_mock=$1 AND status<>'Draft' GROUP BY status`, [isMockMode()]),
    ]);
    res.json({ success: true, total: total.rows[0].n, page, limit, counts: Object.fromEntries(counts.rows.map(r => [r.status, r.n])), data: rows.rows });
  } catch (error: any) {
    if (error?.code === "42P01") return res.status(503).json({ success: false, message: "Migration 002_hospital_registration.sql has not been applied." });
    res.status(500).json({ success: false, message: "Unable to load applications." });
  }
});

/* ---------- Existing-facility matching ---------- */

async function facilityCandidates(application: { facility_name: string; city: string; phone: string }, query?: string) {
  const result = await pool.query(
    `SELECT f.facility_id,f.facility_name,f.facility_type,f.city,f.area,f.address,f.phone,f.is_mock,
       EXISTS(SELECT 1 FROM sehatlink.hospital_staff hs JOIN sehatlink.app_user u USING(user_id) JOIN sehatlink.role r USING(role_id)
              WHERE hs.facility_id=f.facility_id AND hs.is_authorized AND u.is_active AND upper(r.role_name)='HOSPITAL_ADMIN') AS has_admin
     FROM sehatlink.healthcare_facility f
     WHERE ($2::text IS NULL AND (
              lower(regexp_replace(f.facility_name,'[^A-Za-z0-9]','','g'))=lower(regexp_replace($1,'[^A-Za-z0-9]','','g'))
           OR (length(regexp_replace(f.facility_name,'[^A-Za-z0-9]','','g'))>=6 AND (
                lower(regexp_replace(f.facility_name,'[^A-Za-z0-9]','','g')) LIKE '%'||lower(regexp_replace($1,'[^A-Za-z0-9]','','g'))||'%'
             OR lower(regexp_replace($1,'[^A-Za-z0-9]','','g')) LIKE '%'||lower(regexp_replace(f.facility_name,'[^A-Za-z0-9]','','g'))||'%'))
           OR (regexp_replace(coalesce(f.phone,''),'[^0-9]','','g')<>'' AND regexp_replace(coalesce(f.phone,''),'[^0-9]','','g')=regexp_replace($3,'[^0-9]','','g'))))
        OR ($2::text IS NOT NULL AND f.facility_name ILIKE '%'||$2||'%')
     ORDER BY (lower(regexp_replace(f.facility_name,'[^A-Za-z0-9]','','g'))=lower(regexp_replace($1,'[^A-Za-z0-9]','','g'))) DESC, f.facility_name LIMIT 15`,
    [application.facility_name, query ? query.replace(/[%_\\]/g, m => `\\${m}`) : null, application.phone],
  );
  return result.rows;
}

/* ---------- Detail ---------- */

async function buildDetail(ref: string) {
  const app = await pool.query(
    `SELECT ${APPLICATION_FIELDS_SQL},
        a.cmo_designation,a.rep_email_verified_at,a.decision_reason,a.approval_override_reason,a.approved_at,a.rejected_at,a.review_started_at,
        a.facility_resolution,a.matched_facility_id,a.activated_facility_id,a.activated_at,
        a.shcc_verification_status,a.shcc_verification_source,to_char(a.shcc_verified_on,'YYYY-MM-DD') AS shcc_verified_on,a.shcc_verification_notes,a.shcc_verification_updated_at,sv.full_name AS shcc_verified_by,
        a.pmdc_verification_status,a.pmdc_verification_source,to_char(a.pmdc_verified_on,'YYYY-MM-DD') AS pmdc_verified_on,a.pmdc_verification_notes,a.pmdc_verification_updated_at,pv.full_name AS pmdc_verified_by,
        rv.full_name AS reviewer_name,ap.full_name AS approved_by_name,a.application_id,
        EXISTS(SELECT 1 FROM sehatlink.app_user u WHERE lower(u.email)=lower(a.rep_email)) AS rep_email_has_account
     FROM sehatlink.hospital_application a
     LEFT JOIN sehatlink.app_user sv ON sv.user_id=a.shcc_verified_by LEFT JOIN sehatlink.app_user pv ON pv.user_id=a.pmdc_verified_by
     LEFT JOIN sehatlink.app_user rv ON rv.user_id=a.reviewer_user_id LEFT JOIN sehatlink.app_user ap ON ap.user_id=a.approved_by
     WHERE a.reference_no=$1 AND a.is_mock=$2 AND a.status<>'Draft'`, [ref, isMockMode()]);
  const row = app.rows[0];
  if (!row) return null;
  const { application_id: id, ...application } = row;
  const [documents, events, invitation, candidates] = await Promise.all([
    pool.query(`SELECT public_id AS id,document_type AS type,original_name AS name,content_type,size_bytes,sha256_hex,uploaded_at,superseded_at
                FROM sehatlink.hospital_application_document WHERE application_id=$1 ORDER BY uploaded_at`, [id]),
    pool.query(`SELECT e.event_type,e.from_status,e.to_status,e.actor_kind,u.full_name AS actor_name,e.message,e.details,e.created_at
                FROM sehatlink.hospital_application_event e LEFT JOIN sehatlink.app_user u ON u.user_id=e.actor_user_id
                WHERE e.application_id=$1 ORDER BY e.created_at DESC,e.event_id DESC`, [id]),
    pool.query(`SELECT i.created_at,i.expires_at,i.consumed_at,i.revoked_at,u.full_name AS issued_by FROM sehatlink.hospital_admin_invitation i
                JOIN sehatlink.app_user u ON u.user_id=i.issued_by WHERE i.application_id=$1 ORDER BY i.created_at DESC LIMIT 5`, [id]),
    ["Pending Review", "Under Verification", "Additional Information Required"].includes(row.status) ? facilityCandidates(row) : Promise.resolve([]),
  ]);
  return { application, documents: documents.rows, events: events.rows, invitations: invitation.rows, facility_candidates: candidates, allowed_transitions: APPLICATION_STATUSES.filter(s => canTransition(row.status, s)) };
}

router.get("/facility-search", async (req, res) => {
  const q = z.string().trim().min(2).max(80).safeParse(req.query.q);
  if (!q.success) return bad(res, "Enter at least two characters.");
  try { res.json({ success: true, data: await facilityCandidates({ facility_name: "", city: "", phone: "" }, q.data) }); }
  catch { res.status(500).json({ success: false, message: "Unable to search facilities." }); }
});

router.get("/:ref", async (req, res) => {
  const ref = refParam(req.params.ref);
  if (!ref) return res.status(404).json({ success: false, message: "Application not found." });
  try {
    const detail = await buildDetail(ref);
    if (!detail) return res.status(404).json({ success: false, message: "Application not found." });
    await auditDirect(actor(req), "HOSPITAL_APPLICATION_VIEWED", ref, "Success");
    res.json({ success: true, data: detail });
  } catch { res.status(500).json({ success: false, message: "Unable to load the application." }); }
});

/* ---------- Reviewer actions ---------- */

type Row = Record<string, any>;
/** Runs one action in a transaction on the locked application row and returns the refreshed detail. */
async function act(req: AuthRequest, res: Response, handler: (client: import("pg").PoolClient, row: Row) => Promise<{ error?: [number, string] } | void>): Promise<{ ref: string } | null> {
  const ref = refParam(req.params.ref);
  if (!ref) { res.status(404).json({ success: false, message: "Application not found." }); return null; }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const found = await client.query(`SELECT * FROM sehatlink.hospital_application WHERE reference_no=$1 AND is_mock=$2 AND status<>'Draft' FOR UPDATE`, [ref, isMockMode()]);
    const row = found.rows[0];
    if (!row) { await client.query("ROLLBACK"); res.status(404).json({ success: false, message: "Application not found." }); return null; }
    const outcome = await handler(client, row);
    if (outcome?.error) { await client.query("ROLLBACK"); res.status(outcome.error[0]).json({ success: false, message: outcome.error[1] }); return null; }
    await client.query("COMMIT");
    return { ref };
  } catch (error: any) {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("Reviewer action failed", error?.code || "unknown");
    res.status(500).json({ success: false, message: "The action could not be completed." });
    return null;
  } finally { client.release(); }
}
const finish = async (res: Response, ref: string, extra: Record<string, unknown> = {}) => res.json({ success: true, ...extra, data: await buildDetail(ref) });

router.post("/:ref/start-verification", async (req: AuthRequest, res) => {
  const result = await act(req, res, async (client, row) => {
    if (!canTransition(row.status, "Under Verification")) return { error: [409, `An application in status "${row.status}" cannot be moved to Under Verification.`] };
    await client.query(`UPDATE sehatlink.hospital_application SET status='Under Verification',reviewer_user_id=$2,review_started_at=NOW(),updated_at=NOW() WHERE application_id=$1`, [row.application_id, actor(req)]);
    await recordEvent(client, row.application_id, { type: "VERIFICATION_STARTED", from: row.status, to: "Under Verification", actorUserId: actor(req), kind: "REVIEWER" });
    await writeAudit(client, actor(req), "HOSPITAL_APPLICATION_VERIFICATION_STARTED", row.reference_no);
  });
  if (result) await finish(res, result.ref);
});

const verificationSchema = z.object({
  result: z.enum(VERIFICATION_RESULTS),
  source: z.string().trim().max(500).optional(),
  verified_on: dateField.optional(),
  notes: z.string().trim().max(2000).optional(),
}).strict().superRefine((value, ctx) => {
  if (value.result !== "Pending") {
    if (!value.source || value.source.length < 3) ctx.addIssue({ code: "custom", path: ["source"], message: "Record the source used (for example the SHCC/PMDC register or letter reference)" });
    if (!value.verified_on) ctx.addIssue({ code: "custom", path: ["verified_on"], message: "Record the date the check was performed" });
  }
  if (["Not Verified", "Discrepancy"].includes(value.result) && !value.notes) ctx.addIssue({ code: "custom", path: ["notes"], message: "Describe the finding" });
});

router.put("/:ref/verification/:kind", async (req: AuthRequest, res) => {
  const kind = req.params.kind === "shcc" || req.params.kind === "pmdc" ? req.params.kind : null;
  if (!kind) return res.status(404).json({ success: false, message: "Unknown verification type." });
  const parsed = verificationSchema.safeParse(req.body);
  if (!parsed.success) return bad(res, "Invalid verification record", parsed.error.issues.map(i => ({ field: i.path.join("."), message: i.message })));
  const v = parsed.data;
  const result = await act(req, res, async (client, row) => {
    if (row.status !== "Under Verification") return { error: [409, "Findings can only be recorded while the application is Under Verification."] };
    const pending = v.result === "Pending";
    await client.query(
      `UPDATE sehatlink.hospital_application SET ${kind}_verification_status=$2,${kind}_verification_source=$3,${kind}_verified_on=$4,${kind}_verification_notes=$5,
         ${kind}_verified_by=$6,${kind}_verification_updated_at=NOW(),updated_at=NOW() WHERE application_id=$1`,
      [row.application_id, v.result, pending ? null : v.source, pending ? null : v.verified_on, v.notes || null, actor(req)],
    );
    await recordEvent(client, row.application_id, { type: `${kind.toUpperCase()}_VERIFICATION_RECORDED`, actorUserId: actor(req), kind: "REVIEWER", message: v.notes || null, details: { result: v.result, source: pending ? null : v.source, verified_on: pending ? null : v.verified_on } });
    await writeAudit(client, actor(req), `HOSPITAL_APPLICATION_${kind.toUpperCase()}_VERIFICATION`, row.reference_no, "Success", v.result);
  });
  if (result) await finish(res, result.ref);
});

router.post("/:ref/notes", async (req: AuthRequest, res) => {
  const parsed = z.object({ note: z.string().trim().min(2).max(4000) }).strict().safeParse(req.body);
  if (!parsed.success) return bad(res, "Enter a note.");
  const result = await act(req, res, async (client, row) => {
    await recordEvent(client, row.application_id, { type: "INTERNAL_NOTE", actorUserId: actor(req), kind: "REVIEWER", message: parsed.data.note });
    await writeAudit(client, actor(req), "HOSPITAL_APPLICATION_NOTE_ADDED", row.reference_no);
  });
  if (result) await finish(res, result.ref);
});

// The notification token rotation below lets the latest emailed link carry a working applicant secret.
async function rotateApplicantToken(client: import("pg").PoolClient, applicationId: number) {
  const token = newOpaqueToken();
  await client.query(`UPDATE sehatlink.hospital_application SET access_token_hash=$2 WHERE application_id=$1`, [applicationId, hashToken(token)]);
  return token;
}
const mail = (row: Row) => ({ reference_no: row.reference_no, facility_name: row.facility_name, rep_name: row.rep_name, rep_email: row.rep_email });

router.post("/:ref/request-info", async (req: AuthRequest, res) => {
  const parsed = z.object({ message: z.string().trim().min(10).max(3000) }).strict().safeParse(req.body);
  if (!parsed.success) return bad(res, "Describe the information needed (at least 10 characters).");
  let token = "", row0: Row = {};
  const result = await act(req, res, async (client, row) => {
    if (!canTransition(row.status, "Additional Information Required")) return { error: [409, `Information cannot be requested while the application is "${row.status}".`] };
    await client.query(`UPDATE sehatlink.hospital_application SET status='Additional Information Required',decision_reason=$2,updated_at=NOW() WHERE application_id=$1`, [row.application_id, parsed.data.message]);
    token = await rotateApplicantToken(client, row.application_id);
    row0 = row;
    await recordEvent(client, row.application_id, { type: "INFORMATION_REQUESTED", from: row.status, to: "Additional Information Required", actorUserId: actor(req), kind: "REVIEWER", message: parsed.data.message });
    await writeAudit(client, actor(req), "HOSPITAL_APPLICATION_INFO_REQUESTED", row.reference_no);
  });
  if (!result) return;
  const statusUrl = `${portalBaseUrl()}/apply/status#ref=${encodeURIComponent(result.ref)}&token=${encodeURIComponent(token)}`;
  const delivery = await notifyApplicantInfoRequested(mail(row0), parsed.data.message, statusUrl);
  await finish(res, result.ref, {
    applicant_email_sent: delivery.sent,
    ...(emailOtpDeliveryMode() === "development" ? { development_applicant_status_url: statusUrl } : {}),
  });
});

const approveSchema = z.object({
  facility_resolution: z.discriminatedUnion("mode", [
    z.object({ mode: z.literal("link"), facility_id: z.string().trim().min(1).max(30) }).strict(),
    z.object({ mode: z.literal("create") }).strict(),
  ]),
  override_reason: z.string().trim().min(20).max(2000).optional(),
}).strict();

router.post("/:ref/approve", async (req: AuthRequest, res) => {
  const parsed = approveSchema.safeParse(req.body);
  if (!parsed.success) return bad(res, "Choose how the facility record is resolved (link an existing facility or create a new one).", parsed.error.issues.map(i => ({ field: i.path.join("."), message: i.message })));
  const { facility_resolution: resolution, override_reason: override } = parsed.data;
  let row0: Row = {};
  const result = await act(req, res, async (client, row) => {
    if (!canTransition(row.status, "Approved")) return { error: [409, "Only an application that is Under Verification can be approved."] };
    const unresolved = [row.shcc_verification_status !== "Verified" && "SHCC", row.pmdc_verification_status !== "Verified" && "PMDC"].filter(Boolean);
    if (unresolved.length && !override) return { error: [400, `${unresolved.join(" and ")} verification is not marked Verified. Record the findings, or supply an override reason of at least 20 characters.`] };
    const account = await client.query(`SELECT 1 FROM sehatlink.app_user WHERE lower(email)=lower($1)`, [row.rep_email]);
    if (account.rowCount) return { error: [409, "An account already exists for the representative's email. Request a different official email before approving."] };
    if (resolution.mode === "link") {
      const facility = await client.query(`SELECT 1 FROM sehatlink.healthcare_facility WHERE facility_id=$1`, [resolution.facility_id]);
      if (!facility.rowCount) return { error: [400, "The selected facility does not exist."] };
      const admin = await client.query(
        `SELECT 1 FROM sehatlink.hospital_staff hs JOIN sehatlink.app_user u USING(user_id) JOIN sehatlink.role r USING(role_id)
         WHERE hs.facility_id=$1 AND hs.is_authorized AND u.is_active AND upper(r.role_name)='HOSPITAL_ADMIN'`, [resolution.facility_id]);
      if (admin.rowCount) return { error: [409, "The selected facility already has an administrator."] };
      const used = await client.query(`SELECT 1 FROM sehatlink.hospital_application WHERE matched_facility_id=$1 AND application_id<>$2 AND status IN ('Approved','Invitation Sent','Activated')`, [resolution.facility_id, row.application_id]);
      if (used.rowCount) return { error: [409, "Another approved application is already linked to this facility."] };
    } else {
      const dup = await client.query(
        `SELECT facility_id FROM sehatlink.healthcare_facility WHERE lower(regexp_replace(facility_name,'[^A-Za-z0-9]','','g'))=lower(regexp_replace($1,'[^A-Za-z0-9]','','g'))
           AND lower(regexp_replace(coalesce(city,''),'[^A-Za-z0-9]','','g'))=lower(regexp_replace($2,'[^A-Za-z0-9]','','g')) LIMIT 1`, [row.facility_name, row.city]);
      if (dup.rowCount) return { error: [409, `A facility with this name and city already exists (${dup.rows[0].facility_id}). Link it instead of creating a duplicate.`] };
    }
    await client.query(
      `UPDATE sehatlink.hospital_application SET status='Approved',approved_at=NOW(),approved_by=$2,facility_resolution=$3,matched_facility_id=$4,approval_override_reason=$5,decision_reason=NULL,updated_at=NOW() WHERE application_id=$1`,
      [row.application_id, actor(req), resolution.mode, resolution.mode === "link" ? resolution.facility_id : null, override ?? null],
    );
    row0 = row;
    await recordEvent(client, row.application_id, { type: "APPLICATION_APPROVED", from: row.status, to: "Approved", actorUserId: actor(req), kind: "REVIEWER", message: override ?? null, details: { facility_resolution: resolution, shcc: row.shcc_verification_status, pmdc: row.pmdc_verification_status, override: Boolean(override) } });
    await writeAudit(client, actor(req), "HOSPITAL_APPLICATION_APPROVED", row.reference_no, "Success", override ? "approved with override" : undefined);
  });
  if (!result) return;
  const delivery = await notifyApplicantApproved(mail(row0));
  await finish(res, result.ref, { applicant_email_sent: delivery.sent });
});

router.post("/:ref/reject", async (req: AuthRequest, res) => {
  const parsed = z.object({ reason: z.string().trim().min(10).max(3000) }).strict().safeParse(req.body);
  if (!parsed.success) return bad(res, "A rejection reason of at least 10 characters is required.");
  let row0: Row = {};
  const result = await act(req, res, async (client, row) => {
    if (!canTransition(row.status, "Rejected")) return { error: [409, `An application in status "${row.status}" cannot be rejected.`] };
    await client.query(`UPDATE sehatlink.hospital_application SET status='Rejected',rejected_at=NOW(),decision_reason=$2,reviewer_user_id=COALESCE(reviewer_user_id,$3),updated_at=NOW() WHERE application_id=$1`, [row.application_id, parsed.data.reason, actor(req)]);
    await client.query(`UPDATE sehatlink.hospital_admin_invitation SET revoked_at=NOW() WHERE application_id=$1 AND consumed_at IS NULL AND revoked_at IS NULL`, [row.application_id]);
    row0 = row;
    await recordEvent(client, row.application_id, { type: "APPLICATION_REJECTED", from: row.status, to: "Rejected", actorUserId: actor(req), kind: "REVIEWER", message: parsed.data.reason });
    await writeAudit(client, actor(req), "HOSPITAL_APPLICATION_REJECTED", row.reference_no);
  });
  if (!result) return;
  const delivery = await notifyApplicantRejected(mail(row0), parsed.data.reason);
  await finish(res, result.ref, { applicant_email_sent: delivery.sent });
});

router.post("/:ref/invitation", rateLimit(30, 60 * 60 * 1000, "admin-invitation"), async (req: AuthRequest, res) => {
  let token = "", expiresAt = new Date(), row0: Row = {};
  const result = await act(req, res, async (client, row) => {
    if (!canTransition(row.status, "Invitation Sent")) return { error: [409, "An invitation can only be issued for an Approved application."] };
    if (!row.rep_email_verified_at) return { error: [409, "The representative's email address has not been verified by the applicant."] };
    if (row.facility_resolution !== "create" && !(row.facility_resolution === "link" && row.matched_facility_id)) return { error: [409, "The facility resolution has not been recorded." ] };
    const account = await client.query(`SELECT 1 FROM sehatlink.app_user WHERE lower(email)=lower($1)`, [row.rep_email]);
    if (account.rowCount) return { error: [409, "An account already exists for the representative's email." ] };
    await client.query(`UPDATE sehatlink.hospital_admin_invitation SET revoked_at=NOW() WHERE application_id=$1 AND consumed_at IS NULL AND revoked_at IS NULL`, [row.application_id]);
    token = newOpaqueToken();
    expiresAt = new Date(Date.now() + invitationTtlHours() * 3600 * 1000);
    await client.query(
      `INSERT INTO sehatlink.hospital_admin_invitation(application_id,token_hash,invited_email,issued_by,expires_at) VALUES($1,$2,$3,$4,$5)`,
      [row.application_id, hashToken(token), row.rep_email, actor(req), expiresAt],
    );
    await client.query(`UPDATE sehatlink.hospital_application SET status='Invitation Sent',updated_at=NOW() WHERE application_id=$1`, [row.application_id]);
    row0 = row;
    await recordEvent(client, row.application_id, { type: row.status === "Invitation Sent" ? "INVITATION_REISSUED" : "INVITATION_ISSUED", from: row.status, to: "Invitation Sent", actorUserId: actor(req), kind: "REVIEWER", details: { expires_at: expiresAt.toISOString() } });
    await writeAudit(client, actor(req), "HOSPITAL_ADMIN_INVITATION_ISSUED", row.reference_no);
  });
  if (!result) return;
  const url = `${portalBaseUrl()}/activate#token=${encodeURIComponent(token)}`;
  const delivery = await notifyApplicantInvitation(mail(row0), url, expiresAt);
  await finish(res, result.ref, {
    invitation_email_sent: delivery.sent, expires_at: expiresAt.toISOString(),
    // Synthetic development only (no SMTP configured): lets a developer complete activation locally.
    ...(emailOtpDeliveryMode() === "development" ? { development_invitation_url: url } : {}),
  });
});

/* ---------- Private document access ---------- */

router.get("/:ref/documents/:documentId", async (req: AuthRequest, res) => {
  const ref = refParam(req.params.ref);
  const documentId = z.uuid().safeParse(req.params.documentId);
  if (!ref || !documentId.success) return res.status(404).json({ success: false, message: "Document not found." });
  try {
    const doc = await pool.query(
      `SELECT d.blob_reference,d.original_name,d.content_type FROM sehatlink.hospital_application_document d
       JOIN sehatlink.hospital_application a USING(application_id)
       WHERE d.public_id=$1 AND a.reference_no=$2 AND a.is_mock=$3 AND a.status<>'Draft'`, [documentId.data, ref, isMockMode()]);
    if (!doc.rowCount) return res.status(404).json({ success: false, message: "Document not found." });
    const file = await readHospitalApplicationDocument(doc.rows[0].blob_reference);
    await auditDirect(actor(req), "HOSPITAL_APPLICATION_DOCUMENT_VIEWED", ref, "Success", documentId.data);
    const name = String(doc.rows[0].original_name).replace(/[\\"\r\n]/g, "_");
    res.setHeader("Content-Type", file.contentType);
    res.setHeader("Content-Disposition", `${req.query.download === "1" ? "attachment" : "inline"}; filename="${name}"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
    res.send(file.bytes);
  } catch (error: any) {
    console.error("Application document retrieval failed", safeBlobErrorCode(error));
    res.status(/not configured/i.test(String(error?.message)) ? 503 : 502).json({ success: false, message: "Unable to retrieve the document." });
  }
});

export default router;
