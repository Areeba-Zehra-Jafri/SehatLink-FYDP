import type { NextFunction, Response } from "express";
import { z } from "zod";
import { pool } from "../config/db";
import { isMockMode, type AuthRequest } from "../middleware/auth.middleware";
import { emailOtpDeliveryMode, safeMailErrorCode, sendTransactionalEmail } from "./email-delivery";
import { portalBaseUrl } from "./hospital-application-notifications";

export const HOSPITAL_PERMISSIONS = [
  "PROFILE_VIEW",
  "STAFF_VIEW",
  "DEPARTMENTS_VIEW",
  "SERVICES_VIEW",
  "DOCTORS_VIEW",
  "DOCTORS_MANAGE",
  "RECORDS_VIEW",
  "RECORDS_UPLOAD",
  "RECORDS_DOWNLOAD",
  "REFERRALS_VIEW",
  "REFERRALS_CREATE",
  "REFERRALS_MANAGE",
  "OPERATIONS_VIEW",
  "OPERATIONS_MANAGE",
] as const;

export type HospitalPermission = (typeof HOSPITAL_PERMISSIONS)[number];

export const permissionArraySchema = z.array(z.enum(HOSPITAL_PERMISSIONS)).max(HOSPITAL_PERMISSIONS.length);

/** Ensures dependent view permissions accompany manage/write permissions. */
export function normalizePermissions(input: readonly HospitalPermission[]): HospitalPermission[] {
  const set = new Set<HospitalPermission>(input);
  if (set.has("DOCTORS_MANAGE")) set.add("DOCTORS_VIEW");
  if (set.has("OPERATIONS_MANAGE")) set.add("OPERATIONS_VIEW");
  if (set.has("REFERRALS_CREATE") || set.has("REFERRALS_MANAGE")) set.add("REFERRALS_VIEW");
  if (set.has("RECORDS_UPLOAD") || set.has("RECORDS_DOWNLOAD")) set.add("RECORDS_VIEW");
  return HOSPITAL_PERMISSIONS.filter(key => set.has(key));
}

export interface AuthorizedHospitalRequest extends AuthRequest {
  staff?: {
    staff_id: number;
    facility_id: string;
    is_admin: boolean;
    permissions: HospitalPermission[];
  };
}

export async function loadStaffPermissions(staffId: number, isAdmin: boolean): Promise<HospitalPermission[]> {
  if (isAdmin) return [...HOSPITAL_PERMISSIONS];
  try {
    const result = await pool.query<{ permission_key: HospitalPermission }>(
      `SELECT permission_key FROM sehatlink.hospital_staff_permission WHERE staff_id = $1 ORDER BY permission_key`,
      [staffId],
    );
    return result.rows.map(row => row.permission_key).filter(key => (HOSPITAL_PERMISSIONS as readonly string[]).includes(key));
  } catch (error: any) {
    // Fail closed if migration 003_hospital_administration_ops.sql has not been applied yet.
    if (error?.code === "42P01") return [];
    throw error;
  }
}

export function hasHospitalPermission(req: AuthorizedHospitalRequest, ...anyOf: HospitalPermission[]): boolean {
  if (!req.staff) return false;
  if (req.staff.is_admin) return true;
  const held = new Set(req.staff.permissions);
  return anyOf.some(key => held.has(key));
}

export function requireHospitalPermission(...anyOf: HospitalPermission[]) {
  return async (req: AuthorizedHospitalRequest, res: Response, next: NextFunction) => {
    if (hasHospitalPermission(req, ...anyOf)) {
      next();
      return;
    }
    await pool
      .query(
        `INSERT INTO sehatlink.audit_log (actor_user_id, action, entity_type, entity_id, outcome, description, is_mock)
         VALUES ($1, 'HOSPITAL_PERMISSION_DENIED', 'HEALTHCARE_FACILITY', $2, 'Denied', $3, $4)`,
        [req.user?.user_id ?? null, req.staff?.facility_id ?? "unknown", anyOf.join(","), isMockMode()],
      )
      .catch(() => undefined);
    res.status(403).json({
      success: false,
      message: "Your hospital staff account does not have permission for this action.",
      required_permissions: anyOf,
    });
  };
}

export function staffInvitationTtlHours(): number {
  const hours = Number(process.env.STAFF_INVITATION_TTL_HOURS || process.env.HOSPITAL_INVITATION_TTL_HOURS || 72);
  return Number.isFinite(hours) && hours >= 1 && hours <= 24 * 30 ? hours : 72;
}

const esc = (v: string) => v.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export async function sendStaffInvitationEmail(opts: {
  to: string;
  staffName: string;
  facilityName: string;
  designation: string;
  inviteUrl: string;
  expiresAt: Date;
}): Promise<{ sent: boolean; mode: string }> {
  const mode = emailOtpDeliveryMode();
  if (mode !== "smtp") {
    console.warn(`Hospital staff invitation email not sent (delivery mode: ${mode}).`);
    return { sent: false, mode };
  }
  const when = opts.expiresAt.toUTCString();
  const subject = `Activate your SehatLink staff account at ${opts.facilityName}`;
  const text = [
    `Hello ${opts.staffName},`,
    "",
    `${opts.facilityName} has invited you to join its SehatLink Hospital Portal workspace as ${opts.designation}.`,
    `This invitation is single-use and expires on ${when}.`,
    "",
    `Activate your account and set your password:`,
    opts.inviteUrl,
    "",
    "Never share this link. If you were not expecting this invitation, ignore this email.",
  ].join("\n");
  const html = `<!doctype html><html><body style="margin:0;background:#f4f8f7;font-family:Arial,Helvetica,sans-serif;color:#234e49"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 12px"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background:#ffffff;border:1px solid #dfeae6;border-radius:14px;overflow:hidden"><tr><td style="background:#087d78;padding:22px 28px;color:#ffffff;font-size:21px;font-weight:700">SehatLink <span style="font-size:12px;font-weight:400;opacity:.9">| Hospital Staff Invitation</span></td></tr><tr><td style="padding:30px 28px"><h1 style="font-size:21px;margin:0 0 16px;color:#124a49">Activate your hospital staff account</h1><p style="font-size:15px;line-height:1.6;margin:0 0 14px">Hello ${esc(opts.staffName)},</p><p style="font-size:15px;line-height:1.6;margin:0 0 14px"><strong>${esc(opts.facilityName)}</strong> has invited you to join its SehatLink Hospital Portal team (${esc(opts.designation)}).</p><p style="font-size:14px;line-height:1.6;margin:0 0 20px">This single-use invitation expires on <strong>${esc(when)}</strong>.</p><p style="margin:24px 0"><a href="${esc(opts.inviteUrl)}" style="background:#087d78;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:700;font-size:14px;display:inline-block">Set password &amp; activate account</a></p><p style="font-size:12px;color:#6c817c;word-break:break-all;margin:0 0 16px">If the button does not work, copy this link into your browser:<br>${esc(opts.inviteUrl)}</p><p style="font-size:13px;color:#6c817c;margin:0">Never share this link. If you were not expecting this invitation, ignore this email.</p></td></tr><tr><td style="border-top:1px solid #e6eeeb;padding:16px 28px;color:#82928e;font-size:12px">SehatLink · Healthcare coordination</td></tr></table></td></tr></table></body></html>`;
  try {
    await sendTransactionalEmail({ to: opts.to, subject, text, html });
    return { sent: true, mode };
  } catch (error) {
    console.error("Hospital staff invitation email failed", safeMailErrorCode(error));
    return { sent: false, mode };
  }
}

export function buildStaffInviteUrl(token: string): string {
  return `${portalBaseUrl()}/activate-staff#token=${encodeURIComponent(token)}`;
}
