import { Router } from "express";
import { pool } from "../config/db";
import { z } from "zod";
import express from "express";
import { deletePrivateBlob, readPrivateBlob, uploadPrivateBlob, validateFile } from "../services/blob-storage";

import {
  authenticate,
  requirePatient,
  requireVault,
  requireCsrf,
  isMockMode,
  AuthRequest
} from "../middleware/auth.middleware";

const router = Router();
router.use((_req,res,next)=>{res.setHeader("Cache-Control","no-store, private");next();});

router.use(authenticate, requirePatient);

router.get("/patients/referral-id", async (req: AuthRequest, res) => {
  try {
    const result = await pool.query(`SELECT i.referral_id FROM sehatlink.patient_referral_id i JOIN sehatlink.patient p USING(patient_id) WHERE p.user_id=$1 AND i.is_mock=$2`, [req.user!.user_id, isMockMode()]);
    if (!result.rowCount) return res.status(503).json({success:false,message:"Apply migration 006_patient_referral_id.sql to enable your referral ID."});
    res.json({success:true,data:{referral_id:result.rows[0].referral_id}});
  } catch { res.status(503).json({success:false,message:"Referral ID is unavailable. Apply migration 006_patient_referral_id.sql."}); }
});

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
router.get("/records", requireVault, async (
  req: AuthRequest,
  res
) => {
  try {
    const result = await pool.query(
      `SELECT
          m.record_id,
          m.record_number,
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
         AND m.is_mock = $2
       ORDER BY m.created_at DESC`,
      [req.user!.user_id, isMockMode()]
    );

    if (result.rows.length) {
      await pool.query(
        `INSERT INTO sehatlink.audit_log (actor_user_id, action, entity_type, entity_id, outcome, description, is_mock)
         SELECT $1, 'VIEW_MEDICAL_RECORD', 'MEDICAL_RECORD', x.record_id::text, 'Success', 'source=patient_vault', $2
         FROM unnest($3::int[]) AS x(record_id)`,
        [req.user!.user_id, isMockMode(), result.rows.map(row => row.record_id)],
      );
    }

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
         AND c.is_mock = $2
       ORDER BY c.granted_at DESC`,
      [req.user!.user_id, isMockMode()]
    );

    res.setHeader("Cache-Control","no-store, private");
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
         AND r.is_mock = $2
       ORDER BY r.created_at DESC`,
      [req.user!.user_id, isMockMode()]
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

function normalizePakistaniPhone(value:string) {
  const digits=value.replace(/[^0-9]/g,"");
  const normalized=digits.startsWith("0092")?`+${digits.slice(2)}`:digits.startsWith("92")?`+${digits}`:digits.startsWith("0")?`+92${digits.slice(1)}`:`+${digits}`;
  return /^\+923[0-9]{9}$/.test(normalized)?normalized:null;
}

router.patch("/patients/me", requireCsrf, async (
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
  const normalizedPhone = data.phone ? normalizePakistaniPhone(data.phone) : undefined;
  if(data.phone&&!normalizedPhone)return res.status(400).json({success:false,message:"Enter a valid Pakistani mobile number."});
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

    let phoneChanged=false;
    if(normalizedPhone){
      await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`,[normalizedPhone]);
      const existing=await client.query(`SELECT phone FROM sehatlink.app_user WHERE user_id=$1 FOR UPDATE`,[req.user!.user_id]);
      phoneChanged=existing.rows[0]?.phone!==normalizedPhone;
      const duplicate=await client.query(`SELECT 1 FROM sehatlink.app_user WHERE phone=$1 AND user_id<>$2 LIMIT 1`,[normalizedPhone,req.user!.user_id]);
      if(duplicate.rowCount){await client.query("ROLLBACK");return res.status(409).json({success:false,message:"This mobile number is already in use."});}
    }

    await client.query(
      `UPDATE sehatlink.app_user
       SET
         full_name = COALESCE($1, full_name),
         phone = COALESCE($2, phone),
         updated_at = NOW()
       WHERE user_id = $3
         AND is_mock = $4`,
      [
        data.full_name ?? null,
        normalizedPhone ?? null,
        req.user!.user_id,
        isMockMode()
      ]
    );

    await client.query(`INSERT INTO sehatlink.patient_account_security(user_id) VALUES($1) ON CONFLICT(user_id) DO NOTHING`,[req.user!.user_id]);
    if(phoneChanged)await client.query(`UPDATE sehatlink.patient_account_security SET phone_verified_at=NULL,updated_at=NOW() WHERE user_id=$1`,[req.user!.user_id]);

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
         $2, 'Success', $3
       )`,
      [
        req.user!.user_id,
        String(patient.rows[0].patient_id),
        isMockMode()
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

router.post("/records", requireCsrf, requireVault, async (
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
         'Pending', 'Patient', $7
       )
       RETURNING
         record_id,
         record_number,
         record_title,
         record_category,
         storage_status`,
      [
        patient.rows[0].patient_id,
        req.user!.user_id,
        data.record_title,
        data.record_category,
        data.record_date ?? null,
         data.description ?? null,
        isMockMode()
      ]
    );

    await client.query(
      `INSERT INTO sehatlink.audit_log
       (actor_user_id, action, entity_type,
        entity_id, outcome, is_mock)
       VALUES (
         $1, 'CREATE_RECORD', 'MEDICAL_RECORD',
         $2, 'Success', $3
       )`,
      [
        req.user!.user_id,
        String(result.rows[0].record_id),
        isMockMode()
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

router.post("/consents", requireCsrf, requireVault, async (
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

    // A patient can only share records with an existing facility to which the
    // patient has a verified hospital link. Consent and the link are checked
    // independently again for every hospital record request.
    const facility = await client.query(
      `SELECT f.facility_id
       FROM sehatlink.healthcare_facility f
       JOIN sehatlink.hospital_patient_link hpl
         ON hpl.facility_id = f.facility_id AND hpl.patient_id = $2
       WHERE f.facility_id = $1 AND f.is_mock = $3
         AND hpl.verification_status = 'Verified' AND hpl.is_mock = $3
       LIMIT 1
       FOR SHARE OF f, hpl`,
      [data.recipient_facility_id, patientId, isMockMode()]
    );

    if (facility.rows.length !== 1) {
      await client.query("ROLLBACK");

      res.status(404).json({
        success: false,
        message: "A verified hospital-patient link is required before sharing records"
      });
      return;
    }

    // Verify ownership of every selected record
    const records = await client.query(
      `SELECT record_id
       FROM sehatlink.medical_record
       WHERE patient_id = $1
         AND record_id = ANY($2::int[])
         AND is_mock = $3
       FOR SHARE`,
      [patientId, recordIds, isMockMode()]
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
         $5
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
        data.duration_days,
        isMockMode()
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
         $2, 'Success', $3
       )`,
      [req.user!.user_id, String(consentId), isMockMode()]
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

router.patch("/consents/:id/revoke", requireCsrf, async (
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
         AND c.is_mock = $3
         AND c.revoked_at IS NULL
         AND c.status = 'Active'
       RETURNING
         c.consent_id,
         c.status,
         c.revoked_at`,
      [req.user!.user_id, consentId, isMockMode()]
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
         $2, 'Success', $3
       )`,
      [req.user!.user_id, String(consentId), isMockMode()]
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

router.post("/records/:id/file", requireCsrf, requireVault, express.raw({ type: ["application/pdf","image/jpeg","image/png"], limit: "10mb" }), async (req: AuthRequest, res) => {
  const recordId=Number(req.params.id);const file=Buffer.isBuffer(req.body)?req.body:null;const contentType=String(req.header("content-type")||"").split(";")[0].trim().toLowerCase();
  if(!Number.isSafeInteger(recordId)||recordId<=0||!file||!validateFile(file,contentType))return res.status(400).json({success:false,message:"Upload a valid PDF, JPEG or PNG file under 10 MB."});
  let blobReference:string|undefined;const client=await pool.connect();
  try{await client.query("BEGIN");const record=await client.query(`SELECT m.record_id,m.file_name FROM sehatlink.medical_record m JOIN sehatlink.patient p USING(patient_id) WHERE m.record_id=$1 AND p.user_id=$2 AND m.is_mock=$3 AND m.source_type='Patient' AND m.storage_status IN ('Pending','Failed') FOR UPDATE OF m`,[recordId,req.user!.user_id,isMockMode()]);if(record.rowCount!==1){await client.query("ROLLBACK");return res.status(404).json({success:false,message:"Uploadable record not found"});}
    const rawName=String(req.header("x-file-name")||`record-${recordId}`).split(/[\\/]/).pop()||`record-${recordId}`;const fileName=rawName.replace(/[^A-Za-z0-9._ -]/g,"_").slice(0,180);blobReference=await uploadPrivateBlob(file,contentType);
    const updated=await client.query(`UPDATE sehatlink.medical_record SET file_name=$1,file_type=$2,file_size_bytes=$3,blob_reference=$4,storage_status='Uploaded',updated_at=NOW() WHERE record_id=$5 RETURNING record_id,record_title,file_name,file_type,file_size_bytes,storage_status`,[fileName,contentType,file.length,blobReference,recordId]);
    await client.query(`INSERT INTO sehatlink.audit_log(actor_user_id,action,entity_type,entity_id,outcome,is_mock) VALUES($1,'UPLOAD_MEDICAL_RECORD','MEDICAL_RECORD',$2,'Success',$3)`,[req.user!.user_id,String(recordId),isMockMode()]);await client.query("COMMIT");res.status(201).json({success:true,data:updated.rows[0]});
  }catch(error:any){try{await client.query("ROLLBACK");}catch{/* A failed database connection may also prevent rollback. */}if(blobReference)try{await deletePrivateBlob(blobReference)}catch{/* Cleanup is best effort; do not return storage details to the client. */}if(error?.code==="42P01")return res.status(503).json({success:false,message:"Apply migration 001_patient_auth_vault.sql first."});if(error?.message?.includes("not configured")||error?.message?.includes("public access disabled"))return res.status(503).json({success:false,message:"Private Azure Blob storage is not configured correctly."});res.status(502).json({success:false,message:"Unable to store medical document"});}finally{client.release();}
});

router.get("/records/:id/file",requireVault,async(req:AuthRequest,res)=>{
  const recordId=Number(req.params.id);if(!Number.isSafeInteger(recordId)||recordId<=0)return res.status(400).json({success:false,message:"Invalid record ID"});
  try{const result=await pool.query(`SELECT m.blob_reference,m.file_name,m.file_type FROM sehatlink.medical_record m JOIN sehatlink.patient p USING(patient_id) WHERE m.record_id=$1 AND p.user_id=$2 AND m.is_mock=$3 AND m.storage_status='Uploaded'`,[recordId,req.user!.user_id,isMockMode()]);if(result.rowCount!==1||!result.rows[0].blob_reference)return res.status(404).json({success:false,message:"Stored document not found"});const blob=await readPrivateBlob(result.rows[0].blob_reference);const fileName=String(result.rows[0].file_name||"medical-record").replace(/[\\"\r\n]/g,"_");res.setHeader("Cache-Control","no-store, private");res.setHeader("X-Content-Type-Options","nosniff");res.setHeader("Content-Type",blob.contentType);res.setHeader("Content-Disposition",`inline; filename="${fileName}"`);res.send(blob.bytes);}catch(error:any){if(error?.message?.includes("not configured")||error?.message?.includes("public access disabled"))return res.status(503).json({success:false,message:"Private Azure Blob storage is not configured correctly."});res.status(502).json({success:false,message:"Unable to retrieve medical document"});}
});

// Access requests are not permissions. Only a patient vault session can grant them.
router.get("/access-requests", async (req: AuthRequest, res) => {
  try {
    const result = await pool.query(
      `SELECT ar.request_id,ar.facility_id,f.facility_name,ar.purpose,ar.requested_scope,
        ar.requested_duration_days,ar.status,ar.created_at,ar.expires_at,ar.decision_at
       FROM sehatlink.hospital_access_request ar
       JOIN sehatlink.patient p USING(patient_id)
       JOIN sehatlink.healthcare_facility f ON f.facility_id=ar.facility_id
       WHERE p.user_id=$1 AND ar.is_mock=$2
       ORDER BY ar.created_at DESC`, [req.user!.user_id, isMockMode()]
    );
    res.setHeader("Cache-Control", "no-store, private");
    res.json({ success: true, total: result.rowCount, data: result.rows });
  } catch (error: any) {
    if (error?.code === "42P01") return res.status(503).json({ success: false, message: "Apply migration 001_patient_auth_vault.sql first." });
    res.status(500).json({ success: false, message: "Unable to load access requests" });
  }
});

router.get("/hospital-links",requireVault,async(req:AuthRequest,res)=>{
  try{const result=await pool.query(`SELECT hpl.link_id,hpl.facility_id,f.facility_name,hpl.local_mrn,hpl.verification_status,hpl.created_at FROM sehatlink.hospital_patient_link hpl JOIN sehatlink.patient p USING(patient_id) JOIN sehatlink.healthcare_facility f USING(facility_id) WHERE p.user_id=$1 AND hpl.is_mock=$2 ORDER BY hpl.created_at DESC`,[req.user!.user_id,isMockMode()]);res.setHeader("Cache-Control","no-store, private");res.json({success:true,total:result.rowCount,data:result.rows});}
  catch{res.status(500).json({success:false,message:"Unable to load linked hospitals"});}
});

const requestDecisionSchema = z.object({ note: z.string().trim().max(500).optional() }).strict();
router.post("/access-requests/:id/decline", requireCsrf, async (req: AuthRequest, res) => {
  const id = Number(req.params.id); const parsed = requestDecisionSchema.safeParse(req.body);
  if (!Number.isSafeInteger(id) || id <= 0 || !parsed.success) return res.status(400).json({ success: false, message: "Invalid request decision" });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const updated = await client.query(
      `UPDATE sehatlink.hospital_access_request ar SET status='Declined',patient_note=$1,decision_at=NOW(),updated_at=NOW()
       FROM sehatlink.patient p WHERE ar.patient_id=p.patient_id AND p.user_id=$2 AND ar.request_id=$3
         AND ar.status='Pending' AND ar.expires_at>NOW() AND ar.is_mock=$4
       RETURNING ar.request_id,ar.facility_id,ar.requested_by_staff_id`,
      [parsed.data.note ?? null, req.user!.user_id, id, isMockMode()]
    );
    if (updated.rowCount !== 1) { await client.query("ROLLBACK"); return res.status(404).json({ success: false, message: "Pending access request not found" }); }
    const staff = await client.query(`SELECT user_id FROM sehatlink.hospital_staff WHERE staff_id=$1`, [updated.rows[0].requested_by_staff_id]);
    if (staff.rowCount) await client.query(`INSERT INTO sehatlink.notification(user_id,notification_type,title,body,entity_type,entity_id,is_mock) VALUES($1,'access_request','Access request declined','The patient declined your medical-record access request.','access_request',$2,$3)`, [staff.rows[0].user_id, String(id), isMockMode()]);
    await client.query(`INSERT INTO sehatlink.audit_log(actor_user_id,action,entity_type,entity_id,outcome,is_mock) VALUES($1,'DECLINE_ACCESS_REQUEST','ACCESS_REQUEST',$2,'Success',$3)`, [req.user!.user_id,String(id),isMockMode()]);
    await client.query("COMMIT");res.json({ success: true, message: "Request declined" });
  } catch (error: any) { await client.query("ROLLBACK"); if (error?.code === "42P01") return res.status(503).json({ success: false, message: "Apply migration 001_patient_auth_vault.sql first." });res.status(500).json({ success: false, message: "Unable to decline request" }); }
  finally { client.release(); }
});

router.post("/access-requests/:id/grant", requireCsrf, requireVault, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);const parsed=z.object({record_ids:z.array(z.number().int().positive()).min(1).max(100)}).strict().safeParse(req.body);
  if(!Number.isSafeInteger(id)||id<=0||!parsed.success)return res.status(400).json({success:false,message:"Select at least one medical record to share"});
  const recordIds=[...new Set(parsed.data.record_ids)];const client=await pool.connect();
  try{await client.query("BEGIN");const patient=await client.query(`SELECT patient_id FROM sehatlink.patient WHERE user_id=$1 FOR UPDATE`,[req.user!.user_id]);if(patient.rowCount!==1){await client.query("ROLLBACK");return res.status(404).json({success:false,message:"Patient profile not found"});}
    const request=await client.query(`SELECT ar.* FROM sehatlink.hospital_access_request ar WHERE ar.request_id=$1 AND ar.patient_id=$2 AND ar.status='Pending' AND ar.expires_at>NOW() AND ar.is_mock=$3 FOR UPDATE`,[id,patient.rows[0].patient_id,isMockMode()]);if(request.rowCount!==1){await client.query("ROLLBACK");return res.status(404).json({success:false,message:"Pending request not found"});}
    const records=await client.query(`SELECT record_id,record_category FROM sehatlink.medical_record WHERE patient_id=$1 AND record_id=ANY($2::int[]) AND is_mock=$3 AND storage_status='Uploaded' FOR SHARE`,[patient.rows[0].patient_id,recordIds,isMockMode()]);if(records.rowCount!==recordIds.length){await client.query("ROLLBACK");return res.status(403).json({success:false,message:"A selected record is unavailable for sharing"});}
    const requestedScope=Array.isArray(request.rows[0].requested_scope)?request.rows[0].requested_scope:[];if(records.rows.some(record=>!requestedScope.includes(record.record_category))){await client.query("ROLLBACK");return res.status(403).json({success:false,message:"A selected record is outside the hospital's requested scope"});}
    const consent=await client.query(`INSERT INTO sehatlink.consent(patient_id,recipient_facility_id,purpose,status,granted_at,expires_at,is_mock) VALUES($1,$2,$3,'Active',NOW(),NOW()+($4::int*INTERVAL '1 day'),$5) RETURNING consent_id,recipient_facility_id,status,granted_at,expires_at`,[patient.rows[0].patient_id,request.rows[0].facility_id,request.rows[0].purpose,request.rows[0].requested_duration_days,isMockMode()]);
    for(const recordId of recordIds){await client.query(`INSERT INTO sehatlink.consent_record(consent_id,record_id,patient_id) VALUES($1,$2,$3)`,[consent.rows[0].consent_id,recordId,patient.rows[0].patient_id]);await client.query(`INSERT INTO sehatlink.hospital_access_request_record(request_id,record_id,patient_id) VALUES($1,$2,$3)`,[id,recordId,patient.rows[0].patient_id]);}
    await client.query(`UPDATE sehatlink.hospital_access_request SET status='Granted',decision_at=NOW(),consent_id=$1,updated_at=NOW() WHERE request_id=$2`,[consent.rows[0].consent_id,id]);
    const staff=await client.query(`SELECT user_id FROM sehatlink.hospital_staff WHERE staff_id=$1`,[request.rows[0].requested_by_staff_id]);if(staff.rowCount)await client.query(`INSERT INTO sehatlink.notification(user_id,notification_type,title,body,entity_type,entity_id,is_mock) VALUES($1,'access_request','Access request granted','The patient granted access to selected records.','consent',$2,$3)`,[staff.rows[0].user_id,String(consent.rows[0].consent_id),isMockMode()]);
    await client.query(`INSERT INTO sehatlink.audit_log(actor_user_id,action,entity_type,entity_id,outcome,is_mock) VALUES($1,'GRANT_ACCESS_REQUEST','ACCESS_REQUEST',$2,'Success',$3)`,[req.user!.user_id,String(id),isMockMode()]);await client.query("COMMIT");res.status(201).json({success:true,message:"Selected records shared with this hospital",data:{...consent.rows[0],record_ids:recordIds}});
  }catch(error:any){await client.query("ROLLBACK");if(error?.code==="42P01")return res.status(503).json({success:false,message:"Apply migration 001_patient_auth_vault.sql first."});res.status(500).json({success:false,message:"Unable to grant requested access"});}finally{client.release();}
});

router.get("/notifications",async(req:AuthRequest,res)=>{try{const result=await pool.query(`SELECT notification_id,notification_type,title,body,entity_type,entity_id,created_at,read_at FROM sehatlink.notification WHERE user_id=$1 AND is_mock=$2 ORDER BY created_at DESC LIMIT 100`,[req.user!.user_id,isMockMode()]);res.json({success:true,total:result.rowCount,data:result.rows});}catch(error:any){if(error?.code==="42P01")return res.status(503).json({success:false,message:"Apply migration 001_patient_auth_vault.sql first."});res.status(500).json({success:false,message:"Unable to load notifications"});}});

router.patch("/notifications/:id/read",requireCsrf,async(req:AuthRequest,res)=>{const id=Number(req.params.id);if(!Number.isSafeInteger(id)||id<=0)return res.status(400).json({success:false,message:"Invalid notification ID"});try{const result=await pool.query(`UPDATE sehatlink.notification SET read_at=COALESCE(read_at,NOW()) WHERE notification_id=$1 AND user_id=$2 AND is_mock=$3 RETURNING notification_id,read_at`,[id,req.user!.user_id,isMockMode()]);if(result.rowCount!==1)return res.status(404).json({success:false,message:"Notification not found"});res.json({success:true,data:result.rows[0]});}catch(error:any){if(error?.code==="42P01")return res.status(503).json({success:false,message:"Apply migration 001_patient_auth_vault.sql first."});res.status(500).json({success:false,message:"Unable to update notification"});}});

export default router;
