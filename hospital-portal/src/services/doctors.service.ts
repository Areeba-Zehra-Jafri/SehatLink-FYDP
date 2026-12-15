import api from "./api";

export type Doctor = {
  doctor_id: number; facility_id: string; specialty_id: number | null; specialty_name: string | null;
  doctor_name: string; qualification: string | null; experience_years: number | null;
  consultation_fee: string | number | null; opd_days: string | null; opd_timings: string | null;
  pmdc_number: string | null; is_active: boolean;
  source_url: string | null; verification_status: string | null; is_mock: boolean; can_manage: boolean;
};
export type DoctorInput = Omit<Doctor, "doctor_id" | "facility_id" | "specialty_name" | "verification_status" | "is_mock" | "can_manage">;
export type DoctorSchedule = { schedule_id: number; doctor_id: number; day_name: string; timings: string; venue: string; source_url: string; verification_status: string; collected_at: string };
export type ScheduleInput = { day_name: string; start_time: string; end_time: string; venue: string; source_url: string };
type Reply<T> = { success: boolean; message?: string; data: T; total?: number };

export async function listDoctors() { return (await api.get<Reply<Doctor[]>>("/hospital/doctors")).data; }
export async function getDoctor(id: number) { return (await api.get<Reply<Doctor>>(`/hospital/doctors/${id}`)).data; }
export async function getDoctorCatalog() { return (await api.get<Reply<{ departments: { department_id: number; department_name: string }[]; specialties: { specialty_id: number; specialty_name: string }[] }>>("/hospital/doctors/catalog")).data; }
export async function createDoctor(input: DoctorInput) { return (await api.post<Reply<Doctor>>("/hospital/doctors", input)).data; }
export async function updateDoctor(id: number, input: DoctorInput) { return (await api.patch<Reply<Doctor>>(`/hospital/doctors/${id}`, input)).data; }
export async function removeDoctor(id: number) { return (await api.delete<Reply<null>>(`/hospital/doctors/${id}`)).data; }
export async function listDoctorSchedules(id: number) { return (await api.get<Reply<DoctorSchedule[]>>(`/hospital/doctors/${id}/schedules`)).data; }
export async function createDoctorSchedule(id: number, input: ScheduleInput) { return (await api.post<Reply<DoctorSchedule>>(`/hospital/doctors/${id}/schedules`, input)).data; }
export async function updateDoctorSchedule(id: number, scheduleId: number, input: ScheduleInput) { return (await api.patch<Reply<DoctorSchedule>>(`/hospital/doctors/${id}/schedules/${scheduleId}`, input)).data; }
export async function removeDoctorSchedule(id: number, scheduleId: number) { return (await api.delete<Reply<null>>(`/hospital/doctors/${id}/schedules/${scheduleId}`)).data; }
export function doctorError(error: unknown, fallback: string) {
  if (typeof error === "object" && error !== null && "response" in error) {
    const response = (error as { response?: { data?: { message?: string }; status?: number } }).response;
    return response?.data?.message ?? (response?.status === 403 ? "Administrator access is required for these changes." : fallback);
  }
  return fallback;
}
