import api from "./api";

export type FacilityProfile = {
  facility_id: string; facility_name: string; facility_type: string; ownership: string | null;
  country: string | null; province: string | null; city: string | null; district: string | null;
  area: string | null; address: string | null; phone: string | null; email: string | null; website: string | null;
  latitude: number | null; longitude: number | null; published_specialties: string | null;
  published_emergency: string | null; published_timings: string | null;
  verification_status: string | null; location_verification: string | null; last_checked: string | null;
  can_manage: boolean; location_status: string | null; total_departments: number; total_specialties: number;
  total_services: number; total_doctors: number;
};
export type FacilityAssociation = { department_id?: number; specialty_id?: number; department_name?: string; specialty_name?: string; description: string | null; verification_status: string | null; source_url: string | null; is_mock: boolean };
export type PublishedDetail = { field_name: string; field_value: string | null; source_url: string; collected_at: string };
export type ProfileBundle = { profile: FacilityProfile; departments: FacilityAssociation[]; specialties: FacilityAssociation[]; published_details: PublishedDetail[] };
export type OperationalReport = {
  operational_id: number; facility_id: string; service_id: number | null; service_name: string | null;
  operational_status: "Available" | "Limited" | "Under Pressure" | "Unavailable" | "Unknown";
  total_capacity: number | null; available_capacity: number | null; updated_by: number | null;
  updated_by_name: string | null; source_url: string | null; verification_status: string | null;
  last_updated: string; notes: string | null; is_mock: boolean;
  occupied_beds: number | null; general_ward_total: number | null; general_ward_available: number | null;
  icu_total: number | null; icu_available: number | null; emergency_beds_total: number | null; emergency_beds_available: number | null;
  emergency_status: OperationalReport["operational_status"] | null; operating_hours: string | null; emergency_operating_hours: string | null;
  is_stale: boolean;
};
export type OperationalInput = {
  service_id: number | null; operational_status: OperationalReport["operational_status"];
  total_capacity: number | null; occupied_beds: number | null; available_capacity: number | null;
  general_ward_total: number | null; general_ward_available: number | null; icu_total: number | null; icu_available: number | null;
  emergency_beds_total: number | null; emergency_beds_available: number | null; emergency_status: OperationalInput["operational_status"] | null;
  operating_hours: string | null; emergency_operating_hours: string | null; last_updated: string;
  source_url: string | null; notes: string | null;
};
type Reply<T> = { success: boolean; message?: string; data: T; total?: number };

export async function getProfile() { return (await api.get<Reply<ProfileBundle>>("/hospital/profile")).data; }
export async function updateProfile(input: Omit<FacilityProfile, "facility_id" | "verification_status" | "location_verification" | "last_checked" | "can_manage" | "location_status" | "total_departments" | "total_specialties" | "total_services" | "total_doctors">) { return (await api.put<Reply<FacilityProfile>>("/hospital/profile", input)).data; }
export async function getOperationalReports() { return (await api.get<Reply<OperationalReport[]>>("/hospital/operations")).data; }
export async function createOperationalReport(input: OperationalInput) { return (await api.post<Reply<OperationalReport>>("/hospital/operations", input)).data; }
export async function getSpecialtyCatalog() { return (await api.get<Reply<{ specialty_id: number; specialty_name: string; description: string | null }[]>>("/hospital/profile/specialties/catalog")).data; }
export async function addFacilitySpecialty(specialty_id: number) { return (await api.post<Reply<FacilityAssociation>>("/hospital/profile/specialties", { specialty_id })).data; }
export async function removeFacilitySpecialty(id: number) { return (await api.delete<Reply<null>>(`/hospital/profile/specialties/${id}`)).data; }
export function profileError(error: unknown, fallback: string) {
  if (typeof error === "object" && error !== null && "response" in error) {
    const response = (error as { response?: { data?: { message?: string }; status?: number } }).response;
    return response?.data?.message ?? (response?.status === 403 ? "Administrator access is required for this action." : fallback);
  }
  return fallback;
}
