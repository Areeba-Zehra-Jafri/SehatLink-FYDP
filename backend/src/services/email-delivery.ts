import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";
import type { EmailOtpPurpose } from "./otp";

type DeliveryMode = "smtp" | "development" | "unavailable";
type OtpEmail = { to: string; code: string; purpose: EmailOtpPurpose; recipientName?: string };

let transport: Transporter | undefined;

function smtpSettings() {
  const user = process.env.SMTP_USER?.trim() || "";
  const password = process.env.SMTP_APP_PASSWORD?.replace(/\s+/g, "") || "";
  const from = process.env.SMTP_FROM_EMAIL?.trim() || user;
  const port = Number(process.env.SMTP_PORT || 465);
  const secure = process.env.SMTP_SECURE ? process.env.SMTP_SECURE.toLowerCase() === "true" : port === 465;
  return { user, password, from, port, secure, host: process.env.SMTP_HOST?.trim() || "smtp.gmail.com" };
}

export function emailOtpDeliveryMode(): DeliveryMode {
  const settings = smtpSettings();
  if (settings.user && settings.password && settings.from && Number.isInteger(settings.port) && settings.port > 0) return "smtp";
  const hasPartialConfiguration = Boolean(settings.user || settings.password || process.env.SMTP_FROM_EMAIL?.trim());
  if (hasPartialConfiguration) return "unavailable";
  if (process.env.NODE_ENV !== "production" && process.env.APP_DATA_MODE !== "production") return "development";
  return "unavailable";
}

function getTransport() {
  if (transport) return transport;
  const settings = smtpSettings();
  transport = nodemailer.createTransport({
    host: settings.host,
    port: settings.port,
    secure: settings.secure,
    auth: { user: settings.user, pass: settings.password },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    tls: { minVersion: "TLSv1.2" },
  });
  return transport;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}

function purposeCopy(purpose: EmailOtpPurpose) {
  if (purpose === "verify") return { subject: "Verify your SehatLink account", heading: "Confirm your email", intro: "Use this code to verify your email address and finish creating your SehatLink account." };
  if (purpose === "reset") return { subject: "Reset your SehatLink password", heading: "Reset your password", intro: "Use this code to continue resetting the password for your SehatLink account." };
  return { subject: "Recover your SehatLink Medical Vault PIN", heading: "Recover your Medical Vault PIN", intro: "Use this code to reset the PIN protecting your SehatLink Medical Vault." };
}

export function renderOtpEmail({ code, purpose, recipientName }: Pick<OtpEmail, "code" | "purpose" | "recipientName">) {
  const copy = purposeCopy(purpose);
  const greeting = recipientName?.trim() ? `Hello ${escapeHtml(recipientName.trim())},` : "Hello,";
  const html = `<!doctype html><html><body style="margin:0;background:#f4f8f7;font-family:Arial,Helvetica,sans-serif;color:#234e49"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 12px"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border:1px solid #dfeae6;border-radius:14px;overflow:hidden"><tr><td style="background:#087d78;padding:22px 28px;color:#ffffff;font-size:21px;font-weight:700">SehatLink <span style="font-size:12px;font-weight:400;opacity:.9">| Healthcare, connected</span></td></tr><tr><td style="padding:30px 28px"><p style="margin:0 0 18px">${greeting}</p><h1 style="font-size:22px;margin:0 0 12px;color:#124a49">${copy.heading}</h1><p style="font-size:15px;line-height:1.6;margin:0 0 22px">${copy.intro}</p><div style="padding:18px;background:#eff8f5;border:1px solid #d9ebe5;border-radius:10px;text-align:center;font-size:32px;letter-spacing:9px;font-weight:700;color:#087d78">${code}</div><p style="font-size:14px;line-height:1.6;margin:22px 0 8px"><strong>This code expires in 5 minutes.</strong> Enter it only on the SehatLink website. SehatLink staff will never ask you to share it.</p><p style="font-size:13px;line-height:1.6;color:#6c817c;margin:0">If you did not request this, you can ignore this email. Your account will remain secure.</p></td></tr><tr><td style="border-top:1px solid #e6eeeb;padding:16px 28px;color:#82928e;font-size:12px">SehatLink · Patient-centered healthcare coordination</td></tr></table></td></tr></table></body></html>`;
  const text = `${greeting}\n\n${copy.heading}\n${copy.intro}\n\nYour SehatLink code: ${code}\n\nThis code expires in 5 minutes. Enter it only on the SehatLink website. SehatLink staff will never ask you to share it.\n\nIf you did not request this, ignore this email.`;
  return { subject: copy.subject, html, text };
}

export async function sendOtpEmail({ to, code, purpose, recipientName }: OtpEmail): Promise<void> {
  if (emailOtpDeliveryMode() !== "smtp") throw new Error("SMTP email delivery is not configured");
  const settings = smtpSettings();
  const content = renderOtpEmail({ code, purpose, recipientName });
  await getTransport().sendMail({
    from: { name: process.env.SMTP_FROM_NAME?.trim() || "SehatLink", address: settings.from },
    to,
    subject: content.subject,
    text: content.text,
    html: content.html,
  });
}

export type TransactionalEmail = { to: string; subject: string; text: string; html: string };

/** Sends a non-OTP notification using the same SMTP configuration. Never attaches documents. */
export async function sendTransactionalEmail({ to, subject, text, html }: TransactionalEmail): Promise<void> {
  if (emailOtpDeliveryMode() !== "smtp") throw new Error("SMTP email delivery is not configured");
  const settings = smtpSettings();
  await getTransport().sendMail({
    from: { name: process.env.SMTP_FROM_NAME?.trim() || "SehatLink", address: settings.from },
    to, subject, text, html,
  });
}

export function safeMailErrorCode(error: unknown): string {
  if (!error || typeof error !== "object") return "unknown";
  const code = "code" in error && typeof error.code === "string" ? error.code : "mail_error";
  return /^[A-Z0-9_-]{1,40}$/i.test(code) ? code : "mail_error";
}
