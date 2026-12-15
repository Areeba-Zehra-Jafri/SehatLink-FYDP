import { emailOtpDeliveryMode, safeMailErrorCode, sendTransactionalEmail } from "./email-delivery";

export type ApplicationMailContext = {
  reference_no: string;
  facility_name: string;
  rep_name: string;
  rep_email: string;
};

export type DeliveryResult = { sent: boolean; mode: "smtp" | "development" | "unavailable" | "not_configured" };

const esc = (value: string) => value.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export const portalBaseUrl = () => (process.env.PORTAL_BASE_URL?.trim() || "http://localhost:5174").replace(/\/+$/, "");
export const verificationTeamEmail = () => process.env.VERIFICATION_TEAM_EMAIL?.trim() || "";

function layout(heading: string, paragraphs: string[], cta?: { label: string; url: string }, footnote?: string) {
  const body = paragraphs.map(p => `<p style="font-size:15px;line-height:1.6;margin:0 0 16px">${p}</p>`).join("");
  const button = cta ? `<p style="margin:24px 0"><a href="${esc(cta.url)}" style="background:#087d78;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:700;font-size:14px;display:inline-block">${esc(cta.label)}</a></p><p style="font-size:12px;color:#6c817c;word-break:break-all;margin:0 0 16px">If the button does not work, copy this address into your browser:<br>${esc(cta.url)}</p>` : "";
  const note = footnote ? `<p style="font-size:13px;line-height:1.6;color:#6c817c;margin:0">${footnote}</p>` : "";
  return `<!doctype html><html><body style="margin:0;background:#f4f8f7;font-family:Arial,Helvetica,sans-serif;color:#234e49"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 12px"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background:#ffffff;border:1px solid #dfeae6;border-radius:14px;overflow:hidden"><tr><td style="background:#087d78;padding:22px 28px;color:#ffffff;font-size:21px;font-weight:700">SehatLink <span style="font-size:12px;font-weight:400;opacity:.9">| Hospital registration</span></td></tr><tr><td style="padding:30px 28px"><h1 style="font-size:21px;margin:0 0 16px;color:#124a49">${esc(heading)}</h1>${body}${button}${note}</td></tr><tr><td style="border-top:1px solid #e6eeeb;padding:16px 28px;color:#82928e;font-size:12px">SehatLink · Patient-centered healthcare coordination</td></tr></table></td></tr></table></body></html>`;
}
const plain = (heading: string, lines: string[], url?: string) => `${heading}\n\n${lines.join("\n\n")}${url ? `\n\n${url}` : ""}\n\nSehatLink`;

async function deliver(kind: string, to: string, subject: string, text: string, html: string): Promise<DeliveryResult> {
  const mode = emailOtpDeliveryMode();
  if (mode === "smtp") {
    try { await sendTransactionalEmail({ to, subject, text, html }); return { sent: true, mode }; }
    catch (error) { console.error(`Hospital registration email "${kind}" failed`, safeMailErrorCode(error)); return { sent: false, mode }; }
  }
  // No SMTP: development logs only the notification type, never recipients' content or links.
  console.warn(`Hospital registration email "${kind}" not sent (delivery mode: ${mode}).`);
  return { sent: false, mode };
}

export async function notifyVerificationTeam(app: ApplicationMailContext & { shcc_license_status: string }): Promise<DeliveryResult> {
  const to = verificationTeamEmail();
  if (!to) { console.warn("VERIFICATION_TEAM_EMAIL is not configured; the verification team was not notified."); return { sent: false, mode: "not_configured" }; }
  const url = `${portalBaseUrl()}/admin/applications/${encodeURIComponent(app.reference_no)}`;
  const heading = "New hospital registration application";
  const lines = [`Application ${app.reference_no} was submitted for ${app.facility_name}.`, `License basis declared by the applicant: ${app.shcc_license_status}. Nothing has been verified yet.`];
  return deliver("team-submitted", to, `[SehatLink] New hospital application ${app.reference_no}`,
    plain(heading, [...lines, "Sign in with your SehatLink administrator account to review. Documents are not attached to this email."], url),
    layout(heading, lines.map(esc), { label: "Open internal review", url }, "Sign in with your SehatLink administrator account to review. Supporting documents are intentionally not attached to this email."));
}

export async function notifyApplicantReceived(app: ApplicationMailContext, statusUrl: string) {
  const heading = "We have received your application";
  const lines = [`Hello ${app.rep_name},`, `Thank you for registering ${app.facility_name} with SehatLink. Your application reference is ${app.reference_no}.`, "Our verification team will review the submitted details and documents manually. Submission does not mean your facility is verified or approved."];
  return deliver("applicant-received", app.rep_email, `SehatLink application ${app.reference_no} received`,
    plain(heading, lines, statusUrl),
    layout(heading, lines.map(esc), { label: "View application status", url: statusUrl }, "Keep this email private: the link gives access to your application."));
}

export async function notifyApplicantInfoRequested(app: ApplicationMailContext, message: string, statusUrl: string) {
  const heading = "Additional information required";
  const lines = [`Hello ${app.rep_name},`, `The SehatLink verification team needs more information to continue reviewing application ${app.reference_no} for ${app.facility_name}:`];
  return deliver("applicant-info-requested", app.rep_email, `Additional information needed for ${app.reference_no}`,
    plain(heading, [...lines, message], statusUrl),
    layout(heading, [...lines.map(esc), `<em>${esc(message).replace(/\n/g, "<br>")}</em>`], { label: "Update your application", url: statusUrl }));
}

export async function notifyApplicantApproved(app: ApplicationMailContext) {
  const heading = "Your application has been approved";
  const lines = [`Hello ${app.rep_name},`, `Application ${app.reference_no} for ${app.facility_name} has been approved by the SehatLink verification team.`, "You will receive a separate email with a secure invitation to activate the hospital administrator account."];
  return deliver("applicant-approved", app.rep_email, `Application ${app.reference_no} approved`, plain(heading, lines), layout(heading, lines.map(esc)));
}

export async function notifyApplicantRejected(app: ApplicationMailContext, reason: string) {
  const heading = "Application not approved";
  const lines = [`Hello ${app.rep_name},`, `After review, the SehatLink verification team could not approve application ${app.reference_no} for ${app.facility_name}.`, "Reason provided by the reviewer:"];
  return deliver("applicant-rejected", app.rep_email, `Application ${app.reference_no} was not approved`,
    plain(heading, [...lines, reason]),
    layout(heading, [...lines.map(esc), `<em>${esc(reason).replace(/\n/g, "<br>")}</em>`], undefined, "You may submit a new application once the issue has been resolved."));
}

export async function notifyApplicantInvitation(app: ApplicationMailContext, inviteUrl: string, expiresAt: Date) {
  const heading = "Activate your hospital administrator account";
  const when = expiresAt.toUTCString();
  const lines = [`Hello ${app.rep_name},`, `You have been invited to become the administrator of ${app.facility_name} on SehatLink.`, `This invitation is single-use and expires on ${when}.`];
  return deliver("applicant-invitation", app.rep_email, `Your SehatLink administrator invitation (${app.reference_no})`,
    plain(heading, lines, inviteUrl),
    layout(heading, lines.map(esc), { label: "Activate account", url: inviteUrl }, "If you were not expecting this invitation, ignore this email. Never share this link."));
}

export async function sendApplicantVerificationCode(app: ApplicationMailContext, code: string) {
  const heading = "Confirm your email address";
  const lines = [`Hello ${app.rep_name},`, `Use this code to confirm your email for hospital application ${app.reference_no}. It expires in 10 minutes.`];
  const codeBlock = `<div style="padding:18px;background:#eff8f5;border:1px solid #d9ebe5;border-radius:10px;text-align:center;font-size:32px;letter-spacing:9px;font-weight:700;color:#087d78;margin:0 0 16px">${esc(code)}</div>`;
  const html = layout(heading, [...lines.map(esc), codeBlock], undefined, "If you did not start this application, ignore this email.");
  return deliver("applicant-verification-code", app.rep_email, "Confirm your email for your SehatLink hospital application",
    plain(heading, [...lines, `Code: ${code}`]), html);
}
