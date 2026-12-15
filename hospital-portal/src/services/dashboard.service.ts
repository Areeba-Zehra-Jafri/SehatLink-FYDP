import api from "./api";

export type DashboardData = {
  facility: { facility_name: string; verification_status: string | null };
  stale_after_hours: number;
  statistics: Record<string, number | null>;
  operational: {
    current_facility_report: null | {
      operational_status: string | null;
      emergency_status: string | null;
      total_capacity: number | null;
      occupied_beds: number | null;
      available_capacity: number | null;
      last_updated: string | null;
      updated_by_name: string | null;
      is_stale: boolean;
    };
    services_summary: { available: number | null; limited: number | null; unavailable: number | null; unreported: number | null };
  };
  recent_activity: {
    recent_referrals: Array<{ referral_id: number; request_reference: string; status: string; direction: string; patient_name: string; updated_at: string | null }>;
    recent_staff: Array<{ staff_id: number; full_name: string; designation: string | null; role_name: string; created_at: string | null }>;
    recent_operational_updates: Array<{ operational_id: number; service_name: string | null; operational_status: string | null; last_updated: string | null; updated_by_name: string | null }>;
    recent_audit_activity?: Array<{ action: string; entity_type: string; outcome: string; created_at: string; actor_name: string | null }>;
  };
};

export async function getDashboard() {
  return (await api.get<{ success: boolean; data: DashboardData }>("/hospital/dashboard")).data.data;
}
