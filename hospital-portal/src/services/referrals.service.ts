import api from "./api";

export type ReferralStatus = "Draft" | "Created" | "Submitted" | "Received" | "Under Review" | "Accepted" | "Rejected" | "Completed";
export type Referral = {
  referral_id: number; request_reference: string; patient_id: number; patient_name: string; patient_referral_id?: string;
  sending_facility_id: string; sending_hospital: string; receiving_facility_id: string; receiving_hospital: string;
  referral_reason: string; status: ReferralStatus; rejection_reason: string | null; specialty_id: number | null;
  created_at: string; updated_at: string; referral_direction: "Incoming" | "Outgoing";
  priority?: "Routine" | "Urgent" | "Emergency"; doctor_id?: number | null; doctor_name?: string | null;
  specialty_name?: string | null;
  clinical_summary?: string | null;
};
export type ReferralHistory = { history_id: number; previous_status: ReferralStatus | null; new_status: ReferralStatus; remarks: string | null; changed_at: string; changed_by_hospital: string | null; changed_by_name: string | null };
export type Reply<T> = { success: boolean; message?: string; data: T; total?: number };
export type ReferralPatient = { patient_id: number; full_name: string; local_mrn: string };
export type ReferralFacility = { facility_id: string; facility_name: string; facility_type: string; city: string; area: string | null };
export type ReferralSpecialty = { specialty_id: number; specialty_name: string };
export type ReferralDoctor = { doctor_id: number; doctor_name: string; specialty_id: number | null };
export type ReferralAttachment = { attachment_id: number | string; original_file_name: string; content_type: string; byte_size: number; created_at: string; uploaded_by_name: string | null };

export async function listReferrals() { return (await api.get<Reply<Referral[]>>("/hospital/referrals")).data; }
export async function getReferral(id: number) { return (await api.get<Reply<Referral>>(`/hospital/referrals/${id}`)).data; }
export async function getReferralHistory(id: number) { return (await api.get<Reply<ReferralHistory[]>>(`/hospital/referrals/${id}/history`)).data; }
export async function listReferralPatients() { return (await api.get<Reply<ReferralPatient[]>>("/hospital/referrals/patients")).data; }
export async function listReferralFacilities() { return (await api.get<Reply<ReferralFacility[]>>("/hospital/referrals/facilities")).data; }
export async function listFacilitySpecialties(facilityId: string) { return (await api.get<Reply<ReferralSpecialty[]>>(`/hospital/referrals/facilities/${encodeURIComponent(facilityId)}/specialties`)).data; }
export async function listFacilityDoctors(facilityId: string) { return (await api.get<Reply<ReferralDoctor[]>>(`/hospital/referrals/facilities/${encodeURIComponent(facilityId)}/doctors`)).data; }
export async function createReferral(input: { patient_referral_id: string; receiving_facility_id: string; specialty_id?: number; doctor_id?: number; priority: "Routine" | "Urgent" | "Emergency"; referral_reason: string; clinical_summary: string }) { return (await api.post<Reply<Referral>>("/hospital/referrals", input)).data; }
export async function updateReferralStatus(id: number, input: { status: ReferralStatus; remarks?: string; rejection_reason?: string }) { return (await api.patch<Reply<Referral>>(`/hospital/referrals/${id}/status`, input)).data; }
export async function listReferralAttachments(id: number) { return (await api.get<Reply<ReferralAttachment[]>>(`/hospital/referrals/${id}/attachments`)).data; }
export async function uploadReferralAttachment(id: number, file: File) {
  const encodedName = encodeURIComponent(file.name);
  return (await api.post<Reply<ReferralAttachment>>(`/hospital/referrals/${id}/attachments`, file, { headers: { "Content-Type": file.type, "X-File-Name": encodedName } })).data;
}
export async function downloadReferralAttachment(id: number, attachmentId: number | string, fileName: string) {
  const response = await api.get(`/hospital/referrals/${id}/attachments/${attachmentId}/download`, { responseType: "blob" });
  const url = URL.createObjectURL(response.data); const link = document.createElement("a"); link.href = url; link.download = fileName; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function referralError(error: unknown, fallback: string) {
  if (typeof error === "object" && error !== null && "response" in error) {
    const response = (error as { response?: { data?: { message?: string }; status?: number } }).response;
    return response?.data?.message ?? (response?.status === 403 ? "Your hospital account is not authorized for this action." : fallback);
  }
  return fallback;
}
