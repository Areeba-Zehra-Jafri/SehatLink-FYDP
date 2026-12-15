import assert from "node:assert/strict";
import test from "node:test";
import { referralFacilityRole, validateReferralTransition, writeReferralAudit } from "../src/services/referral-workflow";
import { validateMedicalDocument } from "../src/services/medical-record-storage.service";

test("referral lifecycle permits only the correct party and forward transitions", () => {
  assert.equal(validateReferralTransition("Draft", "Submitted", "SENDER"), null);
  assert.equal(validateReferralTransition("Submitted", "Received", "RECEIVER"), null);
  assert.equal(validateReferralTransition("Under Review", "Accepted", "RECEIVER"), null);
  assert.equal(validateReferralTransition("Accepted", "Completed", "RECEIVER"), null);
  assert.equal(validateReferralTransition("Submitted", "Received", "SENDER"), "Hospital cannot perform this action");
  assert.equal(validateReferralTransition("Rejected", "Accepted", "RECEIVER"), "Invalid status transition");
  assert.equal(validateReferralTransition("Completed", "Under Review", "RECEIVER"), "Invalid status transition");
});

test("rejection requires a non-empty reason", () => {
  assert.equal(validateReferralTransition("Under Review", "Rejected", "RECEIVER"), "Rejection reason is required");
  assert.equal(validateReferralTransition("Under Review", "Rejected", "RECEIVER", "  "), "Rejection reason is required");
  assert.equal(validateReferralTransition("Under Review", "Rejected", "RECEIVER", "Not clinically appropriate"), null);
});

test("facility visibility is limited to sender and submitted-or-later receiver", () => {
  assert.equal(referralFacilityRole("A", "A", "B", "Draft"), "SENDER");
  assert.equal(referralFacilityRole("B", "A", "B", "Draft"), null);
  assert.equal(referralFacilityRole("B", "A", "B", "Submitted"), "RECEIVER");
  assert.equal(referralFacilityRole("C", "A", "B", "Submitted"), null);
});

test("referral audit writer records actor, action, referral, outcome and mock scope", async () => {
  let captured: { sql: string; values: unknown[] } | undefined;
  await writeReferralAudit({ query: async (sql, values) => { captured = { sql, values }; } }, 47, "DOWNLOAD_REFERRAL_ATTACHMENT", 13, true, "Denied", "not shared");
  assert.match(captured!.sql, /INSERT INTO sehatlink\.audit_log/);
  assert.deepEqual(captured!.values, [47, "DOWNLOAD_REFERRAL_ATTACHMENT", "13", "Denied", "not shared", true]);
});

test("referral attachments require allowed extension, MIME type and matching signature", () => {
  const pdf = Buffer.from("%PDF-1.7\nexample");
  assert.equal(validateMedicalDocument({ buffer: pdf, contentType: "application/pdf", originalName: "summary.pdf" }), null);
  assert.notEqual(validateMedicalDocument({ buffer: pdf, contentType: "image/png", originalName: "summary.png" }), null);
  assert.notEqual(validateMedicalDocument({ buffer: pdf, contentType: "application/pdf", originalName: "summary.exe" }), null);
  assert.notEqual(validateMedicalDocument({ buffer: Buffer.alloc(0), contentType: "application/pdf", originalName: "empty.pdf" }), null);
});
