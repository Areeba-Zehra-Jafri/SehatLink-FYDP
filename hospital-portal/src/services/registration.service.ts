import axios from "axios";
import api from "./api";

export type LicenseStatus = "Regular License" | "Provisional License" | "Applied / Awaiting License";
export type ApplicationStatus =
  | "Draft"
  | "Pending Review"
  | "Under Verification"
  | "Additional Information Required"
  | "Approved"
  | "Rejected"
  | "Invitation Sent"
  | "Activated";

export type DocumentType =
  | "SHCC_CERTIFICATE"
  | "PMDC_CERTIFICATE"
  | "AUTHORIZATION_PROOF"
  | "SUPPORTING"
  | "LOGO";

export type ApplicationPayload = {
  facility_name: string;
  facility_type: string;
  address: string;
  city: string;
  district: string;
  province: string;
  phone: string;
  email: string;
  website: string | null;
  latitude: number | null;
  longitude: number | null;
  shcc_number: string;
  shcc_license_category: string;
  shcc_license_status: LicenseStatus;
  shcc_issue_date: string | null;
  shcc_expiry_date: string | null;
  cmo_name: string;
  cmo_designation: string;
  pmdc_number: string;
  cmo_phone: string | null;
  cmo_email: string | null;
  rep_name: string;
  rep_designation: string;
  rep_email: string;
  rep_phone: string;
};

export type ApplicationRecord = ApplicationPayload & {
  reference_no: string;
  status: ApplicationStatus;
  rep_email_verified: boolean;
  submitted_at: string | null;
  created_at: string;
  updated_at: string;
};

export type UploadedDocument = {
  id: string;
  type: DocumentType;
  name: string;
  content_type: string;
  size_bytes: number;
  uploaded_at: string;
};

export type ApplicantApplicationView = {
  application: ApplicationRecord;
  status: ApplicationStatus;
  editable: boolean;
  reviewer_message: string | null;
  documents: UploadedDocument[];
  missing_documents: DocumentType[];
};

export type SavedApplicationCredentials = {
  reference_no: string;
  access_token: string;
};

export type FieldError = { field: string; message: string };

const STORAGE_KEY = "sehatlink-hospital-application";

export function readSavedCredentials(): SavedApplicationCredentials | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedApplicationCredentials>;
    if (typeof parsed.reference_no === "string" && typeof parsed.access_token === "string") {
      return { reference_no: parsed.reference_no, access_token: parsed.access_token };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveCredentials(credentials: SavedApplicationCredentials): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(credentials));
  } catch {
    /* Ignore storage quota issues. */
  }
}

export function clearSavedCredentials(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* Ignore storage access issues. */
  }
}

export function parseHashParams(hash: string): Record<string, string> {
  const clean = hash.startsWith("#") ? hash.slice(1) : hash;
  const params = new URLSearchParams(clean);
  const out: Record<string, string> = {};
  for (const [k, v] of params.entries()) out[k] = v;
  return out;
}

export function buildStatusTrackingLink(creds: SavedApplicationCredentials): string {
  const origin = window.location.origin;
  return `${origin}/apply/status#ref=${encodeURIComponent(creds.reference_no)}&token=${encodeURIComponent(creds.access_token)}`;
}

export function extractApiError(error: unknown, fallback: string): { message: string; fieldErrors: Record<string, string> } {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string; errors?: FieldError[] } | undefined;
    const fieldErrors: Record<string, string> = {};
    if (Array.isArray(data?.errors)) {
      for (const item of data.errors) {
        if (item?.field && item?.message && !fieldErrors[item.field]) {
          fieldErrors[item.field] = item.message;
        }
      }
    }
    return { message: data?.message || fallback, fieldErrors };
  }
  return { message: fallback, fieldErrors: {} };
}

const tokenHeaders = (token: string) => ({ "x-application-token": token });

export async function createApplicationDraft(data: ApplicationPayload & { accept_terms: true }) {
  const response = await api.post<{
    success: boolean;
    data: { reference_no: string; access_token: string; status: ApplicationStatus };
  }>("/hospital-registration/applications", data);
  return response.data.data;
}

export async function getApplicationStatus(ref: string, token: string) {
  const response = await api.get<{ success: boolean; data: ApplicantApplicationView }>(
    `/hospital-registration/applications/${encodeURIComponent(ref)}`,
    { headers: tokenHeaders(token) },
  );
  return response.data.data;
}

export async function updateApplicationDraft(ref: string, token: string, data: ApplicationPayload) {
  const response = await api.put<{ success: boolean; data: ApplicantApplicationView }>(
    `/hospital-registration/applications/${encodeURIComponent(ref)}`,
    data,
    { headers: tokenHeaders(token) },
  );
  return response.data.data;
}

export async function requestRepresentativeEmailCode(ref: string, token: string) {
  const response = await api.post<{
    success: boolean;
    already_verified?: boolean;
    message?: string;
    resend_after_seconds?: number;
    development_verification_code?: string;
    delivery_mode?: string;
  }>(`/hospital-registration/applications/${encodeURIComponent(ref)}/email-verification/request`, {}, { headers: tokenHeaders(token) });
  return response.data;
}

export async function confirmRepresentativeEmailCode(ref: string, token: string, code: string) {
  const response = await api.post<{ success: boolean; verified: boolean }>(
    `/hospital-registration/applications/${encodeURIComponent(ref)}/email-verification/confirm`,
    { code },
    { headers: tokenHeaders(token) },
  );
  return response.data;
}

export async function uploadApplicationDocument(
  ref: string,
  token: string,
  documentType: DocumentType,
  file: File,
  onProgress?: (percent: number) => void,
) {
  const bytes = await file.arrayBuffer();
  const response = await api.post<{ success: boolean; data: UploadedDocument }>(
    `/hospital-registration/applications/${encodeURIComponent(ref)}/documents?document_type=${encodeURIComponent(documentType)}`,
    bytes,
    {
      headers: {
        ...tokenHeaders(token),
        "Content-Type": file.type || "application/octet-stream",
        "X-File-Name": file.name,
      },
      onUploadProgress: event => {
        if (!onProgress) return;
        const total = event.total || file.size || 1;
        onProgress(Math.min(100, Math.round((event.loaded / total) * 100)));
      },
    },
  );
  return response.data.data;
}

export async function removeApplicationDocument(ref: string, token: string, documentId: string) {
  await api.delete(
    `/hospital-registration/applications/${encodeURIComponent(ref)}/documents/${encodeURIComponent(documentId)}`,
    { headers: tokenHeaders(token) },
  );
}

export async function submitApplication(ref: string, token: string) {
  const response = await api.post<{
    success: boolean;
    data: {
      reference_no: string;
      status: ApplicationStatus;
      access_token: string;
      confirmation_email_sent: boolean;
      verification_team_notified: boolean;
    };
  }>(`/hospital-registration/applications/${encodeURIComponent(ref)}/submit`, {}, { headers: tokenHeaders(token) });
  return response.data.data;
}

export type InvitationSummary = {
  facility_name: string;
  reference_no: string;
  full_name: string;
  designation: string;
  email: string;
  phone: string;
  expires_at: string;
};

export async function inspectInvitation(token: string) {
  const response = await api.post<{ success: boolean; valid: boolean; data: InvitationSummary }>(
    "/hospital-registration/invitations/inspect",
    { token },
  );
  return response.data.data;
}

export async function activateAdministratorAccount(input: {
  token: string;
  full_name: string;
  phone: string;
  password: string;
  confirm_password: string;
  accept_terms: true;
}) {
  const response = await api.post<{ success: boolean; message: string; data: { facility_name: string } }>(
    "/hospital-registration/invitations/activate",
    input,
  );
  return response.data;
}
