import assert from "node:assert/strict";
import test from "node:test";
import { HOSPITAL_PERMISSIONS, hasHospitalPermission, normalizePermissions, type AuthorizedHospitalRequest } from "../src/services/hospital-permissions";
import { operationalReportInputSchema, isReportStale } from "../src/services/hospital-operations";
import { doctorScheduleInputSchema, scheduleRange, schedulesOverlap } from "../src/services/hospital-schedules";
import { projectDashboardStatistics } from "../src/services/hospital-dashboard.service";

test("hospital permissions are facility-session scoped and admins retain full authority", () => {
  const staff = { staff_id: 8, facility_id: "FAC-1", is_admin: false, permissions: ["DOCTORS_MANAGE"] };
  const req = { staff } as AuthorizedHospitalRequest;
  assert.equal(hasHospitalPermission(req, "DOCTORS_VIEW"), false);
  assert.equal(hasHospitalPermission(req, "DOCTORS_MANAGE"), true);
  assert.equal(normalizePermissions(["DOCTORS_MANAGE"]).includes("DOCTORS_VIEW"), true);
  assert.equal(HOSPITAL_PERMISSIONS.length, 14);
  assert.equal(hasHospitalPermission({ staff: { ...staff, is_admin: true, permissions: [] } } as AuthorizedHospitalRequest, "OPERATIONS_MANAGE"), true);
  assert.equal(hasHospitalPermission({} as AuthorizedHospitalRequest, "PROFILE_VIEW"), false);
});

test("dashboard metrics omit data outside the staff member's granted permissions", () => {
  const raw = { linked_patients: 24, total_staff: 5, total_doctors: 3, total_departments: 4, total_services: 8, incoming_referrals: 2, available_beds: 9 };
  assert.deepEqual(projectDashboardStatistics(raw, ["DOCTORS_VIEW", "SERVICES_VIEW"]), {
    linked_patients: null, total_staff: null, total_doctors: 3, total_departments: null, total_services: 8, incoming_referrals: null, available_beds: null,
  });
  assert.equal(projectDashboardStatistics(raw, HOSPITAL_PERMISSIONS).linked_patients, 24);
});

test("operational report validation keeps unknown values distinct and enforces capacity bounds", () => {
  const valid = operationalReportInputSchema.safeParse({ operational_status: "Unknown", total_capacity: null, occupied_beds: null, available_capacity: null });
  assert.equal(valid.success, true);
  const overTotal = operationalReportInputSchema.safeParse({ operational_status: "Available", total_capacity: 10, occupied_beds: 8, available_capacity: 4 });
  assert.equal(overTotal.success, false);
  const negative = operationalReportInputSchema.safeParse({ operational_status: "Available", total_capacity: -1 });
  assert.equal(negative.success, false);
  const badDate = operationalReportInputSchema.safeParse({ operational_status: "Available", last_updated: "yesterday" });
  assert.equal(badDate.success, false);
  const overEmergency = operationalReportInputSchema.safeParse({ operational_status: "Available", emergency_beds_total: 4, emergency_beds_available: 5 });
  assert.equal(overEmergency.success, false);
  const invalidStatus = operationalReportInputSchema.safeParse({ operational_status: "Open" });
  assert.equal(invalidStatus.success, false);
});

test("doctor schedule validation accepts weekdays and rejects invalid, reversed and overlapping times", () => {
  const base = { day_name: "Monday", start_time: "09:00", end_time: "12:00", venue: "OPD", source_url: "https://hospital.example/schedule" };
  assert.equal(doctorScheduleInputSchema.safeParse(base).success, true);
  assert.equal(doctorScheduleInputSchema.safeParse({ ...base, day_name: "Funday" }).success, false);
  assert.equal(doctorScheduleInputSchema.safeParse({ ...base, start_time: "13:00", end_time: "12:00" }).success, false);
  assert.deepEqual(scheduleRange("9:00 AM - 12:00 PM"), { start: 540, end: 720 });
  assert.equal(schedulesOverlap("09:00-12:00", "11:30-13:00"), true);
  assert.equal(schedulesOverlap("09:00-12:00", "12:00-13:00"), false);
});

test("stale operational reports are flagged while recent reports remain current", () => {
  const previous = process.env.OPERATIONAL_STALE_HOURS;
  process.env.OPERATIONAL_STALE_HOURS = "24";
  try {
    assert.equal(isReportStale(null), true);
    assert.equal(isReportStale("invalid date"), true);
    assert.equal(isReportStale(new Date(Date.now() - 25 * 3600_000)), true);
    assert.equal(isReportStale(new Date(Date.now() - 60_000)), false);
  } finally {
    if (previous === undefined) delete process.env.OPERATIONAL_STALE_HOURS;
    else process.env.OPERATIONAL_STALE_HOURS = previous;
  }
});
