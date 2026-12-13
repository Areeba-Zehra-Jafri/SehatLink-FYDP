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
};
export type NewStaff = { full_name: string; email: string; phone: string; designation: string; employee_code: string; role: "HOSPITAL_STAFF" };
type Reply<T> = { success: boolean; message?: string; data: T; total?: number };

export async function listStaff() { return (await api.get<Reply<HospitalStaff[]>>("/hospital/staff")).data; }
export async function getStaff(staffId: number) { return (await api.get<Reply<HospitalStaff>>(`/hospital/staff/${staffId}`)).data.data; }
export async function createStaff(data: NewStaff) {
  return (await api.post<Reply<HospitalStaff & { initial_password: string }>>("/hospital/staff", data)).data;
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
