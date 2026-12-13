import api from "./api";

export type DepartmentOffering = {
  department_id: number;
  department_name: string;
  description: string | null;
  verification_status: string;
  source_url: string | null;
  is_mock: boolean;
  can_manage: boolean;
};
export type ServiceOffering = {
  service_id: number;
  service_name: string;
  description: string | null;
  verification_status: string;
  source_url: string | null;
  is_mock: boolean;
  can_manage: boolean;
  operational_id: number | null;
  operational_status: "Available" | "Limited" | "Under Pressure" | "Unavailable" | "Unknown" | null;
  total_capacity: number | null;
  available_capacity: number | null;
  operational_notes: string | null;
  operational_source_url: string | null;
  operational_verification_status: string | null;
  last_updated: string | null;
};
export type ServiceCatalogEntry = { service_id: number; service_name: string; description: string | null };
export type DepartmentInput = { department_name: string; description: string; source_url: string | null };
export type ServiceUpdateInput = {
  description: string;
  source_url: string | null;
  operational_status: NonNullable<ServiceOffering["operational_status"]>;
  total_capacity: number | null;
  available_capacity: number | null;
  notes: string | null;
};
type Reply<T> = { success: boolean; message?: string; data: T; total?: number };

export async function listDepartments() { return (await api.get<Reply<DepartmentOffering[]>>("/hospital/departments")).data; }
export async function createDepartment(data: DepartmentInput) { return (await api.post<Reply<DepartmentOffering>>("/hospital/departments", data)).data; }
export async function updateDepartment(id: number, data: DepartmentInput) { return (await api.patch<Reply<DepartmentOffering>>(`/hospital/departments/${id}`, data)).data; }
export async function removeDepartment(id: number) { return (await api.delete<Reply<null>>(`/hospital/departments/${id}`)).data; }
export async function listServices() { return (await api.get<Reply<ServiceOffering[]>>("/hospital/services")).data; }
export async function listServiceCatalog() { return (await api.get<Reply<ServiceCatalogEntry[]>>("/hospital/services/catalog")).data; }
export async function addService(service_id: number) { return (await api.post<Reply<ServiceOffering>>("/hospital/services", { service_id })).data; }
export async function updateService(id: number, data: ServiceUpdateInput) { return (await api.put<Reply<ServiceOffering>>(`/hospital/services/${id}`, data)).data; }
export async function removeService(id: number) { return (await api.delete<Reply<null>>(`/hospital/services/${id}`)).data; }

export function offeringError(error: unknown, fallback: string) {
  if (typeof error === "object" && error !== null && "response" in error) {
    const response = (error as { response?: { data?: { message?: string }; status?: number } }).response;
    return response?.data?.message ?? (response?.status === 403 ? "Administrator access is required for these changes." : fallback);
  }
  return fallback;
}
