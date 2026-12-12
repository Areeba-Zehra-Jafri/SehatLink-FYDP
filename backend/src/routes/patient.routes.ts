import { Router } from "express";
import { pool } from "../config/db";
import { z } from "zod";

import {
  authenticate,
  requirePatient,
  AuthRequest
} from "../middleware/auth.middleware";

const router = Router();

router.use(authenticate, requirePatient);

// Patient profile
router.get("/patients/me", async (
  req: AuthRequest,
  res
) => {
  try {
    const result = await pool.query(
      `SELECT
          p.patient_id,
          u.full_name,
          u.email,
          u.phone,
          TO_CHAR(p.date_of_birth, 'YYYY-MM-DD') AS date_of_birth,
          p.gender,
          p.blood_group,
          p.city,
          p.district,
          p.area
       FROM sehatlink.patient p
       JOIN sehatlink.app_user u
         ON p.user_id = u.user_id
       WHERE p.user_id = $1`,
      [req.user!.user_id]
    );

    if (result.rows.length === 0) {
      res.status(404).json({
        success: false,
        message: "Patient profile not found"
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
      message: "Unable to fetch patient profile"
    });
  }
});

// Patient's own medical record metadata
router.get("/records", async (
  req: AuthRequest,
  res
) => {
  try {
    const result = await pool.query(
      `SELECT
          m.record_id,
          m.record_title,
          m.record_category,
          TO_CHAR(m.record_date, 'YYYY-MM-DD') AS record_date,
          m.description,
          m.file_name,
          m.file_type,
          m.storage_status,
          m.created_at
       FROM sehatlink.medical_record m
       JOIN sehatlink.patient p
         ON m.patient_id = p.patient_id
       WHERE p.user_id = $1
         AND m.is_mock = true
       ORDER BY m.created_at DESC`,
      [req.user!.user_id]
    );

    res.json({
      success: true,
      total: result.rowCount,
      data: result.rows
    });

  } catch {
    res.status(500).json({
      success: false,
      message: "Unable to fetch records"
    });
  }
});

// Patient's own consent records
router.get("/consents", async (
  req: AuthRequest,
  res
) => {
  try {
    const result = await pool.query(
      `SELECT
          c.consent_id,
          c.recipient_facility_id,
          f.facility_name,
          c.purpose,
          CASE
            WHEN c.revoked_at IS NOT NULL THEN 'Revoked'
            WHEN c.expires_at <= NOW() THEN 'Expired'
            ELSE c.status
          END AS status,
          c.granted_at,
          c.expires_at,
          c.revoked_at
       FROM sehatlink.consent c
       JOIN sehatlink.patient p
         ON c.patient_id = p.patient_id
       JOIN sehatlink.healthcare_facility f
         ON c.recipient_facility_id = f.facility_id
       WHERE p.user_id = $1
         AND c.is_mock = true
       ORDER BY c.granted_at DESC`,
      [req.user!.user_id]
    );

    res.json({
      success: true,
      total: result.rowCount,
      data: result.rows
    });

  } catch {
    res.status(500).json({
      success: false,
      message: "Unable to fetch consents"
    });
  }
});

// Patient's own referrals
router.get("/referrals", async (
  req: AuthRequest,
  res
) => {
  try {
    const result = await pool.query(
      `SELECT
          r.referral_id,
          r.request_reference,
          sender.facility_name AS sending_hospital,
          receiver.facility_name AS receiving_hospital,
          r.referral_reason,
          r.status,
          r.created_at
       FROM sehatlink.referral r
       JOIN sehatlink.patient p
         ON r.patient_id = p.patient_id
       JOIN sehatlink.healthcare_facility sender
         ON r.sending_facility_id = sender.facility_id
       JOIN sehatlink.healthcare_facility receiver
         ON r.receiving_facility_id = receiver.facility_id
       WHERE p.user_id = $1
         AND r.is_mock = true
       ORDER BY r.created_at DESC`,
      [req.user!.user_id]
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
});

// Update patient profile

const profileSchema = z.object({
  full_name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().regex(/^\+?[0-9]{10,15}$/).optional(),
  date_of_birth: z.iso.date().refine(
    value => value <= new Date().toISOString().slice(0, 10),
    "Date of birth cannot be in the future"
  ).optional(),
  gender: z.enum(["Male", "Female", "Other"]).optional(),
  blood_group: z.enum([
    "A+", "A-", "B+", "B-",
    "AB+", "AB-", "O+", "O-"
  ]).optional(),
  city: z.string().trim().min(2).max(100).optional(),
  district: z.string().trim().min(2).max(100).optional(),
  area: z.string().trim().min(2).max(100).optional()
}).strict().refine(
  data => Object.keys(data).length > 0,
  "Provide at least one field"
);

router.patch("/patients/me", async (
  req: AuthRequest,
  res
) => {
  const parsed = profileSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Invalid profile data",
      errors: parsed.error.issues
    });
    return;
  }

  const data = parsed.data;
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const patient = await client.query(
      `SELECT patient_id
       FROM sehatlink.patient
       WHERE user_id = $1
       FOR UPDATE`,
      [req.user!.user_id]
    );

    if (patient.rows.length !== 1) {
      await client.query("ROLLBACK");

      res.status(404).json({
        success: false,
        message: "Patient profile not found"
      });
      return;
    }

    await client.query(
      `UPDATE sehatlink.app_user
       SET
         full_name = COALESCE($1, full_name),
         phone = COALESCE($2, phone),
         updated_at = NOW()
       WHERE user_id = $3
         AND is_mock = true`,
      [
        data.full_name ?? null,
        data.phone ?? null,
        req.user!.user_id
      ]
    );

    await client.query(
      `UPDATE sehatlink.patient
       SET
         date_of_birth = COALESCE($1::date, date_of_birth),
         gender = COALESCE($2, gender),
         blood_group = COALESCE($3, blood_group),
         city = COALESCE($4, city),
         district = COALESCE($5, district),
         area = COALESCE($6, area)
       WHERE user_id = $7`,
      [
        data.date_of_birth ?? null,
        data.gender ?? null,
        data.blood_group ?? null,
        data.city ?? null,
        data.district ?? null,
        data.area ?? null,
        req.user!.user_id
      ]
    );

    await client.query(
      `INSERT INTO sehatlink.audit_log
       (actor_user_id, action, entity_type,
        entity_id, outcome, is_mock)
       VALUES (
         $1, 'UPDATE_PROFILE', 'PATIENT',
         $2, 'Success', true
       )`,
      [
        req.user!.user_id,
        String(patient.rows[0].patient_id)
      ]
    );

    await client.query("COMMIT");

    res.json({
      success: true,
      message: "Patient profile updated successfully"
    });

  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Profile update failed");

    res.status(500).json({
      success: false,
      message: "Unable to update profile"
    });

  } finally {
    client.release();
  }
});

// Create medical record metadata

const recordSchema = z.object({
  record_title: z.string().trim().min(2).max(150),
  record_category: z.enum([
    "Prescription",
    "Lab Report",
    "Medical Report",
    "Discharge Summary",
    "Other"
  ]),
  record_date: z.iso.date().optional(),
  description: z.string().max(2000).optional()
}).strict();

router.post("/records", async (
  req: AuthRequest,
  res
) => {
  const parsed = recordSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Invalid medical record data",
      errors: parsed.error.issues
    });
    return;
  }

  const data = parsed.data;
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const patient = await client.query(
      `SELECT patient_id
       FROM sehatlink.patient
       WHERE user_id = $1`,
      [req.user!.user_id]
    );

    if (patient.rows.length !== 1) {
      await client.query("ROLLBACK");

      res.status(404).json({
        success: false,
        message: "Patient profile not found"
      });
      return;
    }

    const result = await client.query(
      `INSERT INTO sehatlink.medical_record (
          patient_id,
          uploaded_by,
          record_title,
          record_category,
          record_date,
          description,
          storage_status,
          source_type,
          is_mock
       )
       VALUES (
         $1, $2, $3, $4, $5, $6,
         'Pending', 'Patient', true
       )
       RETURNING
         record_id,
         record_title,
         record_category,
         storage_status`,
      [
        patient.rows[0].patient_id,
        req.user!.user_id,
        data.record_title,
        data.record_category,
        data.record_date ?? null,
        data.description ?? null
      ]
    );

    await client.query(
      `INSERT INTO sehatlink.audit_log
       (actor_user_id, action, entity_type,
        entity_id, outcome, is_mock)
       VALUES (
         $1, 'CREATE_RECORD', 'MEDICAL_RECORD',
         $2, 'Success', true
       )`,
      [
        req.user!.user_id,
        String(result.rows[0].record_id)
      ]
    );

    await client.query("COMMIT");

    res.status(201).json({
      success: true,
      message: "Medical record metadata created",
      data: result.rows[0]
    });

  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Medical record creation failed");

    res.status(500).json({
      success: false,
      message: "Unable to create medical record"
    });

  } finally {
    client.release();
  }
});

// Grant consent to a hospital

const consentSchema = z.object({
  recipient_facility_id: z.string().min(1).max(30),
  purpose: z.string().trim().min(3).max(500),
  duration_days: z.number().int().min(1).max(90),
  record_ids: z.array(
    z.number().int().positive()
  ).min(1).max(100)
}).strict();

router.post("/consents", async (
  req: AuthRequest,
  res
) => {
  const parsed = consentSchema.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Invalid consent data",
      errors: parsed.error.issues
    });
    return;
  }

  const data = parsed.data;
  const recordIds = [...new Set(data.record_ids)];

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Identify authenticated patient
    const patient = await client.query(
      `SELECT patient_id
       FROM sehatlink.patient
       WHERE user_id = $1
       FOR UPDATE`,
      [req.user!.user_id]
    );

    if (patient.rows.length !== 1) {
      await client.query("ROLLBACK");

      res.status(404).json({
        success: false,
        message: "Patient profile not found"
      });
      return;
    }

    const patientId = patient.rows[0].patient_id;

    // Check hospital existence
    const facility = await client.query(
      `SELECT facility_id
       FROM sehatlink.healthcare_facility
       WHERE facility_id = $1
         AND is_mock = false`,
      [data.recipient_facility_id]
    );

    if (facility.rows.length !== 1) {
      await client.query("ROLLBACK");

      res.status(404).json({
        success: false,
        message: "Hospital not found"
      });
      return;
    }

    // Verify ownership of every selected record
    const records = await client.query(
      `SELECT record_id
       FROM sehatlink.medical_record
       WHERE patient_id = $1
         AND record_id = ANY($2::int[])
         AND is_mock = true
       FOR SHARE`,
      [patientId, recordIds]
    );

    if (records.rows.length !== recordIds.length) {
      await client.query("ROLLBACK");

      res.status(403).json({
        success: false,
        message: "One or more records are not accessible"
      });
      return;
    }

    // Create consent
    const consent = await client.query(
      `INSERT INTO sehatlink.consent (
          patient_id,
          recipient_facility_id,
          purpose,
          status,
          granted_at,
          expires_at,
          is_mock
       )
       VALUES (
         $1, $2, $3, 'Active', NOW(),
         NOW() + ($4::int * INTERVAL '1 day'),
         true
       )
       RETURNING
         consent_id,
         recipient_facility_id,
         status,
         granted_at,
         expires_at`,
      [
        patientId,
        data.recipient_facility_id,
        data.purpose,
        data.duration_days
      ]
    );

    const consentId = consent.rows[0].consent_id;

    // Link consent with selected medical records
    for (const recordId of recordIds) {
      await client.query(
        `INSERT INTO sehatlink.consent_record (
            consent_id,
            record_id,
            patient_id
         )
         VALUES ($1, $2, $3)`,
        [consentId, recordId, patientId]
      );
    }

    // Record activity in audit log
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
         $1, 'GRANT_CONSENT', 'CONSENT',
         $2, 'Success', true
       )`,
      [req.user!.user_id, String(consentId)]
    );

    await client.query("COMMIT");

    res.status(201).json({
      success: true,
      message: "Consent granted successfully",
      data: {
        ...consent.rows[0],
        record_ids: recordIds
      }
    });

  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Consent creation failed");

    res.status(500).json({
      success: false,
      message: "Unable to grant consent"
    });

  } finally {
    client.release();
  }
});
 
// Revoke previously granted consent

router.patch("/consents/:id/revoke", async (
  req: AuthRequest,
  res
) => {
  const consentId = Number(req.params.id);

  if (
    !Number.isSafeInteger(consentId) ||
    consentId <= 0
  ) {
    res.status(400).json({
      success: false,
      message: "Invalid consent ID"
    });
    return;
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const result = await client.query(
      `UPDATE sehatlink.consent c
       SET
         status = 'Revoked',
         revoked_at = NOW()
       FROM sehatlink.patient p
       WHERE c.patient_id = p.patient_id
         AND p.user_id = $1
         AND c.consent_id = $2
         AND c.is_mock = true
         AND c.revoked_at IS NULL
         AND c.status = 'Active'
       RETURNING
         c.consent_id,
         c.status,
         c.revoked_at`,
      [req.user!.user_id, consentId]
    );

    if (result.rows.length !== 1) {
      await client.query("ROLLBACK");

      res.status(404).json({
        success: false,
        message: "Active consent not found"
      });
      return;
    }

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
         $1, 'REVOKE_CONSENT', 'CONSENT',
         $2, 'Success', true
       )`,
      [req.user!.user_id, String(consentId)]
    );

    await client.query("COMMIT");

    res.json({
      success: true,
      message: "Consent revoked successfully",
      data: result.rows[0]
    });

  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Consent revocation failed");

    res.status(500).json({
      success: false,
      message: "Unable to revoke consent"
    });

  } finally {
    client.release();
  }
});

export default router;