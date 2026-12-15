import assert from "node:assert/strict";
import test from "node:test";
import {
  consentDisplayStatus,
  authorizeHospitalRecord,
  resolveHospitalRecordAccess,
  writeMedicalRecordAudit,
} from "../src/services/medical-record-access.service";
import { validateMedicalDocument } from "../src/services/medical-record-storage.service";

test("a hospital may access its own contributed record only through a verified patient link", () => {
  const ownRecord = {
    recordExists: true,
    sourceType: "Hospital",
    sourceFacilityId: "FAC-A",
    facilityId: "FAC-A",
    activeConsent: null,
  };
  assert.deepEqual(resolveHospitalRecordAccess({ ...ownRecord, verifiedLink: true }), {
    allowed: true,
    mode: "hospital_contributed",
    consent: null,
  });
  assert.deepEqual(resolveHospitalRecordAccess({ ...ownRecord, verifiedLink: false }), {
    allowed: false,
    reason: "verified_link_required",
  });
});

test("patient records require explicit active record consent for the receiving facility, without a hospital link", () => {
  const base = {
    recordExists: true,
    verifiedLink: true,
    sourceType: "Patient",
    sourceFacilityId: null,
    facilityId: "FAC-A",
  };
  assert.deepEqual(resolveHospitalRecordAccess({ ...base, activeConsent: null }), {
    allowed: false,
    reason: "active_record_consent_required",
  });
  assert.equal(resolveHospitalRecordAccess({ ...base, activeConsent: { consent_id: 4 } }).allowed, true);
  assert.equal(resolveHospitalRecordAccess({ ...base, verifiedLink: false, activeConsent: { consent_id: 4 } }).allowed, true);
  assert.deepEqual(resolveHospitalRecordAccess({ ...base, facilityId: "FAC-B", activeConsent: null }), {
    allowed: false,
    reason: "active_record_consent_required",
  });
});

test("revoked or expired consent is not displayed as active", () => {
  const now = Date.now();
  assert.equal(consentDisplayStatus({ status: "Active", revoked_at: null, expires_at: new Date(now + 60_000) }, now), "Active");
  assert.equal(consentDisplayStatus({ status: "Active", revoked_at: new Date(now), expires_at: new Date(now + 60_000) }, now), "Revoked");
  assert.equal(consentDisplayStatus({ status: "Active", revoked_at: null, expires_at: new Date(now - 1) }, now), "Expired");
  assert.equal(consentDisplayStatus({ status: "Expired", revoked_at: null, expires_at: new Date(now + 60_000) }, now), "Expired");
  assert.equal(consentDisplayStatus({ status: "Active", revoked_at: null, expires_at: null }, now), "Expired");
});

test("upload validation checks extension, signature, type and 10 MB limit", () => {
  const pdf = Buffer.from("%PDF-1.7 test file");
  assert.equal(validateMedicalDocument({ buffer: pdf, contentType: "application/pdf", originalName: "report.pdf" }), null);
  assert.match(validateMedicalDocument({ buffer: pdf, contentType: "application/pdf", originalName: "report.png" }) || "", /extension/);
  assert.match(validateMedicalDocument({ buffer: Buffer.from("not a PDF"), contentType: "application/pdf", originalName: "report.pdf" }) || "", /content/);
  assert.match(validateMedicalDocument({ buffer: Buffer.alloc(10 * 1024 * 1024 + 1), contentType: "application/pdf", originalName: "report.pdf" }) || "", /10 MB/);
});

test("access audit writes both authorization result and facility scope", async () => {
  const calls: unknown[][] = [];
  const client = { query: async (...args: unknown[]) => { calls.push(args); return { rowCount: 1, rows: [] }; } };
  await writeMedicalRecordAudit(client as never, 22, 91, "FAC-A", "DOWNLOAD_MEDICAL_RECORD", "Denied", true, "active_record_consent_required");
  assert.equal(calls.length, 1);
  assert.match(String(calls[0][0]), /INSERT INTO sehatlink\.audit_log/);
  assert.deepEqual(calls[0][1], [22, "DOWNLOAD_MEDICAL_RECORD", "91", "Denied", "facility_id=FAC-A; reason=active_record_consent_required", true]);
});

test("unknown and cross-facility records cannot be authorized for download", () => {
  assert.equal(resolveHospitalRecordAccess({ recordExists: false, verifiedLink: true, sourceType: "Hospital", sourceFacilityId: "FAC-A", facilityId: "FAC-A", activeConsent: null }).allowed, false);
  assert.equal(resolveHospitalRecordAccess({ recordExists: true, verifiedLink: true, sourceType: "Hospital", sourceFacilityId: "FAC-A", facilityId: "FAC-B", activeConsent: null }).allowed, false);
});

test("record authorization can use active patient consent without a hospital link", async () => {
  const calls: unknown[][] = [];
  const client = { query: async (...args: unknown[]) => {
    calls.push(args);
    if (calls.length === 1) return { rowCount: 1, rows: [{ record_id: 7, patient_id: 12, source_type: "Patient", source_facility_id: null, patient_active: true }] };
    if (calls.length === 2) return { rowCount: 0, rows: [] };
    return { rowCount: 1, rows: [{ consent_id: 4 }] };
  } };
  const result = await authorizeHospitalRecord(client as never, 7, "FAC-A", true);
  assert.equal(result.decision.allowed, true);
  assert.equal(calls.length, 3);
  assert.deepEqual(calls[1][1], [12, "FAC-A", true]);
});

test("revoked and expired consents are not selected for hospital file authorization", async () => {
  for (const state of ["revoked", "expired", "wrong_facility"]) {
    const calls: unknown[][] = [];
    const client = { query: async (...args: unknown[]) => {
      calls.push(args);
      if (calls.length === 1) return { rowCount: 1, rows: [{ record_id: 7, patient_id: 12, source_type: "Patient", source_facility_id: null, patient_active: true }] };
      if (calls.length === 2) return { rowCount: 1, rows: [{ link_id: 8 }] };
      return { rowCount: 0, rows: [] };
    } };
    const result = await authorizeHospitalRecord(client as never, 7, "FAC-A", true);
    assert.deepEqual(result.decision, { allowed: false, reason: "active_record_consent_required" }, state);
    assert.match(String(calls[2][0]), /c\.status = 'Active'/);
    assert.match(String(calls[2][0]), /c\.revoked_at IS NULL/);
    assert.match(String(calls[2][0]), /c\.expires_at IS NOT NULL AND c\.expires_at > NOW\(\)/);
    assert.deepEqual(calls[2][1], [7, 12, "FAC-A", true]);
  }
});
