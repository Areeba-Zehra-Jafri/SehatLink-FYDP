export interface Hospital {
  facility_id: string;
  facility_name: string;
  facility_type: string | null;
  area: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  latitude: number | string | null;
  longitude: number | string | null;
  location_status: string;
  verification_status: string | null;

  total_departments: number | string;
  total_specialties: number | string;
  total_services: number | string;
  total_doctors: number | string;
  total_opd_slots: number | string;
}