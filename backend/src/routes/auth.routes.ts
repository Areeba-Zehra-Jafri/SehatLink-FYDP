import { Router, Request, Response, NextFunction } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type { PoolClient } from "pg";
import { z } from "zod";
import { pool } from "../config/db";
import { AuthRequest, appClientForRequest, authCookieNames, authenticate, clearAuthCookies, cookieOptions, getJwtSecret, isMockMode, issueCsrfCookie, newSecret, requireCsrf, sha256 } from "../middleware/auth.middleware";
import { createOtp, hashOtp, otpHashCandidates, type EmailOtpPurpose } from "../services/otp";
import { emailOtpDeliveryMode, safeMailErrorCode, sendOtpEmail } from "../services/email-delivery";

const router = Router();
router.use((_req,res,next)=>{res.setHeader("Cache-Control","no-store, private");next();});
const ACCESS_MS = 15 * 60 * 1000;
const REFRESH_DAYS = 30;
const verificationCodes = new Map<string, { count: number; resetAt: number }>();
const emailSchema = z.string().trim().email().max(254).transform(x => x.toLowerCase());
const passwordSchema=z.string().min(12).max(200).refine(value=>Buffer.byteLength(value,"utf8")<=72,"Password is too long");
const currentPasswordSchema=z.string().min(1).max(200).refine(value=>Buffer.byteLength(value,"utf8")<=72,"Password is too long");
const registerSchema = z.object({
  full_name: z.string().trim().min(2).max(100),
  email: emailSchema,
  phone: z.string().trim().min(10).max(20),
  password: passwordSchema,
  confirm_password: z.string().min(1).max(72),
  accept_terms: z.literal(true)
}).strict().refine(x => x.password === x.confirm_password, { path: ["confirm_password"], message: "Passwords do not match" });
const loginSchema = z.object({ email: emailSchema, password: currentPasswordSchema }).strict();
const clientType = (req: Request) => req.header("x-client-type") === "mobile" ? "mobile" : "web";
const clientAddress = (req: Request) => req.ip || "unknown";
const normalizePhone = (value: string) => {
  const digits = value.replace(/[^0-9]/g, "");
  const e164 = digits.startsWith("0092") ? `+${digits.slice(2)}` : digits.startsWith("92") ? `+${digits}` : digits.startsWith("0") ? `+92${digits.slice(1)}` : `+${digits}`;
  return /^\+923[0-9]{9}$/.test(e164) ? e164 : null;
};

function rateLimit(limit: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.path}:${clientAddress(req)}`;
    const now = Date.now();
    const current = verificationCodes.get(key);
    if (!current || current.resetAt <= now) verificationCodes.set(key, { count: 1, resetAt: now + windowMs });
    else if (current.count >= limit) {
      res.status(429).json({ success: false, message: "Too many attempts. Try again later." });
      return;
    } else current.count++;
    next();
  };
}

function setSessionCookies(req: Request, res: Response, access: string, refresh: string) {
  const names = authCookieNames(req);
  res.cookie(names.access, access, cookieOptions(ACCESS_MS));
  res.cookie(names.refresh, refresh, { ...cookieOptions(REFRESH_DAYS * 86400000), path: "/api/auth" });
  const csrf = issueCsrfCookie(res, req);
  return csrf;
}

async function issueSession(user: { user_id: number; full_name: string; email: string; role_name: string; is_mock: boolean }, req: Request, res: Response) {
  const refresh = newSecret();
  const session = await pool.query(
    `INSERT INTO sehatlink.auth_session(user_id,refresh_token_hash,expires_at,user_agent,is_mock,client_type)
     VALUES($1,$2,NOW()+($3::int*INTERVAL '1 day'),$4,$5,$6) RETURNING session_id`,
    [user.user_id, sha256(refresh), REFRESH_DAYS, req.header("user-agent")?.slice(0,500) ?? null, user.is_mock,clientType(req)]
  );
  const sid = session.rows[0].session_id as string;
  const access = jwt.sign({ sid, client: clientType(req) }, getJwtSecret(), {
    subject: String(user.user_id), algorithm: "HS256", expiresIn: "15m"
  });
  const csrf = clientType(req)==="web"?setSessionCookies(req, res, access, refresh):undefined;
  const payload: Record<string, unknown> = {
    success: true,
    user: { user_id: user.user_id, full_name: user.full_name, email: user.email, role: user.role_name },
    ...(csrf?{csrf_token:csrf}:{})
  };
  if (clientType(req) === "mobile") Object.assign(payload, { access_token: access, refresh_token: refresh, expires_in: 900 });
  return payload;
}

function migrationUnavailable(res: Response) {
  res.status(503).json({ success: false, message: "Patient account services require migration 001_patient_auth_vault.sql to be applied by sehatlink_owner." });
}

function developmentCode(code: string) {
  return emailOtpDeliveryMode() === "development" ? { development_verification_code: code, delivery_mode: "development-only" } : {};
}

async function cooldownSeconds(client: Pick<PoolClient, "query">, userId: number, channel: "email" | "phone", purpose: EmailOtpPurpose | "verify") {
  const result = await client.query(
    `SELECT GREATEST(0,CEIL(60-EXTRACT(EPOCH FROM (NOW()-created_at))))::int AS retry_after_seconds
     FROM sehatlink.account_verification_challenge
     WHERE user_id=$1 AND channel=$2 AND purpose=$3 AND is_mock=$4
       AND consumed_at IS NULL AND created_at>NOW()-INTERVAL '60 seconds'
     ORDER BY created_at DESC LIMIT 1`, [userId, channel, purpose, isMockMode()]
  );
  return Number(result.rows[0]?.retry_after_seconds || 0);
}

async function createChallenge(client: Pick<PoolClient, "query">, userId: number, channel: "email" | "phone", purpose: EmailOtpPurpose | "verify", destination: string) {
  const code = createOtp();
  await client.query(
    `UPDATE sehatlink.account_verification_challenge SET consumed_at=NOW()
     WHERE user_id=$1 AND channel=$2 AND purpose=$3 AND is_mock=$4 AND consumed_at IS NULL`,
    [userId, channel, purpose, isMockMode()]
  );
  await client.query(
    `INSERT INTO sehatlink.account_verification_challenge(user_id,channel,purpose,destination,token_hash,expires_at,is_mock)
     VALUES($1,$2,$3,$4,$5,NOW()+INTERVAL '5 minutes',$6)`,
    [userId, channel, purpose, destination, hashOtp(code), isMockMode()]
  );
  return code;
}

async function deliverOrInvalidate(userId: number, purpose: EmailOtpPurpose, code: string, recipient: string, name?: string) {
  if (emailOtpDeliveryMode() !== "smtp") return true;
  try {
    await sendOtpEmail({ to: recipient, code, purpose, recipientName: name });
    return true;
  } catch (error) {
    console.error("Email OTP delivery failed", safeMailErrorCode(error));
    await pool.query(
      `UPDATE sehatlink.account_verification_challenge SET consumed_at=NOW()
       WHERE user_id=$1 AND channel='email' AND purpose=$2 AND token_hash=$3 AND consumed_at IS NULL`,
      [userId, purpose, hashOtp(code)]
    ).catch(() => undefined);
    return false;
  }
}

router.post("/register", rateLimit(5, 15 * 60 * 1000), async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, message: "Invalid registration data", errors: parsed.error.issues });
  const phone = normalizePhone(parsed.data.phone);
  if (!phone) return res.status(400).json({ success: false, message: "Enter a valid Pakistani mobile number." });
  if (emailOtpDeliveryMode() === "unavailable") return res.status(503).json({ success: false, message: "Email verification delivery is unavailable. Configure SMTP or use synthetic development mode." });

  const client = await pool.connect();
  let code = "";
  let patientId: number | undefined;
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [parsed.data.email]);
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [phone]);
    const phoneExists=await client.query(`SELECT 1 FROM sehatlink.app_user WHERE phone=$1 LIMIT 1`,[phone]);
    if(phoneExists.rowCount){await client.query("ROLLBACK");return res.status(409).json({success:false,message:"Unable to register this email or mobile number."});}
    const role = await client.query(`SELECT role_id FROM sehatlink.role WHERE LOWER(role_name)='patient'`);
    if (role.rowCount !== 1) throw new Error("Patient role configuration invalid");
    const inserted = await client.query(
      `INSERT INTO sehatlink.app_user(role_id,full_name,email,phone,password_hash,is_active,is_mock)
       VALUES($1,$2,$3,$4,$5,true,$6) RETURNING user_id,full_name,email,is_mock`,
      [role.rows[0].role_id, parsed.data.full_name, parsed.data.email, phone, await bcrypt.hash(parsed.data.password, 12), isMockMode()]
    );
    const user = inserted.rows[0];
    const patient = await client.query(`INSERT INTO sehatlink.patient(user_id,city) VALUES($1,'Karachi') RETURNING patient_id`, [user.user_id]);
    patientId = patient.rows[0].patient_id;
    await client.query(`INSERT INTO sehatlink.patient_referral_id(patient_id,is_mock,referral_id) VALUES($1,$2,'SLP-'||upper(encode(gen_random_bytes(8),'hex')))`, [patientId, user.is_mock]);
    await client.query(`INSERT INTO sehatlink.patient_account_security(user_id) VALUES($1)`, [user.user_id]);
    await client.query(`INSERT INTO sehatlink.patient_terms_acceptance(user_id,terms_version,accepted_from_ip) VALUES($1,$2,$3)`,[user.user_id,process.env.TERMS_VERSION||"2026-12",req.ip||null]);
    code = await createChallenge(client, user.user_id, "email", "verify", user.email);
    await client.query(
      `INSERT INTO sehatlink.audit_log(actor_user_id,action,entity_type,entity_id,outcome,is_mock)
       VALUES($1,'REGISTER','USER',$2,'Success',$3)`, [user.user_id, String(user.user_id), user.is_mock]
    );
    await client.query("COMMIT");
    const emailSent = await deliverOrInvalidate(user.user_id, "verify", code, user.email, user.full_name);
    res.status(emailSent ? 201 : 202).json({ success: true, message: emailSent ? "Account created. Check your email for a verification code." : "Account created, but the verification email could not be sent. Request another code shortly.", data: { user_id: user.user_id, patient_id: patientId, email: user.email, email_verified: false }, resend_after_seconds: emailSent ? 60 : 0, ...developmentCode(code) });
  } catch (error: any) {
    await client.query("ROLLBACK");
    if (error?.code === "23505") return res.status(409).json({ success: false, message: "Unable to register this email or mobile number." });
    if (error?.code === "42P01" || error?.code === "42501") return migrationUnavailable(res);
    console.error("Registration failed", error?.code || "unknown");
    res.status(500).json({ success: false, message: "Registration failed" });
  } finally { client.release(); }
});

router.post("/verify-email/request", rateLimit(10, 15 * 60 * 1000), async (req, res) => {
  const generic = { success: true, message: "If the account exists and needs verification, a code has been sent.", resend_after_seconds: 60 };
  const parsed = z.object({ email: emailSchema }).safeParse(req.body);
  if (!parsed.success) return res.json(generic);
  if (emailOtpDeliveryMode() === "unavailable") return res.status(503).json({ success: false, message: "Email verification delivery is unavailable." });
  const client = await pool.connect();
  let code = "";
  let user: { user_id: number; email: string; full_name: string } | undefined;
  try {
    await client.query("BEGIN");
    const account = await client.query(
      `SELECT u.user_id,u.email,u.full_name,s.email_verified_at
       FROM sehatlink.app_user u LEFT JOIN sehatlink.patient_account_security s USING(user_id)
       WHERE LOWER(u.email)=$1 AND u.is_active=true AND u.is_mock=$2 FOR UPDATE OF u`,
      [parsed.data.email, isMockMode()]
    );
    if (account.rowCount === 1 && !account.rows[0].email_verified_at) {
      const remaining = await cooldownSeconds(client, account.rows[0].user_id, "email", "verify");
      if (remaining === 0) {
        const pendingUser = account.rows[0];
        user = pendingUser;
        code = await createChallenge(client, pendingUser.user_id, "email", "verify", pendingUser.email);
      }
    }
    await client.query("COMMIT");
  } catch (error: any) {
    await client.query("ROLLBACK");
    if (error?.code === "42P01") return migrationUnavailable(res);
    return res.status(500).json({ success: false, message: "Unable to send verification code." });
  } finally { client.release(); }
  if (code && user) await deliverOrInvalidate(user.user_id, "verify", code, user.email, user.full_name);
  return res.json({ ...generic, ...(code ? developmentCode(code) : {}) });
});

router.post("/verify-email", rateLimit(10, 15 * 60 * 1000), async (req, res) => {
  const parsed = z.object({ email: emailSchema, code: z.string().regex(/^\d{6}$/) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, message: "Invalid verification request" });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const challenge = await client.query(
      `SELECT c.challenge_id,c.user_id FROM sehatlink.account_verification_challenge c
       JOIN sehatlink.app_user u USING(user_id)
       WHERE LOWER(c.destination)=$1 AND c.channel='email' AND c.purpose='verify' AND c.is_mock=$4 AND u.is_mock=$4
         AND c.consumed_at IS NULL AND c.expires_at>NOW() AND c.attempt_count<10
         AND c.created_at>NOW()-INTERVAL '5 minutes' AND (c.token_hash=$2 OR c.token_hash=$3)
       ORDER BY c.created_at DESC LIMIT 1 FOR UPDATE OF c`,
      [parsed.data.email, hashOtp(parsed.data.code), otpHashCandidates(parsed.data.code)[1], isMockMode()]
    );
    if (challenge.rowCount !== 1) {
      await client.query(`UPDATE sehatlink.account_verification_challenge SET attempt_count=LEAST(attempt_count+1,20)
        WHERE challenge_id=(SELECT c.challenge_id FROM sehatlink.account_verification_challenge c JOIN sehatlink.app_user u USING(user_id)
          WHERE LOWER(c.destination)=$1 AND c.channel='email' AND c.purpose='verify' AND c.is_mock=$2 AND u.is_mock=$2
            AND c.consumed_at IS NULL AND c.created_at>NOW()-INTERVAL '5 minutes' ORDER BY c.created_at DESC LIMIT 1)`, [parsed.data.email, isMockMode()]);
      await client.query("COMMIT");
      return res.status(400).json({ success: false, message: "Verification code is invalid or expired." });
    }
    const userId = challenge.rows[0].user_id;
    await client.query(`UPDATE sehatlink.account_verification_challenge SET consumed_at=NOW() WHERE challenge_id=$1`, [challenge.rows[0].challenge_id]);
    await client.query(`UPDATE sehatlink.patient_account_security SET email_verified_at=NOW(),updated_at=NOW() WHERE user_id=$1`, [userId]);
    await client.query("COMMIT");
    const userResult = await pool.query(`SELECT u.user_id,u.full_name,u.email,u.is_mock,r.role_name FROM sehatlink.app_user u JOIN sehatlink.role r USING(role_id) WHERE u.user_id=$1`, [userId]);
    res.json({ success: true, message: "Email verified", ...(await issueSession(userResult.rows[0], req, res)) });
  } catch (error: any) {
    await client.query("ROLLBACK");
    if (error?.code === "42P01") return migrationUnavailable(res);
    res.status(500).json({ success: false, message: "Unable to verify email" });
  } finally { client.release(); }
});

router.post("/login", rateLimit(8, 15 * 60 * 1000), async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, message: "Invalid login data" });
  try {
    const result = await pool.query(
      `SELECT u.user_id,u.full_name,u.email,u.password_hash,u.is_mock,r.role_name,s.email_verified_at
       FROM sehatlink.app_user u JOIN sehatlink.role r USING(role_id)
       LEFT JOIN sehatlink.patient_account_security s USING(user_id)
       WHERE LOWER(u.email)=$1 AND u.is_active=true AND u.is_mock=$2`,
      [parsed.data.email, isMockMode()]
    );
    const user = result.rows[0];
    const validPassword = user ? await bcrypt.compare(parsed.data.password, user.password_hash) : await bcrypt.compare(parsed.data.password, "$2a$12$invalid.invalid.invalid.invalid.invalid.invalid.invalid.invalid").catch(() => false);
    if (!user || !validPassword) return res.status(401).json({ success: false, message: "Invalid email or password" });
    // Email-code verification is a patient self-registration step. Hospital and
    // platform accounts are provisioned through verified invitations or administrators.
    if (String(user.role_name).toLowerCase() === "patient" && !user.email_verified_at) return res.status(403).json({ success: false, message: "Verify your email before signing in.", code: "EMAIL_NOT_VERIFIED" });
    res.json(await issueSession(user, req, res));
  } catch (error: any) {
    if (error?.code === "42P01") return migrationUnavailable(res);
    console.error("Login failed", error?.code || "unknown");
    res.status(500).json({ success: false, message: "Login failed" });
  }
});

router.post("/refresh", requireCsrf, rateLimit(30, 15 * 60 * 1000), async (req, res) => {
  const raw = req.cookies?.[authCookieNames(req).refresh] || req.header("x-refresh-token") || req.body?.refresh_token;
  if (!raw || typeof raw !== "string") return res.status(401).json({ success: false, message: "Refresh session required" });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const session = await client.query(
      `SELECT s.session_id,s.user_id,s.client_type,u.full_name,u.email,u.is_mock,r.role_name
       FROM sehatlink.auth_session s JOIN sehatlink.app_user u USING(user_id) JOIN sehatlink.role r USING(role_id)
       WHERE s.refresh_token_hash=$1 AND s.revoked_at IS NULL AND s.expires_at>NOW()
         AND u.is_active=true AND u.is_mock=$2 FOR UPDATE OF s`, [sha256(raw), isMockMode()]
    );
    if (session.rowCount !== 1) { await client.query("ROLLBACK"); clearAuthCookies(res, req); return res.status(401).json({ success: false, message: "Refresh session expired" }); }
    const user = session.rows[0];
    const refresh = newSecret();
    const nextSession = await client.query(
      `INSERT INTO sehatlink.auth_session(user_id,refresh_token_hash,expires_at,user_agent,is_mock,client_type)
       VALUES($1,$2,NOW()+($3::int*INTERVAL '1 day'),$4,$5,$6) RETURNING session_id`,
      [user.user_id, sha256(refresh), REFRESH_DAYS, req.header("user-agent")?.slice(0,500) ?? null, user.is_mock,user.client_type]
    );
    await client.query(`UPDATE sehatlink.auth_session SET revoked_at=NOW(),replaced_by=$1 WHERE session_id=$2`, [nextSession.rows[0].session_id, user.session_id]);
    await client.query("COMMIT");
    const sessionClient=user.client_type==="mobile"?"mobile":"web";
    const access = jwt.sign({ sid: nextSession.rows[0].session_id, client: sessionClient }, getJwtSecret(), { subject: String(user.user_id), algorithm: "HS256", expiresIn: "15m" });
    const csrf = sessionClient==="web"?setSessionCookies(req, res, access, refresh):undefined;
    const payload: any = { success: true, user: { user_id: user.user_id, full_name: user.full_name, email: user.email, role: user.role_name }, ...(csrf?{csrf_token:csrf}:{}) };
    if (sessionClient === "mobile") Object.assign(payload, { access_token: access, refresh_token: refresh, expires_in: 900 });
    res.json(payload);
  } catch (error: any) {
    await client.query("ROLLBACK");
    if (error?.code === "42P01") return migrationUnavailable(res);
    res.status(500).json({ success: false, message: "Unable to refresh session" });
  } finally { client.release(); }
});

router.post("/logout", authenticate, requireCsrf, async (req: AuthRequest, res) => {
  const sid = req.user!.session_id;
  const refresh = req.cookies?.[authCookieNames(req).refresh] || req.header("x-refresh-token") || req.body?.refresh_token;
  try {
    if (sid) await pool.query(`UPDATE sehatlink.auth_session SET revoked_at=COALESCE(revoked_at,NOW()) WHERE session_id=$1`, [sid]);
    if (refresh) await pool.query(`UPDATE sehatlink.auth_session SET revoked_at=COALESCE(revoked_at,NOW()) WHERE refresh_token_hash=$1`, [sha256(refresh)]);
    if (req.user) await pool.query(`UPDATE sehatlink.vault_session SET revoked_at=NOW() WHERE user_id=$1 AND auth_session_id=$2 AND revoked_at IS NULL`, [req.user.user_id, req.user.session_id]);
    clearAuthCookies(res, req);
    if (appClientForRequest(req) !== "hospital") res.clearCookie("sehatlink_vault", cookieOptions());
    res.json({ success: true });
  } catch { clearAuthCookies(res, req); res.json({ success: true }); }
});

router.get("/me", async (req, res) => {
  const token = req.header("authorization")?.replace(/^Bearer /, "") || req.cookies?.[authCookieNames(req).access];
  if (!token) return res.status(401).json({ success: false, message: "Authentication required" });
  try {
    const decoded: any = jwt.verify(token, getJwtSecret(), { algorithms: ["HS256"] });
    const result = await pool.query(
      `SELECT u.user_id,u.full_name,u.email,u.phone,r.role_name,p.patient_id,s.email_verified_at,s.phone_verified_at,
        EXISTS(SELECT 1 FROM sehatlink.patient_vault v WHERE v.patient_id=p.patient_id AND v.is_mock=u.is_mock) AS vault_activated
       FROM sehatlink.app_user u JOIN sehatlink.role r USING(role_id) LEFT JOIN sehatlink.patient p USING(user_id)
       LEFT JOIN sehatlink.patient_account_security s USING(user_id) JOIN sehatlink.auth_session a ON a.session_id=$2 AND a.user_id=u.user_id
       WHERE u.user_id=$1 AND u.is_active=true AND u.is_mock=$3 AND a.revoked_at IS NULL AND a.expires_at>NOW()`,
      [Number(decoded.sub), decoded.sid, isMockMode()]
    );
    if (result.rowCount !== 1) return res.status(401).json({ success: false, message: "Session unavailable" });
    res.setHeader("Cache-Control","no-store, private");
    res.json({ success: true, data: { ...result.rows[0], role: result.rows[0].role_name } });
  } catch (error: any) {
    if (error?.code === "42P01") return migrationUnavailable(res);
    res.status(401).json({ success: false, message: "Invalid or expired session" });
  }
});

router.post("/verify-phone/request", authenticate, requireCsrf, rateLimit(4, 60 * 60 * 1000), async (req: AuthRequest, res) => {
  if (!req.user) return res.status(401).json({ success: false, message: "Authentication required" });
  const result = await pool.query(`SELECT phone FROM sehatlink.app_user WHERE user_id=$1`, [req.user.user_id]);
  if (!result.rows[0]?.phone) return res.status(400).json({ success: false, message: "Add a mobile number to your profile first." });
  if (emailOtpDeliveryMode() !== "development") return res.status(503).json({ success: false, message: "SMS verification is not configured; synthetic phone codes are available only in development without SMTP." });
  const client = await pool.connect();
  let code = "";
  try {
    await client.query("BEGIN");
    const remaining = await cooldownSeconds(client, req.user.user_id, "phone", "verify");
    if (remaining > 0) { await client.query("ROLLBACK"); return res.status(429).json({ success: false, message: "Wait before requesting another verification code.", retry_after_seconds: remaining }); }
    code = await createChallenge(client, req.user.user_id, "phone", "verify", result.rows[0].phone);
    await client.query("COMMIT");
    res.json({ success: true, message: "Development phone verification code created.", resend_after_seconds: 60, ...developmentCode(code) });
  } catch (error: any) { await client.query("ROLLBACK"); if (error?.code === "42P01") return migrationUnavailable(res); res.status(500).json({ success: false, message: "Unable to create phone verification code." }); }
  finally { client.release(); }
});

router.post("/verify-phone/confirm", authenticate, requireCsrf, rateLimit(10, 15 * 60 * 1000), async (req: AuthRequest, res) => {
  const parsed = z.object({ code: z.string().regex(/^\d{6}$/) }).safeParse(req.body);
  if (!req.user) return res.status(401).json({ success: false, message: "Authentication required" });
  if (!parsed.success) return res.status(400).json({ success: false, message: "Invalid code" });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const match = await client.query(`SELECT challenge_id FROM sehatlink.account_verification_challenge WHERE user_id=$1 AND channel='phone' AND purpose='verify' AND (token_hash=$2 OR token_hash=$3) AND consumed_at IS NULL AND expires_at>NOW() AND created_at>NOW()-INTERVAL '5 minutes' AND attempt_count<10 AND is_mock=$4 ORDER BY created_at DESC LIMIT 1 FOR UPDATE`, [req.user.user_id, hashOtp(parsed.data.code), otpHashCandidates(parsed.data.code)[1], isMockMode()]);
    if (match.rowCount !== 1) { await client.query(`UPDATE sehatlink.account_verification_challenge SET attempt_count=LEAST(attempt_count+1,20) WHERE challenge_id=(SELECT challenge_id FROM sehatlink.account_verification_challenge WHERE user_id=$1 AND channel='phone' AND purpose='verify' AND consumed_at IS NULL AND created_at>NOW()-INTERVAL '5 minutes' AND is_mock=$2 ORDER BY created_at DESC LIMIT 1)`,[req.user.user_id,isMockMode()]); await client.query("COMMIT"); return res.status(400).json({ success: false, message: "Code invalid or expired" }); }
    await client.query(`UPDATE sehatlink.account_verification_challenge SET consumed_at=NOW() WHERE challenge_id=$1`, [match.rows[0].challenge_id]);
    await client.query(`INSERT INTO sehatlink.patient_account_security(user_id,phone_verified_at) VALUES($1,NOW()) ON CONFLICT(user_id) DO UPDATE SET phone_verified_at=NOW(),updated_at=NOW()`, [req.user.user_id]);
    await client.query("COMMIT");
    res.json({ success: true, message: "Mobile number verified" });
  } catch { await client.query("ROLLBACK"); res.status(500).json({ success: false, message: "Unable to verify phone" }); }
  finally { client.release(); }
});

router.post("/forgot-password", rateLimit(4, 60 * 60 * 1000), async (req, res) => {
  const generic = { success: true, message: "If the account exists, password reset instructions will be sent.", resend_after_seconds: 60 };
  const parsed = z.object({ email: emailSchema }).safeParse(req.body);
  if (!parsed.success) return res.json(generic);
  if (emailOtpDeliveryMode() === "unavailable") return res.status(503).json({ success: false, message: "Password-reset email delivery is unavailable." });
  let user: { user_id: number; email: string; full_name: string } | undefined;
  let code = "";
  try {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const account = await client.query(`SELECT user_id,email,full_name FROM sehatlink.app_user WHERE LOWER(email)=$1 AND is_active=true AND is_mock=$2 FOR UPDATE`, [parsed.data.email, isMockMode()]);
      if (account.rowCount === 1) {
        const remaining = await cooldownSeconds(client, account.rows[0].user_id, "email", "reset");
        if (remaining === 0) {
          const pendingUser = account.rows[0];
          user = pendingUser;
          code = await createChallenge(client, pendingUser.user_id, "email", "reset", pendingUser.email);
        }
      }
      await client.query("COMMIT");
    } catch (error) { await client.query("ROLLBACK"); throw error; }
    finally { client.release(); }
    if (user && code) {
      await deliverOrInvalidate(user.user_id, "reset", code, user.email, user.full_name);
      return res.json({ ...generic, ...developmentCode(code) });
    }
    return res.json(generic);
  } catch (error: any) { if (error?.code === "42P01") return migrationUnavailable(res); res.status(500).json({ success: false, message: "Unable to start password reset" }); }
});

router.post("/reset-password", rateLimit(8, 60 * 60 * 1000), async (req, res) => {
  const parsed = z.object({ email: emailSchema, code: z.string().regex(/^\d{6}$/), password: passwordSchema }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, message: "Invalid password reset request" });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const challenge = await client.query(`SELECT c.challenge_id,c.user_id FROM sehatlink.account_verification_challenge c JOIN sehatlink.app_user u USING(user_id) WHERE LOWER(c.destination)=$1 AND c.channel='email' AND c.purpose='reset' AND (c.token_hash=$2 OR c.token_hash=$3) AND c.consumed_at IS NULL AND c.expires_at>NOW() AND c.created_at>NOW()-INTERVAL '5 minutes' AND c.attempt_count<10 AND c.is_mock=$4 AND u.is_mock=$4 FOR UPDATE OF c`, [parsed.data.email, hashOtp(parsed.data.code), otpHashCandidates(parsed.data.code)[1], isMockMode()]);
    if (challenge.rowCount !== 1) { await client.query(`UPDATE sehatlink.account_verification_challenge SET attempt_count=LEAST(attempt_count+1,20) WHERE challenge_id=(SELECT c.challenge_id FROM sehatlink.account_verification_challenge c JOIN sehatlink.app_user u USING(user_id) WHERE LOWER(c.destination)=$1 AND c.channel='email' AND c.purpose='reset' AND c.consumed_at IS NULL AND c.created_at>NOW()-INTERVAL '5 minutes' AND c.is_mock=$2 AND u.is_mock=$2 ORDER BY c.created_at DESC LIMIT 1)`,[parsed.data.email,isMockMode()]);await client.query("COMMIT");return res.status(400).json({ success: false, message: "Reset code invalid or expired" }); }
    const userId = challenge.rows[0].user_id;
    await client.query(`UPDATE sehatlink.account_verification_challenge SET consumed_at=NOW() WHERE challenge_id=$1`, [challenge.rows[0].challenge_id]);
    await client.query(`UPDATE sehatlink.app_user SET password_hash=$1,updated_at=NOW() WHERE user_id=$2`, [await bcrypt.hash(parsed.data.password, 12), userId]);
    await client.query(`UPDATE sehatlink.auth_session SET revoked_at=NOW() WHERE user_id=$1 AND revoked_at IS NULL`, [userId]);
    await client.query(`UPDATE sehatlink.vault_session SET revoked_at=NOW() WHERE user_id=$1 AND revoked_at IS NULL`, [userId]);
    await client.query("COMMIT");
    clearAuthCookies(res, req);
    res.json({ success: true, message: "Password reset; sign in again." });
  } catch (error: any) { await client.query("ROLLBACK"); if (error?.code === "42P01") return migrationUnavailable(res); res.status(500).json({ success: false, message: "Unable to reset password" }); }
  finally { client.release(); }
});

async function verifyGoogleIdToken(idToken: unknown, nonce: unknown) {
  if (typeof idToken !== "string" || idToken.length > 8000 || typeof nonce !== "string" || nonce.length < 16 || nonce.length > 200) throw new Error("Invalid Google credential");
  const audiences = (process.env.GOOGLE_CLIENT_IDS || "").split(",").map(x => x.trim()).filter(Boolean);
  if (!audiences.length) throw new Error("Google sign-in is not configured");
  const response = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error("Google token rejected");
  const claims: any = await response.json();
  if (!audiences.includes(claims.aud) || !["accounts.google.com", "https://accounts.google.com"].includes(claims.iss)
      || Number(claims.exp) <= Math.floor(Date.now() / 1000) || claims.email_verified !== "true" || !claims.sub || !claims.email) throw new Error("Google token claims invalid");
  if(claims.nonce!==nonce)throw new Error("Google nonce mismatch");
  return { sub: String(claims.sub), email: String(claims.email).toLowerCase(), name: String(claims.name || claims.given_name || "SehatLink patient").slice(0,100) };
}

router.post("/google", rateLimit(8, 15 * 60 * 1000), async (req, res) => {
  let google;
  try { google = await verifyGoogleIdToken(req.body?.id_token,req.body?.nonce); }
  catch (error: any) { return res.status(error.message === "Google sign-in is not configured" ? 503 : 401).json({ success: false, message: error.message === "Google sign-in is not configured" ? error.message : "Google sign-in could not be verified" }); }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const linked = await client.query(`SELECT u.user_id,u.full_name,u.email,u.is_mock,r.role_name FROM sehatlink.google_identity g JOIN sehatlink.app_user u USING(user_id) JOIN sehatlink.role r USING(role_id) WHERE g.provider_subject=$1 AND u.is_active=true AND u.is_mock=$2 FOR UPDATE OF g`, [google.sub, isMockMode()]);
    let user = linked.rows[0];
    if (!user) {
      const existing = await client.query(`SELECT user_id FROM sehatlink.app_user WHERE LOWER(email)=$1`, [google.email]);
      if (existing.rowCount) { await client.query("ROLLBACK"); return res.status(409).json({ success: false, code: "ACCOUNT_LINK_REQUIRED", message: "Sign in to the existing account, then link Google from account security." }); }
      if(req.body?.accept_terms!==true){await client.query("ROLLBACK");return res.json({success:true,requires_onboarding:true,onboarding:{email:google.email,full_name:google.name}});}
      const phone=typeof req.body?.phone==="string"?normalizePhone(req.body.phone):null;
      if(!phone){await client.query("ROLLBACK");return res.status(400).json({success:false,code:"PHONE_REQUIRED",message:"Enter a valid Pakistani mobile number to create your account."});}
      if (!isMockMode() || process.env.NODE_ENV === "production") { await client.query("ROLLBACK"); return res.status(503).json({ success: false, message: "Google account creation is disabled until a mobile-number collection and verification flow is configured." }); }
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))",[phone]);const phoneExists=await client.query(`SELECT 1 FROM sehatlink.app_user WHERE phone=$1 LIMIT 1`,[phone]);if(phoneExists.rowCount){await client.query("ROLLBACK");return res.status(409).json({success:false,message:"Unable to register this email or mobile number."});}
      const role = await client.query(`SELECT role_id FROM sehatlink.role WHERE LOWER(role_name)='patient'`);
      const created = await client.query(`INSERT INTO sehatlink.app_user(role_id,full_name,email,phone,password_hash,is_active,is_mock) VALUES($1,$2,$3,$4,$5,true,$6) RETURNING user_id,full_name,email,is_mock`, [role.rows[0].role_id, google.name, google.email,phone,await bcrypt.hash(newSecret(),12), isMockMode()]);
      user = { ...created.rows[0], role_name: "Patient" };
      await client.query(`INSERT INTO sehatlink.patient(user_id,city) VALUES($1,'Karachi')`, [user.user_id]);
      await client.query(`INSERT INTO sehatlink.patient_account_security(user_id,email_verified_at) VALUES($1,NOW())`, [user.user_id]);
      await client.query(`INSERT INTO sehatlink.patient_terms_acceptance(user_id,terms_version,accepted_from_ip) VALUES($1,$2,$3)`, [user.user_id,process.env.TERMS_VERSION||"2026-12",req.ip||null]);
      await client.query(`INSERT INTO sehatlink.google_identity(user_id,provider_subject,verified_email,is_mock) VALUES($1,$2,$3,$4)`, [user.user_id,google.sub,google.email,isMockMode()]);
    } else await client.query(`UPDATE sehatlink.google_identity SET last_used_at=NOW() WHERE provider_subject=$1`, [google.sub]);
    await client.query("COMMIT");
    res.json(await issueSession(user, req, res));
  } catch (error: any) { await client.query("ROLLBACK"); if (error?.code === "42P01") return migrationUnavailable(res); if (error?.code === "23505") return res.status(409).json({ success: false, message: "Google account is already linked" }); res.status(500).json({ success: false, message: "Google sign-in failed" }); }
  finally { client.release(); }
});

router.post("/google/link",authenticate,requireCsrf,async(req:AuthRequest,res)=>{
  const password=currentPasswordSchema.safeParse(req.body?.current_password);if(!password.success)return res.status(400).json({success:false,message:"Re-enter your account password to link Google."});
  let google;try{google=await verifyGoogleIdToken(req.body?.id_token,req.body?.nonce)}catch{return res.status(401).json({success:false,message:"Google identity could not be verified"});}
  try{const user=await pool.query(`SELECT email,is_mock,password_hash FROM sehatlink.app_user WHERE user_id=$1 AND is_active=true`,[req.user!.user_id]);if(user.rowCount!==1||!await bcrypt.compare(password.data,user.rows[0].password_hash))return res.status(401).json({success:false,message:"Account reauthentication failed."});if(String(user.rows[0].email).toLowerCase()!==google.email)return res.status(409).json({success:false,message:"The verified Google email must match the signed-in account email."});
    await pool.query(`INSERT INTO sehatlink.google_identity(user_id,provider_subject,verified_email,is_mock) VALUES($1,$2,$3,$4)`,[req.user!.user_id,google.sub,google.email,user.rows[0].is_mock]);res.json({success:true,message:"Google identity linked"});
  }catch(error:any){if(error?.code==="42P01")return migrationUnavailable(res);if(error?.code==="23505")return res.status(409).json({success:false,message:"Google identity is already linked to an account"});res.status(500).json({success:false,message:"Unable to link Google identity"});}
});

export default router;
