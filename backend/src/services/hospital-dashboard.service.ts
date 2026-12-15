import { pool } from "../config/db";
import { isMockMode } from "../middleware/auth.middleware";
import { isReportStale, operationalStaleHours } from "./hospital-operations";
import type { HospitalPermission } from "./hospital-permissions";

export async function buildHospitalDashboard(facilityId: string, permissions: readonly HospitalPermission[] = []) {
  const mock = isMockMode();
  const can = (permission: HospitalPermission) => permissions.includes(permission);

  const [
    facilityRes,
    patientCountRes,
    staffCountsRes,
    doctorCountsRes,
    deptCountRes,
    serviceCountRes,
    referralCountsRes,
    latestFacilityOpRes,
    serviceStatusRes,
    recentReferralsRes,
    recentStaffRes,
    recentOpsRes,
    recentAuditRes,
  ] = await Promise.all([
    pool.query(
      `SELECT f.facility_id, f.facility_name, f.facility_type, f.ownership,
              f.province, f.city, f.district, f.area, f.address, f.phone, f.email, f.website,
              f.verification_status, f.location_verification, f.last_checked, f.updated_at,
              f.published_timings, f.published_emergency
       FROM sehatlink.healthcare_facility f
       WHERE f.facility_id = $1 AND f.is_mock = $2`,
      [facilityId, mock],
    ),
    pool.query(
      `SELECT count(DISTINCT l.patient_id)::int AS n
       FROM sehatlink.hospital_patient_link l
       JOIN sehatlink.patient p ON p.patient_id = l.patient_id
       JOIN sehatlink.app_user u ON u.user_id = p.user_id
       WHERE l.facility_id = $1 AND l.verification_status = 'Verified'
         AND l.is_mock = $2 AND u.is_mock = $2 AND u.is_active = true`,
      [facilityId, mock],
    ),
    pool.query(
      `SELECT count(*)::int AS total_staff,
              count(*) FILTER (WHERE u.is_active = true AND hs.is_authorized = true)::int AS active_staff
       FROM sehatlink.hospital_staff hs
       JOIN sehatlink.app_user u ON u.user_id = hs.user_id
       WHERE hs.facility_id = $1 AND u.is_mock = $2`,
      [facilityId, mock],
    ),
    pool
      .query(
        `SELECT count(*)::int AS total_doctors,
                count(*) FILTER (WHERE COALESCE(d.is_active, true) = true)::int AS active_doctors
         FROM sehatlink.doctor d
         WHERE d.facility_id = $1 AND d.is_mock = $2`,
        [facilityId, mock],
      )
      .catch(async (err: any) => {
        if (err?.code !== "42703") throw err;
        const fallback = await pool.query(
          `SELECT count(*)::int AS total_doctors, count(*)::int AS active_doctors
           FROM sehatlink.doctor WHERE facility_id = $1 AND is_mock = $2`,
          [facilityId, mock],
        );
        return fallback;
      }),
    pool.query(`SELECT count(*)::int AS n FROM sehatlink.facility_department WHERE facility_id = $1 AND is_mock = $2`, [facilityId, mock]),
    pool.query(`SELECT count(*)::int AS n FROM sehatlink.facility_service WHERE facility_id = $1 AND is_mock = $2`, [facilityId, mock]),
    pool.query(
      `SELECT
          count(*) FILTER (WHERE r.receiving_facility_id = $1 AND r.status <> 'Created')::int AS incoming_referrals,
          count(*) FILTER (WHERE r.sending_facility_id = $1)::int AS outgoing_referrals,
          count(*) FILTER (
            WHERE (r.sending_facility_id = $1 AND r.status = 'Created')
               OR (r.receiving_facility_id = $1 AND r.status IN ('Submitted', 'Received', 'Under Review'))
          )::int AS pending_referrals
       FROM sehatlink.referral r
       JOIN sehatlink.patient p ON p.patient_id = r.patient_id
       JOIN sehatlink.app_user u ON u.user_id = p.user_id
       WHERE r.is_mock = $2 AND u.is_mock = $2 AND u.is_active = true
         AND (r.sending_facility_id = $1 OR (r.receiving_facility_id = $1 AND r.status <> 'Created'))`,
      [facilityId, mock],
    ),
    pool
      .query(
        `SELECT oi.operational_id, oi.operational_status, oi.emergency_status,
                oi.total_capacity, oi.occupied_beds, oi.available_capacity,
                oi.general_ward_total, oi.general_ward_available,
                oi.icu_total, oi.icu_available,
                oi.emergency_beds_total, oi.emergency_beds_available,
                oi.operating_hours, oi.emergency_operating_hours,
                oi.last_updated, oi.notes, u.full_name AS updated_by_name
         FROM sehatlink.hospital_operational_info oi
         LEFT JOIN sehatlink.hospital_staff hs ON hs.staff_id = oi.updated_by
         LEFT JOIN sehatlink.app_user u ON u.user_id = hs.user_id
         WHERE oi.facility_id = $1 AND oi.service_id IS NULL AND oi.is_mock = $2
         ORDER BY oi.last_updated DESC NULLS LAST, oi.operational_id DESC
         LIMIT 1`,
        [facilityId, mock],
      )
      .catch(async (err: any) => {
        if (err?.code !== "42703") throw err;
        return pool.query(
          `SELECT oi.operational_id, oi.operational_status,
                  oi.total_capacity, oi.available_capacity,
                  oi.last_updated, oi.notes, u.full_name AS updated_by_name
           FROM sehatlink.hospital_operational_info oi
           LEFT JOIN sehatlink.hospital_staff hs ON hs.staff_id = oi.updated_by
           LEFT JOIN sehatlink.app_user u ON u.user_id = hs.user_id
           WHERE oi.facility_id = $1 AND oi.service_id IS NULL AND oi.is_mock = $2
           ORDER BY oi.last_updated DESC NULLS LAST, oi.operational_id DESC
           LIMIT 1`,
          [facilityId, mock],
        );
      }),
    pool.query(
      `SELECT fs.service_id, s.service_name, oi.operational_status,
              oi.total_capacity, oi.available_capacity, oi.last_updated
       FROM sehatlink.facility_service fs
       JOIN sehatlink.service s ON s.service_id = fs.service_id
       LEFT JOIN LATERAL (
         SELECT x.operational_status, x.total_capacity, x.available_capacity, x.last_updated
         FROM sehatlink.hospital_operational_info x
         WHERE x.facility_id = fs.facility_id AND x.service_id = fs.service_id AND x.is_mock = $2
         ORDER BY x.last_updated DESC NULLS LAST, x.operational_id DESC
         LIMIT 1
       ) oi ON true
       WHERE fs.facility_id = $1 AND fs.is_mock = $2
       ORDER BY s.service_name`,
      [facilityId, mock],
    ),
    pool.query(
      `SELECT r.referral_id, r.request_reference, r.status, r.created_at, r.updated_at,
              u.full_name AS patient_name,
              sender.facility_name AS sending_hospital,
              receiver.facility_name AS receiving_hospital,
              CASE WHEN r.sending_facility_id = $1 THEN 'Outgoing' ELSE 'Incoming' END AS direction
       FROM sehatlink.referral r
       JOIN sehatlink.patient p ON p.patient_id = r.patient_id
       JOIN sehatlink.app_user u ON u.user_id = p.user_id
       JOIN sehatlink.healthcare_facility sender ON sender.facility_id = r.sending_facility_id
       JOIN sehatlink.healthcare_facility receiver ON receiver.facility_id = r.receiving_facility_id
       WHERE r.is_mock = $2 AND u.is_mock = $2 AND u.is_active = true
         AND (r.sending_facility_id = $1 OR (r.receiving_facility_id = $1 AND r.status <> 'Created'))
       ORDER BY r.updated_at DESC NULLS LAST, r.referral_id DESC
       LIMIT 5`,
      [facilityId, mock],
    ),
    pool.query(
      `SELECT hs.staff_id, u.full_name, hs.designation, u.is_active, r.role_name, hs.created_at
       FROM sehatlink.hospital_staff hs
       JOIN sehatlink.app_user u ON u.user_id = hs.user_id
       JOIN sehatlink.role r ON r.role_id = u.role_id
       WHERE hs.facility_id = $1 AND u.is_mock = $2
       ORDER BY hs.created_at DESC NULLS LAST, hs.staff_id DESC
       LIMIT 5`,
      [facilityId, mock],
    ),
    pool.query(
      `SELECT oi.operational_id, oi.service_id, s.service_name, oi.operational_status,
              oi.total_capacity, oi.available_capacity, oi.last_updated,
              u.full_name AS updated_by_name
       FROM sehatlink.hospital_operational_info oi
       LEFT JOIN sehatlink.service s ON s.service_id = oi.service_id
       LEFT JOIN sehatlink.hospital_staff hs ON hs.staff_id = oi.updated_by
       LEFT JOIN sehatlink.app_user u ON u.user_id = hs.user_id
       WHERE oi.facility_id = $1 AND oi.is_mock = $2
       ORDER BY oi.last_updated DESC NULLS LAST, oi.operational_id DESC
       LIMIT 6`,
      [facilityId, mock],
    ),
    pool.query(
      `SELECT a.action, a.entity_type, a.outcome, a.created_at, u.full_name AS actor_name
       FROM sehatlink.audit_log a
       LEFT JOIN sehatlink.app_user u ON u.user_id = a.actor_user_id
       WHERE a.is_mock = $2
         AND a.actor_user_id IN (
           SELECT hs.user_id FROM sehatlink.hospital_staff hs
           JOIN sehatlink.app_user hu ON hu.user_id = hs.user_id
           WHERE hs.facility_id = $1 AND hu.is_mock = $2
         )
       ORDER BY a.created_at DESC, a.audit_id DESC
       LIMIT 8`,
      [facilityId, mock],
    ),
  ]);

  const facility = facilityRes.rows[0] ?? null;
  if (!facility) return null;

  const latestOp = latestFacilityOpRes.rows[0] ?? null;
  const currentFacilityOp = latestOp
    ? {
        ...latestOp,
        emergency_status: latestOp.emergency_status ?? null,
        occupied_beds: latestOp.occupied_beds ?? null,
        general_ward_total: latestOp.general_ward_total ?? null,
        general_ward_available: latestOp.general_ward_available ?? null,
        icu_total: latestOp.icu_total ?? null,
        icu_available: latestOp.icu_available ?? null,
        emergency_beds_total: latestOp.emergency_beds_total ?? null,
        emergency_beds_available: latestOp.emergency_beds_available ?? null,
        operating_hours: latestOp.operating_hours ?? facility.published_timings ?? null,
        emergency_operating_hours: latestOp.emergency_operating_hours ?? facility.published_emergency ?? null,
        is_stale: isReportStale(latestOp.last_updated),
      }
    : null;

  const serviceStatuses = serviceStatusRes.rows;
  const impactedServices = serviceStatuses.filter(s =>
    ["Unavailable", "Limited", "Under Pressure"].includes(String(s.operational_status || "")),
  );

  return {
    facility,
    stale_after_hours: operationalStaleHours(),
    statistics: projectDashboardStatistics({
      linked_patients: patientCountRes.rows[0]?.n ?? 0,
      active_staff: staffCountsRes.rows[0]?.active_staff ?? 0,
      total_staff: staffCountsRes.rows[0]?.total_staff ?? 0,
      total_doctors: doctorCountsRes.rows[0]?.total_doctors ?? 0,
      active_doctors: doctorCountsRes.rows[0]?.active_doctors ?? 0,
      total_departments: deptCountRes.rows[0]?.n ?? 0,
      total_services: serviceCountRes.rows[0]?.n ?? 0,
      incoming_referrals: referralCountsRes.rows[0]?.incoming_referrals ?? 0,
      outgoing_referrals: referralCountsRes.rows[0]?.outgoing_referrals ?? 0,
      pending_referrals: referralCountsRes.rows[0]?.pending_referrals ?? 0,
      available_beds: currentFacilityOp?.available_capacity ?? null,
      total_beds: currentFacilityOp?.total_capacity ?? null,
    }, permissions),
    operational: {
      current_facility_report: can("OPERATIONS_VIEW") ? currentFacilityOp : null,
      impacted_services: can("OPERATIONS_VIEW") || can("SERVICES_VIEW") ? impactedServices : [],
      services_summary: {
        available: can("OPERATIONS_VIEW") || can("SERVICES_VIEW") ? serviceStatuses.filter(s => s.operational_status === "Available").length : null,
        limited: can("OPERATIONS_VIEW") || can("SERVICES_VIEW") ? serviceStatuses.filter(s => s.operational_status === "Limited" || s.operational_status === "Under Pressure").length : null,
        unavailable: can("OPERATIONS_VIEW") || can("SERVICES_VIEW") ? serviceStatuses.filter(s => s.operational_status === "Unavailable").length : null,
        unreported: can("OPERATIONS_VIEW") || can("SERVICES_VIEW") ? serviceStatuses.filter(s => !s.operational_status || s.operational_status === "Unknown").length : null,
      },
    },
    recent_activity: {
      recent_referrals: can("REFERRALS_VIEW") ? recentReferralsRes.rows : [],
      recent_staff: can("STAFF_VIEW") ? recentStaffRes.rows : [],
      recent_operational_updates: can("OPERATIONS_VIEW") ? recentOpsRes.rows : [],
      recent_audit_activity: recentAuditRes.rows,
    },
  };
}

export type DashboardStatistics = Record<string, number | null>;

export function projectDashboardStatistics(raw: DashboardStatistics, permissions: readonly HospitalPermission[]): DashboardStatistics {
  const allow = (permission: HospitalPermission) => permissions.includes(permission);
  const permissionsByMetric: Record<string, HospitalPermission> = {
    linked_patients: "RECORDS_VIEW", active_staff: "STAFF_VIEW", total_staff: "STAFF_VIEW",
    total_doctors: "DOCTORS_VIEW", active_doctors: "DOCTORS_VIEW", total_departments: "DEPARTMENTS_VIEW",
    total_services: "SERVICES_VIEW", incoming_referrals: "REFERRALS_VIEW", outgoing_referrals: "REFERRALS_VIEW",
    pending_referrals: "REFERRALS_VIEW", available_beds: "OPERATIONS_VIEW", total_beds: "OPERATIONS_VIEW",
  };
  return Object.fromEntries(Object.entries(raw).map(([key, value]) => {
    const permission = permissionsByMetric[key];
    const allowed = permission === "DOCTORS_VIEW" ? allow("DOCTORS_VIEW") || allow("DOCTORS_MANAGE") : permission ? allow(permission) : false;
    return [key, allowed ? value : null];
  }));
}
