import { Router, Response, NextFunction } from "express";
import { pool } from "../config/db";
import { z } from "zod";
import { randomUUID } from "node:crypto";

import {
  authenticate,
  AuthRequest
} from "../middleware/auth.middleware";

const router = Router();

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
         AND u.is_mock = true`,
      [req.user!.user_id]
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
           AND u.is_mock = true`,
        [req.staff!.staff_id]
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
           AND su.is_mock = true
           AND c.status = 'Active'
           AND c.granted_at <= NOW()
           AND c.revoked_at IS NULL
           AND c.expires_at > NOW()
           AND c.is_mock = true
           AND m.is_mock = true
           AND pu.is_mock = true
         ORDER BY m.record_id DESC`,
        [
          req.staff!.facility_id,
          req.staff!.staff_id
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
           true
         )`,
        [
          req.user!.user_id,
          req.staff!.facility_id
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

// Create hospital referral

const referralSchema = z.object({
  patient_id: z.number().int().positive(),
  receiving_facility_id: z.string().min(1).max(30),
  specialty_id: z.number().int().positive().optional(),
  referral_reason: z.string().trim().min(5).max(2000)
}).strict();

router.post(
  "/referrals",
  authenticate,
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
         FOR SHARE OF l`,
        [data.patient_id, staff.facility_id]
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
           'Created', $7, true
         )
         RETURNING *`,
        [
          data.patient_id,
          staff.facility_id,
          data.receiving_facility_id,
          staff.staff_id,
          data.specialty_id ?? null,
          data.referral_reason,
          reference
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
           $2, 'Success', true
         )`,
        [
          req.user!.user_id,
          String(referral.referral_id)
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
         WHERE r.is_mock = true
           AND u.is_mock = true
           AND (
             r.sending_facility_id = $1
             OR (
               r.receiving_facility_id = $1
               AND r.status <> 'Created'
             )
           )
         ORDER BY r.created_at DESC`,
        [req.staff!.facility_id]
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
           AND is_mock = true
           AND (
             sending_facility_id = $2
             OR (
               receiving_facility_id = $2
               AND status <> 'Created'
             )
           )
         FOR UPDATE`,
        [referralId, staff.facility_id]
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
          data.remarks ?? null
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
           'REFERRAL', $2, 'Success', true
         )`,
        [
          req.user!.user_id,
          String(referralId)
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
        `SELECT r.*
         FROM sehatlink.referral r
         WHERE r.referral_id = $1
           AND r.is_mock = true
           AND (
             r.sending_facility_id = $2
             OR (
               r.receiving_facility_id = $2
               AND r.status <> 'Created'
             )
           )`,
        [id, req.staff!.facility_id]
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
            f.facility_name AS changed_by_hospital
         FROM sehatlink.referral_status_history h
         JOIN sehatlink.referral r
           ON h.referral_id = r.referral_id
         LEFT JOIN sehatlink.hospital_staff hs
           ON h.changed_by = hs.staff_id
         LEFT JOIN sehatlink.healthcare_facility f
           ON hs.facility_id = f.facility_id
         WHERE r.referral_id = $1
           AND r.is_mock = true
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
          req.staff!.facility_id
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

export default router;