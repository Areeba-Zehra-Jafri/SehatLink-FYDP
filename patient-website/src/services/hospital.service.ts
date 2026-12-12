import api from "./api";
import type { Hospital } from "../types/hospital";

export async function getHospitals(search = "") {
  const response = await api.get<{
    success: boolean;
    total: number;
    data: Hospital[];
  }>("/facilities", {
    params: { search },
  });

  return response.data.data;
}

export async function getHospitalById(id: string) {
  const response = await api.get<{
    success: boolean;
    data: Hospital;
  }>(`/facilities/${encodeURIComponent(id)}`);

  return response.data.data;
}