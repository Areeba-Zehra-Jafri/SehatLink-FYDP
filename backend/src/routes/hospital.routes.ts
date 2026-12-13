import { Router, Response, NextFunction } from "express";
import { pool } from "../config/db";
import { z } from "zod";
import { randomUUID } from "node:crypto";

import {
  authenticate,
  isMockMode,
  requireCsrf,
  AuthRequest
} from "../middleware/auth.middleware";
import { readPrivateBlob } from "../services/blob-storage";
import { identityLookupDigest, normalizePakistaniCnic } from "../services/identity-crypto";

const router = Router();
router.use((_req,res,next)=>{res.setHeader("Cache-Control","no-store, private");next();});
const patientLinkAttempts=new Map<string,{count:number;resetAt:number}>();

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
           AND l.is_mock = $3
           AND u.is_mock = $3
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
         WHERE r.is_mock = $2
           AND u.is_mock = $2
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
        `SELECT r.*
         FROM sehatlink.referral r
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
            f.facility_name AS changed_by_hospital
         FROM sehatlink.referral_status_history h
         JOIN sehatlink.referral r
           ON h.referral_id = r.referral_id
         LEFT JOIN sehatlink.hospital_staff hs
           ON h.changed_by = hs.staff_id
         LEFT JOIN sehatlink.healthcare_facility f
           ON hs.facility_id = f.facility_id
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
