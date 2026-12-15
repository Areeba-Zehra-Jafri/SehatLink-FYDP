export type ReferralStatus = "Draft" | "Created" | "Submitted" | "Received" | "Under Review" | "Accepted" | "Rejected" | "Completed";
export type ReferralParty = "SENDER" | "RECEIVER";
export type ReferralAuditAction = "CREATE_REFERRAL" | "UPDATE_REFERRAL_STATUS" | "VIEW_REFERRAL" | "VIEW_REFERRAL_HISTORY" | "UPLOAD_REFERRAL_ATTACHMENT" | "VIEW_REFERRAL_ATTACHMENTS" | "DOWNLOAD_REFERRAL_ATTACHMENT";
type AuditWriter = { query: (sql: string, values: unknown[]) => Promise<unknown> };

export async function writeReferralAudit(db: AuditWriter, userId: number, action: ReferralAuditAction, referralId: number, isMock: boolean, outcome: "Success" | "Denied" | "Failed" = "Success", description?: string) {
  await db.query(
    `INSERT INTO sehatlink.audit_log(actor_user_id,action,entity_type,entity_id,outcome,description,is_mock)
     VALUES($1,$2,'REFERRAL',$3,$4,$5,$6)`,
    [userId, action, String(referralId), outcome, description ?? null, isMock],
  );
}

export function referralFacilityRole(facilityId: string, sendingFacilityId: string, receivingFacilityId: string, status: string): ReferralParty | null {
  if (facilityId === sendingFacilityId) return "SENDER";
  if (facilityId === receivingFacilityId && status !== "Draft" && status !== "Created") return "RECEIVER";
  return null;
}

const transitions: Record<ReferralStatus, { next: ReferralStatus[]; party: ReferralParty }> = {
  Draft: { next: ["Submitted"], party: "SENDER" },
  // Created is retained for referrals created before the Draft workflow.
  Created: { next: ["Submitted"], party: "SENDER" },
  Submitted: { next: ["Received"], party: "RECEIVER" },
  Received: { next: ["Under Review"], party: "RECEIVER" },
  "Under Review": { next: ["Accepted", "Rejected"], party: "RECEIVER" },
  Accepted: { next: ["Completed"], party: "RECEIVER" },
  Rejected: { next: [], party: "RECEIVER" },
  Completed: { next: [], party: "RECEIVER" },
};

export function validateReferralTransition(current: string, next: string, party: ReferralParty, rejectionReason?: string): string | null {
  const workflow = transitions[current as ReferralStatus];
  if (!workflow || !workflow.next.includes(next as ReferralStatus)) return "Invalid status transition";
  if (workflow.party !== party) return "Hospital cannot perform this action";
  if (next === "Rejected" && !rejectionReason?.trim()) return "Rejection reason is required";
  return null;
}

export function referralStatusValues(): ReferralStatus[] {
  return ["Draft", "Created", "Submitted", "Received", "Under Review", "Accepted", "Rejected", "Completed"];
}
