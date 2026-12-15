import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import test, { mock } from "node:test";
import bcrypt from "bcryptjs";
import nodemailer from "nodemailer";
import { BlobServiceClient } from "@azure/storage-blob";

// Configure test environment before importing app/db/blob modules.
process.env.NODE_ENV = "development";
process.env.APP_DATA_MODE = "synthetic";
process.env.DB_SSL = "false";
process.env.JWT_SECRET = "test-only-sehatlink-jwt-secret-with-at-least-32-chars";
process.env.AZURE_STORAGE_CONNECTION_STRING =
  "DefaultEndpointsProtocol=https;AccountName=devtest;AccountKey=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=;EndpointSuffix=core.windows.net";
process.env.AZURE_STORAGE_CONTAINER_NAME = "medical-records";
process.env.SMTP_HOST = "smtp.example.test";
process.env.SMTP_PORT = "465";
process.env.SMTP_SECURE = "true";
process.env.SMTP_USER = "noreply@sehatlink.test";
process.env.SMTP_APP_PASSWORD = "synthetic-app-password";
process.env.SMTP_FROM_EMAIL = "noreply@sehatlink.test";
process.env.VERIFICATION_TEAM_EMAIL = "verification-team@sehatlink.test";
process.env.PORTAL_BASE_URL = "http://localhost:5174";
process.env.HOSPITAL_INVITATION_TTL_HOURS = "72";

type SentMail = { to: string; subject: string; text: string; html: string; attachments?: unknown[] };
const sentEmails: SentMail[] = [];
const storedBlobs = new Map<string, { bytes: Buffer; contentType: string }>();

// Mock Nodemailer transport before email-delivery initializes its cached transporter.
mock.method(nodemailer, "createTransport", () => ({
  sendMail: async (mail: SentMail) => {
    sentEmails.push(mail);
    return { messageId: `<${randomUUID()}@sehatlink.test>` };
  },
}) as any);

// Mock Azure BlobServiceClient to exercise real blob-storage.ts validation & prefix checks in memory.
mock.method(BlobServiceClient, "fromConnectionString", () => ({
  getContainerClient: () => ({
    getProperties: async () => ({ blobPublicAccess: undefined }),
    getBlockBlobClient: (name: string) => ({
      uploadData: async (data: Buffer, opts?: { blobHTTPHeaders?: { blobContentType?: string } }) => {
        storedBlobs.set(name, {
          bytes: Buffer.from(data),
          contentType: opts?.blobHTTPHeaders?.blobContentType || "application/octet-stream",
        });
      },
      deleteIfExists: async () => {
        storedBlobs.delete(name);
      },
    }),
    getBlobClient: (name: string) => ({
      getProperties: async () => {
        const item = storedBlobs.get(name);
        if (!item) throw Object.assign(new Error("BlobNotFound"), { statusCode: 404, code: "BlobNotFound" });
        return { contentLength: item.bytes.length, contentType: item.contentType };
      },
      downloadToBuffer: async () => {
        const item = storedBlobs.get(name);
        if (!item) throw Object.assign(new Error("BlobNotFound"), { statusCode: 404, code: "BlobNotFound" });
        return Buffer.from(item.bytes);
      },
      deleteIfExists: async () => {
        storedBlobs.delete(name);
      },
    }),
  }),
}) as any);

/* ---------- In-memory relational store for workflow testing ---------- */

type RoleRow = { role_id: number; role_name: string };
type UserRow = {
  user_id: number;
  role_id: number;
  full_name: string;
  email: string;
  phone: string | null;
  password_hash: string;
  is_active: boolean;
  is_mock: boolean;
  created_at: Date;
};
type AuthSessionRow = {
  session_id: string;
  user_id: number;
  refresh_token_hash: Buffer;
  expires_at: Date;
  revoked_at: Date | null;
  replaced_by: string | null;
  user_agent: string | null;
  is_mock: boolean;
  client_type: "web" | "mobile";
};
type FacilityRow = {
  facility_id: string;
  facility_name: string;
  facility_type: string;
  province: string | null;
  city: string | null;
  district: string | null;
  area: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  latitude: number | null;
  longitude: number | null;
  verification_status: string | null;
  is_mock: boolean;
};
type StaffRow = {
  staff_id: number;
  user_id: number;
  facility_id: string;
  designation: string | null;
  employee_code: string | null;
  is_authorized: boolean;
  created_at: Date;
};

const normAlnumLower = (s: string | null | undefined) => String(s || "").replace(/[^A-Za-z0-9]/g, "").toLowerCase();
const normAlnumUpper = (s: string | null | undefined) => String(s || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
const bufEq = (a: Buffer | null | undefined, b: Buffer | null | undefined) =>
  Boolean(a && b && a.length === b.length && a.equals(b));

const dbState = {
  nextUserId: 100,
  nextStaffId: 50,
  nextFacilitySeq: 1,
  nextAppId: 1,
  nextDocId: 1,
  nextEventId: 1,
  nextInviteId: 1,
  roles: [
    { role_id: 1, role_name: "PATIENT" },
    { role_id: 2, role_name: "HOSPITAL_ADMIN" },
    { role_id: 3, role_name: "HOSPITAL_STAFF" },
    { role_id: 4, role_name: "SYSTEM_ADMIN" },
  ] as RoleRow[],
  users: [] as UserRow[],
  patients: new Map<number, number>(), // user_id -> patient_id
  patientSecurity: new Map<number, { email_verified_at: Date | null; phone_verified_at: Date | null }>(),
  authSessions: [] as AuthSessionRow[],
  facilities: [
    {
      facility_id: "KHI-0002",
      facility_name: "Hassan General Hospital",
      facility_type: "Hospital",
      province: "Sindh",
      city: "Karachi",
      district: "Malir",
      area: "Malir",
      address: "Main Malir Road",
      phone: "+922134001111",
      email: "info@hassanhospital.test",
      website: null,
      latitude: null,
      longitude: null,
      verification_status: "Pending",
      is_mock: true,
    },
  ] as FacilityRow[],
  staff: [] as StaffRow[],
  applications: [] as Record<string, any>[],
  documents: [] as Record<string, any>[],
  events: [] as Record<string, any>[],
  invitations: [] as Record<string, any>[],
  audits: [] as Record<string, any>[],
};

function roleNameOf(roleId: number) {
  return dbState.roles.find(r => r.role_id === roleId)!.role_name;
}

function formatApplicationFields(a: Record<string, any>) {
  return {
    reference_no: a.reference_no,
    status: a.status,
    facility_name: a.facility_name,
    facility_type: a.facility_type,
    address: a.address,
    city: a.city,
    district: a.district,
    province: a.province,
    phone: a.phone,
    email: a.email,
    website: a.website,
    latitude: a.latitude,
    longitude: a.longitude,
    shcc_number: a.shcc_number,
    shcc_license_category: a.shcc_license_category,
    shcc_license_status: a.shcc_license_status,
    shcc_issue_date: a.shcc_issue_date,
    shcc_expiry_date: a.shcc_expiry_date,
    cmo_name: a.cmo_name,
    cmo_designation: a.cmo_designation,
    pmdc_number: a.pmdc_number,
    cmo_phone: a.cmo_phone,
    cmo_email: a.cmo_email,
    rep_name: a.rep_name,
    rep_designation: a.rep_designation,
    rep_email: a.rep_email,
    rep_phone: a.rep_phone,
    rep_email_verified: Boolean(a.rep_email_verified_at),
    submitted_at: a.submitted_at,
    created_at: a.created_at,
    updated_at: a.updated_at,
  };
}

async function simulateQuery(rawSql: string, params: any[] = []): Promise<{ rows: any[]; rowCount: number }> {
  const sql = rawSql.replace(/\s+/g, " ").trim();
  const reply = (rows: any[]) => ({ rows, rowCount: rows.length });

  if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK" || sql.startsWith("SELECT pg_advisory_xact_lock")) {
    return reply([]);
  }

  // Audit log
  if (sql.startsWith("INSERT INTO sehatlink.audit_log")) {
    dbState.audits.push({
      actor_user_id: params[0],
      action: params[1],
      entity_id: params[2],
      outcome: params.length >= 6 ? params[3] : "Success",
      description: params.length >= 6 ? params[4] : null,
    });
    return reply([]);
  }

  // Role lookup
  if (sql.includes("FROM sehatlink.role WHERE")) {
    const target = sql.includes("'HOSPITAL_ADMIN'")
      ? "HOSPITAL_ADMIN"
      : sql.includes("'HOSPITAL_STAFF'")
        ? "HOSPITAL_STAFF"
        : "PATIENT";
    return reply(dbState.roles.filter(r => r.role_name === target));
  }

  // Login lookup
  if (sql.includes("FROM sehatlink.app_user u JOIN sehatlink.role r USING(role_id) LEFT JOIN sehatlink.patient_account_security s USING(user_id) WHERE LOWER(u.email)=$1")) {
    const [email, isMock] = params;
    const rows = dbState.users
      .filter(u => u.email.toLowerCase() === String(email).toLowerCase() && u.is_active && u.is_mock === isMock)
      .map(u => ({
        ...u,
        role_name: roleNameOf(u.role_id),
        email_verified_at: dbState.patientSecurity.get(u.user_id)?.email_verified_at ?? null,
      }));
    return reply(rows);
  }

  // Insert auth_session
  if (sql.startsWith("INSERT INTO sehatlink.auth_session")) {
    const [userId, hash, days, ua, isMock, clientType] = params;
    const row: AuthSessionRow = {
      session_id: randomUUID(),
      user_id: userId,
      refresh_token_hash: Buffer.from(hash),
      expires_at: new Date(Date.now() + Number(days) * 86400_000),
      revoked_at: null,
      replaced_by: null,
      user_agent: ua,
      is_mock: isMock,
      client_type: clientType,
    };
    dbState.authSessions.push(row);
    return reply([{ session_id: row.session_id }]);
  }

  // Authenticate middleware check
  if (sql.includes("FROM sehatlink.app_user u JOIN sehatlink.role r ON u.role_id = r.role_id JOIN sehatlink.auth_session s ON s.user_id=u.user_id")) {
    const [userId, isMock, sessionId] = params;
    const u = dbState.users.find(x => x.user_id === userId && x.is_active && x.is_mock === isMock);
    const s = dbState.authSessions.find(
      x => x.session_id === sessionId && x.user_id === userId && !x.revoked_at && x.expires_at > new Date(),
    );
    return u && s ? reply([{ user_id: u.user_id, is_mock: u.is_mock, role_name: roleNameOf(u.role_id) }]) : reply([]);
  }

  // GET /auth/me
  if (sql.includes("EXISTS(SELECT 1 FROM sehatlink.patient_vault")) {
    const [userId, sessionId, isMock] = params;
    const u = dbState.users.find(x => x.user_id === userId && x.is_active && x.is_mock === isMock);
    const s = dbState.authSessions.find(
      x => x.session_id === sessionId && x.user_id === userId && !x.revoked_at && x.expires_at > new Date(),
    );
    if (!u || !s) return reply([]);
    const sec = dbState.patientSecurity.get(u.user_id);
    return reply([
      {
        user_id: u.user_id,
        full_name: u.full_name,
        email: u.email,
        phone: u.phone,
        role_name: roleNameOf(u.role_id),
        patient_id: dbState.patients.get(u.user_id) ?? null,
        email_verified_at: sec?.email_verified_at ?? null,
        phone_verified_at: sec?.phone_verified_at ?? null,
        vault_activated: false,
      },
    ]);
  }

  // POST /auth/refresh lookup & rotation
  if (sql.includes("FROM sehatlink.auth_session s JOIN sehatlink.app_user u USING(user_id) JOIN sehatlink.role r USING(role_id) WHERE s.refresh_token_hash=$1")) {
    const [hash, isMock] = params;
    const s = dbState.authSessions.find(
      x => bufEq(x.refresh_token_hash, hash) && !x.revoked_at && x.expires_at > new Date(),
    );
    if (!s) return reply([]);
    const u = dbState.users.find(x => x.user_id === s.user_id && x.is_active && x.is_mock === isMock);
    if (!u) return reply([]);
    return reply([
      {
        session_id: s.session_id,
        user_id: u.user_id,
        client_type: s.client_type,
        full_name: u.full_name,
        email: u.email,
        is_mock: u.is_mock,
        role_name: roleNameOf(u.role_id),
      },
    ]);
  }
  if (sql.startsWith("UPDATE sehatlink.auth_session SET revoked_at=NOW(),replaced_by=$1 WHERE session_id=$2")) {
    const s = dbState.authSessions.find(x => x.session_id === params[1]);
    if (s) {
      s.revoked_at = new Date();
      s.replaced_by = params[0];
    }
    return reply([]);
  }
  if (sql.startsWith("UPDATE sehatlink.auth_session SET revoked_at=COALESCE(revoked_at,NOW()) WHERE session_id=$1")) {
    const s = dbState.authSessions.find(x => x.session_id === params[0]);
    if (s && !s.revoked_at) s.revoked_at = new Date();
    return reply([]);
  }
  if (sql.startsWith("UPDATE sehatlink.auth_session SET revoked_at=COALESCE(revoked_at,NOW()) WHERE refresh_token_hash=$1")) {
    const s = dbState.authSessions.find(x => bufEq(x.refresh_token_hash, params[0]));
    if (s && !s.revoked_at) s.revoked_at = new Date();
    return reply([]);
  }
  if (sql.startsWith("UPDATE sehatlink.vault_session")) {
    return reply([]);
  }

  // requireHospitalStaff & GET /hospital/me & GET /hospital/staff
  if (sql.includes("FROM sehatlink.hospital_staff hs") && sql.includes("WHERE hs.user_id = $1")) {
    const [userId, isMock] = params;
    const hs = dbState.staff.find(s => s.user_id === userId && s.is_authorized);
    const u = dbState.users.find(x => x.user_id === userId && x.is_active && x.is_mock === isMock);
    return hs && u ? reply([{ staff_id: hs.staff_id, facility_id: hs.facility_id }]) : reply([]);
  }
  if (sql.includes("FROM sehatlink.hospital_staff hs") && sql.includes("WHERE hs.staff_id = $1")) {
    const [staffId, isMock] = params;
    const hs = dbState.staff.find(s => s.staff_id === staffId && s.is_authorized);
    if (!hs) return reply([]);
    const u = dbState.users.find(x => x.user_id === hs.user_id && x.is_active && x.is_mock === isMock);
    const f = dbState.facilities.find(x => x.facility_id === hs.facility_id);
    if (!u || !f) return reply([]);
    return reply([
      {
        staff_id: hs.staff_id,
        full_name: u.full_name,
        email: u.email,
        designation: hs.designation,
        facility_id: f.facility_id,
        facility_name: f.facility_name,
        is_authorized: hs.is_authorized,
      },
    ]);
  }
  if (sql.includes("FROM sehatlink.hospital_staff hs") && sql.includes("WHERE hs.facility_id = $1 AND u.is_mock =")) {
    const facilityId = params[0];
    const isMock = params.length > 1 ? params[1] : true;
    const rows = dbState.staff
      .filter(s => s.facility_id === facilityId)
      .map(s => {
        const u = dbState.users.find(x => x.user_id === s.user_id && x.is_mock === isMock);
        return u
          ? {
              staff_id: s.staff_id,
              user_id: u.user_id,
              full_name: u.full_name,
              email: u.email,
              phone: u.phone,
              designation: s.designation,
              employee_code: s.employee_code,
              is_authorized: s.is_authorized,
              is_active: u.is_active,
              role_name: roleNameOf(u.role_id),
              created_at: s.created_at,
            }
          : null;
      })
      .filter(Boolean);
    return reply(rows);
  }

  // Hospital application duplicate check
  if (sql.startsWith("SELECT 1 FROM sehatlink.hospital_application WHERE is_mock=$1 AND status = ANY($2::text[])")) {
    const [isMock, activeStatuses, shcc, name, city, excludeId] = params;
    const dup = dbState.applications.find(
      a =>
        a.is_mock === isMock &&
        (activeStatuses as string[]).includes(a.status) &&
        (excludeId == null || a.application_id !== excludeId) &&
        (normAlnumUpper(a.shcc_number) === normAlnumUpper(shcc) ||
          (normAlnumLower(a.facility_name) === normAlnumLower(name) && normAlnumLower(a.city) === normAlnumLower(city))),
    );
    return dup ? reply([{ "?column?": 1 }]) : reply([]);
  }

  if (sql === "SELECT 1 FROM sehatlink.hospital_application WHERE reference_no=$1") {
    return reply(dbState.applications.some(a => a.reference_no === params[0]) ? [{ ok: 1 }] : []);
  }

  // Insert hospital_application
  if (sql.startsWith("INSERT INTO sehatlink.hospital_application(")) {
    const colsMatch = sql.match(/hospital_application\(([^)]+)\)/)!;
    const cols = colsMatch[1].split(",").map(c => c.trim());
    const row: Record<string, any> = {
      application_id: dbState.nextAppId++,
      shcc_verification_status: "Pending",
      shcc_verification_source: null,
      shcc_verified_on: null,
      shcc_verification_notes: null,
      shcc_verified_by: null,
      shcc_verification_updated_at: null,
      pmdc_verification_status: "Pending",
      pmdc_verification_source: null,
      pmdc_verified_on: null,
      pmdc_verification_notes: null,
      pmdc_verified_by: null,
      pmdc_verification_updated_at: null,
      rep_email_verified_at: null,
      rep_otp_hash: null,
      rep_otp_expires_at: null,
      rep_otp_attempts: 0,
      rep_otp_sent_at: null,
      reviewer_user_id: null,
      review_started_at: null,
      decision_reason: null,
      approval_override_reason: null,
      submitted_at: null,
      approved_at: null,
      approved_by: null,
      rejected_at: null,
      facility_resolution: null,
      matched_facility_id: null,
      activated_facility_id: null,
      activated_user_id: null,
      activated_at: null,
      created_at: new Date(),
      updated_at: new Date(),
    };
    let pIdx = 0;
    for (const col of cols) {
      if (col === "status") row.status = "Draft";
      else if (col === "terms_accepted_at") row.terms_accepted_at = new Date();
      else row[col] = params[pIdx++];
    }
    dbState.applications.push(row);
    return reply([{ application_id: row.application_id }]);
  }

  // Find application by reference_no
  if (sql.startsWith("SELECT * FROM sehatlink.hospital_application WHERE reference_no=$1 AND is_mock=$2")) {
    const onlySubmitted = sql.includes("status<>'Draft'");
    const found = dbState.applications.find(
      a => a.reference_no === params[0] && a.is_mock === params[1] && (!onlySubmitted || a.status !== "Draft"),
    );
    return found ? reply([found]) : reply([]);
  }

  // Applicant fields view
  if (sql.includes("FROM sehatlink.hospital_application a WHERE a.application_id=$1")) {
    const a = dbState.applications.find(x => x.application_id === params[0]);
    return a ? reply([formatApplicationFields(a)]) : reply([]);
  }

  // Update application OTP
  if (sql.startsWith("UPDATE sehatlink.hospital_application SET rep_otp_hash=$2")) {
    const a = dbState.applications.find(x => x.application_id === params[0])!;
    a.rep_otp_hash = Buffer.from(params[1]);
    a.rep_otp_expires_at = new Date(Date.now() + 10 * 60_000);
    a.rep_otp_attempts = 0;
    a.rep_otp_sent_at = new Date();
    return reply([]);
  }
  if (sql.startsWith("UPDATE sehatlink.hospital_application SET rep_otp_attempts=rep_otp_attempts+1")) {
    const a = dbState.applications.find(x => x.application_id === params[0])!;
    a.rep_otp_attempts += 1;
    return reply([]);
  }
  if (sql.startsWith("UPDATE sehatlink.hospital_application SET rep_email_verified_at=NOW()")) {
    const a = dbState.applications.find(x => x.application_id === params[0])!;
    a.rep_email_verified_at = new Date();
    a.rep_otp_hash = null;
    a.rep_otp_expires_at = null;
    a.rep_otp_attempts = 0;
    return reply([]);
  }

  // Documents queries
  if (sql.includes("FROM sehatlink.hospital_application_document WHERE application_id=$1 AND superseded_at IS NULL")) {
    return reply(dbState.documents.filter(d => d.application_id === params[0] && !d.superseded_at));
  }
  if (sql.includes("FROM sehatlink.hospital_application_document WHERE application_id=$1 AND document_type=$2 AND superseded_at IS NULL")) {
    return reply(
      dbState.documents.filter(d => d.application_id === params[0] && d.document_type === params[1] && !d.superseded_at),
    );
  }
  if (sql.startsWith("DELETE FROM sehatlink.hospital_application_document WHERE document_id=ANY")) {
    const ids = params[0] as number[];
    dbState.documents = dbState.documents.filter(d => !ids.includes(d.document_id));
    return reply([]);
  }
  if (sql.startsWith("UPDATE sehatlink.hospital_application_document SET superseded_at=NOW() WHERE document_id=ANY")) {
    const ids = params[0] as number[];
    for (const d of dbState.documents) if (ids.includes(d.document_id)) d.superseded_at = new Date();
    return reply([]);
  }
  if (sql.startsWith("INSERT INTO sehatlink.hospital_application_document(")) {
    const row = {
      document_id: dbState.nextDocId++,
      public_id: randomUUID(),
      application_id: params[0],
      document_type: params[1],
      original_name: params[2],
      content_type: params[3],
      size_bytes: params[4],
      sha256_hex: params[5],
      blob_reference: params[6],
      uploaded_at: new Date(),
      superseded_at: null,
    };
    dbState.documents.push(row);
    return reply([row]);
  }
  if (sql.includes("FROM sehatlink.hospital_application_document WHERE application_id=$1 ORDER BY uploaded_at")) {
    return reply(
      dbState.documents
        .filter(d => d.application_id === params[0])
        .map(d => ({
          id: d.public_id,
          type: d.document_type,
          name: d.original_name,
          content_type: d.content_type,
          size_bytes: d.size_bytes,
          sha256_hex: d.sha256_hex,
          uploaded_at: d.uploaded_at,
          superseded_at: d.superseded_at,
        })),
    );
  }
  if (sql.includes("SELECT d.blob_reference,d.original_name,d.content_type FROM sehatlink.hospital_application_document d")) {
    const [publicId, ref, isMock] = params;
    const a = dbState.applications.find(x => x.reference_no === ref && x.is_mock === isMock && x.status !== "Draft");
    if (!a) return reply([]);
    const d = dbState.documents.find(x => x.public_id === publicId && x.application_id === a.application_id);
    return d ? reply([d]) : reply([]);
  }

  // Events
  if (sql.startsWith("INSERT INTO sehatlink.hospital_application_event(")) {
    dbState.events.push({
      event_id: dbState.nextEventId++,
      application_id: params[0],
      event_type: params[1],
      from_status: params[2],
      to_status: params[3],
      actor_user_id: params[4],
      actor_kind: params[5],
      message: params[6],
      details: JSON.parse(params[7] || "{}"),
      created_at: new Date(),
    });
    return reply([]);
  }
  if (sql.includes("FROM sehatlink.hospital_application_event e")) {
    const rows = dbState.events
      .filter(e => e.application_id === params[0])
      .slice()
      .reverse()
      .map(e => ({
        ...e,
        actor_name: dbState.users.find(u => u.user_id === e.actor_user_id)?.full_name ?? null,
      }));
    return reply(rows);
  }

  // Applicant update fields
  if (sql.startsWith("UPDATE sehatlink.hospital_application SET facility_name=$2")) {
    const a = dbState.applications.find(x => x.application_id === params[0])!;
    const setPart = sql.slice("UPDATE sehatlink.hospital_application SET ".length, sql.indexOf(" WHERE application_id=$1"));
    for (const assignment of setPart.split(",")) {
      const [col, valExpr] = assignment.split("=").map(s => s.trim());
      if (valExpr?.startsWith("$")) a[col] = params[Number(valExpr.slice(1)) - 1];
      else if (valExpr === "NULL") a[col] = null;
      else if (valExpr === "0") a[col] = 0;
    }
    a.updated_at = new Date();
    return reply([]);
  }

  // Submit
  if (sql.startsWith("UPDATE sehatlink.hospital_application SET status='Pending Review'")) {
    const a = dbState.applications.find(x => x.application_id === params[0])!;
    a.status = "Pending Review";
    a.submitted_at = a.submitted_at ?? new Date();
    a.decision_reason = null;
    a.updated_at = new Date();
    return reply([]);
  }

  // System admin queue queries
  if (sql.includes("FROM sehatlink.hospital_application a LEFT JOIN sehatlink.app_user r ON r.user_id=a.reviewer_user_id")) {
    const isMock = params[0];
    const rows = dbState.applications
      .filter(a => a.is_mock === isMock && a.status !== "Draft")
      .map(a => ({
        reference_no: a.reference_no,
        facility_name: a.facility_name,
        facility_type: a.facility_type,
        city: a.city,
        status: a.status,
        submitted_at: a.submitted_at,
        shcc_license_status: a.shcc_license_status,
        shcc_verification_status: a.shcc_verification_status,
        pmdc_verification_status: a.pmdc_verification_status,
        reviewer_name: dbState.users.find(u => u.user_id === a.reviewer_user_id)?.full_name ?? null,
      }));
    return reply(rows);
  }
  if (sql.startsWith("SELECT count(*)::int AS n FROM sehatlink.hospital_application a")) {
    const n = dbState.applications.filter(a => a.is_mock === params[0] && a.status !== "Draft").length;
    return reply([{ n }]);
  }
  if (sql.startsWith("SELECT status,count(*)::int AS n FROM sehatlink.hospital_application")) {
    const map = new Map<string, number>();
    for (const a of dbState.applications.filter(x => x.is_mock === params[0] && x.status !== "Draft")) {
      map.set(a.status, (map.get(a.status) || 0) + 1);
    }
    return reply([...map.entries()].map(([status, n]) => ({ status, n })));
  }

  // System admin detail buildDetail
  if (sql.includes("LEFT JOIN sehatlink.app_user sv ON sv.user_id=a.shcc_verified_by")) {
    const [ref, isMock] = params;
    const a = dbState.applications.find(x => x.reference_no === ref && x.is_mock === isMock && x.status !== "Draft");
    if (!a) return reply([]);
    const uname = (id: number | null) => dbState.users.find(u => u.user_id === id)?.full_name ?? null;
    return reply([
      {
        ...formatApplicationFields(a),
        application_id: a.application_id,
        rep_email_verified_at: a.rep_email_verified_at,
        decision_reason: a.decision_reason,
        approval_override_reason: a.approval_override_reason,
        approved_at: a.approved_at,
        rejected_at: a.rejected_at,
        review_started_at: a.review_started_at,
        facility_resolution: a.facility_resolution,
        matched_facility_id: a.matched_facility_id,
        activated_facility_id: a.activated_facility_id,
        activated_at: a.activated_at,
        shcc_verification_status: a.shcc_verification_status,
        shcc_verification_source: a.shcc_verification_source,
        shcc_verified_on: a.shcc_verified_on,
        shcc_verification_notes: a.shcc_verification_notes,
        shcc_verification_updated_at: a.shcc_verification_updated_at,
        shcc_verified_by: uname(a.shcc_verified_by),
        pmdc_verification_status: a.pmdc_verification_status,
        pmdc_verification_source: a.pmdc_verification_source,
        pmdc_verified_on: a.pmdc_verified_on,
        pmdc_verification_notes: a.pmdc_verification_notes,
        pmdc_verification_updated_at: a.pmdc_verification_updated_at,
        pmdc_verified_by: uname(a.pmdc_verified_by),
        reviewer_name: uname(a.reviewer_user_id),
        approved_by_name: uname(a.approved_by),
        rep_email_has_account: dbState.users.some(u => u.email.toLowerCase() === a.rep_email.toLowerCase()),
      },
    ]);
  }

  // Facility candidates
  if (sql.includes("FROM sehatlink.healthcare_facility f WHERE ($2::text IS NULL")) {
    const [fname, q] = params;
    const rows = dbState.facilities
      .filter(f =>
        q ? f.facility_name.toLowerCase().includes(String(q).toLowerCase()) : normAlnumLower(f.facility_name) === normAlnumLower(fname),
      )
      .map(f => ({
        ...f,
        has_admin: dbState.staff.some(
          s =>
            s.facility_id === f.facility_id &&
            s.is_authorized &&
            dbState.users.some(u => u.user_id === s.user_id && u.is_active && roleNameOf(u.role_id) === "HOSPITAL_ADMIN"),
        ),
      }));
    return reply(rows);
  }

  // Reviewer transitions
  if (sql.startsWith("UPDATE sehatlink.hospital_application SET status='Under Verification'")) {
    const a = dbState.applications.find(x => x.application_id === params[0])!;
    a.status = "Under Verification";
    a.reviewer_user_id = params[1];
    a.review_started_at = new Date();
    a.updated_at = new Date();
    return reply([]);
  }
  if (sql.startsWith("UPDATE sehatlink.hospital_application SET shcc_verification_status=$2")) {
    const a = dbState.applications.find(x => x.application_id === params[0])!;
    a.shcc_verification_status = params[1];
    a.shcc_verification_source = params[2];
    a.shcc_verified_on = params[3];
    a.shcc_verification_notes = params[4];
    a.shcc_verified_by = params[5];
    a.shcc_verification_updated_at = new Date();
    return reply([]);
  }
  if (sql.startsWith("UPDATE sehatlink.hospital_application SET pmdc_verification_status=$2")) {
    const a = dbState.applications.find(x => x.application_id === params[0])!;
    a.pmdc_verification_status = params[1];
    a.pmdc_verification_source = params[2];
    a.pmdc_verified_on = params[3];
    a.pmdc_verification_notes = params[4];
    a.pmdc_verified_by = params[5];
    a.pmdc_verification_updated_at = new Date();
    return reply([]);
  }
  if (sql.startsWith("UPDATE sehatlink.hospital_application SET status='Additional Information Required'")) {
    const a = dbState.applications.find(x => x.application_id === params[0])!;
    a.status = "Additional Information Required";
    a.decision_reason = params[1];
    a.updated_at = new Date();
    return reply([]);
  }
  if (sql.startsWith("UPDATE sehatlink.hospital_application SET access_token_hash=$2 WHERE application_id=$1")) {
    const a = dbState.applications.find(x => x.application_id === params[0])!;
    a.access_token_hash = Buffer.from(params[1]);
    return reply([]);
  }

  // Approval checks
  if (sql.startsWith("SELECT 1 FROM sehatlink.app_user WHERE lower(email)=lower($1)")) {
    return reply(dbState.users.some(u => u.email.toLowerCase() === String(params[0]).toLowerCase()) ? [{ ok: 1 }] : []);
  }
  if (sql.startsWith("SELECT facility_id FROM sehatlink.healthcare_facility WHERE lower(regexp_replace")) {
    const [fname, city] = params;
    const dup = dbState.facilities.find(
      f => normAlnumLower(f.facility_name) === normAlnumLower(fname) && normAlnumLower(f.city) === normAlnumLower(city),
    );
    return dup ? reply([{ facility_id: dup.facility_id }]) : reply([]);
  }
  if (sql.startsWith("UPDATE sehatlink.hospital_application SET status='Approved'")) {
    const a = dbState.applications.find(x => x.application_id === params[0])!;
    a.status = "Approved";
    a.approved_at = new Date();
    a.approved_by = params[1];
    a.facility_resolution = params[2];
    a.matched_facility_id = params[3];
    a.approval_override_reason = params[4];
    a.decision_reason = null;
    a.updated_at = new Date();
    return reply([]);
  }
  if (sql.startsWith("UPDATE sehatlink.hospital_application SET status='Rejected'")) {
    const a = dbState.applications.find(x => x.application_id === params[0])!;
    a.status = "Rejected";
    a.rejected_at = new Date();
    a.decision_reason = params[1];
    a.reviewer_user_id = a.reviewer_user_id ?? params[2];
    return reply([]);
  }

  // Invitations
  if (sql.includes("FROM sehatlink.hospital_admin_invitation i JOIN sehatlink.app_user u ON u.user_id=i.issued_by")) {
    const rows = dbState.invitations
      .filter(i => i.application_id === params[0])
      .map(i => ({
        ...i,
        issued_by: dbState.users.find(u => u.user_id === i.issued_by)?.full_name ?? "Admin",
      }));
    return reply(rows);
  }
  if (sql.startsWith("UPDATE sehatlink.hospital_admin_invitation SET revoked_at=NOW()")) {
    for (const i of dbState.invitations) {
      if (i.application_id === params[0] && !i.consumed_at && !i.revoked_at) i.revoked_at = new Date();
    }
    return reply([]);
  }
  if (sql.startsWith("INSERT INTO sehatlink.hospital_admin_invitation(")) {
    dbState.invitations.push({
      invitation_id: dbState.nextInviteId++,
      application_id: params[0],
      token_hash: Buffer.from(params[1]),
      invited_email: params[2],
      issued_by: params[3],
      created_at: new Date(),
      expires_at: new Date(params[4]),
      consumed_at: null,
      consumed_by_user_id: null,
      revoked_at: null,
    });
    return reply([]);
  }
  if (sql.startsWith("UPDATE sehatlink.hospital_application SET status='Invitation Sent'")) {
    const a = dbState.applications.find(x => x.application_id === params[0])!;
    a.status = "Invitation Sent";
    a.updated_at = new Date();
    return reply([]);
  }
  if (sql.includes("FROM sehatlink.hospital_admin_invitation i JOIN sehatlink.hospital_application a USING(application_id)")) {
    const [tokenHash, isMock] = params;
    const inv = dbState.invitations.find(
      i => bufEq(i.token_hash, tokenHash) && !i.consumed_at && !i.revoked_at && i.expires_at > new Date(),
    );
    if (!inv) return reply([]);
    const a = dbState.applications.find(
      x =>
        x.application_id === inv.application_id &&
        x.status === "Invitation Sent" &&
        x.activated_user_id == null &&
        x.is_mock === isMock &&
        inv.invited_email.toLowerCase() === x.rep_email.toLowerCase() &&
        Boolean(x.rep_email_verified_at),
    );
    if (!a) return reply([]);
    return reply([
      {
        invitation_id: inv.invitation_id,
        application_id: a.application_id,
        invited_email: inv.invited_email,
        expires_at: inv.expires_at,
        reference_no: a.reference_no,
        status: a.status,
        facility_name: a.facility_name,
        facility_type: a.facility_type,
        address: a.address,
        city: a.city,
        district: a.district,
        province: a.province,
        facility_phone: a.phone,
        facility_email: a.email,
        website: a.website,
        latitude: a.latitude,
        longitude: a.longitude,
        rep_name: a.rep_name,
        rep_designation: a.rep_designation,
        rep_email: a.rep_email,
        rep_phone: a.rep_phone,
        facility_resolution: a.facility_resolution,
        matched_facility_id: a.matched_facility_id,
        activated_user_id: a.activated_user_id,
        shcc_verification_status: a.shcc_verification_status,
        is_mock: a.is_mock,
      },
    ]);
  }
  if (sql.startsWith("SELECT 'REG-' || lpad(nextval")) {
    const id = `REG-${String(dbState.nextFacilitySeq++).padStart(6, "0")}`;
    return reply([{ facility_id: id }]);
  }
  if (sql.startsWith("INSERT INTO sehatlink.healthcare_facility(")) {
    dbState.facilities.push({
      facility_id: params[0],
      facility_name: params[1],
      facility_type: params[2],
      province: params[3],
      city: params[4],
      district: params[5],
      area: null,
      address: params[6],
      phone: params[7],
      email: params[8],
      website: params[9],
      latitude: params[10],
      longitude: params[11],
      verification_status: params[12],
      is_mock: params[13],
    });
    return reply([]);
  }
  if (sql.startsWith("INSERT INTO sehatlink.app_user(role_id,full_name,email,phone,password_hash,is_active,is_mock)")) {
    const user: UserRow = {
      user_id: dbState.nextUserId++,
      role_id: params[0],
      full_name: params[1],
      email: params[2],
      phone: params[3],
      password_hash: params[4],
      is_active: true,
      is_mock: params[5],
      created_at: new Date(),
    };
    dbState.users.push(user);
    return reply([{ user_id: user.user_id, full_name: user.full_name, email: user.email, is_mock: user.is_mock }]);
  }
  if (sql.startsWith("INSERT INTO sehatlink.hospital_staff(user_id,facility_id,designation,employee_code,is_authorized)")) {
    const s: StaffRow = {
      staff_id: dbState.nextStaffId++,
      user_id: params[0],
      facility_id: params[1],
      designation: params[2],
      employee_code: params[3],
      is_authorized: true,
      created_at: new Date(),
    };
    dbState.staff.push(s);
    return reply([{ staff_id: s.staff_id }]);
  }
  if (sql.startsWith("UPDATE sehatlink.hospital_admin_invitation SET consumed_at=NOW()")) {
    const inv = dbState.invitations.find(i => i.invitation_id === params[0])!;
    inv.consumed_at = new Date();
    inv.consumed_by_user_id = params[1];
    return reply([]);
  }
  if (sql.startsWith("UPDATE sehatlink.hospital_application SET status='Activated'")) {
    const a = dbState.applications.find(x => x.application_id === params[0])!;
    a.status = "Activated";
    a.activated_user_id = params[1];
    a.activated_facility_id = params[2];
    a.activated_at = new Date();
    return reply([]);
  }

  throw new Error(`Unhandled simulated SQL: ${sql}`);
}

import { pool } from "../src/config/db";
mock.method(pool, "query", (sql: string, params?: any[]) => simulateQuery(sql, params));
mock.method(pool, "connect", async () => ({
  query: (sql: string, params?: any[]) => simulateQuery(sql, params),
  release: () => undefined,
}) as any);

import app from "../src/app";

/* ---------- Cookie-aware HTTP client helper ---------- */

class TestSessionClient {
  cookies = new Map<string, string>();
  constructor(private baseUrl: string) {}

  private applySetCookies(headers: Headers) {
    const setCookies = (headers as any).getSetCookie ? (headers as any).getSetCookie() : [];
    for (const raw of setCookies as string[]) {
      const first = raw.split(";")[0];
      const eq = first.indexOf("=");
      if (eq > 0) {
        const name = first.slice(0, eq).trim();
        const val = decodeURIComponent(first.slice(eq + 1).trim());
        if (!val || raw.includes("Max-Age=0") || raw.includes("Expires=Thu, 01 Jan 1970")) this.cookies.delete(name);
        else this.cookies.set(name, val);
      }
    }
  }

  async request(path: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers || {});
    if (this.cookies.size > 0) {
      headers.set(
        "Cookie",
        [...this.cookies.entries()].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("; "),
      );
    }
    const csrf = this.cookies.get("sehatlink_csrf");
    if (csrf && init.method && !["GET", "HEAD", "OPTIONS"].includes(init.method.toUpperCase()) && !headers.has("x-csrf-token")) {
      headers.set("x-csrf-token", csrf);
    }
    const res = await fetch(`${this.baseUrl}${path}`, { ...init, headers });
    this.applySetCookies(res.headers);
    return res;
  }
}

test("end-to-end hospital registration, manual verification, invitation activation, RBAC and patient auth compatibility", async () => {
  // Seed accounts: SYSTEM_ADMIN, an existing HOSPITAL_ADMIN at KHI-0002, an unverified PATIENT, and a verified PATIENT.
  const sysPass = "SystemAdmin-Pass-2026!";
  const otherHospPass = "OtherHospital-Pass-2026!";
  const patientPass = "VerifiedPatient-Pass-2026!";

  const sysAdmin: UserRow = {
    user_id: 1,
    role_id: 4,
    full_name: "SehatLink Lead Verifier",
    email: "verifier@sehatlink.test",
    phone: "+923001112233",
    password_hash: await bcrypt.hash(sysPass, 10),
    is_active: true,
    is_mock: true,
    created_at: new Date(),
  };
  const otherAdmin: UserRow = {
    user_id: 2,
    role_id: 2,
    full_name: "Existing Hospital Admin",
    email: "admin@hassanhospital.test",
    phone: "+923004445566",
    password_hash: await bcrypt.hash(otherHospPass, 10),
    is_active: true,
    is_mock: true,
    created_at: new Date(),
  };
  const unverifiedPatient: UserRow = {
    user_id: 3,
    role_id: 1,
    full_name: "Unverified Patient",
    email: "unverified.patient@example.test",
    phone: "+923007778899",
    password_hash: await bcrypt.hash(patientPass, 10),
    is_active: true,
    is_mock: true,
    created_at: new Date(),
  };
  const verifiedPatient: UserRow = {
    user_id: 4,
    role_id: 1,
    full_name: "Ayesha Patient",
    email: "ayesha.patient@example.test",
    phone: "+923009990011",
    password_hash: await bcrypt.hash(patientPass, 10),
    is_active: true,
    is_mock: true,
    created_at: new Date(),
  };

  dbState.users.push(sysAdmin, otherAdmin, unverifiedPatient, verifiedPatient);
  dbState.staff.push({
    staff_id: 10,
    user_id: otherAdmin.user_id,
    facility_id: "KHI-0002",
    designation: "Medical Director",
    employee_code: "ADM-01",
    is_authorized: true,
    created_at: new Date(),
  });
  dbState.patients.set(unverifiedPatient.user_id, 501);
  dbState.patientSecurity.set(unverifiedPatient.user_id, { email_verified_at: null, phone_verified_at: null });
  dbState.patients.set(verifiedPatient.user_id, 502);
  dbState.patientSecurity.set(verifiedPatient.user_id, { email_verified_at: new Date(), phone_verified_at: null });

  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}/api`;

  try {
    /* ===== Scenario 15: Existing patient login, refresh, logout & mobile compatibility ===== */
    const patientClient = new TestSessionClient(baseUrl);

    const unverifiedRes = await patientClient.request("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: unverifiedPatient.email, password: patientPass }),
    });
    assert.equal(unverifiedRes.status, 403);
    assert.equal(((await unverifiedRes.json()) as any).code, "EMAIL_NOT_VERIFIED");

    const patLogin = await patientClient.request("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: verifiedPatient.email, password: patientPass }),
    });
    assert.equal(patLogin.status, 200);
    assert.ok(patientClient.cookies.get("sehatlink_access"));
    assert.ok(patientClient.cookies.get("sehatlink_refresh"));
    assert.ok(patientClient.cookies.get("sehatlink_csrf"));

    const patMe = await patientClient.request("/auth/me");
    assert.equal(patMe.status, 200);
    assert.equal(((await patMe.json()) as any).data.patient_id, 502);

    const oldRefresh = patientClient.cookies.get("sehatlink_refresh");
    const patRefresh = await patientClient.request("/auth/refresh", { method: "POST" });
    assert.equal(patRefresh.status, 200);
    assert.notEqual(patientClient.cookies.get("sehatlink_refresh"), oldRefresh);

    const patLogout = await patientClient.request("/auth/logout", { method: "POST" });
    assert.equal(patLogout.status, 200);
    const patMeAfterLogout = await patientClient.request("/auth/me");
    assert.equal(patMeAfterLogout.status, 401);

    // Mobile token contract preserved
    const mobileLogin = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-client-type": "mobile" },
      body: JSON.stringify({ email: verifiedPatient.email, password: patientPass }),
    });
    assert.equal(mobileLogin.status, 200);
    const mobileBody: any = await mobileLogin.json();
    assert.ok(mobileBody.access_token);
    assert.ok(mobileBody.refresh_token);

    /* ===== Scenarios 1, 2, 3, 4: Hospital application draft, document validation, submission & email notifications ===== */
    const applicantPayload = {
      facility_name: "Clifton Heart & General Hospital",
      facility_type: "Specialty Hospital",
      address: "Plot 14-C, Block 5, Clifton",
      city: "Karachi",
      district: "Karachi South",
      province: "Sindh",
      phone: "+92 21 35861234",
      email: "contact@cliftonheart.test",
      website: "https://cliftonheart.test",
      latitude: 24.8138,
      longitude: 67.0304,
      shcc_number: "SHCC/KHI/2026/7741",
      shcc_license_category: "Specialty Cardiac & General Hospital",
      shcc_license_status: "Regular License",
      shcc_issue_date: "2025-03-10",
      shcc_expiry_date: "2028-03-09",
      cmo_name: "Dr. Tariq Mehmood",
      cmo_designation: "Chief Medical Officer",
      pmdc_number: "39402-S",
      cmo_phone: "+92 300 8112233",
      cmo_email: "cmo@cliftonheart.test",
      rep_name: "Zainab Farooq",
      rep_designation: "Hospital Administrator",
      rep_email: "zainab.farooq@cliftonheart.test",
      rep_phone: "+92 321 4455667",
      accept_terms: true,
    };

    const createRes = await fetch(`${baseUrl}/hospital-registration/applications`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(applicantPayload),
    });
    assert.equal(createRes.status, 201);
    const created = ((await createRes.json()) as any).data;
    assert.match(created.reference_no, /^SLH-\d{4}-[A-Z0-9]{8}$/);
    const ref: string = created.reference_no;
    let applicantToken: string = created.access_token;

    // Scenario 2: Invalid signature & oversized documents are rejected
    const fakePdfRes = await fetch(
      `${baseUrl}/hospital-registration/applications/${ref}/documents?document_type=SHCC_CERTIFICATE`,
      {
        method: "POST",
        headers: {
          "x-application-token": applicantToken,
          "Content-Type": "application/pdf",
          "X-File-Name": "forged.pdf",
        },
        body: Buffer.from("NOT_A_PDF_HEADER"),
      },
    );
    assert.equal(fakePdfRes.status, 400);

    const oversizedBody = new Uint8Array(10 * 1024 * 1024 + 512);
    oversizedBody.set(Buffer.from("%PDF-1.7 "));
    const oversizedRes = await fetch(
      `${baseUrl}/hospital-registration/applications/${ref}/documents?document_type=SHCC_CERTIFICATE`,
      {
        method: "POST",
        headers: {
          "x-application-token": applicantToken,
          "Content-Type": "application/pdf",
          "X-File-Name": "huge.pdf",
        },
        body: oversizedBody,
      },
    );
    assert.equal(oversizedRes.status, 413);

    // Representative email OTP verification via SMTP
    sentEmails.length = 0;
    const otpReq = await fetch(`${baseUrl}/hospital-registration/applications/${ref}/email-verification/request`, {
      method: "POST",
      headers: { "x-application-token": applicantToken },
    });
    assert.equal(otpReq.status, 200);
    assert.equal(sentEmails.length, 1);
    const otpMatch = sentEmails[0].text.match(/Code:\s*(\d{6})/);
    assert.ok(otpMatch, "Expected 6-digit OTP in verification email");

    const otpConfirm = await fetch(`${baseUrl}/hospital-registration/applications/${ref}/email-verification/confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-application-token": applicantToken },
      body: JSON.stringify({ code: otpMatch![1] }),
    });
    assert.equal(otpConfirm.status, 200);

    // Upload valid required PDFs into private blob storage
    const validPdf = new Uint8Array(Buffer.from("%PDF-1.7 synthetic regulatory document payload"));
    for (const [docType, fileName] of [
      ["SHCC_CERTIFICATE", "shcc-license.pdf"],
      ["PMDC_CERTIFICATE", "pmdc-cmo.pdf"],
      ["AUTHORIZATION_PROOF", "board-authority.pdf"],
    ] as const) {
      const up = await fetch(
        `${baseUrl}/hospital-registration/applications/${ref}/documents?document_type=${docType}`,
        {
          method: "POST",
          headers: {
            "x-application-token": applicantToken,
            "Content-Type": "application/pdf",
            "X-File-Name": fileName,
          },
          body: validPdf,
        },
      );
      assert.equal(up.status, 201);
    }
    assert.equal(storedBlobs.size, 3);

    // Submit application
    sentEmails.length = 0;
    const submitRes = await fetch(`${baseUrl}/hospital-registration/applications/${ref}/submit`, {
      method: "POST",
      headers: { "x-application-token": applicantToken },
    });
    assert.equal(submitRes.status, 200);
    const submitData = ((await submitRes.json()) as any).data;
    assert.equal(submitData.status, "Pending Review");
    assert.equal(submitData.verification_team_notified, true);
    assert.equal(submitData.confirmation_email_sent, true);

    // Scenario 4: Verification team notified with reference & review link and ZERO attachments
    const teamMail = sentEmails.find(m => m.to === "verification-team@sehatlink.test");
    assert.ok(teamMail, "Verification team must receive notification email");
    assert.match(teamMail!.subject, new RegExp(ref));
    assert.match(teamMail!.text, new RegExp(`/admin/applications/${ref}`));
    assert.equal(teamMail!.attachments, undefined);

    // Duplicate SHCC number is blocked with 409
    const dupRes = await fetch(`${baseUrl}/hospital-registration/applications`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...applicantPayload, facility_name: "Different Hospital Name", rep_email: "other@test.pk" }),
    });
    assert.equal(dupRes.status, 409);

    /* ===== Scenarios 5 & 6: Public applicants and HOSPITAL_ADMIN cannot access SYSTEM_ADMIN endpoints ===== */
    const unauthAdminRes = await fetch(`${baseUrl}/system-admin/hospital-applications`);
    assert.equal(unauthAdminRes.status, 401);

    const otherHospClient = new TestSessionClient(baseUrl);
    const hospLogin = await otherHospClient.request("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: otherAdmin.email, password: otherHospPass }),
    });
    assert.equal(hospLogin.status, 200);

    const forbiddenAdminQueue = await otherHospClient.request("/system-admin/hospital-applications");
    assert.equal(forbiddenAdminQueue.status, 403);
    const forbiddenAdminApprove = await otherHospClient.request(`/system-admin/hospital-applications/${ref}/start-verification`, {
      method: "POST",
    });
    assert.equal(forbiddenAdminApprove.status, 403);
    assert.ok(dbState.audits.some(a => a.action === "SYSTEM_ADMIN_ACCESS_DENIED" && a.outcome === "Denied"));

    /* ===== Scenarios 7, 8, 9: SYSTEM_ADMIN review, independent SHCC/PMDC findings, internal notes & info request ===== */
    const sysClient = new TestSessionClient(baseUrl);
    const sysLogin = await sysClient.request("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: sysAdmin.email, password: sysPass }),
    });
    assert.equal(sysLogin.status, 200);

    const queueRes = await sysClient.request("/system-admin/hospital-applications");
    assert.equal(queueRes.status, 200);
    const queueBody: any = await queueRes.json();
    assert.equal(queueBody.total, 1);
    assert.equal(queueBody.data[0].reference_no, ref);

    // Move to Under Verification
    const startVer = await sysClient.request(`/system-admin/hospital-applications/${ref}/start-verification`, {
      method: "POST",
    });
    assert.equal(startVer.status, 200);

    // Scenario 8: Record SHCC as Verified while PMDC stays Pending (independent of each other and overall status!)
    const today = new Date().toISOString().slice(0, 10);
    const shccRes = await sysClient.request(`/system-admin/hospital-applications/${ref}/verification/shcc`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        result: "Verified",
        source: "SHCC Online Licensed HCE Register",
        verified_on: today,
        notes: "License number SHCC/KHI/2026/7741 active through 2028.",
      }),
    });
    assert.equal(shccRes.status, 200);
    const afterShcc = ((await shccRes.json()) as any).data.application;
    assert.equal(afterShcc.shcc_verification_status, "Verified");
    assert.equal(afterShcc.pmdc_verification_status, "Pending");
    assert.equal(afterShcc.status, "Under Verification");

    // Add internal reviewer note and confirm public applicant CANNOT see it
    const noteRes = await sysClient.request(`/system-admin/hospital-applications/${ref}/notes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note: "CONFIDENTIAL_INTERNAL_REVIEWER_NOTE_DO_NOT_EXPOSE" }),
    });
    assert.equal(noteRes.status, 200);

    const publicStatusCheck = await fetch(`${baseUrl}/hospital-registration/applications/${ref}`, {
      headers: { "x-application-token": applicantToken },
    });
    assert.equal(publicStatusCheck.status, 200);
    const publicJsonText = JSON.stringify(await publicStatusCheck.json());
    assert.doesNotMatch(publicJsonText, /CONFIDENTIAL_INTERNAL_REVIEWER_NOTE_DO_NOT_EXPOSE/);
    assert.doesNotMatch(publicJsonText, /shcc_verification_notes/);

    // Preview private document as SYSTEM_ADMIN
    const detailData = ((await (await sysClient.request(`/system-admin/hospital-applications/${ref}`)).json()) as any).data;
    const firstDocId = detailData.documents[0].id;
    const docStreamRes = await sysClient.request(`/system-admin/hospital-applications/${ref}/documents/${firstDocId}`);
    assert.equal(docStreamRes.status, 200);
    assert.equal(docStreamRes.headers.get("content-type"), "application/pdf");

    // Scenario 9: Request additional information -> applicant updates & resubmits
    sentEmails.length = 0;
    const reqInfoRes = await sysClient.request(`/system-admin/hospital-applications/${ref}/request-info`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Please confirm the PMDC certificate renewal date on page 2." }),
    });
    assert.equal(reqInfoRes.status, 200);
    const infoMail = sentEmails.find(m => m.to === applicantPayload.rep_email);
    assert.ok(infoMail);
    const tokenInMail = infoMail!.text.match(/token=([A-Za-z0-9_-]+)/);
    assert.ok(tokenInMail, "Expected updated access token in information-request email");
    applicantToken = decodeURIComponent(tokenInMail![1]);

    const resubmitRes = await fetch(`${baseUrl}/hospital-registration/applications/${ref}/submit`, {
      method: "POST",
      headers: { "x-application-token": applicantToken },
    });
    assert.equal(resubmitRes.status, 200);

    // Re-claim Under Verification and mark PMDC Verified
    await sysClient.request(`/system-admin/hospital-applications/${ref}/start-verification`, { method: "POST" });
    const pmdcRes = await sysClient.request(`/system-admin/hospital-applications/${ref}/verification/pmdc`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        result: "Verified",
        source: "PMDC Online Doctor Verification Register",
        verified_on: today,
        notes: "Dr. Tariq Mehmood registration 39402-S active.",
      }),
    });
    assert.equal(pmdcRes.status, 200);

    /* ===== Scenarios 10, 11, 12, 13, 14: Approval, invitation expiry, single-use activation & facility isolation ===== */
    const approveRes = await sysClient.request(`/system-admin/hospital-applications/${ref}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ facility_resolution: { mode: "create" } }),
    });
    assert.equal(approveRes.status, 200);
    assert.equal(((await approveRes.json()) as any).data.application.status, "Approved");

    // Issue first invitation, then force it expired in DB to verify Scenario 11
    sentEmails.length = 0;
    const inviteRes1 = await sysClient.request(`/system-admin/hospital-applications/${ref}/invitation`, {
      method: "POST",
    });
    assert.equal(inviteRes1.status, 200);
    const inviteMail1 = sentEmails.find(m => m.to === applicantPayload.rep_email)!;
    const expiredToken = decodeURIComponent(inviteMail1.text.match(/#token=([A-Za-z0-9_-]+)/)![1]);
    // Verify plaintext token is NEVER stored in DB
    assert.notEqual(dbState.invitations[0].token_hash.toString("utf8"), expiredToken);
    dbState.invitations[0].expires_at = new Date(Date.now() - 60_000);

    const expiredInspect = await fetch(`${baseUrl}/hospital-registration/invitations/inspect`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: expiredToken }),
    });
    assert.equal(expiredInspect.status, 404);

    // Reissue fresh valid invitation
    sentEmails.length = 0;
    const inviteRes2 = await sysClient.request(`/system-admin/hospital-applications/${ref}/invitation`, {
      method: "POST",
    });
    assert.equal(inviteRes2.status, 200);
    const inviteMail2 = sentEmails.find(m => m.to === applicantPayload.rep_email)!;
    const validInviteToken = decodeURIComponent(inviteMail2.text.match(/#token=([A-Za-z0-9_-]+)/)![1]);

    const validInspect = await fetch(`${baseUrl}/hospital-registration/invitations/inspect`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: validInviteToken }),
    });
    assert.equal(validInspect.status, 200);

    // Scenario 13: Activate initial HOSPITAL_ADMIN account
    const newAdminPassword = "CliftonHeart-Admin-2026!";
    const activateRes = await fetch(`${baseUrl}/hospital-registration/invitations/activate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: validInviteToken,
        full_name: "Zainab Farooq",
        phone: "+92 321 4455667",
        password: newAdminPassword,
        confirm_password: newAdminPassword,
        accept_terms: true,
      }),
    });
    assert.equal(activateRes.status, 201);

    const createdAdminsForEmail = dbState.users.filter(u => u.email === applicantPayload.rep_email);
    assert.equal(createdAdminsForEmail.length, 1, "Must create exactly one administrator user");
    const createdFacilities = dbState.facilities.filter(f => f.facility_name === applicantPayload.facility_name);
    assert.equal(createdFacilities.length, 1, "Must create exactly one facility record");
    const newFacilityId = createdFacilities[0].facility_id;

    // Scenario 12: Reusing the consumed invitation is rejected
    const reuseRes = await fetch(`${baseUrl}/hospital-registration/invitations/activate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: validInviteToken,
        full_name: "Duplicate Attempt",
        phone: "+92 321 4455667",
        password: newAdminPassword,
        confirm_password: newAdminPassword,
        accept_terms: true,
      }),
    });
    assert.equal(reuseRes.status, 404);

    // Scenario 14: New HOSPITAL_ADMIN logs in via cookie + CSRF and sees ONLY their own facility
    const newAdminClient = new TestSessionClient(baseUrl);
    const newAdminLogin = await newAdminClient.request("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: applicantPayload.rep_email, password: newAdminPassword }),
    });
    assert.equal(newAdminLogin.status, 200);

    const hospMeRes = await newAdminClient.request("/hospital/me");
    assert.equal(hospMeRes.status, 200);
    const hospMe = ((await hospMeRes.json()) as any).data;
    assert.equal(hospMe.facility_id, newFacilityId);
    assert.equal(hospMe.facility_name, applicantPayload.facility_name);
    assert.notEqual(hospMe.facility_id, "KHI-0002");

    const ownStaffRes = await newAdminClient.request("/hospital/staff");
    assert.equal(ownStaffRes.status, 200);
    const ownStaff = ((await ownStaffRes.json()) as any).data;
    assert.equal(ownStaff.length, 1);
    assert.equal(ownStaff[0].email, applicantPayload.rep_email);

    // And the newly activated HOSPITAL_ADMIN still cannot access SYSTEM_ADMIN routes
    const newAdminToSys = await newAdminClient.request("/system-admin/hospital-applications");
    assert.equal(newAdminToSys.status, 403);
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
