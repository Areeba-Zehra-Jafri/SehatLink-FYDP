import api from "./api";

export type RecordCategory = "Prescription" | "Lab Report" | "Medical Report" | "Discharge Summary" | "Other";
export type RecordAccessSource = "hospital_contributed" | "patient_shared";

export interface LinkedPatient {
  link_id: number;
  patient_id: number;
  patient_name: string;
  local_mrn: string;
  verification_status: string;
  created_at: string;
}

export interface MedicalRecord {
  record_id: number;
  record_number: string;
  patient_id: number;
  patient_name: string;
  record_title: string;
  record_category: RecordCategory;
  record_date: string | null;
  description: string | null;
  file_name: string | null;
  file_type: string | null;
  file_size_bytes: number | null;
  storage_status: "Pending" | "Uploaded" | "Failed";
  source_type: "Hospital" | "Patient";
  source_facility_id: string | null;
  source_facility_name: string | null;
  uploaded_by_name: string | null;
  created_at: string;
  updated_at: string;
  access_source: RecordAccessSource;
  consent_status: string;
  consent_purpose: string | null;
  consent_granted_at?: string | null;
  consent_expires_at: string | null;
}

export interface RecordAccessEvent {
  audit_id: number;
  action: string;
  outcome: "Success" | "Denied" | "Failed";
  description: string | null;
  created_at: string;
  actor_name: string | null;
  staff_id: number | null;
  hospital_name: string | null;
  actor_type: "Hospital staff" | "Patient" | "Unknown";
}

export interface HospitalAccessRequest {
  request_id: number;
  patient_id: number;
  patient_name: string;
  purpose: string;
  requested_scope: RecordCategory[];
  requested_duration_days: number;
  status: string;
  created_at: string;
  expires_at: string;
  decision_at: string | null;
  consent_id: number | null;
  consent_expires_at: string | null;
}

export interface PatientConsentStatus {
  consent_id: number;
  patient_id: number;
  patient_name: string;
  purpose: string | null;
  access_status: "Active" | "Revoked" | "Expired" | "Unavailable";
  granted_at: string;
  expires_at: string | null;
  revoked_at: string | null;
  shared_record_count: number;
}

interface Reply<T> { success: boolean; data: T; total?: number; message?: string; }
export interface RecordFilters { patient_id?: number; record_category?: RecordCategory; from?: string; to?: string; }

export async function listLinkedPatients() {
  return (await api.get<Reply<LinkedPatient[]>>("/hospital/records/patients")).data.data;
}

export async function listMedicalRecords(filters: RecordFilters = {}) {
  return (await api.get<Reply<MedicalRecord[]>>("/hospital/records", { params: filters })).data.data;
}

export async function uploadMedicalRecord(input: {
  patient_id: number;
  record_title: string;
  record_category: RecordCategory;
  record_date?: string;
  description?: string;
  file: File;
}) {
  const { file, ...metadata } = input;
  return (await api.post<Reply<MedicalRecord>>("/hospital/records/upload", file, {
    params: metadata,
    headers: { "Content-Type": file.type, "X-File-Name": file.name },
    transformRequest: data => data,
  })).data.data;
}

export async function getMedicalRecord(id: number) {
  return (await api.get<Reply<MedicalRecord>>(`/hospital/records/${id}`)).data.data;
}

export async function getMedicalRecordFile(id: number, view = false) {
  return (await api.get<Blob>(`/hospital/records/${id}/file`, {
    params: view ? { view: "1" } : undefined,
    responseType: "blob",
  })).data;
}

export async function getRecordAccessHistory(id: number) {
  return (await api.get<Reply<RecordAccessEvent[]>>(`/hospital/records/${id}/access-history`)).data.data;
}

export async function listHospitalAccessRequests() {
  return (await api.get<Reply<HospitalAccessRequest[]>>("/hospital/access-requests")).data.data;
}

export async function listPatientConsentStatuses() {
  return (await api.get<Reply<PatientConsentStatus[]>>("/hospital/records/consents")).data.data;
}

export async function requestRecordAccess(input: {
  share_id: string;
  purpose: string;
  requested_scope: RecordCategory[];
  duration_days: number;
}) {
  return (await api.post<Reply<HospitalAccessRequest>>("/hospital/access-requests", input)).data.data;
}
