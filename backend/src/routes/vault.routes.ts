import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { pool } from "../config/db";
import { normalizePakistaniCnic, protectIdentity } from "../services/identity-crypto";
import { AuthRequest, authenticate, cookieOptions, isMockMode, newSecret, requireCsrf, requirePatient, requireVault, sha256 } from "../middleware/auth.middleware";
import { createOtp, hashOtp, otpHashCandidates } from "../services/otp";
import { emailOtpDeliveryMode, safeMailErrorCode, sendOtpEmail } from "../services/email-delivery";

const router=Router();
router.use((_req,res,next)=>{res.setHeader("Cache-Control","no-store, private");next();});
router.use(authenticate,requirePatient);
const pinSchema=z.string().regex(/^\d{6}$/);
const accountPasswordSchema=z.string().min(1).max(200).refine(value=>Buffer.byteLength(value,"utf8")<=72,"Password is too long");
const resetAttempts = new Map<string,{count:number;resetAt:number}>();
const allowResetRequest = (req:AuthRequest,res:import("express").Response) => {
  const key = `${req.user!.user_id}:${req.ip||"unknown"}`;const now=Date.now();const current=resetAttempts.get(key);
  if(!current||current.resetAt<=now){resetAttempts.set(key,{count:1,resetAt:now+60*60*1000});return true;}
  if(current.count>=3){res.status(429).json({success:false,message:"Too many PIN recovery requests. Try again later."});return false;}
  current.count++;return true;
};
const me = async (userId:number) => (await pool.query(`SELECT patient_id FROM sehatlink.patient WHERE user_id=$1`,[userId])).rows[0];

router.get("/status",async(req:AuthRequest,res)=>{
  try{const patient=await me(req.user!.user_id);if(!patient)return res.status(404).json({success:false,message:"Patient profile not found"});
    const result=await pool.query(`SELECT verification_status,activated_at FROM sehatlink.patient_vault WHERE patient_id=$1 AND is_mock=$2`,[patient.patient_id,isMockMode()]);
    res.json({success:true,data:{activated:result.rowCount===1,verification_status:result.rows[0]?.verification_status||null,activated_at:result.rows[0]?.activated_at||null,identity_verification:"Self-managed development workflow; not verified with NADRA"}});
  }catch(error:any){if(error?.code==="42P01")return res.status(503).json({success:false,message:"Apply migration 001_patient_auth_vault.sql and configure identity encryption keys."});res.status(500).json({success:false,message:"Unable to read Medical Vault status"});}
});

router.get("/share-id",requireVault,async(req:AuthRequest,res)=>{
  try{
    const patient=await me(req.user!.user_id);
    if(!patient)return res.status(404).json({success:false,message:"Patient profile not found"});
    const result=await pool.query(`SELECT share_id FROM sehatlink.patient_vault WHERE patient_id=$1 AND is_mock=$2`,[patient.patient_id,isMockMode()]);
    if(result.rowCount!==1)return res.status(404).json({success:false,message:"Medical Vault is not activated"});
    res.json({success:true,data:{share_id:`SL-${String(result.rows[0].share_id).toLowerCase()}`}});
  }catch(error:any){
    if(error?.code==="42703")return res.status(503).json({success:false,message:"Apply migration 005_patient_share_id.sql first."});
    res.status(500).json({success:false,message:"Unable to load patient Share ID"});
  }
});

router.post("/share-id/rotate",requireCsrf,requireVault,async(req:AuthRequest,res)=>{
  try{
    const patient=await me(req.user!.user_id);
    if(!patient)return res.status(404).json({success:false,message:"Patient profile not found"});
    const result=await pool.query(`UPDATE sehatlink.patient_vault SET share_id=gen_random_uuid(),updated_at=NOW() WHERE patient_id=$1 AND is_mock=$2 RETURNING share_id`,[patient.patient_id,isMockMode()]);
    if(result.rowCount!==1)return res.status(404).json({success:false,message:"Medical Vault is not activated"});
    await pool.query(`INSERT INTO sehatlink.audit_log(actor_user_id,action,entity_type,entity_id,outcome,is_mock) VALUES($1,'ROTATE_SHARE_ID','PATIENT_VAULT',$2,'Success',$3)`,[req.user!.user_id,String(patient.patient_id),isMockMode()]);
    res.json({success:true,message:"Share ID rotated. Requests using the previous ID can no longer be created.",data:{share_id:`SL-${String(result.rows[0].share_id).toLowerCase()}`}});
  }catch(error:any){
    if(error?.code==="42703")return res.status(503).json({success:false,message:"Apply migration 005_patient_share_id.sql first."});
    res.status(500).json({success:false,message:"Unable to rotate patient Share ID"});
  }
});

router.post("/activate",requireCsrf,async(req:AuthRequest,res)=>{
  const parsed=z.object({cnic:z.string().regex(/^(\d{5}-\d{7}-\d|\d{13})$/),pin:pinSchema,confirm_pin:pinSchema}).strict().refine(x=>x.pin===x.confirm_pin,{path:["confirm_pin"],message:"PINs do not match"}).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({success:false,message:"Enter a valid 13-digit CNIC and matching six-digit PIN",errors:parsed.error.issues});
  let identity;try{identity=protectIdentity(normalizePakistaniCnic(parsed.data.cnic)!)}catch{return res.status(503).json({success:false,message:"Set IDENTITY_ENCRYPTION_KEY and IDENTITY_LOOKUP_KEY before activating the vault."});}
  const client=await pool.connect();
  try{await client.query("BEGIN");const patient=await client.query(`SELECT patient_id FROM sehatlink.patient WHERE user_id=$1 FOR UPDATE`,[req.user!.user_id]);if(patient.rowCount!==1){await client.query("ROLLBACK");return res.status(404).json({success:false,message:"Patient profile not found"});}
    const exists=await client.query(`SELECT vault_id FROM sehatlink.patient_vault WHERE patient_id=$1`,[patient.rows[0].patient_id]);if(exists.rowCount){await client.query("ROLLBACK");return res.status(409).json({success:false,message:"Medical Vault is already activated"});}
    const result=await client.query(`INSERT INTO sehatlink.patient_vault(patient_id,identity_lookup_hash,identity_ciphertext,identity_iv,identity_auth_tag,pin_hash,verification_status,is_mock) VALUES($1,$2,$3,$4,$5,$6,'Pending',$7) RETURNING vault_id,verification_status,activated_at`,[patient.rows[0].patient_id,identity.lookup,identity.ciphertext,identity.iv,identity.authTag,await bcrypt.hash(parsed.data.pin,12),isMockMode()]);
    await client.query(`INSERT INTO sehatlink.audit_log(actor_user_id,action,entity_type,entity_id,outcome,description,is_mock) VALUES($1,'ACTIVATE_VAULT','PATIENT_VAULT',$2,'Success','Synthetic/supervised identity workflow; government verification not performed',$3)`,[req.user!.user_id,String(result.rows[0].vault_id),isMockMode()]);await client.query("COMMIT");
    res.status(201).json({success:true,data:{...result.rows[0],identity_verification:"Pending supervised review; not NADRA-verified"}});
  }catch(error:any){await client.query("ROLLBACK");if(error?.code==="23505")return res.status(409).json({success:false,message:"This identity is already associated with a vault; contact support for reconciliation."});if(error?.code==="42P01")return res.status(503).json({success:false,message:"Apply migration 001_patient_auth_vault.sql first."});res.status(500).json({success:false,message:"Unable to activate Medical Vault"});}finally{client.release();}
});

router.post("/unlock",requireCsrf,async(req:AuthRequest,res)=>{
  const parsed=z.object({pin:pinSchema,device_label:z.string().max(120).optional()}).strict().safeParse(req.body);if(!parsed.success)return res.status(400).json({success:false,message:"Enter your six-digit Vault PIN"});
  const client=await pool.connect();
  try{await client.query("BEGIN");const result=await client.query(`SELECT v.vault_id,v.pin_hash,v.pin_failed_attempts,v.pin_locked_until,p.patient_id FROM sehatlink.patient_vault v JOIN sehatlink.patient p USING(patient_id) WHERE p.user_id=$1 AND v.is_mock=$2 FOR UPDATE`,[req.user!.user_id,isMockMode()]);if(result.rowCount!==1){await client.query("ROLLBACK");return res.status(404).json({success:false,message:"Activate your Medical Vault first"});}
    const vault=result.rows[0];if(vault.pin_locked_until&&new Date(vault.pin_locked_until)>new Date()){await client.query("ROLLBACK");return res.status(429).json({success:false,message:"PIN attempts are temporarily locked. Try again later."});}
    const valid=await bcrypt.compare(parsed.data.pin,vault.pin_hash);if(!valid){const attempts=Math.min(20,Number(vault.pin_failed_attempts)+1);await client.query(`UPDATE sehatlink.patient_vault SET pin_failed_attempts=$1,pin_locked_until=CASE WHEN $1>=5 THEN NOW()+INTERVAL '15 minutes' ELSE NULL END,updated_at=NOW() WHERE vault_id=$2`,[attempts,vault.vault_id]);await client.query(`INSERT INTO sehatlink.audit_log(actor_user_id,action,entity_type,entity_id,outcome,is_mock) VALUES($1,'VAULT_UNLOCK','PATIENT_VAULT',$2,'Failed',$3)`,[req.user!.user_id,String(vault.vault_id),isMockMode()]);await client.query("COMMIT");return res.status(attempts>=5?429:401).json({success:false,message:attempts>=5?"Too many incorrect PIN attempts. Locked for 15 minutes.":"Incorrect Vault PIN"});}
    const raw=newSecret();const session=await client.query(`INSERT INTO sehatlink.vault_session(vault_id,user_id,auth_session_id,token_hash,device_label,expires_at,is_mock) VALUES($1,$2,$3,$4,$5,NOW()+INTERVAL '1 hour',$6) RETURNING vault_session_id,unlocked_at,expires_at`,[vault.vault_id,req.user!.user_id,req.user!.session_id,sha256(raw),parsed.data.device_label||null,isMockMode()]);
    await client.query(`UPDATE sehatlink.patient_vault SET pin_failed_attempts=0,pin_locked_until=NULL WHERE vault_id=$1`,[vault.vault_id]);await client.query(`INSERT INTO sehatlink.audit_log(actor_user_id,action,entity_type,entity_id,outcome,is_mock) VALUES($1,'VAULT_UNLOCK','PATIENT_VAULT',$2,'Success',$3)`,[req.user!.user_id,String(vault.vault_id),isMockMode()]);await client.query("COMMIT");
    if(req.user!.client_type==="mobile")return res.json({success:true,vault_session_token:raw,session:session.rows[0],idle_lock_minutes:5});
    res.cookie("sehatlink_vault",raw,{...cookieOptions(60*60*1000),path:"/"});res.json({success:true,session:session.rows[0],idle_lock_minutes:5});
  }catch(error:any){await client.query("ROLLBACK");if(error?.code==="42P01")return res.status(503).json({success:false,message:"Apply migration 001_patient_auth_vault.sql first."});res.status(500).json({success:false,message:"Unable to unlock Medical Vault"});}finally{client.release();}
});

router.post("/lock",requireCsrf,async(req:AuthRequest,res)=>{
  const raw=req.cookies?.sehatlink_vault||req.header("x-vault-session");if(raw)await pool.query(`UPDATE sehatlink.vault_session SET revoked_at=NOW() WHERE token_hash=$1 AND user_id=$2 AND auth_session_id=$3 AND revoked_at IS NULL`,[sha256(raw),req.user!.user_id,req.user!.session_id]);res.clearCookie("sehatlink_vault",cookieOptions());res.json({success:true,message:"Medical Vault locked"});
});

router.post("/activity",requireCsrf,requireVault,async(_req,res)=>res.json({success:true}));

router.get("/records",requireVault,async(req:AuthRequest,res)=>{
  try{const result=await pool.query(`SELECT m.record_id,m.record_number,m.record_title,m.record_category,m.record_date,m.description,m.file_name,m.file_type,m.file_size_bytes,m.storage_status,m.source_type,m.source_facility_id,m.created_at FROM sehatlink.medical_record m JOIN sehatlink.patient p USING(patient_id) WHERE p.user_id=$1 AND m.is_mock=$2 ORDER BY m.record_date DESC NULLS LAST,m.created_at DESC`,[req.user!.user_id,isMockMode()]);res.setHeader("Cache-Control","no-store, private");res.json({success:true,total:result.rowCount,data:result.rows});}catch{res.status(500).json({success:false,message:"Unable to load Medical Vault records"});}
});

router.post("/change-pin",requireCsrf,requireVault,async(req:AuthRequest,res)=>{
  const parsed=z.object({current_password:accountPasswordSchema,new_pin:pinSchema,confirm_pin:pinSchema}).strict().refine(x=>x.new_pin===x.confirm_pin).safeParse(req.body);if(!parsed.success)return res.status(400).json({success:false,message:"Enter a valid new PIN and confirmation"});
  try{const user=await pool.query(`SELECT password_hash FROM sehatlink.app_user WHERE user_id=$1 AND is_active=true`,[req.user!.user_id]);if(!user.rowCount||!await bcrypt.compare(parsed.data.current_password,user.rows[0].password_hash))return res.status(401).json({success:false,message:"Account password is incorrect"});const patient=await me(req.user!.user_id);await pool.query(`UPDATE sehatlink.patient_vault SET pin_hash=$1,pin_changed_at=NOW(),pin_failed_attempts=0,pin_locked_until=NULL,updated_at=NOW() WHERE patient_id=$2 AND is_mock=$3`,[await bcrypt.hash(parsed.data.new_pin,12),patient.patient_id,isMockMode()]);await pool.query(`UPDATE sehatlink.vault_session SET revoked_at=NOW() WHERE user_id=$1 AND revoked_at IS NULL`,[req.user!.user_id]);res.clearCookie("sehatlink_vault",cookieOptions());res.json({success:true,message:"PIN changed. Unlock the Vault again."});}catch{res.status(500).json({success:false,message:"Unable to change PIN"});}
});

router.post("/reset-pin/request",requireCsrf,async(req:AuthRequest,res)=>{
  if(!allowResetRequest(req,res))return;
  const deliveryMode=emailOtpDeliveryMode();
  if(deliveryMode==="unavailable")return res.status(503).json({success:false,message:"Email delivery is not configured for Vault PIN recovery."});
  const client=await pool.connect();
  try{await client.query("BEGIN");const account=await client.query(`SELECT u.email,s.email_verified_at FROM sehatlink.app_user u JOIN sehatlink.patient_account_security s USING(user_id) WHERE u.user_id=$1 AND u.is_active=true AND u.is_mock=$2 FOR UPDATE OF u`,[req.user!.user_id,isMockMode()]);
    if(account.rowCount!==1||!account.rows[0].email_verified_at){await client.query("ROLLBACK");return res.status(403).json({success:false,message:"Verify your account email before recovering the Vault PIN."});}
    const cooldown=await client.query(`SELECT GREATEST(0,CEIL(60-EXTRACT(EPOCH FROM (NOW()-created_at))))::int AS seconds FROM sehatlink.account_verification_challenge WHERE user_id=$1 AND channel='email' AND purpose='vault_reset' AND is_mock=$2 AND consumed_at IS NULL AND created_at>NOW()-INTERVAL '60 seconds' ORDER BY created_at DESC LIMIT 1`,[req.user!.user_id,isMockMode()]);
    if(Number(cooldown.rows[0]?.seconds||0)>0){await client.query("ROLLBACK");return res.status(429).json({success:false,message:"Wait before requesting another recovery code.",retry_after_seconds:Number(cooldown.rows[0].seconds)});}
    const code=createOtp();await client.query(`UPDATE sehatlink.account_verification_challenge SET consumed_at=NOW() WHERE user_id=$1 AND channel='email' AND purpose='vault_reset' AND is_mock=$2 AND consumed_at IS NULL`,[req.user!.user_id,isMockMode()]);
    await client.query(`INSERT INTO sehatlink.account_verification_challenge(user_id,channel,purpose,destination,token_hash,expires_at,is_mock) VALUES($1,'email','vault_reset',$2,$3,NOW()+INTERVAL '5 minutes',$4)`,[req.user!.user_id,account.rows[0].email,hashOtp(code),isMockMode()]);await client.query("COMMIT");
    if(deliveryMode==="smtp"){
      try{await sendOtpEmail({to:account.rows[0].email,code,purpose:"vault_reset"});}
      catch(error){console.error("Vault PIN recovery email failed",safeMailErrorCode(error));await pool.query(`UPDATE sehatlink.account_verification_challenge SET consumed_at=NOW() WHERE user_id=$1 AND channel='email' AND purpose='vault_reset' AND token_hash=$2 AND consumed_at IS NULL`,[req.user!.user_id,hashOtp(code)]);return res.status(503).json({success:false,message:"Recovery email could not be sent. Please try again."});}
    }
    res.json({success:true,message:deliveryMode==="smtp"?"Check your verified email for the Medical Vault recovery code.":"A development recovery code is ready.",resend_after_seconds:60,...(deliveryMode==="development"?{development_verification_code:code,delivery_mode:"development-only"}:{})});
  }catch(error:any){await client.query("ROLLBACK");if(error?.code==="42P01")return res.status(503).json({success:false,message:"Apply migration 001_patient_auth_vault.sql first."});res.status(500).json({success:false,message:"Unable to start PIN recovery"});}finally{client.release();}
});

router.post("/reset-pin",requireCsrf,async(req:AuthRequest,res)=>{
  const parsed=z.object({code:z.string().regex(/^\d{6}$/),current_password:accountPasswordSchema,new_pin:pinSchema,confirm_pin:pinSchema}).strict().refine(x=>x.new_pin===x.confirm_pin).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({success:false,message:"Enter the recovery code, account password and matching six-digit PIN."});
  const client=await pool.connect();
  try{await client.query("BEGIN");const account=await client.query(`SELECT u.password_hash,u.is_mock,s.email_verified_at FROM sehatlink.app_user u JOIN sehatlink.patient_account_security s USING(user_id) WHERE u.user_id=$1 AND u.is_active=true AND u.is_mock=$2 FOR UPDATE OF u`,[req.user!.user_id,isMockMode()]);
    if(account.rowCount!==1||!account.rows[0].email_verified_at||!await bcrypt.compare(parsed.data.current_password,account.rows[0].password_hash)){await client.query("ROLLBACK");return res.status(401).json({success:false,message:"Account reauthentication failed."});}
    const challenge=await client.query(`SELECT challenge_id FROM sehatlink.account_verification_challenge WHERE user_id=$1 AND channel='email' AND purpose='vault_reset' AND (token_hash=$2 OR token_hash=$3) AND consumed_at IS NULL AND expires_at>NOW() AND created_at>NOW()-INTERVAL '5 minutes' AND attempt_count<10 AND is_mock=$4 ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,[req.user!.user_id,hashOtp(parsed.data.code),otpHashCandidates(parsed.data.code)[1],isMockMode()]);
    if(challenge.rowCount!==1){await client.query(`UPDATE sehatlink.account_verification_challenge SET attempt_count=LEAST(attempt_count+1,20) WHERE challenge_id=(SELECT challenge_id FROM sehatlink.account_verification_challenge WHERE user_id=$1 AND channel='email' AND purpose='vault_reset' AND consumed_at IS NULL AND created_at>NOW()-INTERVAL '5 minutes' AND is_mock=$2 ORDER BY created_at DESC LIMIT 1)`,[req.user!.user_id,isMockMode()]);await client.query("COMMIT");return res.status(400).json({success:false,message:"Recovery code is invalid or expired."});}
    const patient=await client.query(`SELECT patient_id FROM sehatlink.patient WHERE user_id=$1`,[req.user!.user_id]);if(patient.rowCount!==1){await client.query("ROLLBACK");return res.status(404).json({success:false,message:"Patient profile not found."});}
    const updated=await client.query(`UPDATE sehatlink.patient_vault SET pin_hash=$1,pin_changed_at=NOW(),pin_failed_attempts=0,pin_locked_until=NULL,updated_at=NOW() WHERE patient_id=$2 AND is_mock=$3 RETURNING vault_id`,[await bcrypt.hash(parsed.data.new_pin,12),patient.rows[0].patient_id,isMockMode()]);if(updated.rowCount!==1){await client.query("ROLLBACK");return res.status(404).json({success:false,message:"Medical Vault is not activated."});}
    await client.query(`UPDATE sehatlink.account_verification_challenge SET consumed_at=NOW() WHERE challenge_id=$1`,[challenge.rows[0].challenge_id]);await client.query(`UPDATE sehatlink.vault_session SET revoked_at=NOW() WHERE user_id=$1 AND revoked_at IS NULL`,[req.user!.user_id]);await client.query(`INSERT INTO sehatlink.audit_log(actor_user_id,action,entity_type,entity_id,outcome,is_mock) VALUES($1,'RESET_VAULT_PIN','PATIENT_VAULT',$2,'Success',$3)`,[req.user!.user_id,String(updated.rows[0].vault_id),isMockMode()]);await client.query("COMMIT");res.clearCookie("sehatlink_vault",cookieOptions());res.json({success:true,message:"PIN reset. Unlock the Vault again on this device."});
  }catch(error:any){await client.query("ROLLBACK");if(error?.code==="42P01")return res.status(503).json({success:false,message:"Apply migration 001_patient_auth_vault.sql first."});res.status(500).json({success:false,message:"Unable to reset PIN"});}finally{client.release();}
});

export default router;
