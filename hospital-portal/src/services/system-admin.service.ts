import api from "./api";
import type { ApplicationRecord, ApplicationStatus, DocumentType, LicenseStatus } from "./registration.service";

export type VerificationFindingStatus = "Pending" | "Verified" | "Not Verified" | "Discrepancy";

export type QueueApplicationItem = {
  reference_no: string;
  facility_name: string;
  facility_type: string;
  city: string;
  status: ApplicationStatus;
  submitted_at: string | null;
  shcc_license_status: LicenseStatus;
  shcc_verification_status: VerificationFindingStatus;
  pmdc_verification_status: VerificationFindingStatus;
  reviewer_name: string | null;
};

export type AdminApplicationDocument = {
  id: string;
  type: DocumentType;
  name: string;
  content_type: string;
  size_bytes: number;
  sha256_hex: string;
  uploaded_at: string;
  superseded_at: string | null;
};

export type AdminApplicationEvent = {
  event_type: string;
  from_status: string | null;
  to_status: string | null;
  actor_kind: "APPLICANT" | "REVIEWER" | "SYSTEM";
  actor_name: string | null;
  message: string | null;
  details: Record<string, unknown>;
  created_at: string;
};

export type AdminInvitationRecord = {
  created_at: string;
  expires_at: string;
  consumed_at: string | null;
  revoked_at: string | null;
  issued_by: string;
};

export type FacilityCandidate = {
  facility_id: string;
  facility_name: string;
  facility_type: string;
  city: string | null;
  area: string | null;
  address: string | null;
  phone: string | null;
  is_mock: boolean;
  has_admin: boolean;
};

export type AdminApplicationDetailRecord = ApplicationRecord & {
  rep_email_verified_at: string | null;
  decision_reason: string | null;
  approval_override_reason: string | null;
  approved_at: string | null;
  rejected_at: string | null;
  review_started_at: string | null;
  facility_resolution: "link" | "create" | null;
  matched_facility_id: string | null;
  activated_facility_id: string | null;
  activated_at: string | null;
  shcc_verification_status: VerificationFindingStatus;
  shcc_verification_source: string | null;
  shcc_verified_on: string | null;
  shcc_verification_notes: string | null;
  shcc_verification_updated_at: string | null;
  shcc_verified_by: string | null;
  pmdc_verification_status: VerificationFindingStatus;
  pmdc_verification_source: string | null;
  pmdc_verified_on: string | null;
  pmdc_verification_notes: string | null;
  pmdc_verification_updated_at: string | null;
  pmdc_verified_by: string | null;
  reviewer_name: string | null;
  approved_by_name: string | null;
  rep_email_has_account: boolean;
};

export type AdminApplicationDetail = {
  application: AdminApplicationDetailRecord;
  documents: AdminApplicationDocument[];
  events: AdminApplicationEvent[];
  invitations: AdminInvitationRecord[];
  facility_candidates: FacilityCandidate[];
  allowed_transitions: ApplicationStatus[];
};

export async function listHospitalApplications(params: {
  status?: Exclude<ApplicationStatus, "Draft">;
  q?: string;
  page?: number;
  limit?: number;
  sort?: "submitted_desc" | "submitted_asc" | "name";
}) {
  const clean: Record<string, string | number> = {};
  if (params.status) clean.status = params.status;
  if (params.q?.trim()) clean.q = params.q.trim();
  if (params.page) clean.page = params.page;
  if (params.limit) clean.limit = params.limit;
  if (params.sort) clean.sort = params.sort;
  const response = await api.get<{
    success: boolean;
    total: number;
    page: number;
    limit: number;
    counts: Record<string, number>;
    data: QueueApplicationItem[];
  }>("/system-admin/hospital-applications", { params: clean });
  return response.data;
}

export async function getHospitalApplicationDetail(ref: string) {
  const response = await api.get<{ success: boolean; data: AdminApplicationDetail }>(
    `/system-admin/hospital-applications/${encodeURIComponent(ref)}`,
  );
  return response.data.data;
}

export async function searchDirectoryFacilities(query: string) {
  const response = await api.get<{ success: boolean; data: FacilityCandidate[] }>(
    "/system-admin/hospital-applications/facility-search",
    { params: { q: query } },
  );
  return response.data.data;
}

export async function startApplicationVerification(ref: string) {
  const response = await api.post<{ success: boolean; data: AdminApplicationDetail }>(
    `/system-admin/hospital-applications/${encodeURIComponent(ref)}/start-verification`,
  );
  return response.data.data;
}

export async function recordRegulatoryVerification(
  ref: string,
  kind: "shcc" | "pmdc",
  payload: { result: VerificationFindingStatus; source?: string; verified_on?: string; notes?: string },
) {
  const response = await api.put<{ success: boolean; data: AdminApplicationDetail }>(
    `/system-admin/hospital-applications/${encodeURIComponent(ref)}/verification/${kind}`,
    payload,
  );
  return response.data.data;
}

export async function addInternalReviewerNote(ref: string, note: string) {
  const response = await api.post<{ success: boolean; data: AdminApplicationDetail }>(
    `/system-admin/hospital-applications/${encodeURIComponent(ref)}/notes`,
    { note },
  );
  return response.data.data;
}

export async function requestAdditionalInformation(ref: string, message: string) {
  const response = await api.post<{
    success: boolean;
    applicant_email_sent: boolean;
    development_applicant_status_url?: string;
    data: AdminApplicationDetail;
  }>(`/system-admin/hospital-applications/${encodeURIComponent(ref)}/request-info`, { message });
  return response.data;
}

export async function approveHospitalApplication(
  ref: string,
  payload: {
    facility_resolution: { mode: "link"; facility_id: string } | { mode: "create" };
    override_reason?: string;
  },
) {
  const response = await api.post<{
    success: boolean;
    applicant_email_sent: boolean;
    data: AdminApplicationDetail;
  }>(`/system-admin/hospital-applications/${encodeURIComponent(ref)}/approve`, payload);
  return response.data;
}

export async function rejectHospitalApplication(ref: string, reason: string) {
  const response = await api.post<{
    success: boolean;
    applicant_email_sent: boolean;
    data: AdminApplicationDetail;
  }>(`/system-admin/hospital-applications/${encodeURIComponent(ref)}/reject`, { reason });
  return response.data;
}

export async function issueAdminInvitation(ref: string) {
  const response = await api.post<{
    success: boolean;
    invitation_email_sent: boolean;
    expires_at: string;
    development_invitation_url?: string;
    data: AdminApplicationDetail;
  }>(`/system-admin/hospital-applications/${encodeURIComponent(ref)}/invitation`);
  return response.data;
}

export async function fetchApplicationDocumentBlob(ref: string, documentId: string, download = false) {
  const response = await api.get<Blob>(
    `/system-admin/hospital-applications/${encodeURIComponent(ref)}/documents/${encodeURIComponent(documentId)}`,
    {
      params: download ? { download: "1" } : undefined,
      responseType: "blob",
    },
  );
  return response.data;
}
