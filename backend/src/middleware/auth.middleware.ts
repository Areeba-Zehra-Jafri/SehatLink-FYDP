import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { createHash, randomBytes } from "node:crypto";
import { pool } from "../config/db";

export interface AuthRequest extends Request {
  user?: {
    user_id: number;
    role_name: string;
    session_id: string;
    is_mock: boolean;
    client_type: "web" | "mobile";
  };
  authViaCookie?: boolean;
  vault?: { vault_id: number; verification_status: string };
}
declare global {
  namespace Express { interface Request { cookies?: Record<string, string>; } }
}

export const isMockMode = () => process.env.APP_DATA_MODE !== "production";
export const sha256 = (value: string) => createHash("sha256").update(value).digest();
export const newSecret = (bytes = 48) => randomBytes(bytes).toString("base64url");

export const cookieOptions = (maxAge?: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  ...(maxAge === undefined ? {} : { maxAge })
});

export function issueCsrfCookie(res: Response) {
  const csrf = newSecret(24);
  res.cookie("sehatlink_csrf", csrf, {
    httpOnly: false,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 30 * 24 * 60 * 60 * 1000
  });
  return csrf;
}

export function clearAuthCookies(res: Response) {
  res.clearCookie("sehatlink_access", cookieOptions());
  res.clearCookie("sehatlink_refresh", { ...cookieOptions(), path: "/api/auth" });
  res.clearCookie("sehatlink_csrf", {
    httpOnly: false,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/"
  });
}

export function requireCsrf(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.authViaCookie && !req.cookies?.sehatlink_refresh) return next();
  const cookie = req.headers.cookie?.split(";").map(x => x.trim()).find(x => x.startsWith("sehatlink_csrf="))?.slice("sehatlink_csrf=".length);
  const header = req.header("x-csrf-token");
  if (!cookie || !header || cookie !== header) {
    res.status(403).json({ success: false, message: "CSRF validation failed" });
    return;
  }
  next();
}

/**
 * Router-level CSRF guard for cookie-authenticated browser clients.
 * Applies to unsafe methods only and is a no-op for Bearer (mobile/API) clients,
 * which are not vulnerable to ambient-credential CSRF.
 */
export function csrfForCookieSessions(req: Request, res: Response, next: NextFunction) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const usesBearer = Boolean(req.headers.authorization?.startsWith("Bearer "));
  const hasAccessCookie = Boolean(req.cookies?.sehatlink_access);
  if (usesBearer || !hasAccessCookie) return next();
  const cookie = req.cookies?.sehatlink_csrf;
  const header = req.header("x-csrf-token");
  if (!cookie || !header || cookie !== header) {
    res.status(403).json({ success: false, message: "CSRF validation failed" });
    return;
  }
  next();
}

export function requireSystemAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  if (req.user?.role_name.toUpperCase() !== "SYSTEM_ADMIN") {
    res.status(403).json({ success: false, message: "SehatLink administrator access required" });
    return;
  }
  next();
}

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET is missing or too short");
  }

  return secret;
}

export async function authenticate(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
    const header = req.headers.authorization;
    const bearer = header?.startsWith("Bearer ") ? header.substring(7) : undefined;
    const accessCookie = req.headers.cookie?.split(";").map(x => x.trim()).find(x => x.startsWith("sehatlink_access="))?.slice("sehatlink_access=".length);
    const token = bearer || accessCookie;
    if (!token) {
      res.status(401).json({ success: false, message: "Authentication required" });
      return;
    }

  try {
    const decoded = jwt.verify(token, getJwtSecret(), {
      algorithms: ["HS256"]
    });

    if (typeof decoded === "string") {
      throw new Error("Invalid token");
    }

    const userId = Number(decoded.sub);
    const sessionId = String(decoded.sid || "");

    if (!Number.isSafeInteger(userId) || userId <= 0 || !/^[0-9a-f-]{36}$/i.test(sessionId)) {
      throw new Error("Invalid user");
    }

    const result = await pool.query(
      `SELECT u.user_id, u.is_mock, r.role_name
       FROM sehatlink.app_user u
       JOIN sehatlink.role r
         ON u.role_id = r.role_id
       JOIN sehatlink.auth_session s ON s.user_id=u.user_id
       WHERE u.user_id = $1
         AND u.is_active = true
         AND u.is_mock = $2
         AND s.session_id=$3
         AND s.revoked_at IS NULL
         AND s.expires_at > NOW()`,
      [userId, isMockMode(), sessionId]
    );

    if (result.rows.length !== 1) {
      res.status(401).json({
        success: false,
        message: "Account unavailable"
      });
      return;
    }

    req.user = { ...result.rows[0], session_id: sessionId, client_type: decoded.client === "mobile" ? "mobile" : "web" };
    req.authViaCookie = !bearer && Boolean(accessCookie);
    next();

  } catch {
    res.status(401).json({
      success: false,
      message: "Invalid or expired session"
    });
  }
}

export function requirePatient(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  if (req.user?.role_name.toLowerCase() !== "patient") {
    res.status(403).json({
      success: false,
      message: "Patient access required"
    });
    return;
  }

  next();
}

export async function requireVault(req: AuthRequest, res: Response, next: NextFunction) {
  const raw = req.headers.cookie?.split(";").map(x => x.trim()).find(x => x.startsWith("sehatlink_vault="))?.slice("sehatlink_vault=".length)
    || req.header("x-vault-session");
  if (!raw || !req.user) {
    res.status(423).json({ success: false, message: "Medical Vault is locked" });
    return;
  }
  try {
    const activeInteraction = req.header("x-vault-activity") === "user";
    const result = await pool.query(
      `SELECT v.vault_id,v.verification_status FROM sehatlink.vault_session s
       JOIN sehatlink.patient_vault v USING(vault_id)
       WHERE s.token_hash=$1 AND s.user_id=$2 AND s.revoked_at IS NULL
         AND s.auth_session_id=$4
         AND s.expires_at>NOW() AND s.last_activity_at>NOW()-INTERVAL '5 minutes'
         AND v.is_mock=$3 AND v.patient_id=(SELECT patient_id FROM sehatlink.patient WHERE user_id=$2)`,
      [sha256(raw), req.user.user_id, isMockMode(), req.user.session_id]
    );
    if (result.rowCount !== 1) {
      res.clearCookie("sehatlink_vault", cookieOptions());
      res.status(423).json({ success: false, message: "Medical Vault locked after inactivity" });
      return;
    }
    if(activeInteraction) await pool.query(`UPDATE sehatlink.vault_session SET last_activity_at=NOW() WHERE token_hash=$1`, [sha256(raw)]);
    req.vault = result.rows[0];
    next();
  } catch {
    res.status(503).json({ success: false, message: "Medical Vault is unavailable until its database migration is applied" });
  }
}
