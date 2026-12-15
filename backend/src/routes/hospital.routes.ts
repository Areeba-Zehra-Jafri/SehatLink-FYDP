import { Router, Response, NextFunction, raw } from "express";
import { pool } from "../config/db";
import { z } from "zod";
import { randomBytes, randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import {
  deleteMedicalDocument,
  uploadMedicalDocument,
  validateMedicalDocument,
  readMedicalDocument,
} from "../services/medical-record-storage.service";
import { authorizeHospitalRecord, writeMedicalRecordAudit } from "../services/medical-record-access.service";

import {
  authenticate,
  isMockMode,
  requireCsrf,
  csrfForCookieSessions,
} from "../middleware/auth.middleware";
import {
  deleteHospitalLogo,
  readHospitalLogo,
  safeBlobErrorCode,
  uploadHospitalLogo,
  validateLogoFile,
} from "../services/blob-storage";
import { emailOtpDeliveryMode } from "../services/email-delivery";
import { hashToken, newOpaqueToken } from "../services/hospital-application";
import { buildHospitalDashboard } from "../services/hospital-dashboard.service";
import { doctorScheduleInputSchema as scheduleSchema, scheduleRange, schedulesOverlap } from "../services/hospital-schedules";
import { isReportStale, operationalReportInputSchema, operationalStaleHours } from "../services/hospital-operations";
import {
  HOSPITAL_PERMISSIONS,
  buildStaffInviteUrl,
  loadStaffPermissions,
  normalizePermissions,
  permissionArraySchema,
  requireHospitalPermission,
  sendStaffInvitationEmail,
  staffInvitationTtlHours,
  type AuthorizedHospitalRequest,
} from "../services/hospital-permissions";
import { identityLookupDigest, normalizePakistaniCnic } from "../services/identity-crypto";
import { validateReferralTransition, referralStatusValues, referralFacilityRole, writeReferralAudit } from "../services/referral-workflow";

const router = Router();
router.use((_req,res,next)=>{res.setHeader("Cache-Control","no-store, private");next();});
// Hospital portal sessions use httpOnly cookies, so every unsafe request needs CSRF validation.
router.use(csrfForCookieSessions);
const patientLinkAttempts=new Map<string,{count:number;resetAt:number}>();

const medicalUpload = (req: import("express").Request, res: Response, next: NextFunction) => {
  raw({ type: ["application/pdf", "image/jpeg", "image/png"], limit: "10mb" })(req, res, (error: any) => {
    if (error?.type === "entity.too.large") {
      res.status(413).json({ success: false, message: "Document exceeds the 10 MB limit" });
      return;
    }
    if (error) {
      res.status(400).json({ success: false, message: "Unable to read the uploaded document" });
      return;
    }
    next();
  });
};

const medicalUploadMetadata = z.object({
  patient_id: z.coerce.number().int().positive(),
  record_title: z.string().trim().min(2).max(250),
  record_category: z.enum(["Prescription", "Lab Report", "Medical Report", "Discharge Summary", "Other"]),
  record_date: z.iso.date().optional(),
  description: z.string().max(2000).optional(),
}).strict();

type HospitalRequest = AuthorizedHospitalRequest;

// Verify hospital staff authorization and load facility-scoped permissions

async function requireHospitalStaff(
  req: HospitalRequest,
  res: Response,
  next: NextFunction
) {
  const role = req.user?.role_name.toUpperCase();

  if (
    role !== "HOSPITAL_STAFF" &&
    role !== "HOSPITAL_ADMIN"
  ) {
    res.status(403).json({
      success: false,
      message: "Hospital staff access required"
    });
    return;
  }

  try {
    const result = await pool.query(
      `SELECT
          hs.staff_id,
          hs.facility_id
       FROM sehatlink.hospital_staff hs
       JOIN sehatlink.app_user u
         ON hs.user_id = u.user_id
       WHERE hs.user_id = $1
         AND hs.is_authorized = true
         AND u.is_active = true
         AND u.is_mock = $2`,
      [req.user!.user_id, isMockMode()]
    );

    if (result.rows.length !== 1) {
      res.status(403).json({
        success: false,
        message: "Hospital staff authorization required"
      });
      return;
    }

    const isAdmin = role === "HOSPITAL_ADMIN";
    const permissions = await loadStaffPermissions(result.rows[0].staff_id, isAdmin);
    req.staff = {
      staff_id: result.rows[0].staff_id,
      facility_id: result.rows[0].facility_id,
      is_admin: isAdmin,
      permissions,
    };
    next();

  } catch {
    res.status(500).json({
      success: false,
      message: "Unable to verify staff authorization"
    });
  }
}

function requireHospitalAdmin(req: HospitalRequest, res: Response, next: NextFunction) {
  if (req.user?.role_name.toUpperCase() !== "HOSPITAL_ADMIN") {
    res.status(403).json({ success: false, message: "Hospital administrator access required" });
    return;
  }
  next();
}

const staffSchema = z.object({
  full_name: z.string().trim().min(2).max(150),
  email: z.string().trim().email().max(250),
  phone: z.string().trim().min(7).max(30),
  designation: z.string().trim().min(2).max(150),
  employee_code: z.string().trim().min(1).max(50),
  department_id: z.number().int().positive().nullable().optional(),
  permissions: permissionArraySchema.optional(),
  role: z.literal("HOSPITAL_STAFF"),
}).strict();

const staffUpdateSchema = z.object({
  full_name: z.string().trim().min(2).max(150),
  phone: z.string().trim().min(7).max(30),
  designation: z.string().trim().min(2).max(150),
  employee_code: z.string().trim().min(1).max(50),
  department_id: z.number().int().positive().nullable().optional(),
  permissions: permissionArraySchema.optional(),
}).strict();

const staffPermissionsUpdateSchema = z.object({
  permissions: permissionArraySchema,
}).strict();

const staffStatusSchema = z.object({ is_active: z.boolean() }).strict();

const httpSourceUrl = z.union([
  z.string().trim().url().refine(value => ["http:", "https:"].includes(new URL(value).protocol), "Source URL must use HTTP or HTTPS"),
  z.literal(""),
]).nullable();
const departmentCreateSchema = z.union([
  z.object({
    department_id: z.coerce.number().int().positive(),
    source_url: httpSourceUrl.optional(),
  }).strict(),
  z.object({
    department_name: z.string().trim().min(2).max(150),
    description: z.string().trim().max(5000).optional(),
    source_url: httpSourceUrl.optional(),
  }).strict(),
]);
const departmentUpdateSchema = z.object({
  department_name: z.string().trim().min(2).max(150),
  description: z.string().trim().max(5000),
  source_url: httpSourceUrl,
}).strict();
const serviceAddSchema = z.union([
  z.object({
    service_id: z.coerce.number().int().positive(),
    source_url: httpSourceUrl.optional(),
  }).strict(),
  z.object({
    service_name: z.string().trim().min(2).max(150),
    description: z.string().trim().max(5000).optional(),
    source_url: httpSourceUrl.optional(),
  }).strict(),
]);
const serviceUpdateSchema = z.object({
  description: z.string().trim().max(5000),
  source_url: httpSourceUrl,
  operational_status: z.enum(["Available", "Limited", "Under Pressure", "Unavailable", "Unknown"]),
  total_capacity: z.number().int().min(0).nullable(),
  available_capacity: z.number().int().min(0).nullable(),
  notes: z.string().trim().max(2000).nullable(),
}).strict().refine(data => data.total_capacity === null || data.available_capacity === null || data.available_capacity <= data.total_capacity, {
  message: "Available capacity cannot exceed total capacity",
  path: ["available_capacity"],
});

// Hospital staff profile

router.get(
  "/me",
  authenticate,
  requireHospitalStaff,
  async (req: HospitalRequest, res) => {
    try {
      const result = await pool
        .query(
          `SELECT
              hs.staff_id,
              u.full_name,
              u.email,
              hs.designation,
              hs.employee_code,
              hs.department_id,
              d.department_name,
              hs.facility_id,
              f.facility_name,
              hs.is_authorized
           FROM sehatlink.hospital_staff hs
           JOIN sehatlink.app_user u
             ON hs.user_id = u.user_id
           JOIN sehatlink.healthcare_facility f
             ON hs.facility_id = f.facility_id
           LEFT JOIN sehatlink.department d
             ON d.department_id = hs.department_id
           WHERE hs.staff_id = $1
             AND hs.is_authorized = true
             AND u.is_active = true
             AND u.is_mock = $2`,
          [req.staff!.staff_id, isMockMode()],
        )
        .catch(async (err: any) => {
          if (err?.code !== "42703") throw err;
          return pool.query(
            `SELECT hs.staff_id, u.full_name, u.email, hs.designation, hs.employee_code,
                    hs.facility_id, f.facility_name, hs.is_authorized
             FROM sehatlink.hospital_staff hs
             JOIN sehatlink.app_user u ON hs.user_id = u.user_id
             JOIN sehatlink.healthcare_facility f ON hs.facility_id = f.facility_id
             WHERE hs.staff_id = $1 AND hs.is_authorized = true AND u.is_active = true AND u.is_mock = $2`,
            [req.staff!.staff_id, isMockMode()],
          );
        });

      if (result.rows.length !== 1) {
        res.status(403).json({
          success: false,
          message: "Staff access unavailable",
        });
        return;
      }

      res.json({
        success: true,
        data: {
          ...result.rows[0],
          permissions: req.staff!.permissions,
        },
      });
    } catch {
      res.status(500).json({
        success: false,
        message: "Unable to fetch staff profile",
      });
    }
  },
);

router.get("/dashboard", authenticate, requireHospitalStaff, async (req: HospitalRequest, res) => {
  try {
    const dashboard = await buildHospitalDashboard(req.staff!.facility_id, req.staff!.permissions);
    if (!dashboard) {
      res.status(404).json({ success: false, message: "Hospital facility not found" });
      return;
    }
    res.json({ success: true, data: dashboard });
  } catch {
    res.status(500).json({ success: false, message: "Unable to load hospital dashboard" });
  }
});

// Staff viewing requires STAFF_VIEW (or HOSPITAL_ADMIN); mutations require HOSPITAL_ADMIN.
router.get("/staff/permissions-catalog", authenticate, requireHospitalStaff, requireHospitalPermission("STAFF_VIEW"), (_req, res) => {
  res.json({ success: true, data: [...HOSPITAL_PERMISSIONS] });
});

router.get("/staff", authenticate, requireHospitalStaff, requireHospitalPermission("STAFF_VIEW"), async (req: HospitalRequest, res) => {
  try {
    const result = await pool
      .query(
        `SELECT hs.staff_id, u.user_id, u.full_name, u.email, u.phone,
                hs.designation, hs.employee_code, hs.department_id, d.department_name,
                hs.is_authorized, u.is_active, r.role_name, hs.created_at,
                COALESCE(
                  (SELECT array_agg(sp.permission_key ORDER BY sp.permission_key)
                   FROM sehatlink.hospital_staff_permission sp
                   WHERE sp.staff_id = hs.staff_id),
                  ARRAY[]::varchar[]
                ) AS permissions,
                inv.expires_at AS invitation_expires_at,
                inv.consumed_at AS invitation_consumed_at,
                CASE
                  WHEN UPPER(r.role_name) = 'HOSPITAL_ADMIN' THEN CASE WHEN u.is_active THEN 'Active' ELSE 'Inactive' END
                  WHEN u.is_active THEN 'Active'
                  WHEN inv.invitation_id IS NOT NULL AND inv.consumed_at IS NULL AND inv.expires_at > NOW() THEN 'Pending Activation'
                  WHEN inv.invitation_id IS NOT NULL AND inv.consumed_at IS NULL AND inv.expires_at <= NOW() THEN 'Invitation Expired'
                  ELSE 'Inactive'
                END AS account_state
         FROM sehatlink.hospital_staff hs
         JOIN sehatlink.app_user u ON u.user_id = hs.user_id
         JOIN sehatlink.role r ON r.role_id = u.role_id
         LEFT JOIN sehatlink.department d ON d.department_id = hs.department_id
         LEFT JOIN LATERAL (
           SELECT i.invitation_id, i.expires_at, i.consumed_at
           FROM sehatlink.hospital_staff_invitation i
           WHERE i.staff_id = hs.staff_id AND i.revoked_at IS NULL
           ORDER BY i.created_at DESC LIMIT 1
         ) inv ON true
         WHERE hs.facility_id = $1 AND u.is_mock = $2
         ORDER BY UPPER(r.role_name) = 'HOSPITAL_ADMIN' DESC, u.full_name, hs.staff_id`,
        [req.staff!.facility_id, isMockMode()],
      )
      .catch(async (err: any) => {
        if (err?.code !== "42P01" && err?.code !== "42703") throw err;
        return pool.query(
          `SELECT hs.staff_id, u.user_id, u.full_name, u.email, u.phone,
                  hs.designation, hs.employee_code, hs.is_authorized,
                  u.is_active, r.role_name, hs.created_at
           FROM sehatlink.hospital_staff hs
           JOIN sehatlink.app_user u ON u.user_id = hs.user_id
           JOIN sehatlink.role r ON r.role_id = u.role_id
           WHERE hs.facility_id = $1 AND u.is_mock = $2
           ORDER BY u.full_name, hs.staff_id`,
          [req.staff!.facility_id, isMockMode()],
        );
      });

    const rows = result.rows.map(row => ({
      ...row,
      permissions:
        String(row.role_name || "").toUpperCase() === "HOSPITAL_ADMIN"
          ? [...HOSPITAL_PERMISSIONS]
          : Array.isArray(row.permissions)
            ? row.permissions
            : [],
      account_state: row.account_state ?? (row.is_active ? "Active" : "Inactive"),
    }));
    res.json({ success: true, total: rows.length, data: rows });
  } catch {
    res.status(500).json({ success: false, message: "Unable to fetch hospital staff" });
  }
});

router.get("/staff/:id", authenticate, requireHospitalStaff, requireHospitalPermission("STAFF_VIEW"), async (req: HospitalRequest, res) => {
  const staffId = Number(req.params.id);
  if (!Number.isSafeInteger(staffId) || staffId <= 0) {
    res.status(400).json({ success: false, message: "Invalid staff ID" });
    return;
  }
  try {
    const result = await pool
      .query(
        `SELECT hs.staff_id, u.user_id, u.full_name, u.email, u.phone,
                hs.designation, hs.employee_code, hs.department_id, d.department_name,
                hs.is_authorized, u.is_active, r.role_name, hs.created_at,
                inv.expires_at AS invitation_expires_at,
                CASE
                  WHEN UPPER(r.role_name) = 'HOSPITAL_ADMIN' THEN CASE WHEN u.is_active THEN 'Active' ELSE 'Inactive' END
                  WHEN u.is_active THEN 'Active'
                  WHEN inv.invitation_id IS NOT NULL AND inv.consumed_at IS NULL AND inv.expires_at > NOW() THEN 'Pending Activation'
                  WHEN inv.invitation_id IS NOT NULL AND inv.consumed_at IS NULL AND inv.expires_at <= NOW() THEN 'Invitation Expired'
                  ELSE 'Inactive'
                END AS account_state
         FROM sehatlink.hospital_staff hs
         JOIN sehatlink.app_user u ON u.user_id = hs.user_id
         JOIN sehatlink.role r ON r.role_id = u.role_id
         LEFT JOIN sehatlink.department d ON d.department_id = hs.department_id
         LEFT JOIN LATERAL (
           SELECT i.invitation_id, i.expires_at, i.consumed_at
           FROM sehatlink.hospital_staff_invitation i
           WHERE i.staff_id = hs.staff_id AND i.revoked_at IS NULL
           ORDER BY i.created_at DESC LIMIT 1
         ) inv ON true
         WHERE hs.staff_id = $1 AND hs.facility_id = $2 AND u.is_mock = $3`,
        [staffId, req.staff!.facility_id, isMockMode()],
      )
      .catch(async (err: any) => {
        if (err?.code !== "42P01" && err?.code !== "42703") throw err;
        return pool.query(
          `SELECT hs.staff_id, u.user_id, u.full_name, u.email, u.phone,
                  hs.designation, hs.employee_code, hs.is_authorized,
                  u.is_active, r.role_name, hs.created_at
           FROM sehatlink.hospital_staff hs
           JOIN sehatlink.app_user u ON u.user_id = hs.user_id
           JOIN sehatlink.role r ON r.role_id = u.role_id
           WHERE hs.staff_id = $1 AND hs.facility_id = $2 AND u.is_mock = $3`,
          [staffId, req.staff!.facility_id, isMockMode()],
        );
      });

    if (result.rows.length !== 1) {
      res.status(404).json({ success: false, message: "Staff member not found" });
      return;
    }
    const person = result.rows[0];
    const isPersonAdmin = String(person.role_name || "").toUpperCase() === "HOSPITAL_ADMIN";
    const [permissions, activity] = await Promise.all([
      loadStaffPermissions(staffId, isPersonAdmin),
      pool.query(
        `SELECT audit_id, action, entity_type, entity_id, outcome, description, created_at
         FROM sehatlink.audit_log
         WHERE is_mock = $3
           AND (actor_user_id = $1 OR (entity_type = 'HOSPITAL_STAFF' AND entity_id = $2))
         ORDER BY created_at DESC, audit_id DESC
         LIMIT 15`,
        [person.user_id, String(staffId), isMockMode()],
      ),
    ]);
    res.json({
      success: true,
      data: {
        ...person,
        account_state: person.account_state ?? (person.is_active ? "Active" : "Inactive"),
        permissions,
        recent_activity: activity.rows,
      },
    });
  } catch {
    res.status(500).json({ success: false, message: "Unable to fetch staff details" });
  }
});

router.post("/staff", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
  const parsed = staffSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: "Invalid staff details", errors: parsed.error.issues });
    return;
  }

  const data = parsed.data;
  const email = data.email.toLowerCase();
  const employeeCode = data.employee_code.trim();
  const permissions = normalizePermissions(data.permissions ?? ["REFERRALS_VIEW", "OPERATIONS_VIEW"]);
  const placeholderHash = await bcrypt.hash(randomBytes(32).toString("base64url"), 12);
  const inviteToken = newOpaqueToken();
  const expiresAt = new Date(Date.now() + staffInvitationTtlHours() * 3600 * 1000);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`staff-email:${email}`]);
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`staff-code:${req.staff!.facility_id}:${employeeCode.toUpperCase()}`]);

    const duplicateEmail = await client.query(`SELECT 1 FROM sehatlink.app_user WHERE LOWER(email) = $1`, [email]);
    if (duplicateEmail.rowCount) {
      await client.query("ROLLBACK");
      res.status(409).json({ success: false, message: "An account with this email already exists" });
      return;
    }
    const duplicateCode = await client.query(
      `SELECT 1 FROM sehatlink.hospital_staff WHERE facility_id = $1 AND UPPER(employee_code) = UPPER($2)`,
      [req.staff!.facility_id, employeeCode],
    );
    if (duplicateCode.rowCount) {
      await client.query("ROLLBACK");
      res.status(409).json({ success: false, message: "This employee code is already used at your hospital" });
      return;
    }
    let departmentName: string | null = null;
    if (data.department_id != null) {
      const dept = await client.query(
        `SELECT d.department_name FROM sehatlink.facility_department fd
         JOIN sehatlink.department d ON d.department_id = fd.department_id
         WHERE fd.facility_id = $1 AND fd.department_id = $2`,
        [req.staff!.facility_id, data.department_id],
      );
      if (!dept.rowCount) {
        await client.query("ROLLBACK");
        res.status(400).json({ success: false, message: "Selected department is not associated with your hospital" });
        return;
      }
      departmentName = dept.rows[0].department_name;
    }

    const [role, facility] = await Promise.all([
      client.query(`SELECT role_id FROM sehatlink.role WHERE UPPER(role_name) = 'HOSPITAL_STAFF'`),
      client.query(`SELECT facility_name FROM sehatlink.healthcare_facility WHERE facility_id = $1`, [req.staff!.facility_id]),
    ]);
    if (role.rows.length !== 1) throw new Error("Hospital staff role is not configured");

    // Account starts inactive until the invited staff member completes single-use invitation activation.
    const created = await client.query(
      `INSERT INTO sehatlink.app_user
         (role_id, full_name, email, phone, password_hash, is_active, is_mock)
       VALUES ($1, $2, $3, $4, $5, false, $6)
       RETURNING user_id, full_name, email, phone, is_active, created_at`,
      [role.rows[0].role_id, data.full_name, email, data.phone, placeholderHash, isMockMode()],
    );
    const user = created.rows[0];
    const staff = await client.query(
      `INSERT INTO sehatlink.hospital_staff
         (user_id, facility_id, designation, employee_code, department_id, is_authorized)
       VALUES ($1, $2, $3, $4, $5, true)
       RETURNING staff_id, designation, employee_code, department_id, is_authorized, created_at`,
      [user.user_id, req.staff!.facility_id, data.designation, employeeCode, data.department_id ?? null],
    );
    const staffId = staff.rows[0].staff_id as number;

    for (const perm of permissions) {
      await client.query(
        `INSERT INTO sehatlink.hospital_staff_permission (staff_id, permission_key, granted_by)
         VALUES ($1, $2, $3)`,
        [staffId, perm, req.user!.user_id],
      );
    }

    await client.query(
      `INSERT INTO sehatlink.hospital_staff_invitation
         (staff_id, facility_id, token_hash, invited_email, issued_by, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [staffId, req.staff!.facility_id, hashToken(inviteToken), email, req.user!.user_id, expiresAt],
    );

    await client.query(
      `INSERT INTO sehatlink.audit_log
         (actor_user_id, action, entity_type, entity_id, outcome, description, is_mock)
       VALUES ($1, 'CREATE_HOSPITAL_STAFF', 'HOSPITAL_STAFF', $2, 'Success', $3, $4)`,
      [req.user!.user_id, String(staffId), `permissions:${permissions.join(",") || "none"}`, isMockMode()],
    );
    await client.query("COMMIT");

    const inviteUrl = buildStaffInviteUrl(inviteToken);
    const delivery = await sendStaffInvitationEmail({
      to: email,
      staffName: data.full_name,
      facilityName: facility.rows[0]?.facility_name || "Your hospital",
      designation: data.designation,
      inviteUrl,
      expiresAt,
    });

    res.status(201).json({
      success: true,
      message: delivery.sent
        ? "Staff account created and a single-use activation invitation has been emailed."
        : "Staff account created with a single-use activation invitation.",
      invitation_email_sent: delivery.sent,
      expires_at: expiresAt.toISOString(),
      ...(emailOtpDeliveryMode() === "development" ? { development_invitation_url: inviteUrl } : {}),
      data: {
        ...staff.rows[0],
        ...user,
        department_name: departmentName,
        role_name: "HOSPITAL_STAFF",
        account_state: "Pending Activation",
        invitation_expires_at: expiresAt.toISOString(),
        permissions,
      },
    });
  } catch (error: any) {
    await client.query("ROLLBACK").catch(() => undefined);
    if (error?.code === "42P01" || error?.code === "42703") {
      res.status(503).json({
        success: false,
        message: "Staff invitations and permissions require migration 003_hospital_administration_ops.sql.",
      });
      return;
    }
    console.error("Hospital staff creation failed", error?.code || "unknown");
    res.status(500).json({ success: false, message: "Unable to create staff account" });
  } finally {
    client.release();
  }
});

router.patch("/staff/:id", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
  const staffId = Number(req.params.id);
  const parsed = staffUpdateSchema.safeParse(req.body);
  if (!Number.isSafeInteger(staffId) || staffId <= 0 || !parsed.success) {
    res.status(400).json({ success: false, message: "Invalid staff details", errors: parsed.success ? undefined : parsed.error.issues });
    return;
  }
  const data = parsed.data;
  const employeeCode = data.employee_code.trim();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const target = await client.query(
      `SELECT hs.staff_id, u.user_id, r.role_name
       FROM sehatlink.hospital_staff hs
       JOIN sehatlink.app_user u ON u.user_id = hs.user_id
       JOIN sehatlink.role r ON r.role_id = u.role_id
       WHERE hs.staff_id = $1 AND hs.facility_id = $2 AND u.is_mock = $3
       FOR UPDATE OF hs, u`,
      [staffId, req.staff!.facility_id, isMockMode()],
    );
    if (target.rows.length !== 1) {
      await client.query("ROLLBACK");
      res.status(404).json({ success: false, message: "Staff member not found" });
      return;
    }
    const duplicateCode = await client.query(
      `SELECT 1 FROM sehatlink.hospital_staff
       WHERE facility_id = $1 AND UPPER(employee_code) = UPPER($2) AND staff_id <> $3`,
      [req.staff!.facility_id, employeeCode, staffId],
    );
    if (duplicateCode.rowCount) {
      await client.query("ROLLBACK");
      res.status(409).json({ success: false, message: "This employee code is already used at your hospital" });
      return;
    }
    let departmentName: string | null = null;
    if (data.department_id != null) {
      const dept = await client.query(
        `SELECT d.department_name FROM sehatlink.facility_department fd
         JOIN sehatlink.department d ON d.department_id = fd.department_id
         WHERE fd.facility_id = $1 AND fd.department_id = $2`,
        [req.staff!.facility_id, data.department_id],
      );
      if (!dept.rowCount) {
        await client.query("ROLLBACK");
        res.status(400).json({ success: false, message: "Selected department is not associated with your hospital" });
        return;
      }
      departmentName = dept.rows[0].department_name;
    }
    await client.query(
      `UPDATE sehatlink.app_user SET full_name = $1, phone = $2, updated_at = NOW() WHERE user_id = $3`,
      [data.full_name, data.phone, target.rows[0].user_id],
    );
    await client.query(
      `UPDATE sehatlink.hospital_staff SET designation = $1, employee_code = $2, department_id = $3 WHERE staff_id = $4`,
      [data.designation, employeeCode, data.department_id ?? null, staffId],
    );
    const normalizedPermissions = data.permissions === undefined ? undefined : normalizePermissions(data.permissions);
    if (normalizedPermissions) {
      if (String(target.rows[0].role_name || "").toUpperCase() !== "HOSPITAL_STAFF") {
        await client.query("ROLLBACK");
        res.status(400).json({ success: false, message: "Hospital administrator accounts retain full facility authority" });
        return;
      }
      await client.query(`DELETE FROM sehatlink.hospital_staff_permission WHERE staff_id = $1`, [staffId]);
      for (const perm of normalizedPermissions) {
        await client.query(
          `INSERT INTO sehatlink.hospital_staff_permission (staff_id, permission_key, granted_by)
           VALUES ($1, $2, $3)`,
          [staffId, perm, req.user!.user_id],
        );
      }
    }
    await client.query(
      `INSERT INTO sehatlink.audit_log (actor_user_id, action, entity_type, entity_id, outcome, is_mock)
       VALUES ($1, 'UPDATE_HOSPITAL_STAFF', 'HOSPITAL_STAFF', $2, 'Success', $3)`,
      [req.user!.user_id, String(staffId), isMockMode()],
    );
    await client.query("COMMIT");
    res.json({
      success: true,
      data: {
        staff_id: staffId,
        full_name: data.full_name,
        phone: data.phone,
        designation: data.designation,
        employee_code: employeeCode,
        department_id: data.department_id ?? null,
        department_name: departmentName,
        ...(normalizedPermissions ? { permissions: normalizedPermissions } : {}),
      },
    });
  } catch (error: any) {
    await client.query("ROLLBACK").catch(() => undefined);
    if (error?.code === "42703" || error?.code === "42P01") {
      res.status(503).json({ success: false, message: "Apply migration 003_hospital_administration_ops.sql to edit department assignments and staff permissions." });
      return;
    }
    res.status(500).json({ success: false, message: "Unable to update staff details" });
  } finally {
    client.release();
  }
});

router.put("/staff/:id/permissions", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
  const staffId = Number(req.params.id);
  const parsed = staffPermissionsUpdateSchema.safeParse(req.body);
  if (!Number.isSafeInteger(staffId) || staffId <= 0 || !parsed.success) {
    res.status(400).json({ success: false, message: "Invalid permissions request" });
    return;
  }
  const permissions = normalizePermissions(parsed.data.permissions);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const target = await client.query(
      `SELECT hs.staff_id, u.user_id, r.role_name
       FROM sehatlink.hospital_staff hs
       JOIN sehatlink.app_user u ON u.user_id = hs.user_id
       JOIN sehatlink.role r ON r.role_id = u.role_id
       WHERE hs.staff_id = $1 AND hs.facility_id = $2 AND u.is_mock = $3
       FOR UPDATE OF hs`,
      [staffId, req.staff!.facility_id, isMockMode()],
    );
    if (target.rows.length !== 1) {
      await client.query("ROLLBACK");
      res.status(404).json({ success: false, message: "Staff member not found" });
      return;
    }
    if (String(target.rows[0].role_name || "").toUpperCase() !== "HOSPITAL_STAFF") {
      await client.query("ROLLBACK");
      res.status(400).json({ success: false, message: "Hospital administrator accounts retain full facility authority" });
      return;
    }
    await client.query(`DELETE FROM sehatlink.hospital_staff_permission WHERE staff_id = $1`, [staffId]);
    for (const perm of permissions) {
      await client.query(
        `INSERT INTO sehatlink.hospital_staff_permission (staff_id, permission_key, granted_by)
         VALUES ($1, $2, $3)`,
        [staffId, perm, req.user!.user_id],
      );
    }
    await client.query(
      `INSERT INTO sehatlink.audit_log (actor_user_id, action, entity_type, entity_id, outcome, description, is_mock)
       VALUES ($1, 'UPDATE_HOSPITAL_STAFF_PERMISSIONS', 'HOSPITAL_STAFF', $2, 'Success', $3, $4)`,
      [req.user!.user_id, String(staffId), `permissions:${permissions.join(",") || "none"}`, isMockMode()],
    );
    await client.query("COMMIT");
    res.json({ success: true, data: { staff_id: staffId, permissions } });
  } catch (error: any) {
    await client.query("ROLLBACK").catch(() => undefined);
    if (error?.code === "42P01") {
      res.status(503).json({ success: false, message: "Apply migration 003_hospital_administration_ops.sql first." });
      return;
    }
    res.status(500).json({ success: false, message: "Unable to update staff permissions" });
  } finally {
    client.release();
  }
});

router.post("/staff/:id/invitation", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
  const staffId = Number(req.params.id);
  if (!Number.isSafeInteger(staffId) || staffId <= 0) {
    res.status(400).json({ success: false, message: "Invalid staff ID" });
    return;
  }
  const inviteToken = newOpaqueToken();
  const expiresAt = new Date(Date.now() + staffInvitationTtlHours() * 3600 * 1000);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const target = await client.query(
      `SELECT hs.staff_id, hs.designation, u.user_id, u.full_name, u.email, r.role_name, f.facility_name
       FROM sehatlink.hospital_staff hs
       JOIN sehatlink.app_user u ON u.user_id = hs.user_id
       JOIN sehatlink.role r ON r.role_id = u.role_id
       JOIN sehatlink.healthcare_facility f ON f.facility_id = hs.facility_id
       WHERE hs.staff_id = $1 AND hs.facility_id = $2 AND u.is_mock = $3
         AND UPPER(r.role_name) = 'HOSPITAL_STAFF' AND u.is_active = false
       FOR UPDATE OF hs`,
      [staffId, req.staff!.facility_id, isMockMode()],
    );
    if (target.rows.length !== 1) {
      await client.query("ROLLBACK");
      res.status(404).json({ success: false, message: "Staff member not found" });
      return;
    }
    const person = target.rows[0];
    await client.query(
      `UPDATE sehatlink.hospital_staff_invitation SET revoked_at = NOW()
       WHERE staff_id = $1 AND consumed_at IS NULL AND revoked_at IS NULL`,
      [staffId],
    );
    await client.query(
      `INSERT INTO sehatlink.hospital_staff_invitation
         (staff_id, facility_id, token_hash, invited_email, issued_by, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [staffId, req.staff!.facility_id, hashToken(inviteToken), person.email, req.user!.user_id, expiresAt],
    );
    await client.query(
      `INSERT INTO sehatlink.audit_log (actor_user_id, action, entity_type, entity_id, outcome, is_mock)
       VALUES ($1, 'ISSUE_HOSPITAL_STAFF_INVITATION', 'HOSPITAL_STAFF', $2, 'Success', $3)`,
      [req.user!.user_id, String(staffId), isMockMode()],
    );
    await client.query("COMMIT");

    const inviteUrl = buildStaffInviteUrl(inviteToken);
    const delivery = await sendStaffInvitationEmail({
      to: person.email,
      staffName: person.full_name,
      facilityName: person.facility_name,
      designation: person.designation || "Hospital Staff",
      inviteUrl,
      expiresAt,
    });
    res.json({
      success: true,
      invitation_email_sent: delivery.sent,
      expires_at: expiresAt.toISOString(),
      ...(emailOtpDeliveryMode() === "development" ? { development_invitation_url: inviteUrl } : {}),
    });
  } catch (error: any) {
    await client.query("ROLLBACK").catch(() => undefined);
    if (error?.code === "42P01") {
      res.status(503).json({ success: false, message: "Apply migration 003_hospital_administration_ops.sql first." });
      return;
    }
    res.status(500).json({ success: false, message: "Unable to issue staff invitation" });
  } finally {
    client.release();
  }
});

router.patch("/staff/:id/status", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
  const staffId = Number(req.params.id);
  const parsed = staffStatusSchema.safeParse(req.body);
  if (!Number.isSafeInteger(staffId) || staffId <= 0 || !parsed.success) {
    res.status(400).json({ success: false, message: "Invalid staff status request" });
    return;
  }
  if (parsed.data.is_active) {
    res.status(400).json({ success: false, message: "Staff activation must use a valid single-use invitation. Issue a new invitation to reactivate this account." });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const target = await client.query(
      `SELECT u.user_id, u.is_active
       FROM sehatlink.hospital_staff hs
       JOIN sehatlink.app_user u ON u.user_id = hs.user_id
       JOIN sehatlink.role r ON r.role_id = u.role_id
       WHERE hs.staff_id = $1 AND hs.facility_id = $2
         AND u.is_mock = $3 AND UPPER(r.role_name) = 'HOSPITAL_STAFF'
       FOR UPDATE OF u`,
      [staffId, req.staff!.facility_id, isMockMode()],
    );
    if (target.rows.length !== 1) {
      await client.query("ROLLBACK");
      res.status(404).json({ success: false, message: "Staff member not found" });
      return;
    }
    if (target.rows[0].user_id === req.user!.user_id) {
      await client.query("ROLLBACK");
      res.status(400).json({ success: false, message: "You cannot change your own account status here" });
      return;
    }
    const targetUserId = target.rows[0].user_id as number;
    const updated = await client.query(
      `UPDATE sehatlink.app_user SET is_active = $1, updated_at = NOW()
       WHERE user_id = $2 RETURNING user_id, is_active`,
      [parsed.data.is_active, targetUserId],
    );
    if (!parsed.data.is_active) {
      // Immediately invalidate all active sessions and any unconsumed staff invitations.
      await client.query(
        `UPDATE sehatlink.auth_session SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`,
        [targetUserId],
      );
      await client
        .query(
          `UPDATE sehatlink.hospital_staff_invitation SET revoked_at = NOW()
           WHERE staff_id = $1 AND consumed_at IS NULL AND revoked_at IS NULL`,
          [staffId],
        )
        .catch((err: any) => {
          if (err?.code !== "42P01") throw err;
        });
    }
    await client.query(
      `INSERT INTO sehatlink.audit_log
         (actor_user_id, action, entity_type, entity_id, outcome, is_mock)
       VALUES ($1, $2, 'HOSPITAL_STAFF', $3, 'Success', $4)`,
      [req.user!.user_id, parsed.data.is_active ? "ACTIVATE_HOSPITAL_STAFF" : "DEACTIVATE_HOSPITAL_STAFF", String(staffId), isMockMode()],
    );
    await client.query("COMMIT");
    res.json({ success: true, data: updated.rows[0] });
  } catch {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("Hospital staff status update failed");
    res.status(500).json({ success: false, message: "Unable to update staff status" });
  } finally {
    client.release();
  }
});

// Department catalog rows are shared, while their facility association and
// source URL belong to a single hospital. Editing shared catalog text is blocked.
router.get(
  "/departments",
  authenticate,
  requireHospitalStaff,
  requireHospitalPermission("DEPARTMENTS_VIEW", "STAFF_VIEW", "PROFILE_VIEW"),
  async (req: HospitalRequest, res) => {
    try {
      const result = await pool.query(
        `SELECT d.department_id, d.department_name, d.description,
                fd.verification_status, fd.source_url, fd.is_mock,
                fd.is_mock AS can_manage,
                EXISTS (
                  SELECT 1 FROM sehatlink.facility_department other
                  WHERE other.department_id = fd.department_id AND other.facility_id <> fd.facility_id
                ) AS is_shared
         FROM sehatlink.facility_department fd
         JOIN sehatlink.department d ON d.department_id = fd.department_id
         WHERE fd.facility_id = $1
         ORDER BY d.department_name`,
        [req.staff!.facility_id],
      );
      res.json({ success: true, total: result.rowCount, data: result.rows });
    } catch {
      res.status(500).json({ success: false, message: "Unable to fetch hospital departments" });
    }
  },
);

router.get(
  "/departments/catalog",
  authenticate,
  requireHospitalStaff,
  requireHospitalPermission("DEPARTMENTS_VIEW"),
  async (req: HospitalRequest, res) => {
    try {
      const result = await pool.query(
        `SELECT d.department_id, d.department_name, d.description
         FROM sehatlink.department d
         WHERE NOT EXISTS (
           SELECT 1 FROM sehatlink.facility_department fd
           WHERE fd.facility_id = $1 AND fd.department_id = d.department_id
         )
         ORDER BY d.department_name`,
        [req.staff!.facility_id],
      );
      res.json({ success: true, total: result.rowCount, data: result.rows });
    } catch {
      res.status(500).json({ success: false, message: "Unable to fetch department catalog" });
    }
  },
);

router.post("/departments", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
  const parsed = departmentCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: "Invalid department details", errors: parsed.error.issues });
    return;
  }
  const data = parsed.data;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    let departmentRow: { department_id: number; department_name: string; description: string | null };

    if ("department_id" in data) {
      const found = await client.query(
        `SELECT department_id, department_name, description
         FROM sehatlink.department WHERE department_id = $1 FOR SHARE`,
        [data.department_id],
      );
      if (found.rowCount !== 1) {
        await client.query("ROLLBACK");
        res.status(404).json({ success: false, message: "Department does not exist in the shared catalog" });
        return;
      }
      departmentRow = found.rows[0];
    } else {
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`department:${data.department_name.toLowerCase()}`]);
      let department = await client.query(
        `SELECT department_id, department_name, description
         FROM sehatlink.department WHERE LOWER(department_name) = LOWER($1)
         ORDER BY department_id LIMIT 1 FOR SHARE`,
        [data.department_name],
      );
      if (!department.rowCount) {
        department = await client.query(
          `INSERT INTO sehatlink.department (department_name, description)
           VALUES ($1, $2)
           RETURNING department_id, department_name, description`,
          [data.department_name, data.description ?? null],
        );
      } else if (data.description !== undefined && (data.description || null) !== (department.rows[0].description ?? null)) {
        const shared = await client.query(
          `SELECT 1 FROM sehatlink.facility_department WHERE department_id = $1 LIMIT 1`,
          [department.rows[0].department_id],
        );
        if (shared.rowCount) {
          await client.query("ROLLBACK");
          res.status(409).json({
            success: false,
            message: "This department catalog entry already has facility links; its shared description cannot be changed while adding it",
          });
          return;
        }
        department = await client.query(
          `UPDATE sehatlink.department SET description = $1
           WHERE department_id = $2
           RETURNING department_id, department_name, description`,
          [data.description || null, department.rows[0].department_id],
        );
      }
      departmentRow = department.rows[0];
    }

    const alreadyLinked = await client.query(
      `SELECT 1 FROM sehatlink.facility_department WHERE facility_id = $1 AND department_id = $2`,
      [req.staff!.facility_id, departmentRow.department_id],
    );
    if (alreadyLinked.rowCount) {
      await client.query("ROLLBACK");
      res.status(409).json({ success: false, message: "This department is already linked to your hospital" });
      return;
    }
    const association = await client.query(
      `INSERT INTO sehatlink.facility_department
         (facility_id, department_id, verification_status, source_url, is_mock)
       VALUES ($1, $2, 'Pending', $3, $4)
       RETURNING verification_status, source_url, is_mock`,
      [req.staff!.facility_id, departmentRow.department_id, data.source_url || null, isMockMode()],
    );
    const sharedNow = await client.query(
      `SELECT 1 FROM sehatlink.facility_department WHERE department_id = $1 AND facility_id <> $2 LIMIT 1`,
      [departmentRow.department_id, req.staff!.facility_id],
    );
    await client.query(
      `INSERT INTO sehatlink.audit_log
         (actor_user_id, action, entity_type, entity_id, outcome, is_mock)
       VALUES ($1, 'ADD_FACILITY_DEPARTMENT', 'DEPARTMENT', $2, 'Success', $3)`,
      [req.user!.user_id, String(departmentRow.department_id), isMockMode()],
    );
    await client.query("COMMIT");
    res.status(201).json({
      success: true,
      data: {
        ...departmentRow,
        ...association.rows[0],
        can_manage: Boolean(association.rows[0].is_mock),
        is_shared: Boolean(sharedNow.rowCount),
      },
    });
  } catch {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("Hospital department creation failed");
    res.status(500).json({ success: false, message: "Unable to add department" });
  } finally {
    client.release();
  }
});

router.patch("/departments/:id", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
  const departmentId = Number(req.params.id);
  const parsed = departmentUpdateSchema.safeParse(req.body);
  if (!Number.isSafeInteger(departmentId) || departmentId <= 0 || !parsed.success) {
    res.status(400).json({ success: false, message: "Invalid department update" });
    return;
  }
  const data = parsed.data;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const current = await client.query(
      `SELECT d.department_id, d.department_name, d.description,
              fd.source_url, fd.verification_status
       FROM sehatlink.facility_department fd
       JOIN sehatlink.department d ON d.department_id = fd.department_id
       WHERE fd.facility_id = $1 AND fd.department_id = $2 AND fd.is_mock = $3
       FOR UPDATE OF fd, d`,
      [req.staff!.facility_id, departmentId, isMockMode()],
    );
    if (current.rowCount !== 1) {
      await client.query("ROLLBACK");
      res.status(404).json({ success: false, message: "Editable department association not found" });
      return;
    }
    const old = current.rows[0];
    const catalogTextChanges = data.department_name !== old.department_name || data.description !== (old.description ?? "");
    const shared = await client.query(
      `SELECT 1 FROM sehatlink.facility_department WHERE department_id = $1 AND facility_id <> $2 LIMIT 1`,
      [departmentId, req.staff!.facility_id],
    );
    if (catalogTextChanges) {
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`department:${data.department_name.toLowerCase()}`]);
      if (shared.rowCount) {
        await client.query("ROLLBACK");
        res.status(409).json({
          success: false,
          message: "This department catalog entry is shared with another facility; its name and description cannot be changed here",
        });
        return;
      }
      const duplicate = await client.query(
        `SELECT 1 FROM sehatlink.department WHERE LOWER(department_name) = LOWER($1) AND department_id <> $2`,
        [data.department_name, departmentId],
      );
      if (duplicate.rowCount) {
        await client.query("ROLLBACK");
        res.status(409).json({ success: false, message: "A department with this name already exists in the shared catalog" });
        return;
      }
      await client.query(
        `UPDATE sehatlink.department SET department_name = $1, description = $2 WHERE department_id = $3`,
        [data.department_name, data.description || null, departmentId],
      );
    }
    const updatedAssociation = await client.query(
      `UPDATE sehatlink.facility_department
       SET source_url = $1, verification_status = 'Pending'
       WHERE facility_id = $2 AND department_id = $3 AND is_mock = $4
       RETURNING verification_status, source_url, is_mock`,
      [data.source_url || null, req.staff!.facility_id, departmentId, isMockMode()],
    );
    await client.query(
      `INSERT INTO sehatlink.audit_log
         (actor_user_id, action, entity_type, entity_id, outcome, is_mock)
       VALUES ($1, 'UPDATE_FACILITY_DEPARTMENT', 'DEPARTMENT', $2, 'Success', $3)`,
      [req.user!.user_id, String(departmentId), isMockMode()],
    );
    await client.query("COMMIT");
    res.json({
      success: true,
      data: {
        department_id: departmentId,
        department_name: data.department_name,
        description: data.description || null,
        ...updatedAssociation.rows[0],
        can_manage: true,
        is_shared: Boolean(shared.rowCount),
      },
    });
  } catch {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("Hospital department update failed");
    res.status(500).json({ success: false, message: "Unable to update department" });
  } finally {
    client.release();
  }
});

router.delete("/departments/:id", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
  const departmentId = Number(req.params.id);
  if (!Number.isSafeInteger(departmentId) || departmentId <= 0) {
    res.status(400).json({ success: false, message: "Invalid department ID" });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Clear staff assignments first so the composite facility/department FK
    // can prevent direct deletion of an association that is still in use.
    await client
      .query(
        `UPDATE sehatlink.hospital_staff
         SET department_id = NULL
         WHERE facility_id = $1 AND department_id = $2`,
        [req.staff!.facility_id, departmentId],
      )
      .catch((err: any) => {
        if (err?.code !== "42703") throw err;
      });
    const removed = await client.query(
      `DELETE FROM sehatlink.facility_department
       WHERE facility_id = $1 AND department_id = $2 AND is_mock = $3
       RETURNING department_id`,
      [req.staff!.facility_id, departmentId, isMockMode()],
    );
    if (!removed.rowCount) {
      await client.query("ROLLBACK");
      res.status(404).json({ success: false, message: "Removable department association not found" });
      return;
    }
    await client.query(
      `INSERT INTO sehatlink.audit_log
         (actor_user_id, action, entity_type, entity_id, outcome, is_mock)
       VALUES ($1, 'REMOVE_FACILITY_DEPARTMENT', 'DEPARTMENT', $2, 'Success', $3)`,
      [req.user!.user_id, String(departmentId), isMockMode()],
    );
    await client.query("COMMIT");
    res.json({ success: true, message: "Department removed from this hospital" });
  } catch {
    await client.query("ROLLBACK").catch(() => undefined);
    res.status(500).json({ success: false, message: "Unable to remove department" });
  } finally {
    client.release();
  }
});

router.get(
  "/services",
  authenticate,
  requireHospitalStaff,
  requireHospitalPermission("SERVICES_VIEW", "OPERATIONS_VIEW", "OPERATIONS_MANAGE", "PROFILE_VIEW"),
  async (req: HospitalRequest, res) => {
    try {
      const result = await pool.query(
        `SELECT fs.service_id, s.service_name, s.description,
                fs.verification_status, fs.source_url, fs.is_mock,
                fs.is_mock AS can_manage,
                EXISTS (
                  SELECT 1 FROM sehatlink.facility_service other
                  WHERE other.service_id = fs.service_id AND other.facility_id <> fs.facility_id
                ) AS is_shared,
                oi.operational_id, oi.operational_status, oi.total_capacity,
                oi.available_capacity, oi.notes AS operational_notes,
                oi.source_url AS operational_source_url, oi.verification_status AS operational_verification_status,
                oi.last_updated
         FROM sehatlink.facility_service fs
         JOIN sehatlink.service s ON s.service_id = fs.service_id
         LEFT JOIN LATERAL (
           SELECT x.operational_id, x.operational_status, x.total_capacity,
                  x.available_capacity, x.notes, x.source_url,
                  x.verification_status, x.last_updated
           FROM sehatlink.hospital_operational_info x
           WHERE x.facility_id = fs.facility_id AND x.service_id = fs.service_id
             AND x.is_mock = fs.is_mock
           ORDER BY x.last_updated DESC NULLS LAST, x.operational_id DESC
           LIMIT 1
         ) oi ON true
         WHERE fs.facility_id = $1
         ORDER BY s.service_name`,
        [req.staff!.facility_id],
      );
      res.json({ success: true, total: result.rowCount, data: result.rows });
    } catch {
      res.status(500).json({ success: false, message: "Unable to fetch hospital services" });
    }
  },
);

router.get(
  "/services/catalog",
  authenticate,
  requireHospitalStaff,
  requireHospitalPermission("SERVICES_VIEW"),
  async (req: HospitalRequest, res) => {
    try {
      const result = await pool.query(
        `SELECT s.service_id, s.service_name, s.description
         FROM sehatlink.service s
         WHERE NOT EXISTS (
           SELECT 1 FROM sehatlink.facility_service fs
           WHERE fs.facility_id = $1 AND fs.service_id = s.service_id
         )
         ORDER BY s.service_name`,
        [req.staff!.facility_id],
      );
      res.json({ success: true, total: result.rowCount, data: result.rows });
    } catch {
      res.status(500).json({ success: false, message: "Unable to fetch service catalog" });
    }
  },
);

router.post("/services", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
  const parsed = serviceAddSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: "Select or enter a valid service", errors: parsed.error.issues });
    return;
  }
  const data = parsed.data;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    let serviceRow: { service_id: number; service_name: string; description: string | null };

    if ("service_id" in data) {
      const service = await client.query(
        `SELECT service_id, service_name, description FROM sehatlink.service WHERE service_id = $1 FOR SHARE`,
        [data.service_id],
      );
      if (service.rowCount !== 1) {
        await client.query("ROLLBACK");
        res.status(404).json({ success: false, message: "Service does not exist in the shared catalog" });
        return;
      }
      serviceRow = service.rows[0];
    } else {
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`service:${data.service_name.toLowerCase()}`]);
      let service = await client.query(
        `SELECT service_id, service_name, description
         FROM sehatlink.service WHERE LOWER(service_name) = LOWER($1)
         ORDER BY service_id LIMIT 1 FOR SHARE`,
        [data.service_name],
      );
      if (!service.rowCount) {
        service = await client.query(
          `INSERT INTO sehatlink.service (service_name, description)
           VALUES ($1, $2)
           RETURNING service_id, service_name, description`,
          [data.service_name, data.description ?? null],
        );
      }
      serviceRow = service.rows[0];
    }

    const duplicate = await client.query(
      `SELECT 1 FROM sehatlink.facility_service WHERE facility_id = $1 AND service_id = $2`,
      [req.staff!.facility_id, serviceRow.service_id],
    );
    if (duplicate.rowCount) {
      await client.query("ROLLBACK");
      res.status(409).json({ success: false, message: "This service is already linked to your hospital" });
      return;
    }
    const association = await client.query(
      `INSERT INTO sehatlink.facility_service
         (facility_id, service_id, verification_status, source_url, is_mock)
       VALUES ($1, $2, 'Pending', $3, $4)
       RETURNING verification_status, source_url, is_mock`,
      [req.staff!.facility_id, serviceRow.service_id, data.source_url || null, isMockMode()],
    );
    const sharedNow = await client.query(
      `SELECT 1 FROM sehatlink.facility_service WHERE service_id = $1 AND facility_id <> $2 LIMIT 1`,
      [serviceRow.service_id, req.staff!.facility_id],
    );
    await client.query(
      `INSERT INTO sehatlink.audit_log
         (actor_user_id, action, entity_type, entity_id, outcome, is_mock)
       VALUES ($1, 'ADD_FACILITY_SERVICE', 'SERVICE', $2, 'Success', $3)`,
      [req.user!.user_id, String(serviceRow.service_id), isMockMode()],
    );
    await client.query("COMMIT");
    res.status(201).json({
      success: true,
      data: {
        ...serviceRow,
        ...association.rows[0],
        can_manage: Boolean(association.rows[0].is_mock),
        is_shared: Boolean(sharedNow.rowCount),
      },
    });
  } catch {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("Hospital service association failed");
    res.status(500).json({ success: false, message: "Unable to add service" });
  } finally {
    client.release();
  }
});

// Operational availability is stored as a history of reports in the existing
// hospital_operational_info table; edits append a new report instead of erasing history.
router.put(
  "/services/:id",
  authenticate,
  requireHospitalStaff,
  requireHospitalPermission("OPERATIONS_MANAGE"),
  async (req: HospitalRequest, res) => {
    const serviceId = Number(req.params.id);
    const parsed = serviceUpdateSchema.safeParse(req.body);
    if (!Number.isSafeInteger(serviceId) || serviceId <= 0 || !parsed.success) {
      res.status(400).json({ success: false, message: "Invalid service update", errors: parsed.success ? undefined : parsed.error.issues });
      return;
    }
    const data = parsed.data;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const association = await client.query(
        `SELECT s.description, fs.source_url FROM sehatlink.facility_service fs
         JOIN sehatlink.service s ON s.service_id = fs.service_id
         WHERE fs.facility_id = $1 AND fs.service_id = $2 AND fs.is_mock = $3
         FOR UPDATE OF fs, s`,
        [req.staff!.facility_id, serviceId, isMockMode()],
      );
      if (association.rowCount !== 1) {
        await client.query("ROLLBACK");
        res.status(404).json({ success: false, message: "Editable service association not found" });
        return;
      }
      const catalogChanged = data.description !== (association.rows[0].description ?? "");
      const sourceChanged = (data.source_url || null) !== (association.rows[0].source_url ?? null);
      if ((catalogChanged || sourceChanged) && !req.staff!.is_admin) {
        await client.query("ROLLBACK");
        res.status(403).json({ success: false, message: "Only hospital administrators can modify service catalog descriptions or listing URLs" });
        return;
      }
      if (catalogChanged) {
        const shared = await client.query(
          `SELECT 1 FROM (
             SELECT facility_id FROM sehatlink.facility_service WHERE service_id = $1
             UNION ALL
             SELECT facility_id FROM sehatlink.hospital_operational_info WHERE service_id = $1
           ) linked
           WHERE facility_id <> $2 LIMIT 1`,
          [serviceId, req.staff!.facility_id],
        );
        if (shared.rowCount) {
          await client.query("ROLLBACK");
          res.status(409).json({
            success: false,
            message: "This service catalog entry is shared with another facility; its description cannot be changed here",
          });
          return;
        }
        await client.query(`UPDATE sehatlink.service SET description = $1 WHERE service_id = $2`, [data.description || null, serviceId]);
      }
      if (req.staff!.is_admin) {
        await client.query(
          `UPDATE sehatlink.facility_service
           SET source_url = $1,
               verification_status = CASE WHEN source_url IS DISTINCT FROM $1 THEN 'Pending' ELSE verification_status END
           WHERE facility_id = $2 AND service_id = $3 AND is_mock = $4`,
          [data.source_url || null, req.staff!.facility_id, serviceId, isMockMode()],
        );
      }
      const operational = await client.query(
        `INSERT INTO sehatlink.hospital_operational_info
           (facility_id, service_id, operational_status, total_capacity,
            available_capacity, updated_by, source_url, verification_status,
            last_updated, notes, is_mock)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'Pending', NOW(), $8, $9)
         RETURNING operational_id, operational_status, total_capacity,
                   available_capacity, source_url, verification_status, last_updated, notes`,
        [
          req.staff!.facility_id,
          serviceId,
          data.operational_status,
          data.total_capacity,
          data.available_capacity,
          req.staff!.staff_id,
          data.source_url || null,
          data.notes,
          isMockMode(),
        ],
      );
      await client.query(
        `INSERT INTO sehatlink.audit_log
           (actor_user_id, action, entity_type, entity_id, outcome, is_mock)
         VALUES ($1, 'UPDATE_SERVICE_OPERATIONAL_INFO', 'SERVICE', $2, 'Success', $3)`,
        [req.user!.user_id, String(serviceId), isMockMode()],
      );
      await client.query("COMMIT");
      res.json({ success: true, data: operational.rows[0] });
    } catch {
      await client.query("ROLLBACK").catch(() => undefined);
      console.error("Hospital service update failed");
      res.status(500).json({ success: false, message: "Unable to update service details" });
    } finally {
      client.release();
    }
  },
);

router.delete("/services/:id", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
  const serviceId = Number(req.params.id);
  if (!Number.isSafeInteger(serviceId) || serviceId <= 0) {
    res.status(400).json({ success: false, message: "Invalid service ID" });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const removed = await client.query(
      `DELETE FROM sehatlink.facility_service
       WHERE facility_id = $1 AND service_id = $2 AND is_mock = $3
       RETURNING service_id`,
      [req.staff!.facility_id, serviceId, isMockMode()],
    );
    if (!removed.rowCount) {
      await client.query("ROLLBACK");
      res.status(404).json({ success: false, message: "Removable service association not found" });
      return;
    }
    await client.query(
      `INSERT INTO sehatlink.audit_log
         (actor_user_id, action, entity_type, entity_id, outcome, is_mock)
       VALUES ($1, 'REMOVE_FACILITY_SERVICE', 'SERVICE', $2, 'Success', $3)`,
      [req.user!.user_id, String(serviceId), isMockMode()],
    );
    await client.query("COMMIT");
    res.json({ success: true, message: "Service removed from this hospital" });
  } catch {
    await client.query("ROLLBACK").catch(() => undefined);
    res.status(500).json({ success: false, message: "Unable to remove service" });
  } finally {
    client.release();
  }
});

// Facility profile is canonical data in healthcare_facility. Approval fields
// remain read-only; development admins can edit only mock facility rows.
const facilityProfileSchema = z
  .object({
    facility_name: z.string().trim().min(2).max(250),
    facility_type: z.string().trim().min(2).max(100),
    ownership: z.string().trim().max(100).nullable(),
    country: z.string().trim().max(100),
    province: z.string().trim().max(100),
    city: z.string().trim().max(100),
    district: z.string().trim().max(100).nullable(),
    area: z.string().trim().max(150).nullable(),
    address: z.string().trim().max(5000).nullable(),
    phone: z.string().trim().max(150).nullable(),
    email: z.union([z.string().trim().email().max(250), z.literal("")]).nullable(),
    website: httpSourceUrl,
    description: z.string().trim().max(5000).nullable().optional(),
    latitude: z.number().min(-90).max(90).nullable(),
    longitude: z.number().min(-180).max(180).nullable(),
    published_specialties: z.string().trim().max(5000).nullable(),
    published_emergency: z.string().trim().max(5000).nullable(),
    published_timings: z.string().trim().max(5000).nullable(),
  })
  .strict()
  .refine(data => (data.latitude === null) === (data.longitude === null), {
    message: "Latitude and longitude must both be provided or both be empty",
    path: ["longitude"],
  });

router.get(
  "/profile",
  authenticate,
  requireHospitalStaff,
  requireHospitalPermission("PROFILE_VIEW"),
  async (req: HospitalRequest, res) => {
    try {
      const [facility, departments, specialties, publishedDetails, regulatoryInfo] = await Promise.all([
        pool
          .query(
            `SELECT f.facility_id, f.facility_name, f.facility_type, f.ownership,
                    f.country, f.province, f.city, f.district, f.area, f.address,
                    f.phone, f.email, f.website, f.description,
                    (f.logo_blob_reference IS NOT NULL) AS has_logo,
                    f.latitude, f.longitude,
                    f.published_specialties, f.published_emergency, f.published_timings,
                    f.verification_status, f.location_verification, f.last_checked, f.updated_at,
                    (f.is_mock = $2 AND $3) AS can_manage,
                    d.location_status, d.total_departments, d.total_specialties,
                    d.total_services, d.total_doctors
             FROM sehatlink.healthcare_facility f
             LEFT JOIN sehatlink.vw_healthcare_discovery d ON d.facility_id = f.facility_id
             WHERE f.facility_id = $1`,
            [req.staff!.facility_id, isMockMode(), req.staff!.is_admin],
          )
          .catch(async (err: any) => {
            if (err?.code !== "42703") throw err;
            return pool.query(
              `SELECT f.facility_id, f.facility_name, f.facility_type, f.ownership,
                      f.country, f.province, f.city, f.district, f.area, f.address,
                      f.phone, f.email, f.website, NULL::text AS description, false AS has_logo,
                      f.latitude, f.longitude,
                      f.published_specialties, f.published_emergency, f.published_timings,
                      f.verification_status, f.location_verification, f.last_checked, f.updated_at,
                      (f.is_mock = $2 AND $3) AS can_manage,
                      d.location_status, d.total_departments, d.total_specialties,
                      d.total_services, d.total_doctors
               FROM sehatlink.healthcare_facility f
               LEFT JOIN sehatlink.vw_healthcare_discovery d ON d.facility_id = f.facility_id
               WHERE f.facility_id = $1`,
              [req.staff!.facility_id, isMockMode(), req.staff!.is_admin],
            );
          }),
        pool.query(
          `SELECT d.department_id, d.department_name, d.description,
                  fd.verification_status, fd.source_url, fd.is_mock
           FROM sehatlink.facility_department fd
           JOIN sehatlink.department d ON d.department_id = fd.department_id
           WHERE fd.facility_id = $1 ORDER BY d.department_name`,
          [req.staff!.facility_id],
        ),
        pool.query(
          `SELECT s.specialty_id, s.specialty_name, s.description,
                  fs.verification_status, fs.source_url, fs.is_mock
           FROM sehatlink.facility_specialty fs
           JOIN sehatlink.specialty s ON s.specialty_id = fs.specialty_id
           WHERE fs.facility_id = $1 ORDER BY s.specialty_name`,
          [req.staff!.facility_id],
        ),
        pool.query(
          `SELECT field_name, field_value, source_url, collected_at
           FROM sehatlink.facility_published_detail
           WHERE facility_id = $1 ORDER BY field_name, collected_at DESC`,
          [req.staff!.facility_id],
        ),
        pool
          .query(
            `SELECT reference_no, shcc_number, shcc_license_status,
                    shcc_verification_status, pmdc_verification_status, approved_at
             FROM sehatlink.hospital_application
             WHERE (activated_facility_id = $1 OR matched_facility_id = $1)
               AND status IN ('Approved', 'Invitation Sent', 'Activated')
             ORDER BY approved_at DESC NULLS LAST LIMIT 1`,
            [req.staff!.facility_id],
          )
          .catch(() => ({ rows: [] as any[] })),
      ]);
      if (facility.rowCount !== 1) {
        res.status(404).json({ success: false, message: "Hospital facility not found" });
        return;
      }
      res.json({
        success: true,
        data: {
          profile: facility.rows[0],
          departments: departments.rows,
          specialties: specialties.rows,
          published_details: publishedDetails.rows,
          regulatory_verification: regulatoryInfo.rows[0] ?? null,
        },
      });
    } catch {
      res.status(500).json({ success: false, message: "Unable to load hospital profile" });
    }
  },
);

router.put("/profile", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
  const parsed = facilityProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: "Invalid hospital profile", errors: parsed.error.issues });
    return;
  }
  const data = parsed.data;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const current = await client.query(
      `SELECT facility_id, facility_name, verification_status
       FROM sehatlink.healthcare_facility
       WHERE facility_id = $1 AND is_mock = $2 FOR UPDATE`,
      [req.staff!.facility_id, isMockMode()],
    );
    if (!current.rowCount) {
      await client.query("ROLLBACK");
      res.status(403).json({
        success: false,
        message: "This facility cannot be edited in the current data mode",
      });
      return;
    }
    const existingRow = current.rows[0];
    if (
      String(existingRow.verification_status || "").toLowerCase().startsWith("verified") &&
      data.facility_name !== existingRow.facility_name
    ) {
      await client.query("ROLLBACK");
      res.status(409).json({
        success: false,
        message: "Verified official facility names are locked to preserve regulatory verification integrity.",
      });
      return;
    }

    const updated = await client
      .query(
        `UPDATE sehatlink.healthcare_facility SET
           facility_name = $1, facility_type = $2, ownership = $3,
           country = $4, province = $5, city = $6, district = $7,
           area = $8, address = $9, phone = $10, email = $11, website = $12,
           latitude = $13, longitude = $14,
           location = CASE WHEN $13::double precision IS NULL OR $14::double precision IS NULL THEN NULL
                           ELSE ST_SetSRID(ST_MakePoint($14, $13), 4326)::geography END,
           published_specialties = $15, published_emergency = $16,
           published_timings = $17, description = $18, updated_at = NOW()
         WHERE facility_id = $19 AND is_mock = $20
         RETURNING facility_id, facility_name, facility_type, ownership, country,
           province, city, district, area, address, phone, email, website, description,
           (logo_blob_reference IS NOT NULL) AS has_logo,
           latitude, longitude, published_specialties, published_emergency,
           published_timings, verification_status, location_verification,
           last_checked, updated_at, (is_mock = $20) AS can_manage`,
        [
          data.facility_name,
          data.facility_type,
          data.ownership || null,
          data.country || "Pakistan",
          data.province || null,
          data.city || null,
          data.district || null,
          data.area || null,
          data.address || null,
          data.phone || null,
          data.email || null,
          data.website || null,
          data.latitude,
          data.longitude,
          data.published_specialties || null,
          data.published_emergency || null,
          data.published_timings || null,
          data.description ?? null,
          req.staff!.facility_id,
          isMockMode(),
        ],
      )
      .catch(async (err: any) => {
        if (err?.code !== "42703") throw err;
        return client.query(
          `UPDATE sehatlink.healthcare_facility SET
             facility_name = $1, facility_type = $2, ownership = $3,
             country = $4, province = $5, city = $6, district = $7,
             area = $8, address = $9, phone = $10, email = $11, website = $12,
             latitude = $13, longitude = $14,
             location = CASE WHEN $13::double precision IS NULL OR $14::double precision IS NULL THEN NULL
                             ELSE ST_SetSRID(ST_MakePoint($14, $13), 4326)::geography END,
             published_specialties = $15, published_emergency = $16,
             published_timings = $17, updated_at = NOW()
           WHERE facility_id = $18 AND is_mock = $19
           RETURNING facility_id, facility_name, facility_type, ownership, country,
             province, city, district, area, address, phone, email, website,
             latitude, longitude, published_specialties, published_emergency,
             published_timings, verification_status, location_verification,
             last_checked, updated_at, (is_mock = $19) AS can_manage`,
          [
            data.facility_name,
            data.facility_type,
            data.ownership || null,
            data.country || "Pakistan",
            data.province || null,
            data.city || null,
            data.district || null,
            data.area || null,
            data.address || null,
            data.phone || null,
            data.email || null,
            data.website || null,
            data.latitude,
            data.longitude,
            data.published_specialties || null,
            data.published_emergency || null,
            data.published_timings || null,
            req.staff!.facility_id,
            isMockMode(),
          ],
        );
      });

    await client.query(
      `INSERT INTO sehatlink.audit_log (actor_user_id, action, entity_type, entity_id, outcome, is_mock)
       VALUES ($1, 'UPDATE_HOSPITAL_PROFILE', 'HEALTHCARE_FACILITY', $2, 'Success', $3)`,
      [req.user!.user_id, req.staff!.facility_id, isMockMode()],
    );
    await client.query("COMMIT");
    res.json({ success: true, data: updated.rows[0] });
  } catch {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("Hospital profile update failed");
    res.status(500).json({ success: false, message: "Unable to update hospital profile" });
  } finally {
    client.release();
  }
});

const logoUploadMiddleware = raw({ type: ["image/jpeg", "image/png"], limit: "2mb" });

router.post(
  "/profile/logo",
  authenticate,
  requireHospitalStaff,
  requireHospitalAdmin,
  logoUploadMiddleware,
  async (req: HospitalRequest, res) => {
    const contentType = req.header("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
    const bytes = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (!validateLogoFile(bytes, contentType)) {
      res.status(400).json({ success: false, message: "Upload a valid JPEG or PNG logo up to 2 MB." });
      return;
    }
    let newRef: string | undefined;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const current = await client.query(
        `SELECT logo_blob_reference FROM sehatlink.healthcare_facility
         WHERE facility_id = $1 AND is_mock = $2 FOR UPDATE`,
        [req.staff!.facility_id, isMockMode()],
      );
      if (!current.rowCount) {
        await client.query("ROLLBACK");
        res.status(403).json({ success: false, message: "This facility cannot be edited in the current data mode." });
        return;
      }
      const previousRef = current.rows[0].logo_blob_reference as string | null;
      newRef = await uploadHospitalLogo(bytes, contentType);
      await client.query(
        `UPDATE sehatlink.healthcare_facility SET logo_blob_reference = $1, updated_at = NOW() WHERE facility_id = $2`,
        [newRef, req.staff!.facility_id],
      );
      await client.query(
        `INSERT INTO sehatlink.audit_log (actor_user_id, action, entity_type, entity_id, outcome, is_mock)
         VALUES ($1, 'UPDATE_HOSPITAL_LOGO', 'HEALTHCARE_FACILITY', $2, 'Success', $3)`,
        [req.user!.user_id, req.staff!.facility_id, isMockMode()],
      );
      await client.query("COMMIT");
      if (previousRef) await deleteHospitalLogo(previousRef).catch(() => undefined);
      res.status(201).json({ success: true, data: { has_logo: true } });
    } catch (error: any) {
      await client.query("ROLLBACK").catch(() => undefined);
      if (newRef) await deleteHospitalLogo(newRef).catch(() => undefined);
      if (error?.code === "42703") {
        res.status(503).json({ success: false, message: "Apply migration 003_hospital_administration_ops.sql to store facility logos." });
        return;
      }
      console.error("Hospital logo upload failed", safeBlobErrorCode(error));
      res.status(/not configured|public access/i.test(String(error?.message)) ? 503 : 500).json({
        success: false,
        message: /not configured|public access/i.test(String(error?.message))
          ? "Private Azure Blob storage is not configured."
          : "Unable to upload hospital logo.",
      });
    } finally {
      client.release();
    }
  },
);

router.get(
  "/profile/logo",
  authenticate,
  requireHospitalStaff,
  requireHospitalPermission("PROFILE_VIEW"),
  async (req: HospitalRequest, res) => {
    try {
      const found = await pool.query(
        `SELECT logo_blob_reference FROM sehatlink.healthcare_facility WHERE facility_id = $1`,
        [req.staff!.facility_id],
      );
      const ref = found.rows[0]?.logo_blob_reference as string | null | undefined;
      if (!ref) {
        res.status(404).json({ success: false, message: "No logo uploaded for this facility." });
        return;
      }
      const logo = await readHospitalLogo(ref);
      res.setHeader("Content-Type", logo.contentType);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.send(logo.bytes);
    } catch (error: any) {
      if (error?.code === "42703") {
        res.status(404).json({ success: false, message: "No logo uploaded for this facility." });
        return;
      }
      res.status(502).json({ success: false, message: "Unable to load hospital logo." });
    }
  },
);

router.get(
  "/profile/specialties/catalog",
  authenticate,
  requireHospitalStaff,
  requireHospitalPermission("PROFILE_VIEW", "DOCTORS_VIEW", "DOCTORS_MANAGE"),
  async (req: HospitalRequest, res) => {
    try {
      const result = await pool.query(
        `SELECT s.specialty_id, s.specialty_name, s.description
         FROM sehatlink.specialty s
         WHERE NOT EXISTS (SELECT 1 FROM sehatlink.facility_specialty fs WHERE fs.facility_id = $1 AND fs.specialty_id = s.specialty_id)
         ORDER BY s.specialty_name`,
        [req.staff!.facility_id],
      );
      res.json({ success: true, total: result.rowCount, data: result.rows });
    } catch {
      res.status(500).json({ success: false, message: "Unable to load specialty catalog" });
    }
  },
);

router.post("/profile/specialties", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
  const parsed = z.object({ specialty_id: z.number().int().positive() }).strict().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: "Invalid specialty association" });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const specialty = await client.query("SELECT specialty_id FROM sehatlink.specialty WHERE specialty_id = $1 FOR SHARE", [parsed.data.specialty_id]);
    if (!specialty.rowCount) {
      await client.query("ROLLBACK");
      res.status(404).json({ success: false, message: "Specialty catalog item not found" });
      return;
    }
    const exists = await client.query("SELECT 1 FROM sehatlink.facility_specialty WHERE facility_id = $1 AND specialty_id = $2", [
      req.staff!.facility_id,
      parsed.data.specialty_id,
    ]);
    if (exists.rowCount) {
      await client.query("ROLLBACK");
      res.status(409).json({ success: false, message: "Specialty is already associated with this hospital" });
      return;
    }
    const association = await client.query(
      `INSERT INTO sehatlink.facility_specialty (facility_id, specialty_id, verification_status, is_mock)
       VALUES ($1, $2, 'Pending', $3) RETURNING facility_id, specialty_id, verification_status, is_mock`,
      [req.staff!.facility_id, parsed.data.specialty_id, isMockMode()],
    );
    await client.query(
      `INSERT INTO sehatlink.audit_log (actor_user_id, action, entity_type, entity_id, outcome, is_mock) VALUES ($1, 'ADD_FACILITY_SPECIALTY', 'SPECIALTY', $2, 'Success', $3)`,
      [req.user!.user_id, String(parsed.data.specialty_id), isMockMode()],
    );
    await client.query("COMMIT");
    res.status(201).json({ success: true, data: association.rows[0] });
  } catch {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("Facility specialty association failed");
    res.status(500).json({ success: false, message: "Unable to add specialty" });
  } finally {
    client.release();
  }
});

router.delete("/profile/specialties/:id", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) {
    res.status(400).json({ success: false, message: "Invalid specialty ID" });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const inUse = await client.query("SELECT 1 FROM sehatlink.doctor WHERE facility_id = $1 AND specialty_id = $2 LIMIT 1", [
      req.staff!.facility_id,
      id,
    ]);
    if (inUse.rowCount) {
      await client.query("ROLLBACK");
      res.status(409).json({ success: false, message: "This specialty is assigned to one or more doctors. Update those doctor profiles first." });
      return;
    }
    const removed = await client.query(
      `DELETE FROM sehatlink.facility_specialty WHERE facility_id = $1 AND specialty_id = $2 AND is_mock = $3 RETURNING specialty_id`,
      [req.staff!.facility_id, id, isMockMode()],
    );
    if (!removed.rowCount) {
      await client.query("ROLLBACK");
      res.status(404).json({ success: false, message: "Removable specialty association not found" });
      return;
    }
    await client.query(
      `INSERT INTO sehatlink.audit_log (actor_user_id, action, entity_type, entity_id, outcome, is_mock) VALUES ($1, 'REMOVE_FACILITY_SPECIALTY', 'SPECIALTY', $2, 'Success', $3)`,
      [req.user!.user_id, String(id), isMockMode()],
    );
    await client.query("COMMIT");
    res.json({ success: true, message: "Specialty removed from this hospital" });
  } catch {
    await client.query("ROLLBACK").catch(() => undefined);
    res.status(500).json({ success: false, message: "Unable to remove specialty" });
  } finally {
    client.release();
  }
});

router.get(
  "/operations",
  authenticate,
  requireHospitalStaff,
  requireHospitalPermission("OPERATIONS_VIEW", "OPERATIONS_MANAGE", "PROFILE_VIEW"),
  async (req: HospitalRequest, res) => {
    try {
      const result = await pool
        .query(
          `SELECT oi.operational_id, oi.facility_id, oi.service_id, s.service_name,
                  oi.operational_status, oi.emergency_status,
                  oi.total_capacity, oi.occupied_beds, oi.available_capacity,
                  oi.general_ward_total, oi.general_ward_available,
                  oi.icu_total, oi.icu_available,
                  oi.emergency_beds_total, oi.emergency_beds_available,
                  oi.operating_hours, oi.emergency_operating_hours,
                  oi.updated_by, u.full_name AS updated_by_name, oi.source_url,
                  oi.verification_status, oi.last_updated, oi.notes, oi.is_mock
           FROM sehatlink.hospital_operational_info oi
           LEFT JOIN sehatlink.service s ON s.service_id = oi.service_id
           LEFT JOIN sehatlink.hospital_staff hs ON hs.staff_id = oi.updated_by
           LEFT JOIN sehatlink.app_user u ON u.user_id = hs.user_id
           WHERE oi.facility_id = $1 AND oi.is_mock = $2
           ORDER BY oi.last_updated DESC NULLS LAST, oi.operational_id DESC`,
          [req.staff!.facility_id, isMockMode()],
        )
        .catch(async (err: any) => {
          if (err?.code !== "42703") throw err;
          return pool.query(
            `SELECT oi.operational_id, oi.facility_id, oi.service_id, s.service_name,
                    oi.operational_status, oi.total_capacity, oi.available_capacity,
                    oi.updated_by, u.full_name AS updated_by_name, oi.source_url,
                    oi.verification_status, oi.last_updated, oi.notes, oi.is_mock
             FROM sehatlink.hospital_operational_info oi
             LEFT JOIN sehatlink.service s ON s.service_id = oi.service_id
             LEFT JOIN sehatlink.hospital_staff hs ON hs.staff_id = oi.updated_by
             LEFT JOIN sehatlink.app_user u ON u.user_id = hs.user_id
             WHERE oi.facility_id = $1 AND oi.is_mock = $2
             ORDER BY oi.last_updated DESC NULLS LAST, oi.operational_id DESC`,
            [req.staff!.facility_id, isMockMode()],
          );
        });

      const rows = result.rows.map(row => ({
        ...row,
        is_stale: isReportStale(row.last_updated),
      }));
      res.json({
        success: true,
        total: rows.length,
        stale_after_hours: operationalStaleHours(),
        data: rows,
      });
    } catch {
      res.status(500).json({ success: false, message: "Unable to fetch operational reports" });
    }
  },
);

router.post(
  "/operations",
  authenticate,
  requireHospitalStaff,
  requireHospitalPermission("OPERATIONS_MANAGE"),
  async (req: HospitalRequest, res) => {
    const parsed = operationalReportInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: "Invalid operational report", errors: parsed.error.issues });
      return;
    }
    const data = parsed.data;
    if (data.last_updated && new Date(data.last_updated).getTime() > Date.now() + 5 * 60 * 1000) {
      res.status(400).json({ success: false, message: "Reporting time cannot be in the future" });
      return;
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      if (data.service_id != null) {
        const service = await client.query(
          `SELECT 1 FROM sehatlink.facility_service
           WHERE facility_id = $1 AND service_id = $2 AND is_mock = $3 FOR SHARE`,
          [req.staff!.facility_id, data.service_id, isMockMode()],
        );
        if (!service.rowCount) {
          await client.query("ROLLBACK");
          res.status(400).json({ success: false, message: "Service is not an editable association at your hospital" });
          return;
        }
      }

      const inserted = await client
        .query(
          `INSERT INTO sehatlink.hospital_operational_info
             (facility_id, service_id, operational_status, emergency_status,
              total_capacity, occupied_beds, available_capacity,
              general_ward_total, general_ward_available,
              icu_total, icu_available,
              emergency_beds_total, emergency_beds_available,
              operating_hours, emergency_operating_hours,
              updated_by, source_url, verification_status,
              last_updated, notes, is_mock)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, 'Pending', COALESCE($18::timestamptz, NOW()), $19, $20)
           RETURNING operational_id, facility_id, service_id, operational_status, emergency_status,
             total_capacity, occupied_beds, available_capacity,
             general_ward_total, general_ward_available,
             icu_total, icu_available,
             emergency_beds_total, emergency_beds_available,
             operating_hours, emergency_operating_hours,
             updated_by, source_url, verification_status, last_updated, notes, is_mock`,
          [
            req.staff!.facility_id,
            data.service_id,
            data.operational_status,
            data.emergency_status,
            data.total_capacity,
            data.occupied_beds,
            data.available_capacity,
            data.general_ward_total,
            data.general_ward_available,
            data.icu_total,
            data.icu_available,
            data.emergency_beds_total,
            data.emergency_beds_available,
            data.operating_hours,
            data.emergency_operating_hours,
            req.staff!.staff_id,
            data.source_url,
            data.last_updated ?? null,
            data.notes,
            isMockMode(),
          ],
        )
        .catch(async (err: any) => {
          if (err?.code !== "42703") throw err;
          return client.query(
            `INSERT INTO sehatlink.hospital_operational_info
               (facility_id, service_id, operational_status, total_capacity,
                available_capacity, updated_by, source_url, verification_status,
                last_updated, notes, is_mock)
             VALUES ($1, $2, $3, $4, $5, $6, $7, 'Pending', COALESCE($8::timestamptz, NOW()), $9, $10)
             RETURNING operational_id, facility_id, service_id, operational_status,
               total_capacity, available_capacity, updated_by, source_url,
               verification_status, last_updated, notes, is_mock`,
            [
              req.staff!.facility_id,
              data.service_id,
              data.operational_status,
              data.total_capacity,
              data.available_capacity,
              req.staff!.staff_id,
              data.source_url,
              data.last_updated ?? null,
              data.notes,
              isMockMode(),
            ],
          );
        });

      const report = {
        ...inserted.rows[0],
        is_stale: isReportStale(inserted.rows[0].last_updated),
      };
      await client.query(
        `INSERT INTO sehatlink.audit_log (actor_user_id, action, entity_type, entity_id, outcome, is_mock)
         VALUES ($1, 'CREATE_OPERATIONAL_REPORT', 'HOSPITAL_OPERATIONAL_INFO', $2, 'Success', $3)`,
        [req.user!.user_id, String(report.operational_id), isMockMode()],
      );
      await client.query("COMMIT");
      res.status(201).json({ success: true, data: report });
    } catch {
      await client.query("ROLLBACK").catch(() => undefined);
      console.error("Hospital operational report creation failed");
      res.status(500).json({ success: false, message: "Unable to submit operational report" });
    } finally {
      client.release();
    }
  },
);

const recordFilters = z.object({
  patient_id: z.coerce.number().int().positive().optional(),
  record_category: z.enum(["Prescription", "Lab Report", "Medical Report", "Discharge Summary", "Other"]).optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
}).strict().refine(value => !value.from || !value.to || value.from <= value.to, {
  message: "Start date must not be after end date",
  path: ["from"],
});

router.get("/records/patients", authenticate, requireHospitalStaff, requireHospitalPermission("RECORDS_VIEW", "RECORDS_UPLOAD", "RECORDS_DOWNLOAD"), async (req: HospitalRequest, res) => {
  try {
    const result = await pool.query(
      `SELECT hpl.link_id, hpl.patient_id, p.user_id, u.full_name AS patient_name,
              hpl.local_mrn, hpl.verification_status, hpl.created_at
       FROM sehatlink.hospital_patient_link hpl
       JOIN sehatlink.patient p ON p.patient_id = hpl.patient_id
       JOIN sehatlink.app_user u ON u.user_id = p.user_id
       WHERE hpl.facility_id = $1 AND hpl.is_mock = $2 AND u.is_mock = $2 AND u.is_active = true
       ORDER BY CASE WHEN hpl.verification_status = 'Verified' THEN 0 ELSE 1 END,
                u.full_name, hpl.created_at DESC`,
      [req.staff!.facility_id, isMockMode()],
    );
    res.json({ success: true, total: result.rowCount, data: result.rows });
  } catch {
    res.status(500).json({ success: false, message: "Unable to load linked patients" });
  }
});

router.get("/records/consents", authenticate, requireHospitalStaff, requireHospitalPermission("RECORDS_VIEW"), async (req: HospitalRequest, res) => {
  try {
    const result = await pool.query(
      `SELECT c.consent_id, c.patient_id, u.full_name AS patient_name, c.purpose,
              CASE WHEN c.revoked_at IS NOT NULL OR c.status = 'Revoked' THEN 'Revoked'
                   WHEN c.status = 'Expired' OR c.expires_at IS NULL OR c.expires_at <= NOW() THEN 'Expired'
                   WHEN c.status = 'Active' AND c.granted_at <= NOW() THEN 'Active'
                   ELSE 'Unavailable' END AS access_status,
              c.granted_at, c.expires_at, c.revoked_at,
              count(DISTINCT cr.record_id)::int AS shared_record_count
       FROM sehatlink.consent c
       JOIN sehatlink.patient p ON p.patient_id = c.patient_id
       JOIN sehatlink.app_user u ON u.user_id = p.user_id
       JOIN sehatlink.hospital_patient_link hpl
         ON hpl.patient_id = c.patient_id AND hpl.facility_id = c.recipient_facility_id
       LEFT JOIN sehatlink.consent_record cr
         ON cr.consent_id = c.consent_id AND cr.patient_id = c.patient_id
       WHERE c.recipient_facility_id = $1 AND c.is_mock = $2 AND u.is_mock = $2 AND u.is_active = true
         AND hpl.verification_status = 'Verified' AND hpl.is_mock = $2
       GROUP BY c.consent_id, c.patient_id, u.full_name
       ORDER BY c.granted_at DESC, c.consent_id DESC`,
      [req.staff!.facility_id, isMockMode()],
    );
    res.setHeader("Cache-Control", "no-store, private");
    res.json({ success: true, total: result.rowCount, data: result.rows });
  } catch {
    res.status(500).json({ success: false, message: "Unable to load patient consent status" });
  }
});

router.get("/records", authenticate, requireHospitalStaff, requireHospitalPermission("RECORDS_VIEW", "RECORDS_DOWNLOAD"), async (req: HospitalRequest, res) => {
  const parsed = recordFilters.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ success: false, message: "Invalid medical record filters", errors: parsed.error.issues });
  try {
    const result = await pool.query(
      `SELECT m.record_id, m.patient_id, pu.full_name AS patient_name,
              m.record_title, m.record_category, m.record_date, m.description,
              m.file_name, m.file_type, m.file_size_bytes, m.storage_status,
              m.source_type, m.source_facility_id, source.facility_name AS source_facility_name,
              uploader.full_name AS uploaded_by_name, m.created_at, m.updated_at,
              CASE WHEN m.source_type = 'Hospital' AND m.source_facility_id = $1
                   THEN 'hospital_contributed' ELSE 'patient_shared' END AS access_source,
              CASE WHEN m.source_type = 'Hospital' AND m.source_facility_id = $1
                   THEN 'Not required' ELSE 'Active' END AS consent_status,
              c.purpose AS consent_purpose, c.granted_at AS consent_granted_at,
              c.expires_at AS consent_expires_at
       FROM sehatlink.medical_record m
       JOIN sehatlink.patient p ON p.patient_id = m.patient_id
       JOIN sehatlink.app_user pu ON pu.user_id = p.user_id
       LEFT JOIN sehatlink.app_user uploader ON uploader.user_id = m.uploaded_by
       LEFT JOIN sehatlink.healthcare_facility source ON source.facility_id = m.source_facility_id
       LEFT JOIN LATERAL (
         SELECT c0.consent_id, c0.purpose, c0.granted_at, c0.expires_at
         FROM sehatlink.consent_record cr0
         JOIN sehatlink.consent c0 ON c0.consent_id = cr0.consent_id AND c0.patient_id = cr0.patient_id
         WHERE cr0.record_id = m.record_id AND cr0.patient_id = m.patient_id
           AND c0.recipient_facility_id = $1 AND c0.status = 'Active'
           AND c0.granted_at <= NOW() AND c0.revoked_at IS NULL
           AND c0.expires_at IS NOT NULL AND c0.expires_at > NOW() AND c0.is_mock = $2
         ORDER BY c0.granted_at DESC, c0.consent_id DESC LIMIT 1
       ) c ON true
       WHERE m.is_mock = $2 AND pu.is_mock = $2 AND pu.is_active = true
         AND EXISTS (
           SELECT 1 FROM sehatlink.hospital_patient_link hpl
           WHERE hpl.patient_id = m.patient_id AND hpl.facility_id = $1
             AND hpl.verification_status = 'Verified' AND hpl.is_mock = $2
         )
         AND ((m.source_type = 'Hospital' AND m.source_facility_id = $1) OR c.consent_id IS NOT NULL)
         AND ($3::int IS NULL OR m.patient_id = $3)
         AND ($4::varchar IS NULL OR m.record_category = $4)
         AND ($5::date IS NULL OR m.record_date >= $5)
         AND ($6::date IS NULL OR m.record_date <= $6)
       ORDER BY m.record_date DESC NULLS LAST, m.created_at DESC, m.record_id DESC`,
      [req.staff!.facility_id, isMockMode(), parsed.data.patient_id ?? null,
        parsed.data.record_category ?? null, parsed.data.from ?? null, parsed.data.to ?? null],
    );
    if (result.rows.length) {
      await pool.query(
        `INSERT INTO sehatlink.audit_log (actor_user_id, action, entity_type, entity_id, outcome, description, is_mock)
         SELECT $1, 'VIEW_MEDICAL_RECORD', 'MEDICAL_RECORD', x.record_id::text, 'Success', $2, $3
         FROM unnest($4::int[]) AS x(record_id)`,
        [req.user!.user_id, `facility_id=${req.staff!.facility_id}; source=list`, isMockMode(), result.rows.map(row => row.record_id)],
      );
    }
    res.setHeader("Cache-Control", "no-store, private");
    res.json({ success: true, total: result.rowCount, data: result.rows });
  } catch (error: any) {
    if (error?.code === "42P01") return res.status(503).json({ success: false, message: "Apply migrations 001_patient_auth_vault.sql and 003_hospital_administration_ops.sql first." });
    res.status(500).json({ success: false, message: "Unable to fetch authorized medical records" });
  }
});

// The upload creates only a hospital-authored record. It does not grant access
// to the patient's other records; later views/downloads still use this policy.
router.post("/records/upload", authenticate, requireHospitalStaff, requireHospitalPermission("RECORDS_UPLOAD"), medicalUpload, async (req: HospitalRequest, res) => {
  const parsed = medicalUploadMetadata.safeParse(req.query);
  const contentType = req.header("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
  const originalName = req.header("x-file-name")?.trim() ?? "";
  const safeName = originalName.split(/[\\/]/).pop() ?? "";
  const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  if (!parsed.success || !safeName || safeName.length > 250 || /[\r\n\0]/.test(safeName)) {
    return res.status(400).json({ success: false, message: "Invalid upload metadata or missing document" });
  }
  const file = { buffer, contentType, originalName: safeName };
  const fileError = validateMedicalDocument(file);
  if (fileError) return res.status(buffer.length > 10 * 1024 * 1024 ? 413 : 400).json({ success: false, message: fileError });

  const client = await pool.connect();
  let blobReference: string | undefined;
  try {
    await client.query("BEGIN");
    const link = await client.query(
      `SELECT hpl.link_id
       FROM sehatlink.hospital_patient_link hpl
       JOIN sehatlink.patient p ON p.patient_id = hpl.patient_id
       JOIN sehatlink.app_user u ON u.user_id = p.user_id
       WHERE hpl.patient_id = $1 AND hpl.facility_id = $2
         AND hpl.verification_status = 'Verified' AND hpl.is_mock = $3
         AND u.is_active = true AND u.is_mock = $3
       LIMIT 1 FOR SHARE OF hpl, p, u`,
      [parsed.data.patient_id, req.staff!.facility_id, isMockMode()],
    );
    if (link.rowCount !== 1) {
      await client.query("ROLLBACK");
      return res.status(403).json({ success: false, message: "Verified patient association required" });
    }
    blobReference = await uploadMedicalDocument(file);
    const inserted = await client.query(
      `INSERT INTO sehatlink.medical_record
         (patient_id, uploaded_by, source_facility_id, record_title, record_category,
          record_date, description, file_name, file_type, file_size_bytes,
          blob_reference, storage_status, source_type, is_mock)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'Uploaded', 'Hospital', $12)
       RETURNING record_id, patient_id, record_title, record_category, record_date,
                 description, file_name, file_type, file_size_bytes, storage_status,
                 source_type, created_at`,
      [parsed.data.patient_id, req.user!.user_id, req.staff!.facility_id, parsed.data.record_title,
        parsed.data.record_category, parsed.data.record_date ?? null, parsed.data.description ?? null,
        safeName, contentType, buffer.length, blobReference, isMockMode()],
    );
    await writeMedicalRecordAudit(client, req.user!.user_id, inserted.rows[0].record_id,
      req.staff!.facility_id, "UPLOAD_MEDICAL_RECORD", "Success", isMockMode());
    await client.query("COMMIT");
    res.status(201).json({ success: true, data: { ...inserted.rows[0], access_source: "hospital_contributed", consent_status: "Not required" } });
  } catch (error: any) {
    await client.query("ROLLBACK").catch(() => undefined);
    if (blobReference) await deleteMedicalDocument(blobReference).catch(() => console.error("Medical document cleanup failed after metadata error"));
    if (error?.code === "42P01") return res.status(503).json({ success: false, message: "Apply migration 001_patient_auth_vault.sql first." });
    if (error?.message?.includes("not configured") || error?.message?.includes("public access disabled")) return res.status(503).json({ success: false, message: "Private Azure Blob storage is not configured correctly." });
    console.error("Medical document upload failed", safeBlobErrorCode(error));
    res.status(500).json({ success: false, message: "Unable to upload medical document" });
  } finally {
    client.release();
  }
});

router.get("/records/:id/file", authenticate, requireHospitalStaff, requireHospitalPermission("RECORDS_DOWNLOAD"), async (req: HospitalRequest, res) => {
  const recordId = Number(req.params.id);
  if (!Number.isSafeInteger(recordId) || recordId <= 0) return res.status(400).json({ success: false, message: "Invalid record ID" });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { record, decision } = await authorizeHospitalRecord(client, recordId, req.staff!.facility_id, isMockMode());
    if (!record || !decision.allowed || record.storage_status !== "Uploaded" || !record.blob_reference) {
      const reason = !record ? "record_not_found" : !decision.allowed ? decision.reason : "document_unavailable";
      await writeMedicalRecordAudit(client, req.user!.user_id, recordId, req.staff!.facility_id, "DOWNLOAD_MEDICAL_RECORD", "Denied", isMockMode(), reason);
      await client.query("COMMIT");
      return res.status(404).json({ success: false, message: "Authorized document not found" });
    }
    let blob: Awaited<ReturnType<typeof readMedicalDocument>>;
    try {
      blob = await readMedicalDocument(record.blob_reference);
    } catch (error) {
      await writeMedicalRecordAudit(client, req.user!.user_id, recordId, req.staff!.facility_id, "DOWNLOAD_MEDICAL_RECORD", "Failed", isMockMode(), safeBlobErrorCode(error));
      await client.query("COMMIT");
      return res.status(502).json({ success: false, message: "Unable to retrieve medical document" });
    }
    await writeMedicalRecordAudit(client, req.user!.user_id, recordId, req.staff!.facility_id, "DOWNLOAD_MEDICAL_RECORD", "Success", isMockMode());
    await client.query("COMMIT");
    const fileName = String(record.file_name || "medical-record").replace(/[^\x20-\x7e]|["\\]/g, "_").trim() || "medical-record";
    const viewInline = req.query.view === "1";
    res.setHeader("Cache-Control", "no-store, private");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Type", blob.contentType);
    res.setHeader("Content-Disposition", `${viewInline ? "inline" : "attachment"}; filename="${fileName}"`);
    res.send(blob.bytes);
  } catch (error: any) {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("Medical document retrieval failed", safeBlobErrorCode(error));
    res.status(500).json({ success: false, message: "Unable to retrieve medical document" });
  } finally {
    client.release();
  }
});

router.get("/records/:id/access-history", authenticate, requireHospitalStaff, requireHospitalPermission("RECORDS_VIEW"), async (req: HospitalRequest, res) => {
  const recordId = Number(req.params.id);
  if (!Number.isSafeInteger(recordId) || recordId <= 0) return res.status(400).json({ success: false, message: "Invalid record ID" });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const visible = await client.query(
      `SELECT m.record_id
       FROM sehatlink.medical_record m
       WHERE m.record_id = $1 AND m.is_mock = $3
         AND EXISTS (SELECT 1 FROM sehatlink.hospital_patient_link hpl
                     WHERE hpl.patient_id = m.patient_id AND hpl.facility_id = $2
                       AND hpl.verification_status = 'Verified' AND hpl.is_mock = $3)
         AND ((m.source_type = 'Hospital' AND m.source_facility_id = $2)
              OR EXISTS (SELECT 1 FROM sehatlink.consent_record cr
                         JOIN sehatlink.consent c ON c.consent_id = cr.consent_id AND c.patient_id = cr.patient_id
                         WHERE cr.record_id = m.record_id AND cr.patient_id = m.patient_id
                           AND c.recipient_facility_id = $2 AND c.is_mock = $3))`,
      [recordId, req.staff!.facility_id, isMockMode()],
    );
    if (visible.rowCount !== 1) {
      await writeMedicalRecordAudit(client, req.user!.user_id, recordId, req.staff!.facility_id, "VIEW_MEDICAL_RECORD_ACCESS_HISTORY", "Denied", isMockMode(), "record_not_visible_to_facility");
      await client.query("COMMIT");
      return res.status(404).json({ success: false, message: "Record access history not found" });
    }
    const history = await client.query(
      `SELECT a.audit_id, a.action, a.outcome, a.description, a.created_at,
              u.full_name AS actor_name, hs.staff_id, f.facility_name AS hospital_name,
              CASE WHEN hs.staff_id IS NOT NULL THEN 'Hospital staff'
                   WHEN c.consent_id IS NOT NULL THEN 'Patient' ELSE 'Unknown' END AS actor_type
       FROM sehatlink.audit_log a
       LEFT JOIN sehatlink.app_user u ON u.user_id = a.actor_user_id
       LEFT JOIN sehatlink.hospital_staff hs ON hs.user_id = a.actor_user_id AND hs.facility_id = $2
       LEFT JOIN sehatlink.consent c ON a.entity_type = 'CONSENT'
         AND a.entity_id = c.consent_id::text AND c.recipient_facility_id = $2 AND c.is_mock = $3
         AND EXISTS (SELECT 1 FROM sehatlink.consent_record cr
                     WHERE cr.consent_id = c.consent_id AND cr.patient_id = c.patient_id AND cr.record_id = $1)
       LEFT JOIN sehatlink.healthcare_facility f ON f.facility_id = COALESCE(hs.facility_id, c.recipient_facility_id)
       WHERE a.is_mock = $3 AND (
         (a.entity_type = 'MEDICAL_RECORD' AND a.entity_id = $1::text AND hs.facility_id = $2)
         OR (a.entity_type = 'CONSENT' AND c.consent_id IS NOT NULL)
       )
       ORDER BY a.created_at DESC, a.audit_id DESC`,
      [recordId, req.staff!.facility_id, isMockMode()],
    );
    await writeMedicalRecordAudit(client, req.user!.user_id, recordId, req.staff!.facility_id, "VIEW_MEDICAL_RECORD_ACCESS_HISTORY", "Success", isMockMode());
    await client.query("COMMIT");
    res.setHeader("Cache-Control", "no-store, private");
    res.json({ success: true, total: history.rowCount, data: history.rows });
  } catch {
    await client.query("ROLLBACK").catch(() => undefined);
    res.status(500).json({ success: false, message: "Unable to load record access history" });
  } finally {
    client.release();
  }
});

router.get("/records/:id", authenticate, requireHospitalStaff, requireHospitalPermission("RECORDS_VIEW"), async (req: HospitalRequest, res) => {
  const recordId = Number(req.params.id);
  if (!Number.isSafeInteger(recordId) || recordId <= 0) return res.status(400).json({ success: false, message: "Invalid record ID" });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { record, decision } = await authorizeHospitalRecord(client, recordId, req.staff!.facility_id, isMockMode());
    if (!record || !decision.allowed) {
      const reason = decision.allowed ? "record_not_found" : decision.reason;
      await writeMedicalRecordAudit(client, req.user!.user_id, recordId, req.staff!.facility_id, "VIEW_MEDICAL_RECORD", "Denied", isMockMode(), reason);
      await client.query("COMMIT");
      return res.status(404).json({ success: false, message: "Authorized record not found" });
    }
    await writeMedicalRecordAudit(client, req.user!.user_id, recordId, req.staff!.facility_id, "VIEW_MEDICAL_RECORD", "Success", isMockMode());
    await client.query("COMMIT");
    const { blob_reference: _blobReference, patient_user_id: _patientUserId, patient_active: _patientActive, uploaded_by: _uploadedBy, ...safeRecord } = record;
    res.setHeader("Cache-Control", "no-store, private");
    res.json({
      success: true,
      data: {
        ...safeRecord,
        access_source: decision.mode,
        consent_status: decision.mode === "hospital_contributed" ? "Not required" : "Active",
        consent_purpose: decision.consent?.purpose ?? null,
        consent_expires_at: decision.consent?.expires_at ?? null,
      },
    });
  } catch {
    await client.query("ROLLBACK").catch(() => undefined);
    res.status(500).json({ success: false, message: "Unable to load authorized record details" });
  } finally {
    client.release();
  }
});

// Doctor profiles and schedules are managed only for the authenticated
// administrator's facility. The schema has no doctor/department link.

const doctorSchema = z.object({
  doctor_name: z.string().trim().min(2).max(150),
  qualification: z.string().trim().max(250).nullable().optional(),
  pmdc_number: z.string().trim().max(60).nullable().optional(),
  is_active: z.boolean().optional(),
  experience_years: z.number().int().min(0).nullable().optional(),
  consultation_fee: z.number().min(0).max(99999999.99).nullable().optional(),
  specialty_id: z.number().int().positive().nullable().optional(),
  opd_days: z.string().trim().max(150).nullable().optional(),
  opd_timings: z.string().trim().max(150).nullable().optional(),
  source_url: httpSourceUrl.optional(),
}).strict();
function scheduleData(data: z.infer<typeof scheduleSchema>) {
  return [data.day_name, `${data.start_time}-${data.end_time}`, data.venue, data.source_url] as const;
}

router.get("/doctors/catalog", authenticate, requireHospitalStaff, requireHospitalPermission("DOCTORS_VIEW", "DOCTORS_MANAGE"), async (req: HospitalRequest, res) => {
  try {
    const [departments, specialties] = await Promise.all([
      pool.query(
        `SELECT d.department_id, d.department_name
         FROM sehatlink.facility_department fd
         JOIN sehatlink.department d ON d.department_id = fd.department_id
         WHERE fd.facility_id = $1 ORDER BY d.department_name`,
        [req.staff!.facility_id]
      ),
      pool.query(
        `SELECT s.specialty_id, s.specialty_name
         FROM sehatlink.facility_specialty fs
         JOIN sehatlink.specialty s ON s.specialty_id = fs.specialty_id
         WHERE fs.facility_id = $1 ORDER BY s.specialty_name`,
        [req.staff!.facility_id]
      ),
    ]);
    res.json({ success: true, data: { departments: departments.rows, specialties: specialties.rows } });
  } catch {
    res.status(500).json({ success: false, message: "Unable to fetch doctor options" });
  }
});

router.get("/doctors", authenticate, requireHospitalStaff, requireHospitalPermission("DOCTORS_VIEW", "DOCTORS_MANAGE"), async (req: HospitalRequest, res) => {
  try {
    const result = await pool.query(
      `SELECT d.doctor_id, d.facility_id, d.specialty_id, s.specialty_name,
              d.doctor_name, d.qualification, d.experience_years,
              d.consultation_fee, d.opd_days, d.opd_timings, d.pmdc_number, d.is_active, d.source_url,
              d.verification_status, d.is_mock,
              (d.is_mock AND EXISTS (
                SELECT 1 FROM sehatlink.doctor_schedule ds WHERE ds.doctor_id = d.doctor_id
              )) AS has_schedules,
              d.is_mock AS can_manage
       FROM sehatlink.doctor d
       LEFT JOIN sehatlink.specialty s ON s.specialty_id = d.specialty_id
       WHERE d.facility_id = $1
       ORDER BY d.doctor_name, d.doctor_id`,
      [req.staff!.facility_id]
    );
    res.json({ success: true, total: result.rowCount, data: result.rows });
  } catch {
    res.status(500).json({ success: false, message: "Unable to fetch hospital doctors" });
  }
});

router.post("/doctors", authenticate, requireHospitalStaff, requireHospitalPermission("DOCTORS_MANAGE"), async (req: HospitalRequest, res) => {
  const parsed = doctorSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: "Invalid doctor details", errors: parsed.error.issues });
    return;
  }
  const data = parsed.data;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    if (data.specialty_id != null) {
      const allowed = await client.query(
        `SELECT 1 FROM sehatlink.facility_specialty
         WHERE facility_id = $1 AND specialty_id = $2`,
        [req.staff!.facility_id, data.specialty_id]
      );
      if (!allowed.rowCount) {
        await client.query("ROLLBACK");
        res.status(400).json({ success: false, message: "Specialty is not associated with your hospital" });
        return;
      }
    }
    const result = await client.query(
      `INSERT INTO sehatlink.doctor
         (facility_id, specialty_id, doctor_name, qualification,
          experience_years, consultation_fee, opd_days, opd_timings, pmdc_number, is_active,
          source_url, verification_status, is_mock)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'Pending', true)
       RETURNING *`,
      [req.staff!.facility_id, data.specialty_id ?? null, data.doctor_name,
       data.qualification || null, data.experience_years ?? null,
       data.consultation_fee ?? null, data.opd_days || null,
       data.opd_timings || null, data.pmdc_number || null, data.is_active ?? true, data.source_url || null]
    );
    const doctor = result.rows[0];
    await client.query(
      `INSERT INTO sehatlink.audit_log
         (actor_user_id, action, entity_type, entity_id, outcome, is_mock)
       VALUES ($1, 'CREATE_HOSPITAL_DOCTOR', 'DOCTOR', $2, 'Success', true)`,
      [req.user!.user_id, String(doctor.doctor_id)]
    );
    await client.query("COMMIT");
    res.status(201).json({ success: true, data: doctor });
  } catch {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("Hospital doctor creation failed");
    res.status(500).json({ success: false, message: "Unable to add doctor" });
  } finally { client.release(); }
});

router.get("/doctors/:id", authenticate, requireHospitalStaff, requireHospitalPermission("DOCTORS_VIEW", "DOCTORS_MANAGE"), async (req: HospitalRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) {
    res.status(400).json({ success: false, message: "Invalid doctor ID" });
    return;
  }
  try {
    const result = await pool.query(
      `SELECT d.*, s.specialty_name, d.is_mock AS can_manage
       FROM sehatlink.doctor d LEFT JOIN sehatlink.specialty s ON s.specialty_id = d.specialty_id
       WHERE d.doctor_id = $1 AND d.facility_id = $2`,
      [id, req.staff!.facility_id]
    );
    if (!result.rowCount) { res.status(404).json({ success: false, message: "Doctor not found" }); return; }
    res.json({ success: true, data: result.rows[0] });
  } catch { res.status(500).json({ success: false, message: "Unable to fetch doctor details" }); }
});

router.patch("/doctors/:id", authenticate, requireHospitalStaff, requireHospitalPermission("DOCTORS_MANAGE"), async (req: HospitalRequest, res) => {
  const id = Number(req.params.id);
  const parsed = doctorSchema.safeParse(req.body);
  if (!Number.isSafeInteger(id) || id <= 0 || !parsed.success) {
    res.status(400).json({ success: false, message: "Invalid doctor update", errors: parsed.success ? undefined : parsed.error.issues });
    return;
  }
  const data = parsed.data;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const current = await client.query(
      `SELECT doctor_id FROM sehatlink.doctor
       WHERE doctor_id = $1 AND facility_id = $2 AND is_mock = true FOR UPDATE`,
      [id, req.staff!.facility_id]
    );
    if (!current.rowCount) { await client.query("ROLLBACK"); res.status(404).json({ success: false, message: "Editable doctor not found" }); return; }
    if (data.specialty_id != null) {
      const allowed = await client.query(
        `SELECT 1 FROM sehatlink.facility_specialty WHERE facility_id = $1 AND specialty_id = $2`,
        [req.staff!.facility_id, data.specialty_id]
      );
      if (!allowed.rowCount) { await client.query("ROLLBACK"); res.status(400).json({ success: false, message: "Specialty is not associated with your hospital" }); return; }
    }
    const result = await client.query(
      `UPDATE sehatlink.doctor SET specialty_id = $1, doctor_name = $2,
         qualification = $3, experience_years = $4, consultation_fee = $5,
         opd_days = $6, opd_timings = $7, pmdc_number = $8, is_active = $9, source_url = $10,
         verification_status = 'Pending'
       WHERE doctor_id = $11 AND facility_id = $12 AND is_mock = true
       RETURNING *`,
      [data.specialty_id ?? null, data.doctor_name, data.qualification || null,
       data.experience_years ?? null, data.consultation_fee ?? null,
       data.opd_days || null, data.opd_timings || null, data.pmdc_number || null, data.is_active ?? true, data.source_url || null,
       id, req.staff!.facility_id]
    );
    await client.query(
      `INSERT INTO sehatlink.audit_log (actor_user_id, action, entity_type, entity_id, outcome, is_mock)
       VALUES ($1, 'UPDATE_HOSPITAL_DOCTOR', 'DOCTOR', $2, 'Success', true)`,
      [req.user!.user_id, String(id)]
    );
    await client.query("COMMIT");
    res.json({ success: true, data: result.rows[0] });
  } catch {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("Hospital doctor update failed");
    res.status(500).json({ success: false, message: "Unable to update doctor" });
  } finally { client.release(); }
});

router.delete("/doctors/:id", authenticate, requireHospitalStaff, requireHospitalPermission("DOCTORS_MANAGE"), async (req: HospitalRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) { res.status(400).json({ success: false, message: "Invalid doctor ID" }); return; }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const doctor = await client.query(
      `SELECT doctor_id FROM sehatlink.doctor WHERE doctor_id = $1 AND facility_id = $2 AND is_mock = true FOR UPDATE`,
      [id, req.staff!.facility_id]
    );
    if (!doctor.rowCount) { await client.query("ROLLBACK"); res.status(404).json({ success: false, message: "Removable doctor not found" }); return; }
    await client.query("DELETE FROM sehatlink.doctor_schedule WHERE doctor_id = $1", [id]);
    await client.query("DELETE FROM sehatlink.doctor WHERE doctor_id = $1 AND facility_id = $2 AND is_mock = true", [id, req.staff!.facility_id]);
    await client.query(
      `INSERT INTO sehatlink.audit_log (actor_user_id, action, entity_type, entity_id, outcome, is_mock)
       VALUES ($1, 'REMOVE_HOSPITAL_DOCTOR', 'DOCTOR', $2, 'Success', true)`,
      [req.user!.user_id, String(id)]
    );
    await client.query("COMMIT");
    res.json({ success: true, message: "Doctor and associated schedules removed from your facility" });
  } catch {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("Hospital doctor removal failed");
    res.status(500).json({ success: false, message: "Unable to remove doctor" });
  } finally { client.release(); }
});

router.get("/doctors/:id/schedules", authenticate, requireHospitalStaff, requireHospitalPermission("DOCTORS_VIEW", "DOCTORS_MANAGE"), async (req: HospitalRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) { res.status(400).json({ success: false, message: "Invalid doctor ID" }); return; }
  try {
    const doctor = await pool.query("SELECT doctor_id FROM sehatlink.doctor WHERE doctor_id = $1 AND facility_id = $2", [id, req.staff!.facility_id]);
    if (!doctor.rowCount) { res.status(404).json({ success: false, message: "Doctor not found" }); return; }
    const result = await pool.query(
      `SELECT schedule_id, doctor_id, day_name, timings, venue, source_url, verification_status, collected_at
       FROM sehatlink.doctor_schedule WHERE doctor_id = $1 ORDER BY
       CASE day_name WHEN 'Monday' THEN 1 WHEN 'Tuesday' THEN 2 WHEN 'Wednesday' THEN 3 WHEN 'Thursday' THEN 4 WHEN 'Friday' THEN 5 WHEN 'Saturday' THEN 6 WHEN 'Sunday' THEN 7 ELSE 8 END, timings`,
      [id]
    );
    res.json({ success: true, total: result.rowCount, data: result.rows });
  } catch { res.status(500).json({ success: false, message: "Unable to fetch doctor schedules" }); }
});

async function checkDoctorOverlap(client: import("pg").PoolClient, doctorId: number, dayName: string, timings: string, exceptSchedule?: number) {
  if (!scheduleRange(timings)) return false;
  const result = await client.query(
    `SELECT schedule_id, timings FROM sehatlink.doctor_schedule
     WHERE doctor_id = $1 AND day_name = $2 AND ($3::bigint IS NULL OR schedule_id <> $3)`,
    [doctorId, dayName, exceptSchedule ?? null]
  );
  return result.rows.some(row => schedulesOverlap(timings, row.timings));
}

router.post("/doctors/:id/schedules", authenticate, requireHospitalStaff, requireHospitalPermission("DOCTORS_MANAGE"), async (req: HospitalRequest, res) => {
  const id = Number(req.params.id);
  const parsed = scheduleSchema.safeParse(req.body);
  if (!Number.isSafeInteger(id) || id <= 0 || !parsed.success) { res.status(400).json({ success: false, message: "Invalid schedule details", errors: parsed.success ? undefined : parsed.error.issues }); return; }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const doctor = await client.query("SELECT doctor_id FROM sehatlink.doctor WHERE doctor_id = $1 AND facility_id = $2 AND is_mock = true FOR UPDATE", [id, req.staff!.facility_id]);
    if (!doctor.rowCount) { await client.query("ROLLBACK"); res.status(404).json({ success: false, message: "Editable doctor not found" }); return; }
    const [day, timings, venue, sourceUrl] = scheduleData(parsed.data);
    if (await checkDoctorOverlap(client, id, day, timings)) { await client.query("ROLLBACK"); res.status(409).json({ success: false, message: "This schedule overlaps another schedule for the same day" }); return; }
    const inserted = await client.query(
      `INSERT INTO sehatlink.doctor_schedule (doctor_id, day_name, timings, venue, source_url)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`, [id, day, timings, venue, sourceUrl]
    );
    await client.query(`INSERT INTO sehatlink.audit_log (actor_user_id, action, entity_type, entity_id, outcome, is_mock) VALUES ($1, 'CREATE_DOCTOR_SCHEDULE', 'DOCTOR_SCHEDULE', $2, 'Success', true)`, [req.user!.user_id, String(inserted.rows[0].schedule_id)]);
    await client.query("COMMIT");
    res.status(201).json({ success: true, data: inserted.rows[0] });
  } catch {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("Doctor schedule creation failed");
    res.status(500).json({ success: false, message: "Unable to add doctor schedule" });
  } finally { client.release(); }
});

router.patch("/doctors/:id/schedules/:scheduleId", authenticate, requireHospitalStaff, requireHospitalPermission("DOCTORS_MANAGE"), async (req: HospitalRequest, res) => {
  const id = Number(req.params.id), scheduleId = Number(req.params.scheduleId);
  const parsed = scheduleSchema.safeParse(req.body);
  if (!Number.isSafeInteger(id) || id <= 0 || !Number.isSafeInteger(scheduleId) || scheduleId <= 0 || !parsed.success) { res.status(400).json({ success: false, message: "Invalid schedule update", errors: parsed.success ? undefined : parsed.error.issues }); return; }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const doctor = await client.query("SELECT doctor_id FROM sehatlink.doctor WHERE doctor_id = $1 AND facility_id = $2 AND is_mock = true FOR UPDATE", [id, req.staff!.facility_id]);
    if (!doctor.rowCount) { await client.query("ROLLBACK"); res.status(404).json({ success: false, message: "Editable doctor not found" }); return; }
    const existing = await client.query("SELECT schedule_id FROM sehatlink.doctor_schedule WHERE schedule_id = $1 AND doctor_id = $2 FOR UPDATE", [scheduleId, id]);
    if (!existing.rowCount) { await client.query("ROLLBACK"); res.status(404).json({ success: false, message: "Schedule not found" }); return; }
    const [day, timings, venue, sourceUrl] = scheduleData(parsed.data);
    if (await checkDoctorOverlap(client, id, day, timings, scheduleId)) { await client.query("ROLLBACK"); res.status(409).json({ success: false, message: "This schedule overlaps another schedule for the same day" }); return; }
    const updated = await client.query(
      `UPDATE sehatlink.doctor_schedule SET day_name = $1, timings = $2, venue = $3, source_url = $4, verification_status = 'Pending Review'
       WHERE schedule_id = $5 AND doctor_id = $6 RETURNING *`, [day, timings, venue, sourceUrl, scheduleId, id]
    );
    await client.query(`INSERT INTO sehatlink.audit_log (actor_user_id, action, entity_type, entity_id, outcome, is_mock) VALUES ($1, 'UPDATE_DOCTOR_SCHEDULE', 'DOCTOR_SCHEDULE', $2, 'Success', true)`, [req.user!.user_id, String(scheduleId)]);
    await client.query("COMMIT");
    res.json({ success: true, data: updated.rows[0] });
  } catch {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("Doctor schedule update failed");
    res.status(500).json({ success: false, message: "Unable to update doctor schedule" });
  } finally { client.release(); }
});

router.delete("/doctors/:id/schedules/:scheduleId", authenticate, requireHospitalStaff, requireHospitalPermission("DOCTORS_MANAGE"), async (req: HospitalRequest, res) => {
  const id = Number(req.params.id), scheduleId = Number(req.params.scheduleId);
  if (!Number.isSafeInteger(id) || id <= 0 || !Number.isSafeInteger(scheduleId) || scheduleId <= 0) { res.status(400).json({ success: false, message: "Invalid schedule ID" }); return; }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const doctor = await client.query("SELECT doctor_id FROM sehatlink.doctor WHERE doctor_id = $1 AND facility_id = $2 AND is_mock = true FOR UPDATE", [id, req.staff!.facility_id]);
    if (!doctor.rowCount) { await client.query("ROLLBACK"); res.status(404).json({ success: false, message: "Editable doctor not found" }); return; }
    const removed = await client.query("DELETE FROM sehatlink.doctor_schedule WHERE schedule_id = $1 AND doctor_id = $2 RETURNING schedule_id", [scheduleId, id]);
    if (!removed.rowCount) { await client.query("ROLLBACK"); res.status(404).json({ success: false, message: "Schedule not found" }); return; }
    await client.query(`INSERT INTO sehatlink.audit_log (actor_user_id, action, entity_type, entity_id, outcome, is_mock) VALUES ($1, 'REMOVE_DOCTOR_SCHEDULE', 'DOCTOR_SCHEDULE', $2, 'Success', true)`, [req.user!.user_id, String(scheduleId)]);
    await client.query("COMMIT");
    res.json({ success: true, message: "Schedule removed" });
  } catch {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("Doctor schedule removal failed");
    res.status(500).json({ success: false, message: "Unable to remove schedule" });
  } finally { client.release(); }
});

// Create hospital referral

// Only verified, active mock patients linked to the authenticated hospital
// are offered for referral creation. POST validates this association again.
router.get("/referrals/patients", authenticate, requireHospitalStaff, requireHospitalPermission("REFERRALS_CREATE", "REFERRALS_MANAGE"), async (req: HospitalRequest, res) => {
  try {
    const result = await pool.query(
      `SELECT DISTINCT p.patient_id, u.full_name, l.local_mrn
       FROM sehatlink.hospital_patient_link l
       JOIN sehatlink.patient p ON p.patient_id = l.patient_id
       JOIN sehatlink.app_user u ON u.user_id = p.user_id
       WHERE l.facility_id = $1 AND l.verification_status = 'Verified'
         AND l.is_mock = $2 AND u.is_mock = $2 AND u.is_active = true
       ORDER BY u.full_name`,
      [req.staff!.facility_id, isMockMode()]
    );
    res.json({ success: true, total: result.rowCount, data: result.rows });
  } catch {
    res.status(500).json({ success: false, message: "Unable to fetch verified patients" });
  }
});

router.get("/referrals/facilities", authenticate, requireHospitalStaff, requireHospitalPermission("REFERRALS_CREATE", "REFERRALS_MANAGE"), async (req: HospitalRequest, res) => {
  try {
    const result = await pool.query(
      `SELECT facility_id, facility_name, facility_type, city, area
       FROM sehatlink.healthcare_facility
       WHERE is_mock = false AND facility_id <> $1
       ORDER BY facility_name`,
      [req.staff!.facility_id]
    );
    res.json({ success: true, total: result.rowCount, data: result.rows });
  } catch {
    res.status(500).json({ success: false, message: "Unable to fetch eligible facilities" });
  }
});

router.get("/referrals/facilities/:facilityId/specialties", authenticate, requireHospitalStaff, requireHospitalPermission("REFERRALS_CREATE", "REFERRALS_MANAGE"), async (req: HospitalRequest, res) => {
  try {
    const result = await pool.query(
      `SELECT s.specialty_id, s.specialty_name
       FROM sehatlink.facility_specialty fs
       JOIN sehatlink.specialty s ON s.specialty_id = fs.specialty_id
       JOIN sehatlink.healthcare_facility f ON f.facility_id = fs.facility_id
       WHERE fs.facility_id = $1 AND fs.is_mock = false AND f.is_mock = false
       ORDER BY s.specialty_name`,
      [req.params.facilityId]
    );
    res.json({ success: true, total: result.rowCount, data: result.rows });
  } catch {
    res.status(500).json({ success: false, message: "Unable to fetch facility specialties" });
  }
});

router.get("/referrals/facilities/:facilityId/doctors", authenticate, requireHospitalStaff, requireHospitalPermission("REFERRALS_CREATE", "REFERRALS_MANAGE"), async (req: HospitalRequest, res) => {
  try {
    const result = await pool.query(
      `SELECT d.doctor_id, d.doctor_name, d.specialty_id FROM sehatlink.doctor d
       JOIN sehatlink.healthcare_facility f ON f.facility_id = d.facility_id AND f.is_mock = false
       WHERE d.facility_id = $1 AND d.is_mock = false AND (d.is_active = true OR d.is_active IS NULL)
       ORDER BY d.doctor_name`,
      [req.params.facilityId],
    );
    res.json({ success: true, total: result.rowCount, data: result.rows });
  } catch {
    // A missing Phase 3 administration migration means is_active may be absent; fail closed.
    res.status(503).json({ success: false, message: "Doctor selection is unavailable until hospital administration migrations are applied" });
  }
});

const referralSchema = z.object({
  patient_id: z.number().int().positive(),
  receiving_facility_id: z.string().min(1).max(30),
  specialty_id: z.number().int().positive().optional(),
  doctor_id: z.number().int().positive().optional(),
  priority: z.enum(["Routine", "Urgent", "Emergency"]).default("Routine"),
  referral_reason: z.string().trim().min(5).max(1000),
  clinical_summary: z.string().trim().min(5).max(5000)
}).strict();

router.post(
  "/referrals",
  authenticate,
  requireCsrf,
  requireHospitalStaff,
    requireHospitalPermission("REFERRALS_CREATE"),
  async (req: HospitalRequest, res) => {

    const parsed = referralSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid referral data",
        errors: parsed.error.issues
      });
      return;
    }

    const data = parsed.data;
    const staff = req.staff!;

    if (
      staff.facility_id === data.receiving_facility_id
    ) {
      res.status(400).json({
        success: false,
        message: "Sending and receiving hospitals must differ"
      });
      return;
    }

    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      // Verify hospital-patient association

      const link = await client.query(
        `SELECT l.link_id
         FROM sehatlink.hospital_patient_link l
         JOIN sehatlink.patient p
           ON l.patient_id = p.patient_id
         JOIN sehatlink.app_user u
           ON p.user_id = u.user_id
         WHERE l.patient_id = $1
           AND l.facility_id = $2
           AND l.verification_status = 'Verified'
           AND l.is_mock = $3
           AND u.is_mock = $3
           AND u.is_active = true
         FOR SHARE OF l`,
        [data.patient_id, staff.facility_id, isMockMode()]
      );

      if (link.rows.length !== 1) {
        await client.query("ROLLBACK");

        res.status(403).json({
          success: false,
          message: "Verified patient association required"
        });
        return;
      }

      // Verify receiving hospital

      const facility = await client.query(
        `SELECT facility_id
         FROM sehatlink.healthcare_facility
         WHERE facility_id = $1
           AND is_mock = false`,
        [data.receiving_facility_id]
      );

      if (facility.rows.length !== 1) {
        await client.query("ROLLBACK");

        res.status(404).json({
          success: false,
          message: "Receiving hospital not found"
        });
        return;
      }

      if (data.specialty_id !== undefined) {
        const specialty = await client.query(
          `SELECT specialty_id
           FROM sehatlink.facility_specialty
           WHERE facility_id = $1
             AND specialty_id = $2
             AND is_mock = false`,
          [
            data.receiving_facility_id,
            data.specialty_id
          ]
        );

        if (specialty.rows.length === 0) {
          await client.query("ROLLBACK");

          res.status(400).json({
            success: false,
            message: "Specialty not listed at receiving hospital"
          });
          return;
        }
      }

      if (data.doctor_id !== undefined) {
        const doctor = await client.query(
          `SELECT doctor_id, specialty_id FROM sehatlink.doctor WHERE doctor_id = $1 AND facility_id = $2 AND is_mock = false AND is_active = true`,
          [data.doctor_id, data.receiving_facility_id],
        );
        if (doctor.rowCount !== 1 || (data.specialty_id !== undefined && doctor.rows[0].specialty_id !== data.specialty_id)) {
          await client.query("ROLLBACK");
          res.status(400).json({ success: false, message: "Doctor is not active at the receiving hospital" });
          return;
        }
      }

      const reference =
        "SL-" + randomUUID();

      // Insert referral

      const result = await client.query(
        `INSERT INTO sehatlink.referral (
            patient_id,
            sending_facility_id,
            receiving_facility_id,
            created_by,
            specialty_id,
            doctor_id,
            priority,
            referral_reason,
            clinical_summary,
            status,
            request_reference,
            is_mock
         )
         VALUES (
           $1, $2, $3, $4, $5, $6, $7, $8, $9,
            'Draft', $10, $11
         )
         RETURNING *`,
        [
          data.patient_id,
          staff.facility_id,
          data.receiving_facility_id,
          staff.staff_id,
          data.specialty_id ?? null,
          data.doctor_id ?? null,
          data.priority,
          data.referral_reason,
          data.clinical_summary,
          reference,
          isMockMode()
        ]
      );

      const referral = result.rows[0];

      // Insert initial status history

      await client.query(
        `INSERT INTO sehatlink.referral_status_history (
            referral_id,
            previous_status,
            new_status,
            changed_by,
            remarks
         )
         VALUES (
           $1, NULL, 'Draft', $2,
           'Referral draft created'
         )`,
        [referral.referral_id, staff.staff_id]
      );

      // Audit activity

      await writeReferralAudit(client, req.user!.user_id, "CREATE_REFERRAL", referral.referral_id, isMockMode());

      await client.query("COMMIT");

      res.status(201).json({
        success: true,
        message: "Referral created successfully",
        data: referral
      });

    } catch {
      await client.query("ROLLBACK");

      console.error("Referral creation failed");

      res.status(500).json({
        success: false,
        message: "Unable to create referral"
      });

    } finally {
      client.release();
    }
  }
);

// View hospital referrals

router.get(
  "/referrals",
  authenticate,
  requireHospitalStaff,
  requireHospitalPermission("REFERRALS_VIEW", "REFERRALS_CREATE", "REFERRALS_MANAGE"),
  async (req: HospitalRequest, res) => {

    try {
      const result = await pool.query(
        `SELECT
            r.referral_id,
            r.request_reference,
            r.patient_id,
            u.full_name AS patient_name,
            r.sending_facility_id,
            sender.facility_name AS sending_hospital,
            r.receiving_facility_id,
            receiver.facility_name AS receiving_hospital,
            r.referral_reason,
            r.specialty_id,
            sp.specialty_name,
            r.status,
            r.rejection_reason,
            r.priority,
            r.doctor_id,
            d.doctor_name,
            r.created_at,
            r.updated_at,
            CASE
              WHEN r.sending_facility_id = $1
              THEN 'Outgoing'
              ELSE 'Incoming'
            END AS referral_direction
         FROM sehatlink.referral r
         JOIN sehatlink.patient p
           ON r.patient_id = p.patient_id
         JOIN sehatlink.app_user u
           ON p.user_id = u.user_id
         JOIN sehatlink.healthcare_facility sender
           ON r.sending_facility_id = sender.facility_id
         JOIN sehatlink.healthcare_facility receiver
           ON r.receiving_facility_id =
              receiver.facility_id
         LEFT JOIN sehatlink.specialty sp
           ON r.specialty_id = sp.specialty_id
         LEFT JOIN sehatlink.doctor d ON d.doctor_id = r.doctor_id AND d.facility_id = r.receiving_facility_id
         WHERE r.is_mock = $2
           AND u.is_mock = $2
           AND u.is_active = true
           AND (
             r.sending_facility_id = $1
             OR (
             r.receiving_facility_id = $1
             AND r.status NOT IN ('Created','Draft')
             )
           )
         ORDER BY r.created_at DESC`,
        [req.staff!.facility_id, isMockMode()]
      );

      res.json({
        success: true,
        total: result.rowCount,
        data: result.rows
      });

    } catch {
      res.status(500).json({
        success: false,
        message: "Unable to fetch referrals"
      });
    }
  }
);

// Update referral status

const statusSchema = z.object({
  status: z.enum(referralStatusValues().filter(status => status !== "Created" && status !== "Draft") as ["Submitted", ...("Submitted" | "Received" | "Under Review" | "Accepted" | "Rejected" | "Completed")[]]),
  remarks: z.string().trim().max(1000).optional(),
  rejection_reason: z.string().trim().min(3)
    .max(1000).optional()
}).strict();

router.patch(
  "/referrals/:id/status",
  authenticate,
  requireCsrf,
  requireHospitalStaff,
  requireHospitalPermission("REFERRALS_MANAGE"),
  async (req: HospitalRequest, res) => {

    const referralId = Number(req.params.id);
    const parsed = statusSchema.safeParse(req.body);

    if (
      !Number.isSafeInteger(referralId) ||
      referralId <= 0 ||
      !parsed.success
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid referral status request"
      });
      return;
    }

    const data = parsed.data;
    const staff = req.staff!;

    if (
      data.status === "Rejected" &&
      !data.rejection_reason
    ) {
      res.status(400).json({
        success: false,
        message: "Rejection reason is required"
      });
      return;
    }

    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      const result = await client.query(
        `SELECT *
         FROM sehatlink.referral
         WHERE referral_id = $1
           AND is_mock = $3
           AND (
             sending_facility_id = $2
             OR (
               receiving_facility_id = $2
               AND status NOT IN ('Created','Draft')
             )
           )
         FOR UPDATE`,
        [referralId, staff.facility_id,isMockMode()]
      );

      if (result.rows.length !== 1) {
        await client.query("ROLLBACK");

        res.status(404).json({
          success: false,
          message: "Referral not found"
        });
        return;
      }

      const referral = result.rows[0];

      const party = referralFacilityRole(staff.facility_id, referral.sending_facility_id, referral.receiving_facility_id, referral.status);
      if (!party) { await client.query("ROLLBACK"); res.status(403).json({ success: false, message: "Hospital cannot perform this action" }); return; }
      const transitionError = validateReferralTransition(referral.status, data.status, party, data.rejection_reason);
      if (transitionError) {
        await client.query("ROLLBACK");

        res.status(transitionError === "Hospital cannot perform this action" ? 403 : 409).json({
          success: false,
          message: transitionError
        });
        return;
      }

      const updated = await client.query(
        `UPDATE sehatlink.referral
         SET status = $1,
             rejection_reason = $2,
             updated_at = NOW()
         WHERE referral_id = $3
         RETURNING *`,
        [
          data.status,
          data.status === "Rejected"
            ? data.rejection_reason
            : null,
          referralId
        ]
      );

      await client.query(
        `INSERT INTO sehatlink.referral_status_history (
            referral_id,
            previous_status,
            new_status,
            changed_by,
            remarks
         )
         VALUES ($1, $2, $3, $4, $5)`,
        [
          referralId,
          referral.status,
          data.status,
          staff.staff_id,
          data.remarks ?? (data.status === "Rejected" ? data.rejection_reason : null)
        ]
      );

      await writeReferralAudit(client, req.user!.user_id, "UPDATE_REFERRAL_STATUS", referralId, isMockMode());

      await client.query("COMMIT");

      res.json({
        success: true,
        message: "Referral status updated successfully",
        data: updated.rows[0]
      });

    } catch {
      await client.query("ROLLBACK");

      console.error("Referral update failed");

      res.status(500).json({
        success: false,
        message: "Unable to update referral"
      });

    } finally {
      client.release();
    }
  }
);

// View individual referral

router.get(
  "/referrals/:id",
  authenticate,
  requireHospitalStaff,
  requireHospitalPermission("REFERRALS_VIEW", "REFERRALS_MANAGE"),
  async (req: HospitalRequest, res) => {

    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
      res.status(400).json({
        success: false,
        message: "Invalid referral ID"
      });
      return;
    }

    try {
      const result = await pool.query(
        `SELECT r.*, p.patient_id, u.full_name AS patient_name,
                sender.facility_name AS sending_hospital,
                receiver.facility_name AS receiving_hospital,
                sp.specialty_name, d.doctor_name,
                CASE WHEN r.sending_facility_id = $2 THEN 'Outgoing' ELSE 'Incoming' END AS referral_direction
         FROM sehatlink.referral r
         JOIN sehatlink.patient p ON p.patient_id = r.patient_id
         JOIN sehatlink.app_user u ON u.user_id = p.user_id AND u.is_mock = $3 AND u.is_active = true
         JOIN sehatlink.healthcare_facility sender ON sender.facility_id = r.sending_facility_id
         JOIN sehatlink.healthcare_facility receiver ON receiver.facility_id = r.receiving_facility_id
         LEFT JOIN sehatlink.specialty sp ON sp.specialty_id = r.specialty_id
         LEFT JOIN sehatlink.doctor d ON d.doctor_id = r.doctor_id AND d.facility_id = r.receiving_facility_id
         WHERE r.referral_id = $1
           AND r.is_mock = $3
           AND (
             r.sending_facility_id = $2
             OR (
               r.receiving_facility_id = $2
           AND r.status NOT IN ('Created','Draft')
             )
           )`,
        [id, req.staff!.facility_id,isMockMode()]
      );

      if (result.rows.length !== 1) {
        res.status(404).json({
          success: false,
          message: "Referral not found"
        });
        return;
      }

      await writeReferralAudit(pool, req.user!.user_id, "VIEW_REFERRAL", id, isMockMode());

      res.json({
        success: true,
        data: result.rows[0]
      });

    } catch {
      res.status(500).json({
        success: false,
        message: "Unable to fetch referral"
      });
    }
  }
);

// View referral status history

router.get(
  "/referrals/:id/history",
  authenticate,
  requireHospitalStaff,
  requireHospitalPermission("REFERRALS_VIEW", "REFERRALS_MANAGE"),
  async (req: HospitalRequest, res) => {

    const referralId = Number(req.params.id);

    if (
      !Number.isSafeInteger(referralId) ||
      referralId <= 0
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid referral ID"
      });
      return;
    }

    try {
      const result = await pool.query(
        `SELECT
            h.history_id,
            h.previous_status,
            h.new_status,
            h.remarks,
            h.changed_at,
            f.facility_name AS changed_by_hospital,
            u.full_name AS changed_by_name
         FROM sehatlink.referral_status_history h
         JOIN sehatlink.referral r
           ON h.referral_id = r.referral_id
         LEFT JOIN sehatlink.hospital_staff hs
           ON h.changed_by = hs.staff_id
         LEFT JOIN sehatlink.healthcare_facility f
           ON hs.facility_id = f.facility_id
         LEFT JOIN sehatlink.app_user u
           ON hs.user_id = u.user_id
         WHERE r.referral_id = $1
           AND r.is_mock = $3
           AND (
             r.sending_facility_id = $2
             OR (
               r.receiving_facility_id = $2
               AND r.status NOT IN ('Created','Draft')
             )
           )
         ORDER BY h.changed_at, h.history_id`,
        [
          referralId,
          req.staff!.facility_id,
          isMockMode()
        ]
      );

      await writeReferralAudit(pool, req.user!.user_id, "VIEW_REFERRAL_HISTORY", referralId, isMockMode());

      res.json({
        success: true,
        total: result.rowCount,
        data: result.rows
      });

    } catch {
      res.status(500).json({
        success: false,
        message: "Unable to fetch referral history"
      });
    }
  }
);

const referralAttachmentUpload = (req: import("express").Request, res: Response, next: NextFunction) => {
  raw({ type: ["application/pdf", "image/jpeg", "image/png"], limit: "10mb" })(req, res, (error: any) => {
    if (error?.type === "entity.too.large") return void res.status(413).json({ success: false, message: "Attachment exceeds the 10 MB limit" });
    if (error) return void res.status(400).json({ success: false, message: "Unable to read attachment" });
    next();
  });
};

const referralAttachmentName = z.string().trim().min(1).max(255).regex(/^[^\\/\x00-\x1f]+$/);

router.post("/referrals/:id/attachments", authenticate, requireCsrf, requireHospitalStaff,
  requireHospitalPermission("REFERRALS_CREATE", "REFERRALS_MANAGE"), referralAttachmentUpload,
  async (req: HospitalRequest, res) => {
    const id = Number(req.params.id);
    const contentType = String(req.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
    const rawName = req.headers["x-file-name"];
    let decodedName = "";
    try { decodedName = typeof rawName === "string" ? decodeURIComponent(rawName) : ""; } catch { /* Invalid encoded filename is rejected below. */ }
    const nameParsed = referralAttachmentName.safeParse(decodedName);
    const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (!Number.isSafeInteger(id) || id < 1 || !nameParsed.success || !["application/pdf", "image/jpeg", "image/png"].includes(contentType)) {
      res.status(400).json({ success: false, message: "Invalid attachment metadata or file type" }); return;
    }
    const validation = validateMedicalDocument({ buffer, contentType, originalName: nameParsed.data });
    if (validation) { res.status(400).json({ success: false, message: validation }); return; }
    let blobReference: string | undefined;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const referral = await client.query(
        `SELECT referral_id FROM sehatlink.referral WHERE referral_id=$1 AND is_mock=$3
          AND status NOT IN ('Rejected','Completed')
          AND (sending_facility_id=$2 OR (receiving_facility_id=$2 AND status NOT IN ('Draft','Created')))
          FOR UPDATE`, [id, req.staff!.facility_id, isMockMode()],
      );
      if (!referral.rowCount) { await client.query("ROLLBACK"); res.status(404).json({ success: false, message: "Referral not found or unavailable" }); return; }
      blobReference = await uploadMedicalDocument({ buffer, contentType, originalName: nameParsed.data });
      const saved = await client.query(
        `INSERT INTO sehatlink.referral_attachment(referral_id, blob_reference, original_file_name, content_type, byte_size, uploaded_by)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING attachment_id, original_file_name, content_type, byte_size, uploaded_by, created_at`,
        [id, blobReference, nameParsed.data, contentType, buffer.length, req.staff!.staff_id],
      );
      await writeReferralAudit(client, req.user!.user_id, "UPLOAD_REFERRAL_ATTACHMENT", id, isMockMode());
      await client.query("COMMIT");
      res.status(201).json({ success: true, data: saved.rows[0] });
    } catch {
      await client.query("ROLLBACK").catch(() => undefined);
      if (blobReference) await deleteMedicalDocument(blobReference).catch(() => undefined);
      console.error("Referral attachment upload failed");
      res.status(503).json({ success: false, message: "Unable to save referral attachment; confirm migration 004 is applied" });
    } finally { client.release(); }
  });

router.get("/referrals/:id/attachments", authenticate, requireHospitalStaff,
  requireHospitalPermission("REFERRALS_VIEW", "REFERRALS_MANAGE"), async (req: HospitalRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) { res.status(400).json({ success: false, message: "Invalid referral ID" }); return; }
    try {
      const result = await pool.query(
        `SELECT a.attachment_id,a.original_file_name,a.content_type,a.byte_size,a.created_at,u.full_name AS uploaded_by_name
         FROM sehatlink.referral_attachment a JOIN sehatlink.referral r ON r.referral_id=a.referral_id
         LEFT JOIN sehatlink.hospital_staff hs ON hs.staff_id=a.uploaded_by LEFT JOIN sehatlink.app_user u ON u.user_id=hs.user_id
         WHERE r.referral_id=$1 AND r.is_mock=$3 AND (r.sending_facility_id=$2 OR (r.receiving_facility_id=$2 AND r.status NOT IN ('Draft','Created')))
         ORDER BY a.created_at,a.attachment_id`, [id, req.staff!.facility_id, isMockMode()],
      );
      await writeReferralAudit(pool, req.user!.user_id, "VIEW_REFERRAL_ATTACHMENTS", id, isMockMode());
      res.json({ success: true, total: result.rowCount, data: result.rows });
    } catch { res.status(503).json({ success: false, message: "Unable to load referral attachments; confirm migration 004 is applied" }); }
  });

router.get("/referrals/:id/attachments/:attachmentId/download", authenticate, requireHospitalStaff,
  requireHospitalPermission("REFERRALS_VIEW", "REFERRALS_MANAGE"), async (req: HospitalRequest, res) => {
    const id = Number(req.params.id), attachmentId = Number(req.params.attachmentId);
    if (!Number.isSafeInteger(id) || id < 1 || !Number.isSafeInteger(attachmentId) || attachmentId < 1) { res.status(400).json({ success: false, message: "Invalid attachment" }); return; }
    try {
      const result = await pool.query(
        `SELECT a.blob_reference,a.original_file_name,a.content_type FROM sehatlink.referral_attachment a
         JOIN sehatlink.referral r ON r.referral_id=a.referral_id
         WHERE a.attachment_id=$1 AND a.referral_id=$2 AND r.is_mock=$4
           AND (r.sending_facility_id=$3 OR (r.receiving_facility_id=$3 AND r.status NOT IN ('Draft','Created')))`,
        [attachmentId, id, req.staff!.facility_id, isMockMode()],
      );
      if (!result.rowCount) {
        await writeReferralAudit(pool, req.user!.user_id, "DOWNLOAD_REFERRAL_ATTACHMENT", id, isMockMode(), "Denied", "Attachment unavailable to facility").catch(() => undefined);
        res.status(404).json({ success: false, message: "Attachment not found" }); return;
      }
      const attachment = result.rows[0];
      const file = await readMedicalDocument(attachment.blob_reference);
      await writeReferralAudit(pool, req.user!.user_id, "DOWNLOAD_REFERRAL_ATTACHMENT", id, isMockMode());
      const safeName = String(attachment.original_file_name).replace(/[^\x20-\x7e]/g, "_").replace(/[\r\n"\\]/g, "_");
      const encodedName = encodeURIComponent(String(attachment.original_file_name)).replace(/['()*]/g, character => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
      res.setHeader("Content-Type", file.contentType);
      res.setHeader("Content-Disposition", `attachment; filename="${safeName}"; filename*=UTF-8''${encodedName}`);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "no-store, private");
      res.send(file.bytes);
    } catch { res.status(503).json({ success: false, message: "Unable to retrieve attachment" }); }
  });

const accessRequestSchema=z.object({
  local_mrn:z.string().trim().min(1).max(100),
  purpose:z.string().trim().min(3).max(500),
  requested_scope:z.array(z.enum(["Prescription","Lab Report","Medical Report","Discharge Summary","Other"])).min(1).max(5),
  duration_days:z.number().int().min(1).max(90)
}).strict();

router.post("/access-requests",authenticate,requireCsrf,requireHospitalStaff,requireHospitalPermission("RECORDS_VIEW"),async(req:HospitalRequest,res)=>{
  const parsed=accessRequestSchema.safeParse(req.body);if(!parsed.success)return res.status(400).json({success:false,message:"Invalid access request",errors:parsed.error.issues});
  const client=await pool.connect();
  try{await client.query("BEGIN");
    const link=await client.query(`SELECT hpl.patient_id,p.user_id FROM sehatlink.hospital_patient_link hpl JOIN sehatlink.patient p USING(patient_id) JOIN sehatlink.app_user u USING(user_id) WHERE hpl.facility_id=$1 AND hpl.local_mrn=$2 AND hpl.verification_status='Verified' AND hpl.is_mock=$3 AND u.is_mock=$3 AND u.is_active=true`,[req.staff!.facility_id,parsed.data.local_mrn,isMockMode()]);
    if(link.rowCount!==1){await client.query("ROLLBACK");return res.status(404).json({success:false,message:"No verified patient link exists for this hospital MRN."});}
    await client.query(`UPDATE sehatlink.hospital_access_request SET status='Expired',updated_at=NOW() WHERE patient_id=$1 AND facility_id=$2 AND is_mock=$3 AND status='Pending' AND expires_at<=NOW()`,[link.rows[0].patient_id,req.staff!.facility_id,isMockMode()]);
    const expiryDays=Math.min(parsed.data.duration_days,7);
    const created=await client.query(`INSERT INTO sehatlink.hospital_access_request(patient_id,facility_id,requested_by_staff_id,purpose,requested_scope,requested_duration_days,expires_at,is_mock) VALUES($1,$2,$3,$4,$5::jsonb,$6,NOW()+INTERVAL '7 days',$7) RETURNING request_id,status,created_at,expires_at`,[link.rows[0].patient_id,req.staff!.facility_id,req.staff!.staff_id,parsed.data.purpose,JSON.stringify(parsed.data.requested_scope),parsed.data.duration_days,isMockMode()]);
    await client.query(`INSERT INTO sehatlink.notification(user_id,notification_type,title,body,entity_type,entity_id,is_mock) VALUES($1,'access_request','Hospital requested Medical Vault access',$2,'access_request',$3,$4)`,[link.rows[0].user_id,`${req.staff!.facility_id} requests selected records for ${parsed.data.purpose}. Review the scope and duration in your Medical Vault.`,String(created.rows[0].request_id),isMockMode()]);
    await client.query(`INSERT INTO sehatlink.audit_log(actor_user_id,action,entity_type,entity_id,outcome,is_mock) VALUES($1,'CREATE_ACCESS_REQUEST','ACCESS_REQUEST',$2,'Success',$3)`,[req.user!.user_id,String(created.rows[0].request_id),isMockMode()]);await client.query("COMMIT");
    res.status(201).json({success:true,data:{...created.rows[0],requested_scope:parsed.data.requested_scope,expires_in_days:expiryDays}});
  }catch(error:any){await client.query("ROLLBACK");if(error?.code==="42P01")return res.status(503).json({success:false,message:"Apply migration 001_patient_auth_vault.sql first."});if(error?.code==="23505")return res.status(409).json({success:false,message:"An active request already exists for this patient and hospital."});res.status(500).json({success:false,message:"Unable to create access request"});}finally{client.release();}
});

router.get("/access-requests",authenticate,requireHospitalStaff,requireHospitalPermission("RECORDS_VIEW"),async(req:HospitalRequest,res)=>{
  try{const result=await pool.query(`SELECT ar.request_id,ar.patient_id,p.full_name AS patient_name,
      ar.purpose,ar.requested_scope,ar.requested_duration_days,
      CASE WHEN ar.status='Granted' AND (c.revoked_at IS NOT NULL OR c.status='Revoked') THEN 'Revoked'
           WHEN ar.status='Granted' AND (c.status='Expired' OR c.expires_at IS NULL OR c.expires_at<=NOW()) THEN 'Expired'
           WHEN ar.status='Granted' AND c.status='Active' AND c.granted_at<=NOW() AND c.expires_at>NOW() THEN 'Active'
           ELSE ar.status END AS status,
      ar.created_at,ar.expires_at,ar.decision_at,c.consent_id,c.expires_at AS consent_expires_at
    FROM sehatlink.hospital_access_request ar
    JOIN sehatlink.patient p ON p.patient_id=ar.patient_id
    LEFT JOIN sehatlink.consent c ON c.consent_id=ar.consent_id AND c.patient_id=ar.patient_id AND c.is_mock=ar.is_mock
    WHERE ar.facility_id=$1 AND ar.is_mock=$2
    ORDER BY ar.created_at DESC`,[req.staff!.facility_id,isMockMode()]);res.json({success:true,total:result.rowCount,data:result.rows});}
  catch(error:any){if(error?.code==="42P01")return res.status(503).json({success:false,message:"Apply migration 001_patient_auth_vault.sql first."});res.status(500).json({success:false,message:"Unable to load access requests"});}
});

const patientLinkSchema=z.object({
  cnic:z.string().regex(/^(\d{5}-\d{7}-\d|\d{13})$/),
  local_mrn:z.string().trim().min(1).max(100).regex(/^[A-Za-z0-9._/-]+$/)
}).strict();

router.post("/patients/link",authenticate,requireCsrf,requireHospitalStaff,async(req:HospitalRequest,res)=>{
  const rateKey=`${req.staff!.staff_id}:${req.ip||"unknown"}`;const now=Date.now();const attempt=patientLinkAttempts.get(rateKey);
  if(!attempt||attempt.resetAt<=now)patientLinkAttempts.set(rateKey,{count:1,resetAt:now+60*60*1000});
  else if(attempt.count>=5)return res.status(429).json({success:false,message:"Too many patient-link attempts. Try again later."});
  else attempt.count++;
  const parsed=patientLinkSchema.safeParse(req.body);if(!parsed.success)return res.status(400).json({success:false,message:"Enter a valid CNIC and hospital MRN."});
  let lookup:Buffer;try{lookup=identityLookupDigest(normalizePakistaniCnic(parsed.data.cnic)!);}catch{return res.status(503).json({success:false,message:"Identity lookup keys are not configured."});}
  const client=await pool.connect();
  try{await client.query("BEGIN");
    const matched=await client.query(`SELECT p.patient_id,p.user_id,v.verification_status FROM sehatlink.patient_vault v JOIN sehatlink.patient p USING(patient_id) JOIN sehatlink.app_user u USING(user_id) WHERE v.identity_lookup_hash=$1 AND v.verification_status IN ('Supervised','Verified') AND v.is_mock=$2 AND u.is_mock=$2 AND u.is_active=true FOR UPDATE OF v`,[lookup,isMockMode()]);
    if(matched.rowCount!==1){await client.query("ROLLBACK");return res.status(404).json({success:false,message:"No supervised identity match is available for this workflow."});}
    const linked=await client.query(`INSERT INTO sehatlink.hospital_patient_link(patient_id,facility_id,local_mrn,verification_status,verified_by,is_mock) VALUES($1,$2,$3,'Verified',$4,$5) RETURNING link_id,patient_id,facility_id,local_mrn,verification_status,created_at`,[matched.rows[0].patient_id,req.staff!.facility_id,parsed.data.local_mrn,req.staff!.staff_id,isMockMode()]);
    const facility=await client.query(`SELECT facility_name FROM sehatlink.healthcare_facility WHERE facility_id=$1`,[req.staff!.facility_id]);
    await client.query(`INSERT INTO sehatlink.notification(user_id,notification_type,title,body,entity_type,entity_id,is_mock) VALUES($1,'hospital_link','Hospital record linked',$2,'hospital_link',$3,$4)`,[matched.rows[0].user_id,`${facility.rows[0]?.facility_name||"A hospital"} confirmed a hospital record link.`,String(linked.rows[0].link_id),isMockMode()]);
    await client.query(`INSERT INTO sehatlink.audit_log(actor_user_id,action,entity_type,entity_id,outcome,is_mock) VALUES($1,'LINK_HOSPITAL_PATIENT','HOSPITAL_PATIENT_LINK',$2,'Success',$3)`,[req.user!.user_id,String(linked.rows[0].link_id),isMockMode()]);await client.query("COMMIT");
    res.status(201).json({success:true,message:"Verified hospital-patient link created.",data:linked.rows[0]});
  }catch(error:any){await client.query("ROLLBACK");if(error?.code==="23505")return res.status(409).json({success:false,message:"This patient or MRN is already linked to this hospital."});if(error?.code==="42P01")return res.status(503).json({success:false,message:"Apply migration 001_patient_auth_vault.sql and configure identity keys."});res.status(500).json({success:false,message:"Unable to link hospital patient"});}finally{client.release();}
});

export default router;
