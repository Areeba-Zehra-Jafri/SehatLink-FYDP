import api from "./api";

export type HospitalStaff = {
  staff_id: number;
  user_id: number;
  full_name: string;
  email: string;
  phone: string | null;
  designation: string | null;
  employee_code: string | null;
  is_authorized: boolean;
  is_active: boolean;
  role_name: string;
  created_at: string;
  account_state?: "Active" | "Inactive" | "Pending Activation" | "Invitation Expired";
  permissions?: string[];
};
export type NewStaff = { full_name: string; email: string; phone: string; designation: string; employee_code: string; role: "HOSPITAL_STAFF"; permissions?: string[] };
type Reply<T> = { success: boolean; message?: string; data: T; total?: number };

export async function listStaff() { return (await api.get<Reply<HospitalStaff[]>>("/hospital/staff")).data; }
export async function getStaff(staffId: number) { return (await api.get<Reply<HospitalStaff>>(`/hospital/staff/${staffId}`)).data.data; }
export async function createStaff(data: NewStaff) {
  return (await api.post<Reply<HospitalStaff> & { invitation_email_sent: boolean; expires_at: string; development_invitation_url?: string }>("/hospital/staff", data)).data;
}
export async function issueStaffInvitation(staffId: number) {
  return (await api.post<{ success: boolean; invitation_email_sent: boolean; expires_at: string; development_invitation_url?: string }>(`/hospital/staff/${staffId}/invitation`)).data;
}
export async function updateStaff(staffId: number, data: Pick<NewStaff, "full_name" | "phone" | "designation" | "employee_code"> & { permissions?: string[] }) {
  return (await api.patch<Reply<Partial<HospitalStaff>>>(`/hospital/staff/${staffId}`, data)).data;
}
export async function updateStaffPermissions(staffId: number, permissions: string[]) {
  return (await api.put<Reply<{ staff_id: number; permissions: string[] }>>(`/hospital/staff/${staffId}/permissions`, { permissions })).data;
}
export async function setStaffActive(staffId: number, is_active: boolean) {
  return (await api.patch<Reply<{ user_id: number; is_active: boolean }>>(`/hospital/staff/${staffId}/status`, { is_active })).data.data;
}
export function errorMessage(error: unknown, fallback: string) {
  if (typeof error === "object" && error !== null && "response" in error) {
    const response = (error as { response?: { data?: { message?: string }; status?: number } }).response;
    return response?.data?.message ?? (response?.status === 403 ? "You do not have permission to manage hospital staff." : fallback);
  }
  return fallback;
}
