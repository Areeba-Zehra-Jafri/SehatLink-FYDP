import { Router, raw, type NextFunction, type Request, type Response } from "express";
import bcrypt from "bcryptjs";
import { timingSafeEqual } from "node:crypto";
import { pool } from "../config/db";
import { isMockMode } from "../middleware/auth.middleware";
import { rateLimit } from "../middleware/rate-limit";
import { createOtp, hashOtp } from "../services/otp";
import { emailOtpDeliveryMode } from "../services/email-delivery";
import {
  APPLICANT_EDITABLE, DOCUMENT_RULES, MAX_SUPPORTING_DOCUMENTS, REFERENCE_PATTERN, applicationCreateSchema, applicationUpdateSchema,
  canTransition, hashToken, invitationTtlHours, isDocumentType, newOpaqueToken, newReferenceNumber, passwordSchema, sha256Hex, tokenMatches,
  validateApplicationDocument, type ApplicationStatus, type DocumentType,
} from "../services/hospital-application";
import {
  APPLICATION_FIELDS_SQL, auditDirect, currentDocuments, recordEvent, writeAudit,
} from "../services/hospital-application-db";
import {
  notifyApplicantReceived, notifyVerificationTeam, portalBaseUrl, sendApplicantVerificationCode,
} from "../services/hospital-application-notifications";
import { deleteHospitalApplicationDocument, safeBlobErrorCode, uploadHospitalApplicationDocument } from "../services/blob-storage";
import { z } from "zod";

const router = Router();
router.use((_req, res, next) => { res.setHeader("Cache-Control", "no-store, private"); next(); });

const HOUR = 60 * 60 * 1000;
const NOT_FOUND = { success: false, message: "Application not found, or the access token is not valid." };
const notFound = (res: Response) => res.status(404).json(NOT_FOUND);
const tokenFrom = (req: Request) => req.header("x-application-token");

type AppRow = Record<string, any>;

/** Loads an application only when both the reference and the applicant secret match. */
async function findApplication(db: Pick<typeof pool, "query">, ref: string, token: unknown, forUpdate = false): Promise<AppRow | null> {
  if (!REFERENCE_PATTERN.test(ref)) return null;
  const result = await db.query(`SELECT * FROM sehatlink.hospital_application WHERE reference_no=$1 AND is_mock=$2 ${forUpdate ? "FOR UPDATE" : ""}`, [ref, isMockMode()]);
  const row = result.rows[0];
  return row && tokenMatches(token, row.access_token_hash) ? row : null;
}

const mailContext = (row: AppRow) => ({ reference_no: row.reference_no, facility_name: row.facility_name, rep_name: row.rep_name, rep_email: row.rep_email, shcc_license_status: row.shcc_license_status });

async function applicantView(row: AppRow) {
  const documents = await currentDocuments(pool, row.application_id);
  const present = new Set(documents.map(d => d.document_type));
  const fields = await pool.query(`SELECT ${APPLICATION_FIELDS_SQL} FROM sehatlink.hospital_application a WHERE a.application_id=$1`, [row.application_id]);
  return {
    application: fields.rows[0],
    status: row.status as ApplicationStatus,
    editable: APPLICANT_EDITABLE.includes(row.status),
    // Applicant-visible reviewer message only; internal notes and findings are never returned here.
    reviewer_message: ["Additional Information Required", "Rejected"].includes(row.status) ? row.decision_reason : null,
    documents: documents.map(d => ({ id: d.public_id, type: d.document_type, name: d.original_name, content_type: d.content_type, size_bytes: d.size_bytes, uploaded_at: d.uploaded_at })),
    missing_documents: (Object.keys(DOCUMENT_RULES) as DocumentType[]).filter(type => DOCUMENT_RULES[type].required && !present.has(type)),
  };
}

function validationError(res: Response, issues: z.core.$ZodIssue[]) {
  return res.status(400).json({
    success: false, message: "Please correct the highlighted fields.",
    errors: issues.map(issue => ({ field: issue.path.join("."), message: issue.message })),
  });
}

const ACTIVE_STATUSES = ["Pending Review", "Under Verification", "Additional Information Required", "Approved", "Invitation Sent", "Activated"];
const DUPLICATE_MESSAGE = "An application or registered facility already exists for this SHCC number or facility name and city. Contact the SehatLink verification team if you believe this is a mistake.";

async function findDuplicate(db: Pick<typeof pool, "query">, data: { shcc_number: string; facility_name: string; city: string }, excludeId?: number | string) {
  const result = await db.query(
    `SELECT 1 FROM sehatlink.hospital_application
     WHERE is_mock=$1 AND status = ANY($2::text[]) AND ($6::bigint IS NULL OR application_id<>$6)
       AND (shcc_number_norm=upper(regexp_replace($3,'[^A-Za-z0-9]','','g'))
        OR (facility_name_norm=lower(regexp_replace($4,'[^A-Za-z0-9]','','g')) AND city_norm=lower(regexp_replace($5,'[^A-Za-z0-9]','','g'))))
     LIMIT 1`,
    [isMockMode(), ACTIVE_STATUSES, data.shcc_number, data.facility_name, data.city, excludeId ?? null],
  );
  return (result.rowCount ?? 0) > 0;
}

/* ---------- Draft creation and editing ---------- */

router.post("/applications", rateLimit(10, HOUR, "reg-create"), async (req, res) => {
  const parsed = applicationCreateSchema.safeParse(req.body);
  if (!parsed.success) return validationError(res, parsed.error.issues);
  const { accept_terms: _accepted, ...data } = parsed.data;
  try {
    if (await findDuplicate(pool, data)) return res.status(409).json({ success: false, message: DUPLICATE_MESSAGE });
    const token = newOpaqueToken();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      let reference = "";
      for (let attempt = 0; attempt < 5; attempt++) {
        reference = newReferenceNumber();
        const exists = await client.query(`SELECT 1 FROM sehatlink.hospital_application WHERE reference_no=$1`, [reference]);
        if (!exists.rowCount) break;
      }
      const columns = Object.keys(data) as Array<keyof typeof data>;
      const values = columns.map(c => data[c]);
      const inserted = await client.query(
        `INSERT INTO sehatlink.hospital_application(reference_no,access_token_hash,status,${columns.join(",")},terms_accepted_at,is_mock)
         VALUES($1,$2,'Draft',${columns.map((_, i) => `$${i + 3}`).join(",")},NOW(),$${columns.length + 3}) RETURNING application_id`,
        [reference, hashToken(token), ...values, isMockMode()],
      );
      await recordEvent(client, inserted.rows[0].application_id, { type: "DRAFT_CREATED", to: "Draft", kind: "APPLICANT" });
      await writeAudit(client, null, "HOSPITAL_APPLICATION_DRAFT_CREATED", reference);
      await client.query("COMMIT");
      res.status(201).json({ success: true, data: { reference_no: reference, access_token: token, status: "Draft" } });
    } catch (error) { await client.query("ROLLBACK").catch(() => undefined); throw error; }
    finally { client.release(); }
  } catch (error: any) {
    if (error?.code === "23505") return res.status(409).json({ success: false, message: DUPLICATE_MESSAGE });
    if (error?.code === "42P01" || error?.code === "42501") return res.status(503).json({ success: false, message: "Hospital registration requires migration 002_hospital_registration.sql to be applied." });
    console.error("Hospital application creation failed", error?.code || "unknown");
    res.status(500).json({ success: false, message: "Unable to start the application." });
  }
});

router.get("/applications/:ref", rateLimit(120, HOUR, "reg-read"), async (req, res) => {
  try {
    const row = await findApplication(pool, req.params.ref as string, tokenFrom(req));
    if (!row) return notFound(res);
    res.json({ success: true, data: await applicantView(row) });
  } catch { res.status(500).json({ success: false, message: "Unable to load the application." }); }
});

router.put("/applications/:ref", rateLimit(120, HOUR, "reg-update"), async (req, res) => {
  const parsed = applicationUpdateSchema.safeParse(req.body);
  if (!parsed.success) return validationError(res, parsed.error.issues);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const row = await findApplication(client, req.params.ref as string, tokenFrom(req), true);
    if (!row) { await client.query("ROLLBACK"); return notFound(res); }
    if (!APPLICANT_EDITABLE.includes(row.status)) { await client.query("ROLLBACK"); return res.status(409).json({ success: false, message: "This application can no longer be edited." }); }
    if (await findDuplicate(client, parsed.data, row.application_id)) { await client.query("ROLLBACK"); return res.status(409).json({ success: false, message: DUPLICATE_MESSAGE }); }
    const data = parsed.data;
    const columns = Object.keys(data) as Array<keyof typeof data>;
    const changed = columns.filter(c => String(data[c] ?? "") !== String(row[c] instanceof Date ? row[c].toISOString().slice(0, 10) : row[c] ?? ""));
    const emailChanged = data.rep_email !== row.rep_email;
    await client.query(
      `UPDATE sehatlink.hospital_application SET ${columns.map((c, i) => `${c}=$${i + 2}`).join(",")},
         ${emailChanged ? "rep_email_verified_at=NULL,rep_otp_hash=NULL,rep_otp_expires_at=NULL,rep_otp_attempts=0," : ""} updated_at=NOW()
       WHERE application_id=$1`,
      [row.application_id, ...columns.map(c => data[c])],
    );
    await recordEvent(client, row.application_id, { type: "APPLICANT_UPDATED", kind: "APPLICANT", details: { fields: changed } });
    await client.query("COMMIT");
    res.json({ success: true, data: await applicantView(row) });
  } catch (error: any) {
    await client.query("ROLLBACK").catch(() => undefined);
    if (error?.code === "23505") return res.status(409).json({ success: false, message: DUPLICATE_MESSAGE });
    res.status(500).json({ success: false, message: "Unable to save the application." });
  } finally { client.release(); }
});

/* ---------- Representative email verification ---------- */

router.post("/applications/:ref/email-verification/request", rateLimit(8, HOUR, "reg-otp-request"), async (req, res) => {
  const mode = emailOtpDeliveryMode();
  if (mode === "unavailable") return res.status(503).json({ success: false, message: "Email delivery is currently unavailable." });
  try {
    const row = await findApplication(pool, req.params.ref as string, tokenFrom(req));
    if (!row) return notFound(res);
    if (!APPLICANT_EDITABLE.includes(row.status)) return res.status(409).json({ success: false, message: "This application can no longer be edited." });
    if (row.rep_email_verified_at) return res.json({ success: true, already_verified: true });
    if (row.rep_otp_sent_at && Date.now() - new Date(row.rep_otp_sent_at).getTime() < 60_000) {
      return res.status(429).json({ success: false, message: "Please wait a minute before requesting another code.", retry_after_seconds: 60 });
    }
    const code = createOtp();
    await pool.query(
      `UPDATE sehatlink.hospital_application SET rep_otp_hash=$2,rep_otp_expires_at=NOW()+INTERVAL '10 minutes',rep_otp_attempts=0,rep_otp_sent_at=NOW() WHERE application_id=$1`,
      [row.application_id, hashOtp(code)],
    );
    const delivery = await sendApplicantVerificationCode(mailContext(row) as any, code);
    if (!delivery.sent && mode === "smtp") return res.status(502).json({ success: false, message: "The verification email could not be sent. Try again shortly." });
    res.json({ success: true, message: "A verification code has been sent to the representative's email.", resend_after_seconds: 60, ...(mode === "development" ? { development_verification_code: code, delivery_mode: "development-only" } : {}) });
  } catch { res.status(500).json({ success: false, message: "Unable to send the verification code." }); }
});

router.post("/applications/:ref/email-verification/confirm", rateLimit(20, HOUR, "reg-otp-confirm"), async (req, res) => {
  const parsed = z.object({ code: z.string().regex(/^\d{6}$/) }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, message: "Enter the six-digit code." });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const row = await findApplication(client, req.params.ref as string, tokenFrom(req), true);
    if (!row) { await client.query("ROLLBACK"); return notFound(res); }
    if (row.rep_email_verified_at) { await client.query("ROLLBACK"); return res.json({ success: true, verified: true }); }
    const usable = row.rep_otp_hash && row.rep_otp_expires_at && new Date(row.rep_otp_expires_at) > new Date() && row.rep_otp_attempts < 5;
    const candidate = hashOtp(parsed.data.code);
    const valid = usable && candidate.length === row.rep_otp_hash.length && timingSafeEqual(candidate, row.rep_otp_hash);
    if (!valid) {
      if (usable) await client.query(`UPDATE sehatlink.hospital_application SET rep_otp_attempts=rep_otp_attempts+1 WHERE application_id=$1`, [row.application_id]);
      await client.query("COMMIT");
      return res.status(400).json({ success: false, message: "The code is invalid or has expired. Request a new code." });
    }
    await client.query(`UPDATE sehatlink.hospital_application SET rep_email_verified_at=NOW(),rep_otp_hash=NULL,rep_otp_expires_at=NULL,rep_otp_attempts=0 WHERE application_id=$1`, [row.application_id]);
    await recordEvent(client, row.application_id, { type: "REPRESENTATIVE_EMAIL_VERIFIED", kind: "APPLICANT" });
    await client.query("COMMIT");
    res.json({ success: true, verified: true });
  } catch { await client.query("ROLLBACK").catch(() => undefined); res.status(500).json({ success: false, message: "Unable to verify the code." }); }
  finally { client.release(); }
});

/* ---------- Document upload ---------- */

const uploadBody = raw({ type: ["application/pdf", "image/jpeg", "image/png"], limit: "10mb" });

router.post("/applications/:ref/documents", rateLimit(60, HOUR, "reg-upload"), uploadBody, async (req, res) => {
  const type = req.query.document_type;
  if (!isDocumentType(type)) return res.status(400).json({ success: false, message: "Unknown document type." });
  const contentType = req.header("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
  const fileName = (req.header("x-file-name") ?? "").trim();
  const bytes = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  const problem = validateApplicationDocument(type, bytes, contentType, fileName);
  if (problem) return res.status(400).json({ success: false, message: problem });
  let blobReference: string | undefined;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const row = await findApplication(client, req.params.ref as string, tokenFrom(req), true);
    if (!row) { await client.query("ROLLBACK"); return notFound(res); }
    if (!APPLICANT_EDITABLE.includes(row.status)) { await client.query("ROLLBACK"); return res.status(409).json({ success: false, message: "Documents can no longer be changed for this application." }); }
    const current = await client.query(`SELECT document_id,blob_reference FROM sehatlink.hospital_application_document WHERE application_id=$1 AND document_type=$2 AND superseded_at IS NULL`, [row.application_id, type]);
    if (!DOCUMENT_RULES[type].single && current.rowCount! >= MAX_SUPPORTING_DOCUMENTS) { await client.query("ROLLBACK"); return res.status(409).json({ success: false, message: `At most ${MAX_SUPPORTING_DOCUMENTS} supporting documents can be attached.` }); }
    blobReference = await uploadHospitalApplicationDocument(bytes, contentType);
    const replaced: string[] = [];
    if (DOCUMENT_RULES[type].single && current.rowCount) {
      if (row.status === "Draft") {
        // Never reviewed: remove the replaced file entirely once the transaction commits.
        await client.query(`DELETE FROM sehatlink.hospital_application_document WHERE document_id=ANY($1::bigint[])`, [current.rows.map(r => r.document_id)]);
        replaced.push(...current.rows.map(r => r.blob_reference));
      } else {
        await client.query(`UPDATE sehatlink.hospital_application_document SET superseded_at=NOW() WHERE document_id=ANY($1::bigint[])`, [current.rows.map(r => r.document_id)]);
      }
    }
    const safeName = fileName.split(/[\\/]/).pop()!;
    const inserted = await client.query(
      `INSERT INTO sehatlink.hospital_application_document(application_id,document_type,original_name,content_type,size_bytes,sha256_hex,blob_reference)
       VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING public_id,document_type,original_name,content_type,size_bytes,uploaded_at`,
      [row.application_id, type, safeName, contentType, bytes.length, sha256Hex(bytes), blobReference],
    );
    await recordEvent(client, row.application_id, { type: "DOCUMENT_UPLOADED", kind: "APPLICANT", details: { document_type: type, size_bytes: bytes.length } });
    await client.query("COMMIT");
    for (const reference of replaced) await deleteHospitalApplicationDocument(reference).catch(() => undefined);
    const d = inserted.rows[0];
    res.status(201).json({ success: true, data: { id: d.public_id, type: d.document_type, name: d.original_name, content_type: d.content_type, size_bytes: d.size_bytes, uploaded_at: d.uploaded_at } });
  } catch (error: any) {
    await client.query("ROLLBACK").catch(() => undefined);
    if (blobReference) await deleteHospitalApplicationDocument(blobReference).catch(() => undefined);
    const message = /not configured|public access/i.test(String(error?.message)) ? "Secure document storage is not configured." : "Unable to store the document.";
    console.error("Application document upload failed", safeBlobErrorCode(error));
    res.status(/not configured|public access/i.test(String(error?.message)) ? 503 : 500).json({ success: false, message });
  } finally { client.release(); }
});

router.delete("/applications/:ref/documents/:documentId", rateLimit(60, HOUR, "reg-doc-delete"), async (req, res) => {
  const documentId = z.uuid().safeParse(req.params.documentId);
  if (!documentId.success) return res.status(400).json({ success: false, message: "Invalid document." });
  const client = await pool.connect();
  let orphan: string | undefined;
  try {
    await client.query("BEGIN");
    const row = await findApplication(client, req.params.ref as string, tokenFrom(req), true);
    if (!row) { await client.query("ROLLBACK"); return notFound(res); }
    if (!APPLICANT_EDITABLE.includes(row.status)) { await client.query("ROLLBACK"); return res.status(409).json({ success: false, message: "Documents can no longer be changed for this application." }); }
    const doc = await client.query(`SELECT document_id,blob_reference,document_type FROM sehatlink.hospital_application_document WHERE public_id=$1 AND application_id=$2 AND superseded_at IS NULL FOR UPDATE`, [documentId.data, row.application_id]);
    if (!doc.rowCount) { await client.query("ROLLBACK"); return res.status(404).json({ success: false, message: "Document not found." }); }
    if (row.status === "Draft") { await client.query(`DELETE FROM sehatlink.hospital_application_document WHERE document_id=$1`, [doc.rows[0].document_id]); orphan = doc.rows[0].blob_reference; }
    else await client.query(`UPDATE sehatlink.hospital_application_document SET superseded_at=NOW() WHERE document_id=$1`, [doc.rows[0].document_id]);
    await recordEvent(client, row.application_id, { type: "DOCUMENT_REMOVED", kind: "APPLICANT", details: { document_type: doc.rows[0].document_type } });
    await client.query("COMMIT");
    if (orphan) await deleteHospitalApplicationDocument(orphan).catch(() => undefined);
    res.json({ success: true });
  } catch { await client.query("ROLLBACK").catch(() => undefined); res.status(500).json({ success: false, message: "Unable to remove the document." }); }
  finally { client.release(); }
});

/* ---------- Submission ---------- */

router.post("/applications/:ref/submit", rateLimit(20, HOUR, "reg-submit"), async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const row = await findApplication(client, req.params.ref as string, tokenFrom(req), true);
    if (!row) { await client.query("ROLLBACK"); return notFound(res); }
    if (!APPLICANT_EDITABLE.includes(row.status) || !canTransition(row.status, "Pending Review")) { await client.query("ROLLBACK"); return res.status(409).json({ success: false, message: "This application has already been submitted." }); }
    if (!row.rep_email_verified_at) { await client.query("ROLLBACK"); return res.status(400).json({ success: false, message: "Verify the authorized representative's email address before submitting." }); }
    const documents = await currentDocuments(client, row.application_id);
    const present = new Set(documents.map(d => d.document_type));
    const missing = (Object.keys(DOCUMENT_RULES) as DocumentType[]).filter(t => DOCUMENT_RULES[t].required && !present.has(t));
    if (missing.length) { await client.query("ROLLBACK"); return res.status(400).json({ success: false, message: "Required documents are missing.", missing_documents: missing }); }
    if (await findDuplicate(client, { shcc_number: String(row.shcc_number), facility_name: String(row.facility_name), city: String(row.city) }, row.application_id)) { await client.query("ROLLBACK"); return res.status(409).json({ success: false, message: DUPLICATE_MESSAGE }); }
    const resubmission = row.status === "Additional Information Required";
    const currentToken = String(tokenFrom(req) || "");
    await client.query(
      `UPDATE sehatlink.hospital_application SET status='Pending Review',submitted_at=COALESCE(submitted_at,NOW()),decision_reason=NULL,updated_at=NOW() WHERE application_id=$1`,
      [row.application_id],
    );
    await recordEvent(client, row.application_id, { type: resubmission ? "APPLICATION_RESUBMITTED" : "APPLICATION_SUBMITTED", from: row.status, to: "Pending Review", kind: "APPLICANT" });
    await writeAudit(client, null, resubmission ? "HOSPITAL_APPLICATION_RESUBMITTED" : "HOSPITAL_APPLICATION_SUBMITTED", row.reference_no);
    await client.query("COMMIT");
    const statusUrl = `${portalBaseUrl()}/apply/status#ref=${encodeURIComponent(row.reference_no)}&token=${encodeURIComponent(currentToken)}`;
    const [team, applicant] = await Promise.all([notifyVerificationTeam(mailContext(row) as any), notifyApplicantReceived(mailContext(row), statusUrl)]);
    res.json({ success: true, data: { reference_no: row.reference_no, status: "Pending Review", access_token: currentToken, confirmation_email_sent: applicant.sent, verification_team_notified: team.sent } });
  } catch (error: any) {
    await client.query("ROLLBACK").catch(() => undefined);
    if (error?.code === "23505") return res.status(409).json({ success: false, message: DUPLICATE_MESSAGE });
    console.error("Hospital application submission failed", error?.code || "unknown");
    res.status(500).json({ success: false, message: "Unable to submit the application." });
  } finally { client.release(); }
});

/* ---------- Administrator invitation: inspect and activate ---------- */

const INVALID_INVITE = { success: false, valid: false, message: "This invitation is invalid, has expired, or has already been used." };
const inviteSelect = `SELECT i.invitation_id,i.application_id,i.invited_email,i.expires_at,a.reference_no,a.status,a.facility_name,a.facility_type,a.address,a.city,a.district,a.province,
    a.phone AS facility_phone,a.email AS facility_email,a.website,a.latitude,a.longitude,a.rep_name,a.rep_designation,a.rep_email,a.rep_phone,
    a.facility_resolution,a.matched_facility_id,a.activated_user_id,a.shcc_verification_status,a.is_mock
  FROM sehatlink.hospital_admin_invitation i JOIN sehatlink.hospital_application a USING(application_id)
  WHERE i.token_hash=$1 AND i.consumed_at IS NULL AND i.revoked_at IS NULL AND i.expires_at>NOW()
    AND a.status='Invitation Sent' AND a.activated_user_id IS NULL AND a.is_mock=$2 AND lower(i.invited_email)=lower(a.rep_email) AND a.rep_email_verified_at IS NOT NULL`;

router.post("/invitations/inspect", rateLimit(30, 15 * 60 * 1000, "invite-inspect"), async (req, res) => {
  const parsed = z.object({ token: z.string().min(20).max(100) }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(404).json(INVALID_INVITE);
  try {
    const result = await pool.query(inviteSelect, [hashToken(parsed.data.token), isMockMode()]);
    const row = result.rows[0];
    if (!row) return res.status(404).json(INVALID_INVITE);
    res.json({ success: true, valid: true, data: { facility_name: row.facility_name, reference_no: row.reference_no, full_name: row.rep_name, designation: row.rep_designation, email: row.invited_email, phone: row.rep_phone, expires_at: row.expires_at } });
  } catch { res.status(500).json({ success: false, message: "Unable to check the invitation." }); }
});

const activateSchema = z.object({
  token: z.string().min(20).max(100),
  full_name: z.string().trim().min(3).max(150),
  phone: z.string().trim().regex(/^\+?[0-9()\s-]{7,30}$/),
  password: passwordSchema,
  confirm_password: z.string().max(200),
  accept_terms: z.literal(true),
}).strict().refine(v => v.password === v.confirm_password, { path: ["confirm_password"], message: "Passwords do not match" });

router.post("/invitations/activate", rateLimit(10, 15 * 60 * 1000, "invite-activate"), async (req, res) => {
  const parsed = activateSchema.safeParse(req.body);
  if (!parsed.success) return validationError(res, parsed.error.issues);
  const data = parsed.data;
  // Hash before opening the transaction so the slow bcrypt work does not hold row locks.
  const passwordHash = await bcrypt.hash(data.password, 12);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const found = await client.query(`${inviteSelect} FOR UPDATE OF i, a`, [hashToken(data.token), isMockMode()]);
    const inv = found.rows[0];
    if (!inv) { await client.query("ROLLBACK"); return res.status(404).json(INVALID_INVITE); }

    const taken = await client.query(`SELECT 1 FROM sehatlink.app_user WHERE lower(email)=lower($1)`, [inv.invited_email]);
    if (taken.rowCount) { await client.query("ROLLBACK"); return res.status(409).json({ success: false, message: "An account already exists for this email address. Contact the SehatLink verification team." }); }
    const role = await client.query(`SELECT role_id FROM sehatlink.role WHERE upper(role_name)='HOSPITAL_ADMIN'`);
    if (role.rowCount !== 1) throw new Error("HOSPITAL_ADMIN role is not configured");

    // Resolve the facility exactly once: link to the reviewer-selected record, or create a new one.
    let facilityId: string;
    if (inv.facility_resolution === "link") {
      const facility = await client.query(`SELECT facility_id FROM sehatlink.healthcare_facility WHERE facility_id=$1 FOR UPDATE`, [inv.matched_facility_id]);
      if (facility.rowCount !== 1) { await client.query("ROLLBACK"); return res.status(409).json({ success: false, message: "The linked facility is no longer available. Contact the SehatLink verification team." }); }
      const existingAdmin = await client.query(
        `SELECT 1 FROM sehatlink.hospital_staff hs JOIN sehatlink.app_user u USING(user_id) JOIN sehatlink.role r USING(role_id)
         WHERE hs.facility_id=$1 AND hs.is_authorized=true AND u.is_active=true AND upper(r.role_name)='HOSPITAL_ADMIN' LIMIT 1`, [inv.matched_facility_id]);
      if (existingAdmin.rowCount) { await client.query("ROLLBACK"); return res.status(409).json({ success: false, message: "This facility already has an administrator. Contact the SehatLink verification team." }); }
      facilityId = facility.rows[0].facility_id;
    } else if (inv.facility_resolution === "create") {
      const id = await client.query(`SELECT 'REG-' || lpad(nextval('sehatlink.registered_facility_seq')::text, 6, '0') AS facility_id`);
      facilityId = id.rows[0].facility_id;
      await client.query(
        `INSERT INTO sehatlink.healthcare_facility(facility_id,facility_name,facility_type,province,city,district,address,phone,email,website,latitude,longitude,location,
           source_type,verification_status,location_verification,last_checked,is_mock)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::double precision,$12::double precision,
           CASE WHEN $11::double precision IS NULL THEN NULL ELSE ST_SetSRID(ST_MakePoint($12::double precision,$11::double precision),4326)::geography END,
           'Hospital registration (SehatLink review)',$13,'Pending',CURRENT_DATE,$14)`,
        [facilityId, inv.facility_name, inv.facility_type, inv.province, inv.city, inv.district, inv.address, inv.facility_phone, inv.facility_email, inv.website,
          inv.latitude, inv.longitude, inv.shcc_verification_status === "Verified" ? "Verified - SHCC (SehatLink manual review)" : "Pending", inv.is_mock],
      );
    } else { await client.query("ROLLBACK"); return res.status(409).json({ success: false, message: "This application has no approved facility. Contact the SehatLink verification team." }); }

    const user = await client.query(
      `INSERT INTO sehatlink.app_user(role_id,full_name,email,phone,password_hash,is_active,is_mock)
       VALUES($1,$2,$3,$4,$5,true,$6) RETURNING user_id`,
      [role.rows[0].role_id, data.full_name, inv.invited_email.toLowerCase(), data.phone, passwordHash, inv.is_mock],
    );
    const userId = user.rows[0].user_id as number;
    await client.query(
      `INSERT INTO sehatlink.hospital_staff(user_id,facility_id,designation,employee_code,is_authorized) VALUES($1,$2,$3,$4,true)`,
      [userId, facilityId, inv.rep_designation, `ADMIN-${inv.application_id}`],
    );
    await client.query(`UPDATE sehatlink.hospital_admin_invitation SET consumed_at=NOW(),consumed_by_user_id=$2 WHERE invitation_id=$1`, [inv.invitation_id, userId]);
    await client.query(
      `UPDATE sehatlink.hospital_application SET status='Activated',activated_user_id=$2,activated_facility_id=$3,activated_at=NOW(),updated_at=NOW() WHERE application_id=$1`,
      [inv.application_id, userId, facilityId],
    );
    await recordEvent(client, inv.application_id, { type: "ADMIN_ACTIVATED", from: "Invitation Sent", to: "Activated", actorUserId: userId, kind: "APPLICANT", details: { facility_id: facilityId } });
    await writeAudit(client, userId, "HOSPITAL_ADMIN_ACTIVATED", inv.reference_no, "Success", `facility ${facilityId}`);
    await client.query("COMMIT");
    res.status(201).json({ success: true, message: "Your hospital administrator account is active. You can now sign in.", data: { facility_name: inv.facility_name } });
  } catch (error: any) {
    await client.query("ROLLBACK").catch(() => undefined);
    if (error?.code === "23505") return res.status(409).json({ success: false, message: "This invitation could not be completed because a matching account already exists." });
    console.error("Hospital administrator activation failed", error?.code || "unknown");
    await auditDirect(null, "HOSPITAL_ADMIN_ACTIVATION_FAILED", "unknown", "Failed");
    res.status(500).json({ success: false, message: "Unable to activate the account." });
  } finally { client.release(); }
});

/* ---------- Hospital staff invitation: inspect and activate ---------- */

const staffInviteSelect = `SELECT si.invitation_id,si.staff_id,si.facility_id,si.invited_email,si.expires_at,
    hs.user_id,hs.designation,hs.employee_code,u.full_name,u.phone,u.is_active,f.facility_name
  FROM sehatlink.hospital_staff_invitation si
  JOIN sehatlink.hospital_staff hs ON hs.staff_id=si.staff_id AND hs.facility_id=si.facility_id
  JOIN sehatlink.app_user u ON u.user_id=hs.user_id
  JOIN sehatlink.role r ON r.role_id=u.role_id
  JOIN sehatlink.healthcare_facility f ON f.facility_id=si.facility_id
  WHERE si.token_hash=$1 AND si.consumed_at IS NULL AND si.revoked_at IS NULL AND si.expires_at>NOW()
    AND hs.is_authorized=true AND u.is_mock=$2 AND upper(r.role_name)='HOSPITAL_STAFF'`;

router.post("/staff-invitations/inspect", rateLimit(30, 15 * 60 * 1000, "staff-invite-inspect"), async (req, res) => {
  const parsed = z.object({ token: z.string().min(20).max(100) }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(404).json(INVALID_INVITE);
  try {
    const result = await pool.query(staffInviteSelect, [hashToken(parsed.data.token), isMockMode()]);
    const row = result.rows[0];
    if (!row) return res.status(404).json(INVALID_INVITE);
    res.json({
      success: true,
      valid: true,
      data: {
        facility_name: row.facility_name,
        full_name: row.full_name,
        designation: row.designation,
        employee_code: row.employee_code,
        email: row.invited_email,
        phone: row.phone,
        expires_at: row.expires_at,
      },
    });
  } catch (error: any) {
    if (error?.code === "42P01") return res.status(503).json({ success: false, message: "Staff invitations require migration 003_hospital_administration_ops.sql." });
    res.status(500).json({ success: false, message: "Unable to check the invitation." });
  }
});

router.post("/staff-invitations/activate", rateLimit(10, 15 * 60 * 1000, "staff-invite-activate"), async (req, res) => {
  const parsed = activateSchema.safeParse(req.body);
  if (!parsed.success) return validationError(res, parsed.error.issues);
  const data = parsed.data;
  const passwordHash = await bcrypt.hash(data.password, 12);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const found = await client.query(`${staffInviteSelect} FOR UPDATE OF si, hs, u`, [hashToken(data.token), isMockMode()]);
    const inv = found.rows[0];
    if (!inv) { await client.query("ROLLBACK"); return res.status(404).json(INVALID_INVITE); }

    await client.query(
      `UPDATE sehatlink.app_user SET full_name=$1,phone=$2,password_hash=$3,is_active=true,updated_at=NOW() WHERE user_id=$4`,
      [data.full_name, data.phone, passwordHash, inv.user_id],
    );
    await client.query(`UPDATE sehatlink.hospital_staff_invitation SET consumed_at=NOW() WHERE invitation_id=$1`, [inv.invitation_id]);
    await client.query(`UPDATE sehatlink.auth_session SET revoked_at=NOW() WHERE user_id=$1 AND revoked_at IS NULL`, [inv.user_id]);
    await client.query(
      `INSERT INTO sehatlink.audit_log(actor_user_id,action,entity_type,entity_id,outcome,description,is_mock)
       VALUES($1,'ACTIVATE_HOSPITAL_STAFF_INVITATION','HOSPITAL_STAFF',$2,'Success',$3,$4)`,
      [inv.user_id, String(inv.staff_id), `facility ${inv.facility_id}`, isMockMode()],
    );
    await client.query("COMMIT");
    res.status(201).json({
      success: true,
      message: "Your hospital staff account is now active. You can sign in to the portal.",
      data: { facility_name: inv.facility_name },
    });
  } catch (error: any) {
    await client.query("ROLLBACK").catch(() => undefined);
    if (error?.code === "42P01") return res.status(503).json({ success: false, message: "Staff invitations require migration 003_hospital_administration_ops.sql." });
    console.error("Hospital staff activation failed", error?.code || "unknown");
    res.status(500).json({ success: false, message: "Unable to activate the staff account." });
  } finally { client.release(); }
});

/* ---------- JSON error handling for body-parser failures (oversized/malformed uploads) ---------- */
router.use((error: any, _req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) return next(error);
  if (error?.type === "entity.too.large") return res.status(413).json({ success: false, message: "The file exceeds the 10 MB limit." });
  if (error?.type === "entity.parse.failed" || error?.status === 400) return res.status(400).json({ success: false, message: "The request could not be read." });
  console.error("Hospital registration route error", error?.code || "unknown");
  res.status(500).json({ success: false, message: "Unexpected error." });
});

export default router;
