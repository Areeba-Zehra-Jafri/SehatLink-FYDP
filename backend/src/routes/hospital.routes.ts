import { Router, Response, NextFunction, raw } from "express";
import { pool } from "../config/db";
import { z } from "zod";
import { randomBytes, randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { medicalRecordsContainer } from "../config/blob";
import {
  deleteMedicalDocument,
  uploadMedicalDocument,
  validateMedicalDocument,
} from "../services/medical-record-storage.service";

import {
  authenticate,
  isMockMode,
  requireCsrf,
  csrfForCookieSessions,
  AuthRequest
} from "../middleware/auth.middleware";
import { readPrivateBlob } from "../services/blob-storage";
import { identityLookupDigest, normalizePakistaniCnic } from "../services/identity-crypto";

const router = Router();
router.use((_req,res,next)=>{res.setHeader("Cache-Control","no-store, private");next();});
// Hospital portal sessions use httpOnly cookies, so every unsafe request needs CSRF validation.
router.use(csrfForCookieSessions);
const patientLinkAttempts=new Map<string,{count:number;resetAt:number}>();

const medicalUpload = raw({
  type: ["application/pdf", "image/jpeg", "image/png"],
  limit: "10mb",
});

const medicalUploadMetadata = z.object({
  patient_id: z.coerce.number().int().positive(),
  record_title: z.string().trim().min(2).max(250),
  record_category: z.enum(["Prescription", "Lab Report", "Medical Report", "Discharge Summary", "Other"]),
  record_date: z.iso.date().optional(),
  description: z.string().max(2000).optional(),
}).strict();

interface HospitalRequest extends AuthRequest {
  staff?: {
    staff_id: number;
    facility_id: string;
  };
}

// Verify hospital staff authorization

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

    req.staff = result.rows[0];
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
  role: z.literal("HOSPITAL_STAFF"),
}).strict();

const staffStatusSchema = z.object({ is_active: z.boolean() }).strict();

const httpSourceUrl = z.union([
  z.string().trim().url().refine(value => ["http:", "https:"].includes(new URL(value).protocol), "Source URL must use HTTP or HTTPS"),
  z.literal(""),
]).nullable();
const departmentCreateSchema = z.object({
  department_name: z.string().trim().min(2).max(150),
  description: z.string().trim().max(5000).optional(),
  source_url: httpSourceUrl.optional(),
}).strict();
const departmentUpdateSchema = z.object({
  department_name: z.string().trim().min(2).max(150),
  description: z.string().trim().max(5000),
  source_url: httpSourceUrl,
}).strict();
const serviceAddSchema = z.object({ service_id: z.coerce.number().int().positive() }).strict();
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
      const result = await pool.query(
        `SELECT
            hs.staff_id,
            u.full_name,
            u.email,
            hs.designation,
            hs.facility_id,
            f.facility_name,
            hs.is_authorized
         FROM sehatlink.hospital_staff hs
         JOIN sehatlink.app_user u
           ON hs.user_id = u.user_id
         JOIN sehatlink.healthcare_facility f
           ON hs.facility_id = f.facility_id
         WHERE hs.staff_id = $1
           AND hs.is_authorized = true
           AND u.is_active = true
           AND u.is_mock = $2`,
        [req.staff!.staff_id,isMockMode()]
      );

      if (result.rows.length !== 1) {
        res.status(403).json({
          success: false,
          message: "Staff access unavailable"
        });
        return;
      }

      res.json({
        success: true,
        data: result.rows[0]
      });

    } catch {
      res.status(500).json({
        success: false,
        message: "Unable to fetch staff profile"
      });
    }
  }
);

// Staff administration is restricted to the authenticated admin's own facility.
router.get("/staff", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
  try {
    const result = await pool.query(
      `SELECT hs.staff_id, u.user_id, u.full_name, u.email, u.phone,
              hs.designation, hs.employee_code, hs.is_authorized,
              u.is_active, r.role_name, hs.created_at
       FROM sehatlink.hospital_staff hs
       JOIN sehatlink.app_user u ON u.user_id = hs.user_id
       JOIN sehatlink.role r ON r.role_id = u.role_id
       WHERE hs.facility_id = $1 AND u.is_mock = true
       ORDER BY u.full_name, hs.staff_id`,
      [req.staff!.facility_id]
    );
    res.json({ success: true, total: result.rowCount, data: result.rows });
  } catch {
    res.status(500).json({ success: false, message: "Unable to fetch hospital staff" });
  }
});

router.get("/staff/:id", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
  const staffId = Number(req.params.id);
  if (!Number.isSafeInteger(staffId) || staffId <= 0) {
    res.status(400).json({ success: false, message: "Invalid staff ID" });
    return;
  }
  try {
    const result = await pool.query(
      `SELECT hs.staff_id, u.user_id, u.full_name, u.email, u.phone,
              hs.designation, hs.employee_code, hs.is_authorized,
              u.is_active, r.role_name, hs.created_at
       FROM sehatlink.hospital_staff hs
       JOIN sehatlink.app_user u ON u.user_id = hs.user_id
       JOIN sehatlink.role r ON r.role_id = u.role_id
       WHERE hs.staff_id = $1 AND hs.facility_id = $2 AND u.is_mock = true`,
      [staffId, req.staff!.facility_id]
    );
    if (result.rows.length !== 1) {
      res.status(404).json({ success: false, message: "Staff member not found" });
      return;
    }
    res.json({ success: true, data: result.rows[0] });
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
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`staff-email:${email}`]);
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`staff-code:${req.staff!.facility_id}:${employeeCode.toUpperCase()}`]);

    const duplicateEmail = await client.query(
      `SELECT 1 FROM sehatlink.app_user WHERE LOWER(email) = $1`, [email]
    );
    if (duplicateEmail.rowCount) {
      await client.query("ROLLBACK");
      res.status(409).json({ success: false, message: "An account with this email already exists" });
      return;
    }
    const duplicateCode = await client.query(
      `SELECT 1 FROM sehatlink.hospital_staff
       WHERE facility_id = $1 AND UPPER(employee_code) = UPPER($2)`,
      [req.staff!.facility_id, employeeCode]
    );
    if (duplicateCode.rowCount) {
      await client.query("ROLLBACK");
      res.status(409).json({ success: false, message: "This employee code is already used at your hospital" });
      return;
    }

    const role = await client.query(
      `SELECT role_id FROM sehatlink.role WHERE UPPER(role_name) = 'HOSPITAL_STAFF'`
    );
    if (role.rows.length !== 1) throw new Error("Hospital staff role is not configured");

    const initialPassword = randomBytes(24).toString("base64url");
    const passwordHash = await bcrypt.hash(initialPassword, 12);
    const created = await client.query(
      `INSERT INTO sehatlink.app_user
         (role_id, full_name, email, phone, password_hash, is_active, is_mock)
       VALUES ($1, $2, $3, $4, $5, true, true)
       RETURNING user_id, full_name, email, phone, is_active, created_at`,
      [role.rows[0].role_id, data.full_name, email, data.phone, passwordHash]
    );
    const user = created.rows[0];
    const staff = await client.query(
      `INSERT INTO sehatlink.hospital_staff
         (user_id, facility_id, designation, employee_code, is_authorized)
       VALUES ($1, $2, $3, $4, true)
       RETURNING staff_id, designation, employee_code, is_authorized, created_at`,
      [user.user_id, req.staff!.facility_id, data.designation, employeeCode]
    );
    await client.query(
      `INSERT INTO sehatlink.audit_log
         (actor_user_id, action, entity_type, entity_id, outcome, is_mock)
       VALUES ($1, 'CREATE_HOSPITAL_STAFF', 'HOSPITAL_STAFF', $2, 'Success', true)`,
      [req.user!.user_id, String(staff.rows[0].staff_id)]
    );
    await client.query("COMMIT");
    res.status(201).json({
      success: true,
      message: "Staff account created. Share the initial password securely; it is shown only once.",
      data: { ...staff.rows[0], ...user, role_name: "HOSPITAL_STAFF", initial_password: initialPassword },
    });
  } catch {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("Hospital staff creation failed");
    res.status(500).json({ success: false, message: "Unable to create staff account" });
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
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const target = await client.query(
      `SELECT u.user_id, u.is_active
       FROM sehatlink.hospital_staff hs
       JOIN sehatlink.app_user u ON u.user_id = hs.user_id
       JOIN sehatlink.role r ON r.role_id = u.role_id
       WHERE hs.staff_id = $1 AND hs.facility_id = $2
         AND u.is_mock = true AND UPPER(r.role_name) = 'HOSPITAL_STAFF'
       FOR UPDATE OF u`,
      [staffId, req.staff!.facility_id]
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
    const updated = await client.query(
      `UPDATE sehatlink.app_user SET is_active = $1, updated_at = NOW()
       WHERE user_id = $2 RETURNING user_id, is_active`,
      [parsed.data.is_active, target.rows[0].user_id]
    );
    await client.query(
      `INSERT INTO sehatlink.audit_log
         (actor_user_id, action, entity_type, entity_id, outcome, is_mock)
       VALUES ($1, $2, 'HOSPITAL_STAFF', $3, 'Success', true)`,
      [req.user!.user_id, parsed.data.is_active ? "ACTIVATE_HOSPITAL_STAFF" : "DEACTIVATE_HOSPITAL_STAFF", String(staffId)]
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
router.get("/departments", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
  try {
    const result = await pool.query(
      `SELECT d.department_id, d.department_name, d.description,
              fd.verification_status, fd.source_url, fd.is_mock,
              fd.is_mock AS can_manage
       FROM sehatlink.facility_department fd
       JOIN sehatlink.department d ON d.department_id = fd.department_id
       WHERE fd.facility_id = $1
       ORDER BY d.department_name`,
      [req.staff!.facility_id]
    );
    res.json({ success: true, total: result.rowCount, data: result.rows });
  } catch {
    res.status(500).json({ success: false, message: "Unable to fetch hospital departments" });
  }
});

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
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`department:${data.department_name.toLowerCase()}`]);
    let department = await client.query(
      `SELECT department_id, department_name, description
       FROM sehatlink.department WHERE LOWER(department_name) = LOWER($1)
       ORDER BY department_id LIMIT 1 FOR SHARE`,
      [data.department_name]
    );
    if (!department.rowCount) {
      department = await client.query(
        `INSERT INTO sehatlink.department (department_name, description)
         VALUES ($1, $2)
         RETURNING department_id, department_name, description`,
        [data.department_name, data.description ?? null]
      );
    } else if (data.description !== undefined && (data.description || null) !== (department.rows[0].description ?? null)) {
      const shared = await client.query(
        `SELECT 1 FROM sehatlink.facility_department
         WHERE department_id = $1 LIMIT 1`,
        [department.rows[0].department_id]
      );
      if (shared.rowCount) {
        await client.query("ROLLBACK");
        res.status(409).json({ success: false, message: "This department catalog entry already has facility links; its shared description cannot be changed while adding it" });
        return;
      }
      department = await client.query(
        `UPDATE sehatlink.department SET description = $1
         WHERE department_id = $2
         RETURNING department_id, department_name, description`,
        [data.description || null, department.rows[0].department_id]
      );
    }
    const alreadyLinked = await client.query(
      `SELECT 1 FROM sehatlink.facility_department
       WHERE facility_id = $1 AND department_id = $2`,
      [req.staff!.facility_id, department.rows[0].department_id]
    );
    if (alreadyLinked.rowCount) {
      await client.query("ROLLBACK");
      res.status(409).json({ success: false, message: "This department is already linked to your hospital" });
      return;
    }
    const association = await client.query(
      `INSERT INTO sehatlink.facility_department
         (facility_id, department_id, verification_status, source_url, is_mock)
       VALUES ($1, $2, 'Pending', $3, true)
       RETURNING verification_status, source_url, is_mock`,
      [req.staff!.facility_id, department.rows[0].department_id, data.source_url || null]
    );
    await client.query(
      `INSERT INTO sehatlink.audit_log
         (actor_user_id, action, entity_type, entity_id, outcome, is_mock)
       VALUES ($1, 'ADD_FACILITY_DEPARTMENT', 'DEPARTMENT', $2, 'Success', true)`,
      [req.user!.user_id, String(department.rows[0].department_id)]
    );
    await client.query("COMMIT");
    res.status(201).json({ success: true, data: { ...department.rows[0], ...association.rows[0], can_manage: true } });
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
       WHERE fd.facility_id = $1 AND fd.department_id = $2 AND fd.is_mock = true
       FOR UPDATE OF fd, d`,
      [req.staff!.facility_id, departmentId]
    );
    if (current.rowCount !== 1) {
      await client.query("ROLLBACK");
      res.status(404).json({ success: false, message: "Editable department association not found" });
      return;
    }
    const old = current.rows[0];
    const catalogTextChanges = data.department_name !== old.department_name || data.description !== (old.description ?? "");
    if (catalogTextChanges) {
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`department:${data.department_name.toLowerCase()}`]);
      const shared = await client.query(
        `SELECT 1 FROM sehatlink.facility_department
         WHERE department_id = $1 AND facility_id <> $2 LIMIT 1`,
        [departmentId, req.staff!.facility_id]
      );
      if (shared.rowCount) {
        await client.query("ROLLBACK");
        res.status(409).json({ success: false, message: "This department catalog entry is shared with another facility; its name and description cannot be changed here" });
        return;
      }
      const duplicate = await client.query(
        `SELECT 1 FROM sehatlink.department
         WHERE LOWER(department_name) = LOWER($1) AND department_id <> $2`,
        [data.department_name, departmentId]
      );
      if (duplicate.rowCount) {
        await client.query("ROLLBACK");
        res.status(409).json({ success: false, message: "A department with this name already exists in the shared catalog" });
        return;
      }
      await client.query(
        `UPDATE sehatlink.department SET department_name = $1, description = $2
         WHERE department_id = $3`,
        [data.department_name, data.description || null, departmentId]
      );
    }
    const updatedAssociation = await client.query(
      `UPDATE sehatlink.facility_department
       SET source_url = $1, verification_status = 'Pending'
       WHERE facility_id = $2 AND department_id = $3 AND is_mock = true
       RETURNING verification_status, source_url, is_mock`,
      [data.source_url || null, req.staff!.facility_id, departmentId]
    );
    await client.query(
      `INSERT INTO sehatlink.audit_log
         (actor_user_id, action, entity_type, entity_id, outcome, is_mock)
       VALUES ($1, 'UPDATE_FACILITY_DEPARTMENT', 'DEPARTMENT', $2, 'Success', true)`,
      [req.user!.user_id, String(departmentId)]
    );
    await client.query("COMMIT");
    res.json({ success: true, data: { department_id: departmentId, department_name: data.department_name, description: data.description || null, ...updatedAssociation.rows[0], can_manage: true } });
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
    const removed = await client.query(
      `DELETE FROM sehatlink.facility_department
       WHERE facility_id = $1 AND department_id = $2 AND is_mock = true
       RETURNING department_id`,
      [req.staff!.facility_id, departmentId]
    );
    if (!removed.rowCount) {
      await client.query("ROLLBACK");
      res.status(404).json({ success: false, message: "Removable department association not found" });
      return;
    }
    await client.query(
      `INSERT INTO sehatlink.audit_log
         (actor_user_id, action, entity_type, entity_id, outcome, is_mock)
       VALUES ($1, 'REMOVE_FACILITY_DEPARTMENT', 'DEPARTMENT', $2, 'Success', true)`,
      [req.user!.user_id, String(departmentId)]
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

router.get("/services", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
  try {
    const result = await pool.query(
      `SELECT fs.service_id, s.service_name, s.description,
              fs.verification_status, fs.source_url, fs.is_mock,
              fs.is_mock AS can_manage,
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
      [req.staff!.facility_id]
    );
    res.json({ success: true, total: result.rowCount, data: result.rows });
  } catch {
    res.status(500).json({ success: false, message: "Unable to fetch hospital services" });
  }
});

router.get("/services/catalog", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
  try {
    const result = await pool.query(
      `SELECT s.service_id, s.service_name, s.description
       FROM sehatlink.service s
       WHERE NOT EXISTS (
         SELECT 1 FROM sehatlink.facility_service fs
         WHERE fs.facility_id = $1 AND fs.service_id = s.service_id
       )
       ORDER BY s.service_name`,
      [req.staff!.facility_id]
    );
    res.json({ success: true, total: result.rowCount, data: result.rows });
  } catch {
    res.status(500).json({ success: false, message: "Unable to fetch service catalog" });
  }
});

router.post("/services", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
  const parsed = serviceAddSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: "Select an existing service", errors: parsed.error.issues });
    return;
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const service = await client.query(
      `SELECT service_id, service_name, description
       FROM sehatlink.service WHERE service_id = $1 FOR SHARE`,
      [parsed.data.service_id]
    );
    if (service.rowCount !== 1) {
      await client.query("ROLLBACK");
      res.status(404).json({ success: false, message: "Service does not exist in the shared catalog" });
      return;
    }
    const duplicate = await client.query(
      `SELECT 1 FROM sehatlink.facility_service
       WHERE facility_id = $1 AND service_id = $2`,
      [req.staff!.facility_id, parsed.data.service_id]
    );
    if (duplicate.rowCount) {
      await client.query("ROLLBACK");
      res.status(409).json({ success: false, message: "This service is already linked to your hospital" });
      return;
    }
    const association = await client.query(
      `INSERT INTO sehatlink.facility_service
         (facility_id, service_id, verification_status, source_url, is_mock)
       VALUES ($1, $2, 'Pending', NULL, true)
       RETURNING verification_status, source_url, is_mock`,
      [req.staff!.facility_id, parsed.data.service_id]
    );
    await client.query(
      `INSERT INTO sehatlink.audit_log
         (actor_user_id, action, entity_type, entity_id, outcome, is_mock)
       VALUES ($1, 'ADD_FACILITY_SERVICE', 'SERVICE', $2, 'Success', true)`,
      [req.user!.user_id, String(parsed.data.service_id)]
    );
    await client.query("COMMIT");
    res.status(201).json({ success: true, data: { ...service.rows[0], ...association.rows[0], can_manage: true } });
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
router.put("/services/:id", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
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
      `SELECT s.description FROM sehatlink.facility_service fs
       JOIN sehatlink.service s ON s.service_id = fs.service_id
       WHERE fs.facility_id = $1 AND fs.service_id = $2 AND fs.is_mock = true
       FOR UPDATE OF fs, s`,
      [req.staff!.facility_id, serviceId]
    );
    if (association.rowCount !== 1) {
      await client.query("ROLLBACK");
      res.status(404).json({ success: false, message: "Editable service association not found" });
      return;
    }
    if (data.description !== (association.rows[0].description ?? "")) {
      const shared = await client.query(
        `SELECT 1 FROM (
           SELECT facility_id FROM sehatlink.facility_service WHERE service_id = $1
           UNION ALL
           SELECT facility_id FROM sehatlink.hospital_operational_info WHERE service_id = $1
         ) linked
         WHERE facility_id <> $2 LIMIT 1`,
        [serviceId, req.staff!.facility_id]
      );
      if (shared.rowCount) {
        await client.query("ROLLBACK");
        res.status(409).json({ success: false, message: "This service catalog entry is shared with another facility; its description cannot be changed here" });
        return;
      }
      await client.query(
        `UPDATE sehatlink.service SET description = $1 WHERE service_id = $2`,
        [data.description || null, serviceId]
      );
    }
    await client.query(
      `UPDATE sehatlink.facility_service
       SET source_url = $1,
           verification_status = CASE WHEN source_url IS DISTINCT FROM $1 THEN 'Pending' ELSE verification_status END
       WHERE facility_id = $2 AND service_id = $3 AND is_mock = true`,
      [data.source_url || null, req.staff!.facility_id, serviceId]
    );
    const operational = await client.query(
      `INSERT INTO sehatlink.hospital_operational_info
         (facility_id, service_id, operational_status, total_capacity,
          available_capacity, updated_by, source_url, verification_status,
          last_updated, notes, is_mock)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'Pending', NOW(), $8, true)
       RETURNING operational_id, operational_status, total_capacity,
                 available_capacity, source_url, verification_status, last_updated, notes`,
      [req.staff!.facility_id, serviceId, data.operational_status,
        data.total_capacity, data.available_capacity, req.staff!.staff_id,
        data.source_url || null, data.notes]
    );
    await client.query(
      `INSERT INTO sehatlink.audit_log
         (actor_user_id, action, entity_type, entity_id, outcome, is_mock)
       VALUES ($1, 'UPDATE_SERVICE_OPERATIONAL_INFO', 'SERVICE', $2, 'Success', true)`,
      [req.user!.user_id, String(serviceId)]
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
});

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
       WHERE facility_id = $1 AND service_id = $2 AND is_mock = true
       RETURNING service_id`,
      [req.staff!.facility_id, serviceId]
    );
    if (!removed.rowCount) {
      await client.query("ROLLBACK");
      res.status(404).json({ success: false, message: "Removable service association not found" });
      return;
    }
    await client.query(
      `INSERT INTO sehatlink.audit_log
         (actor_user_id, action, entity_type, entity_id, outcome, is_mock)
       VALUES ($1, 'REMOVE_FACILITY_SERVICE', 'SERVICE', $2, 'Success', true)`,
      [req.user!.user_id, String(serviceId)]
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
const facilityProfileSchema = z.object({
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
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
  published_specialties: z.string().trim().max(5000).nullable(),
  published_emergency: z.string().trim().max(5000).nullable(),
  published_timings: z.string().trim().max(5000).nullable(),
}).strict().refine(data => (data.latitude === null) === (data.longitude === null), {
  message: "Latitude and longitude must both be provided or both be empty",
  path: ["longitude"],
});

router.get("/profile", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
  try {
    const [facility, departments, specialties, publishedDetails] = await Promise.all([
      pool.query(
        `SELECT f.facility_id, f.facility_name, f.facility_type, f.ownership,
                f.country, f.province, f.city, f.district, f.area, f.address,
                f.phone, f.email, f.website, f.latitude, f.longitude,
                f.published_specialties, f.published_emergency, f.published_timings,
                f.verification_status, f.location_verification, f.last_checked,
                f.is_mock AS can_manage,
                d.location_status, d.total_departments, d.total_specialties,
                d.total_services, d.total_doctors
         FROM sehatlink.healthcare_facility f
         LEFT JOIN sehatlink.vw_healthcare_discovery d ON d.facility_id = f.facility_id
         WHERE f.facility_id = $1`,
        [req.staff!.facility_id]
      ),
      pool.query(
        `SELECT d.department_id, d.department_name, d.description,
                fd.verification_status, fd.source_url, fd.is_mock
         FROM sehatlink.facility_department fd
         JOIN sehatlink.department d ON d.department_id = fd.department_id
         WHERE fd.facility_id = $1 ORDER BY d.department_name`,
        [req.staff!.facility_id]
      ),
      pool.query(
        `SELECT s.specialty_id, s.specialty_name, s.description,
                fs.verification_status, fs.source_url, fs.is_mock
         FROM sehatlink.facility_specialty fs
         JOIN sehatlink.specialty s ON s.specialty_id = fs.specialty_id
         WHERE fs.facility_id = $1 ORDER BY s.specialty_name`,
        [req.staff!.facility_id]
      ),
      pool.query(
        `SELECT field_name, field_value, source_url, collected_at
         FROM sehatlink.facility_published_detail
         WHERE facility_id = $1 ORDER BY field_name, collected_at DESC`,
        [req.staff!.facility_id]
      ),
    ]);
    if (facility.rowCount !== 1) { res.status(404).json({ success: false, message: "Hospital facility not found" }); return; }
    res.json({ success: true, data: { profile: facility.rows[0], departments: departments.rows, specialties: specialties.rows, published_details: publishedDetails.rows } });
  } catch {
    res.status(500).json({ success: false, message: "Unable to load hospital profile" });
  }
});

router.put("/profile", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
  const parsed = facilityProfileSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, message: "Invalid hospital profile", errors: parsed.error.issues }); return; }
  const data = parsed.data;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const current = await client.query(
      `SELECT facility_id FROM sehatlink.healthcare_facility
       WHERE facility_id = $1 AND is_mock = true FOR UPDATE`,
      [req.staff!.facility_id]
    );
    if (!current.rowCount) {
      await client.query("ROLLBACK");
      res.status(403).json({ success: false, message: "This facility is not a mock facility and cannot be edited from the development portal" });
      return;
    }
    const updated = await client.query(
      `UPDATE sehatlink.healthcare_facility SET
         facility_name = $1, facility_type = $2, ownership = $3,
         country = $4, province = $5, city = $6, district = $7,
         area = $8, address = $9, phone = $10, email = $11, website = $12,
         latitude = $13, longitude = $14,
         location = CASE WHEN $13::double precision IS NULL OR $14::double precision IS NULL THEN NULL
                         ELSE ST_SetSRID(ST_MakePoint($14, $13), 4326)::geography END,
         published_specialties = $15, published_emergency = $16,
         published_timings = $17, updated_at = NOW()
       WHERE facility_id = $18 AND is_mock = true
       RETURNING facility_id, facility_name, facility_type, ownership, country,
         province, city, district, area, address, phone, email, website,
         latitude, longitude, published_specialties, published_emergency,
         published_timings, verification_status, location_verification,
         last_checked, is_mock AS can_manage`,
      [data.facility_name, data.facility_type, data.ownership || null,
       data.country || "Pakistan", data.province || null, data.city || null,
       data.district || null, data.area || null, data.address || null,
       data.phone || null, data.email || null, data.website || null,
       data.latitude, data.longitude, data.published_specialties || null,
       data.published_emergency || null, data.published_timings || null,
       req.staff!.facility_id]
    );
    await client.query(
      `INSERT INTO sehatlink.audit_log (actor_user_id, action, entity_type, entity_id, outcome, is_mock)
       VALUES ($1, 'UPDATE_HOSPITAL_PROFILE', 'HEALTHCARE_FACILITY', $2, 'Success', true)`,
      [req.user!.user_id, req.staff!.facility_id]
    );
    await client.query("COMMIT");
    res.json({ success: true, data: updated.rows[0] });
  } catch {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("Hospital profile update failed");
    res.status(500).json({ success: false, message: "Unable to update hospital profile" });
  } finally { client.release(); }
});

router.get("/profile/specialties/catalog", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
  try {
    const result = await pool.query(
      `SELECT s.specialty_id, s.specialty_name, s.description
       FROM sehatlink.specialty s
       WHERE NOT EXISTS (SELECT 1 FROM sehatlink.facility_specialty fs WHERE fs.facility_id = $1 AND fs.specialty_id = s.specialty_id)
       ORDER BY s.specialty_name`,
      [req.staff!.facility_id]
    );
    res.json({ success: true, total: result.rowCount, data: result.rows });
  } catch { res.status(500).json({ success: false, message: "Unable to load specialty catalog" }); }
});

router.post("/profile/specialties", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
  const parsed = z.object({ specialty_id: z.number().int().positive() }).strict().safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, message: "Invalid specialty association" }); return; }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const specialty = await client.query("SELECT specialty_id FROM sehatlink.specialty WHERE specialty_id = $1 FOR SHARE", [parsed.data.specialty_id]);
    if (!specialty.rowCount) { await client.query("ROLLBACK"); res.status(404).json({ success: false, message: "Specialty catalog item not found" }); return; }
    const exists = await client.query("SELECT 1 FROM sehatlink.facility_specialty WHERE facility_id = $1 AND specialty_id = $2", [req.staff!.facility_id, parsed.data.specialty_id]);
    if (exists.rowCount) { await client.query("ROLLBACK"); res.status(409).json({ success: false, message: "Specialty is already associated with this hospital" }); return; }
    const association = await client.query(
      `INSERT INTO sehatlink.facility_specialty (facility_id, specialty_id, verification_status, is_mock)
       VALUES ($1, $2, 'Pending', true) RETURNING facility_id, specialty_id, verification_status, is_mock`,
      [req.staff!.facility_id, parsed.data.specialty_id]
    );
    await client.query(`INSERT INTO sehatlink.audit_log (actor_user_id, action, entity_type, entity_id, outcome, is_mock) VALUES ($1, 'ADD_FACILITY_SPECIALTY', 'SPECIALTY', $2, 'Success', true)`, [req.user!.user_id, String(parsed.data.specialty_id)]);
    await client.query("COMMIT");
    res.status(201).json({ success: true, data: association.rows[0] });
  } catch {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("Facility specialty association failed");
    res.status(500).json({ success: false, message: "Unable to add specialty" });
  } finally { client.release(); }
});

router.delete("/profile/specialties/:id", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) { res.status(400).json({ success: false, message: "Invalid specialty ID" }); return; }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const inUse = await client.query("SELECT 1 FROM sehatlink.doctor WHERE facility_id = $1 AND specialty_id = $2 LIMIT 1", [req.staff!.facility_id, id]);
    if (inUse.rowCount) { await client.query("ROLLBACK"); res.status(409).json({ success: false, message: "This specialty is assigned to one or more doctors. Update those doctor profiles first." }); return; }
    const removed = await client.query(
      `DELETE FROM sehatlink.facility_specialty WHERE facility_id = $1 AND specialty_id = $2 AND is_mock = true RETURNING specialty_id`,
      [req.staff!.facility_id, id]
    );
    if (!removed.rowCount) { await client.query("ROLLBACK"); res.status(404).json({ success: false, message: "Removable specialty association not found" }); return; }
    await client.query(`INSERT INTO sehatlink.audit_log (actor_user_id, action, entity_type, entity_id, outcome, is_mock) VALUES ($1, 'REMOVE_FACILITY_SPECIALTY', 'SPECIALTY', $2, 'Success', true)`, [req.user!.user_id, String(id)]);
    await client.query("COMMIT");
    res.json({ success: true, message: "Specialty removed from this hospital" });
  } catch {
    await client.query("ROLLBACK").catch(() => undefined);
    res.status(500).json({ success: false, message: "Unable to remove specialty" });
  } finally { client.release(); }
});

const operationalReportSchema = z.object({
  service_id: z.number().int().positive().nullable().optional(),
  operational_status: z.enum(["Available", "Limited", "Under Pressure", "Unavailable", "Unknown"]),
  total_capacity: z.number().int().min(0).nullable(),
  available_capacity: z.number().int().min(0).nullable(),
  last_updated: z.iso.datetime({ offset: true }).optional(),
  source_url: httpSourceUrl.optional(),
  notes: z.string().trim().max(5000).nullable().optional(),
}).strict().refine(data => data.total_capacity === null || data.available_capacity === null || data.available_capacity <= data.total_capacity, {
  message: "Available capacity cannot exceed total capacity", path: ["available_capacity"],
});

router.get("/operations", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
  try {
    const result = await pool.query(
      `SELECT oi.operational_id, oi.facility_id, oi.service_id, s.service_name,
              oi.operational_status, oi.total_capacity, oi.available_capacity,
              oi.updated_by, u.full_name AS updated_by_name, oi.source_url,
              oi.verification_status, oi.last_updated, oi.notes, oi.is_mock
       FROM sehatlink.hospital_operational_info oi
       LEFT JOIN sehatlink.service s ON s.service_id = oi.service_id
       LEFT JOIN sehatlink.hospital_staff hs ON hs.staff_id = oi.updated_by
       LEFT JOIN sehatlink.app_user u ON u.user_id = hs.user_id
       WHERE oi.facility_id = $1
       ORDER BY oi.last_updated DESC NULLS LAST, oi.operational_id DESC`,
      [req.staff!.facility_id]
    );
    res.json({ success: true, total: result.rowCount, data: result.rows });
  } catch { res.status(500).json({ success: false, message: "Unable to fetch operational reports" }); }
});

router.post("/operations", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
  const parsed = operationalReportSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ success: false, message: "Invalid operational report", errors: parsed.error.issues }); return; }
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
         WHERE facility_id = $1 AND service_id = $2 AND is_mock = true FOR SHARE`,
        [req.staff!.facility_id, data.service_id]
      );
      if (!service.rowCount) { await client.query("ROLLBACK"); res.status(400).json({ success: false, message: "Service is not an editable association at your hospital" }); return; }
    }
    const inserted = await client.query(
      `INSERT INTO sehatlink.hospital_operational_info
         (facility_id, service_id, operational_status, total_capacity,
          available_capacity, updated_by, source_url, verification_status,
          last_updated, notes, is_mock)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'Pending', COALESCE($8::timestamptz, NOW()), $9, true)
       RETURNING operational_id, facility_id, service_id, operational_status,
         total_capacity, available_capacity, updated_by, source_url,
         verification_status, last_updated, notes, is_mock`,
      [req.staff!.facility_id, data.service_id ?? null, data.operational_status,
       data.total_capacity, data.available_capacity, req.staff!.staff_id,
       data.source_url || null, data.last_updated ?? null, data.notes ?? null]
    );
    const report = inserted.rows[0];
    await client.query(
      `INSERT INTO sehatlink.audit_log (actor_user_id, action, entity_type, entity_id, outcome, is_mock)
       VALUES ($1, 'CREATE_OPERATIONAL_REPORT', 'HOSPITAL_OPERATIONAL_INFO', $2, 'Success', true)`,
      [req.user!.user_id, String(report.operational_id)]
    );
    await client.query("COMMIT");
    res.status(201).json({ success: true, data: report });
  } catch {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("Hospital operational report creation failed");
    res.status(500).json({ success: false, message: "Unable to submit operational report" });
  } finally { client.release(); }
});

// Upload a hospital-authored record for a patient with a verified facility link.
// This raw binary endpoint accepts metadata in query parameters and the original
// filename in X-File-Name; Blob names and storage URLs are never returned.
router.post(
  "/records/upload",
  authenticate,
  requireHospitalStaff,
  medicalUpload,
  async (req: HospitalRequest, res) => {
    const parsed = medicalUploadMetadata.safeParse(req.query);
    const contentType = req.header("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
    const originalName = req.header("x-file-name")?.trim() ?? "";
    const safeName = originalName.split(/[\\/]/).pop() ?? "";
    const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);

    if (!parsed.success || !safeName || safeName.length > 250 || /[\r\n\0]/.test(safeName) || !buffer.length) {
      res.status(400).json({ success: false, message: "Invalid upload metadata or missing document" });
      return;
    }
    if (buffer.length > 10 * 1024 * 1024) {
      res.status(413).json({ success: false, message: "Document exceeds the 10 MB limit" });
      return;
    }
    const file = { buffer, contentType, originalName: safeName };
    const fileError = validateMedicalDocument(file);
    if (fileError) {
      res.status(400).json({ success: false, message: fileError });
      return;
    }

    const client = await pool.connect();
    let blobName: string | undefined;
    let transactionStarted = false;
    try {
      await client.query("BEGIN");
      transactionStarted = true;
      const patient = await client.query(
        `SELECT p.patient_id
         FROM sehatlink.hospital_patient_link l
         JOIN sehatlink.patient p ON p.patient_id = l.patient_id
         JOIN sehatlink.app_user u ON u.user_id = p.user_id
         WHERE l.patient_id = $1 AND l.facility_id = $2
           AND l.verification_status = 'Verified' AND l.is_mock = true
           AND u.is_active = true AND u.is_mock = true
         FOR SHARE OF l, p`,
        [parsed.data.patient_id, req.staff!.facility_id]
      );
      if (patient.rows.length !== 1) {
        await client.query("ROLLBACK");
        transactionStarted = false;
        res.status(403).json({ success: false, message: "Verified patient association required" });
        return;
      }

      // No schema field defines a separate upload-consent grant. This creates a
      // hospital-authored record under the verified care relationship; existing
      // consent remains required for later hospital access to shared records.
      blobName = await uploadMedicalDocument(file);
      const inserted = await client.query(
        `INSERT INTO sehatlink.medical_record (
           patient_id, uploaded_by, source_facility_id, record_title,
           record_category, record_date, description, file_name, file_type,
           file_size_bytes, blob_reference, storage_status, source_type, is_mock
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'Uploaded', 'Hospital', true)
         RETURNING record_id, record_title, record_category, record_date,
                   file_name, file_type, file_size_bytes, storage_status, created_at`,
        [parsed.data.patient_id, req.user!.user_id, req.staff!.facility_id,
          parsed.data.record_title, parsed.data.record_category, parsed.data.record_date ?? null,
          parsed.data.description ?? null, safeName, contentType, buffer.length, blobName]
      );
      const recordId = inserted.rows[0].record_id;
      await client.query(
        `INSERT INTO sehatlink.audit_log
         (actor_user_id, action, entity_type, entity_id, outcome, is_mock)
         VALUES ($1, 'UPLOAD_MEDICAL_RECORD', 'MEDICAL_RECORD', $2, 'Success', true)`,
        [req.user!.user_id, String(recordId)]
      );
      await client.query("COMMIT");
      transactionStarted = false;
      res.status(201).json({ success: true, data: inserted.rows[0] });
    } catch {
      if (transactionStarted) await client.query("ROLLBACK").catch(() => undefined);
      if (blobName) {
        try {
          await deleteMedicalDocument(blobName);
        } catch {
          console.error("Medical document cleanup failed after metadata error");
        }
      }
      console.error("Medical document upload failed");
      res.status(500).json({ success: false, message: "Unable to upload medical document" });
    } finally {
      client.release();
    }
  }
);

// Retrieval requires an active consent explicitly linked to this record,
// verified association at the receiving facility, and the staff member's facility.
router.get(
  "/records/:id/file",
  authenticate,
  requireHospitalStaff,
  async (req: HospitalRequest, res) => {
    const recordId = Number(req.params.id);
    if (!Number.isSafeInteger(recordId) || recordId <= 0) {
      res.status(400).json({ success: false, message: "Invalid record ID" });
      return;
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await client.query(
        `SELECT m.blob_reference, m.file_name, m.file_type, m.patient_id
         FROM sehatlink.medical_record m
         JOIN sehatlink.consent_record cr ON cr.record_id = m.record_id AND cr.patient_id = m.patient_id
         JOIN sehatlink.consent c ON c.consent_id = cr.consent_id AND c.patient_id = cr.patient_id
         JOIN sehatlink.hospital_patient_link l ON l.patient_id = m.patient_id
         JOIN sehatlink.patient p ON p.patient_id = m.patient_id
         JOIN sehatlink.app_user pu ON pu.user_id = p.user_id
         WHERE m.record_id = $1 AND m.storage_status = 'Uploaded'
           AND m.blob_reference IS NOT NULL AND m.is_mock = true
           AND c.recipient_facility_id = $2 AND c.status = 'Active'
           AND c.granted_at <= NOW() AND c.revoked_at IS NULL AND c.expires_at > NOW()
           AND c.is_mock = true AND l.facility_id = $2
           AND l.verification_status = 'Verified' AND l.is_mock = true
           AND pu.is_mock = true
         LIMIT 1`,
        [recordId, req.staff!.facility_id]
      );
      if (result.rows.length !== 1) {
        await client.query("ROLLBACK");
        res.status(404).json({ success: false, message: "Authorized document not found" });
        return;
      }
      const record = result.rows[0];
      await client.query(
        `INSERT INTO sehatlink.audit_log
         (actor_user_id, action, entity_type, entity_id, outcome, is_mock)
         VALUES ($1, 'DOWNLOAD_MEDICAL_RECORD', 'MEDICAL_RECORD', $2, 'Success', true)`,
        [req.user!.user_id, String(recordId)]
      );
      await client.query("COMMIT");
      const blob = medicalRecordsContainer.getBlockBlobClient(record.blob_reference);
      const downloaded = await blob.downloadToBuffer();
      res.setHeader("Content-Type", record.file_type);
      res.setHeader("Content-Disposition", `attachment; filename="${String(record.file_name).replace(/[\r\n"\\]/g, "_")}"`);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.send(downloaded);
    } catch {
      await client.query("ROLLBACK").catch(() => undefined);
      console.error("Medical document retrieval failed");
      res.status(500).json({ success: false, message: "Unable to retrieve medical document" });
    } finally {
      client.release();
    }
  }
);

// Retrieve consent-authorized medical records

router.get(
  "/records",
  authenticate,
  requireHospitalStaff,
  async (req: HospitalRequest, res) => {
    try {
      const result = await pool.query(
        `SELECT DISTINCT
            m.record_id,
            m.patient_id,
            pu.full_name AS patient_name,
            m.record_title,
            m.record_category,
            TO_CHAR(
              m.record_date,
              'YYYY-MM-DD'
            ) AS record_date,
            m.description,
            m.storage_status
         FROM sehatlink.medical_record m
         JOIN sehatlink.consent_record cr
           ON m.record_id = cr.record_id
           AND m.patient_id = cr.patient_id
         JOIN sehatlink.consent c
           ON cr.consent_id = c.consent_id
           AND cr.patient_id = c.patient_id
         JOIN sehatlink.patient p
           ON m.patient_id = p.patient_id
         JOIN sehatlink.hospital_patient_link hpl
           ON hpl.patient_id = m.patient_id
           AND hpl.facility_id = c.recipient_facility_id
         JOIN sehatlink.app_user pu
           ON p.user_id = pu.user_id
         JOIN sehatlink.hospital_staff hs
           ON hs.facility_id = c.recipient_facility_id
         JOIN sehatlink.app_user su
           ON hs.user_id = su.user_id
         WHERE c.recipient_facility_id = $1
           AND hs.staff_id = $2
           AND hs.is_authorized = true
           AND su.is_active = true
           AND su.is_mock = $3
           AND c.status = 'Active'
           AND c.granted_at <= NOW()
           AND c.revoked_at IS NULL
           AND c.expires_at > NOW()
           AND c.is_mock = $3
           AND m.is_mock = $3
           AND pu.is_mock = $3
           AND hpl.verification_status = 'Verified'
           AND hpl.is_mock = $3
         ORDER BY m.record_id DESC`,
        [
          req.staff!.facility_id,
          req.staff!.staff_id,
          isMockMode()
        ]
      );

      await pool.query(
        `INSERT INTO sehatlink.audit_log (
            actor_user_id,
            action,
            entity_type,
            entity_id,
            outcome,
            is_mock
         )
         VALUES (
           $1,
           'VIEW_SHARED_RECORDS',
           'HEALTHCARE_FACILITY',
           $2,
           'Success',
           $3
         )`,
        [
          req.user!.user_id,
          req.staff!.facility_id,
          isMockMode()
        ]
      );

      res.json({
        success: true,
        total: result.rowCount,
        data: result.rows
      });

    } catch {
      res.status(500).json({
        success: false,
        message: "Unable to fetch shared records"
      });
    }
  }
);

router.get("/records/:id/file",authenticate,requireHospitalStaff,async(req:HospitalRequest,res)=>{
  const recordId=Number(req.params.id);
  if(!Number.isSafeInteger(recordId)||recordId<=0)return res.status(400).json({success:false,message:"Invalid record ID"});
  try{
    const result=await pool.query(`SELECT m.blob_reference,m.file_name,m.file_type FROM sehatlink.medical_record m
      JOIN sehatlink.consent_record cr ON cr.record_id=m.record_id AND cr.patient_id=m.patient_id
      JOIN sehatlink.consent c ON c.consent_id=cr.consent_id AND c.patient_id=cr.patient_id
      JOIN sehatlink.hospital_patient_link hpl ON hpl.patient_id=m.patient_id AND hpl.facility_id=c.recipient_facility_id
      WHERE m.record_id=$1 AND c.recipient_facility_id=$2 AND c.status='Active' AND c.granted_at<=NOW()
        AND c.revoked_at IS NULL AND c.expires_at>NOW() AND c.is_mock=$4 AND m.is_mock=$4
        AND hpl.verification_status='Verified' AND hpl.is_mock=$4 AND m.storage_status='Uploaded'
        AND EXISTS(SELECT 1 FROM sehatlink.hospital_staff hs WHERE hs.staff_id=$3 AND hs.facility_id=c.recipient_facility_id AND hs.is_authorized=true)`,
      [recordId,req.staff!.facility_id,req.staff!.staff_id,isMockMode()]);
    if(result.rowCount!==1||!result.rows[0].blob_reference)return res.status(404).json({success:false,message:"Shared document is unavailable or permission has expired."});
    const blob=await readPrivateBlob(result.rows[0].blob_reference);const fileName=String(result.rows[0].file_name||"medical-record").replace(/[\\"\r\n]/g,"_");
    await pool.query(`INSERT INTO sehatlink.audit_log(actor_user_id,action,entity_type,entity_id,outcome,is_mock) VALUES($1,'DOWNLOAD_SHARED_RECORD','MEDICAL_RECORD',$2,'Success',$3)`,[req.user!.user_id,String(recordId),isMockMode()]);
    res.setHeader("X-Content-Type-Options","nosniff");res.setHeader("Content-Type",blob.contentType);res.setHeader("Content-Disposition",`attachment; filename="${fileName}"`);res.send(blob.bytes);
  }catch(error:any){if(error?.message?.includes("not configured"))return res.status(503).json({success:false,message:"Private Azure Blob storage is not configured."});res.status(502).json({success:false,message:"Unable to retrieve shared document"});}
});

// Doctor profiles and schedules are managed only for the authenticated
// administrator's facility. The schema has no doctor/department link or
// doctor active flag, so only supported fields are exposed here.

const doctorSchema = z.object({
  doctor_name: z.string().trim().min(2).max(150),
  qualification: z.string().trim().max(250).nullable().optional(),
  experience_years: z.number().int().min(0).nullable().optional(),
  consultation_fee: z.number().min(0).max(99999999.99).nullable().optional(),
  specialty_id: z.number().int().positive().nullable().optional(),
  opd_days: z.string().trim().max(150).nullable().optional(),
  opd_timings: z.string().trim().max(150).nullable().optional(),
  source_url: httpSourceUrl.optional(),
}).strict();
const scheduleSchema = z.object({
  day_name: z.enum(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]),
  start_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour HH:MM time"),
  end_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour HH:MM time"),
  venue: z.string().trim().min(1).max(2000),
  source_url: z.string().trim().url().refine(value => ["http:", "https:"].includes(new URL(value).protocol), "Source URL must use HTTP or HTTPS"),
}).strict().refine(data => data.start_time < data.end_time, {
  message: "End time must be after start time",
  path: ["end_time"],
});

function scheduleRange(timings: string): { start: number; end: number } | null {
  const match = timings.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?\s*(?:-|–|to)\s*(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (!match) return null;
  const toMinutes = (hourText: string, minuteText: string, period?: string) => {
    let hour = Number(hourText);
    const minute = Number(minuteText);
    if (hour > 23 || minute > 59) return null;
    if (period) {
      if (hour < 1 || hour > 12) return null;
      hour = hour % 12 + (/PM/i.test(period) ? 12 : 0);
    }
    return hour * 60 + minute;
  };
  const start = toMinutes(match[1], match[2], match[3]);
  const end = toMinutes(match[4], match[5], match[6]);
  return start === null || end === null || start >= end ? null : { start, end };
}

function scheduleData(data: z.infer<typeof scheduleSchema>) {
  return [data.day_name, `${data.start_time}-${data.end_time}`, data.venue, data.source_url] as const;
}

router.get("/doctors/catalog", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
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

router.get("/doctors", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
  try {
    const result = await pool.query(
      `SELECT d.doctor_id, d.facility_id, d.specialty_id, s.specialty_name,
              d.doctor_name, d.qualification, d.experience_years,
              d.consultation_fee, d.opd_days, d.opd_timings, d.source_url,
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

router.post("/doctors", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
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
          experience_years, consultation_fee, opd_days, opd_timings,
          source_url, verification_status, is_mock)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'Pending', true)
       RETURNING *`,
      [req.staff!.facility_id, data.specialty_id ?? null, data.doctor_name,
       data.qualification || null, data.experience_years ?? null,
       data.consultation_fee ?? null, data.opd_days || null,
       data.opd_timings || null, data.source_url || null]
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

router.get("/doctors/:id", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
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

router.patch("/doctors/:id", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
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
         opd_days = $6, opd_timings = $7, source_url = $8,
         verification_status = 'Pending'
       WHERE doctor_id = $9 AND facility_id = $10 AND is_mock = true
       RETURNING *`,
      [data.specialty_id ?? null, data.doctor_name, data.qualification || null,
       data.experience_years ?? null, data.consultation_fee ?? null,
       data.opd_days || null, data.opd_timings || null, data.source_url || null,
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

router.delete("/doctors/:id", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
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

router.get("/doctors/:id/schedules", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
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
  const requested = scheduleRange(timings);
  if (!requested) return false;
  const result = await client.query(
    `SELECT schedule_id, timings FROM sehatlink.doctor_schedule
     WHERE doctor_id = $1 AND day_name = $2 AND ($3::bigint IS NULL OR schedule_id <> $3)`,
    [doctorId, dayName, exceptSchedule ?? null]
  );
  return result.rows.some(row => {
    const existing = scheduleRange(row.timings);
    return existing !== null && requested.start < existing.end && existing.start < requested.end;
  });
}

router.post("/doctors/:id/schedules", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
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

router.patch("/doctors/:id/schedules/:scheduleId", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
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

router.delete("/doctors/:id/schedules/:scheduleId", authenticate, requireHospitalStaff, requireHospitalAdmin, async (req: HospitalRequest, res) => {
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
router.get("/referrals/patients", authenticate, requireHospitalStaff, async (req: HospitalRequest, res) => {
  try {
    const result = await pool.query(
      `SELECT DISTINCT p.patient_id, u.full_name, l.local_mrn
       FROM sehatlink.hospital_patient_link l
       JOIN sehatlink.patient p ON p.patient_id = l.patient_id
       JOIN sehatlink.app_user u ON u.user_id = p.user_id
       WHERE l.facility_id = $1 AND l.verification_status = 'Verified'
         AND l.is_mock = true AND u.is_mock = true AND u.is_active = true
       ORDER BY u.full_name`,
      [req.staff!.facility_id]
    );
    res.json({ success: true, total: result.rowCount, data: result.rows });
  } catch {
    res.status(500).json({ success: false, message: "Unable to fetch verified patients" });
  }
});

router.get("/referrals/facilities", authenticate, requireHospitalStaff, async (req: HospitalRequest, res) => {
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

router.get("/referrals/facilities/:facilityId/specialties", authenticate, requireHospitalStaff, async (req: HospitalRequest, res) => {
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

const referralSchema = z.object({
  patient_id: z.number().int().positive(),
  receiving_facility_id: z.string().min(1).max(30),
  specialty_id: z.number().int().positive().optional(),
  referral_reason: z.string().trim().min(5).max(2000)
}).strict();

router.post(
  "/referrals",
  authenticate,
  requireCsrf,
  requireHospitalStaff,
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
           AND l.is_mock = true
           AND u.is_mock = true
           AND u.is_active = true
         FOR SHARE OF l`,
        [data.patient_id, staff.facility_id,isMockMode()]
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
            referral_reason,
            status,
            request_reference,
            is_mock
         )
         VALUES (
           $1, $2, $3, $4, $5, $6,
           'Created', $7, $8
         )
         RETURNING *`,
        [
          data.patient_id,
          staff.facility_id,
          data.receiving_facility_id,
          staff.staff_id,
          data.specialty_id ?? null,
          data.referral_reason,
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
           $1, NULL, 'Created', $2,
           'Referral created'
         )`,
        [referral.referral_id, staff.staff_id]
      );

      // Audit activity

      await client.query(
        `INSERT INTO sehatlink.audit_log (
            actor_user_id,
            action,
            entity_type,
            entity_id,
            outcome,
            is_mock
         )
         VALUES (
           $1, 'CREATE_REFERRAL', 'REFERRAL',
           $2, 'Success', $3
         )`,
        [
          req.user!.user_id,
          String(referral.referral_id),
          isMockMode()
        ]
      );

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
         WHERE r.is_mock = true
           AND u.is_mock = true
           AND u.is_active = true
           AND (
             r.sending_facility_id = $1
             OR (
               r.receiving_facility_id = $1
               AND r.status <> 'Created'
             )
           )
         ORDER BY r.created_at DESC`,
        [req.staff!.facility_id,isMockMode()]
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
  status: z.enum([
    "Submitted",
    "Received",
    "Under Review",
    "Accepted",
    "Rejected"
  ]),
  remarks: z.string().trim().max(1000).optional(),
  rejection_reason: z.string().trim().min(3)
    .max(1000).optional()
}).strict();

const transitions: Record<string, string[]> = {
  "Created": ["Submitted"],
  "Submitted": ["Received"],
  "Received": ["Under Review"],
  "Under Review": ["Accepted", "Rejected"],
  "Accepted": [],
  "Rejected": []
};

router.patch(
  "/referrals/:id/status",
  authenticate,
  requireCsrf,
  requireHospitalStaff,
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
               AND status <> 'Created'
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

      const allowed =
        transitions[referral.status] ?? [];

      if (!allowed.includes(data.status)) {
        await client.query("ROLLBACK");

        res.status(409).json({
          success: false,
          message: "Invalid status transition"
        });
        return;
      }

      const requiredFacility =
        data.status === "Submitted"
          ? referral.sending_facility_id
          : referral.receiving_facility_id;

      if (staff.facility_id !== requiredFacility) {
        await client.query("ROLLBACK");

        res.status(403).json({
          success: false,
          message: "Hospital cannot perform this action"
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

      await client.query(
        `INSERT INTO sehatlink.audit_log (
            actor_user_id,
            action,
            entity_type,
            entity_id,
            outcome,
            is_mock
         )
         VALUES (
           $1, 'UPDATE_REFERRAL_STATUS',
           'REFERRAL', $2, 'Success', $3
         )`,
        [
          req.user!.user_id,
          String(referralId),
          isMockMode()
        ]
      );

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
                sp.specialty_name,
                CASE WHEN r.sending_facility_id = $2 THEN 'Outgoing' ELSE 'Incoming' END AS referral_direction
         FROM sehatlink.referral r
         JOIN sehatlink.patient p ON p.patient_id = r.patient_id
         JOIN sehatlink.app_user u ON u.user_id = p.user_id AND u.is_mock = true AND u.is_active = true
         JOIN sehatlink.healthcare_facility sender ON sender.facility_id = r.sending_facility_id
         JOIN sehatlink.healthcare_facility receiver ON receiver.facility_id = r.receiving_facility_id
         LEFT JOIN sehatlink.specialty sp ON sp.specialty_id = r.specialty_id
         WHERE r.referral_id = $1
           AND r.is_mock = $3
           AND (
             r.sending_facility_id = $2
             OR (
               r.receiving_facility_id = $2
               AND r.status <> 'Created'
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
               AND r.status <> 'Created'
             )
           )
         ORDER BY h.changed_at, h.history_id`,
        [
          referralId,
          req.staff!.facility_id,
          isMockMode()
        ]
      );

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

const accessRequestSchema=z.object({
  local_mrn:z.string().trim().min(1).max(100),
  purpose:z.string().trim().min(3).max(500),
  requested_scope:z.array(z.enum(["Prescription","Lab Report","Medical Report","Discharge Summary","Other"])).min(1).max(5),
  duration_days:z.number().int().min(1).max(90)
}).strict();

router.post("/access-requests",authenticate,requireCsrf,requireHospitalStaff,async(req:HospitalRequest,res)=>{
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

router.get("/access-requests",authenticate,requireHospitalStaff,async(req:HospitalRequest,res)=>{
  try{const result=await pool.query(`SELECT ar.request_id,ar.patient_id,ar.purpose,ar.requested_scope,ar.requested_duration_days,ar.status,ar.created_at,ar.expires_at,ar.decision_at FROM sehatlink.hospital_access_request ar WHERE ar.facility_id=$1 AND ar.is_mock=$2 ORDER BY ar.created_at DESC`,[req.staff!.facility_id,isMockMode()]);res.json({success:true,total:result.rowCount,data:result.rows});}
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
