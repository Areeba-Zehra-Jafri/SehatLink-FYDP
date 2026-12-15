import assert from "node:assert/strict";
import test from "node:test";
import {
  APPLICATION_STATUSES,
  REFERENCE_PATTERN,
  applicationCreateSchema,
  canTransition,
  hashToken,
  newOpaqueToken,
  newReferenceNumber,
  tokenMatches,
  validateApplicationDocument,
} from "../src/services/hospital-application";

const basePayload = {
  facility_name: "Al-Shifa Specialized Hospital",
  facility_type: "Hospital",
  address: "Block 6, Gulshan-e-Iqbal, Main University Road",
  city: "Karachi",
  district: "Karachi East",
  province: "Sindh",
  phone: "+92 21 34981234",
  email: "info@alshifa-example.org.pk",
  website: "https://alshifa-example.org.pk",
  latitude: 24.9204,
  longitude: 67.0924,
  shcc_number: "SHCC-REG-2026-0912",
  shcc_license_category: "Secondary Care Hospital",
  shcc_license_status: "Regular License" as const,
  shcc_issue_date: "2025-02-01",
  shcc_expiry_date: "2028-02-01",
  cmo_name: "Dr. Kamran Qureshi",
  cmo_designation: "Medical Superintendent",
  pmdc_number: "51234-S",
  cmo_phone: "+92 300 2345678",
  cmo_email: "ms@alshifa-example.org.pk",
  rep_name: "Sanaullah Khan",
  rep_designation: "Director Hospital Operations",
  rep_email: "sanaullah.khan@alshifa-example.org.pk",
  rep_phone: "+92 321 8765432",
  accept_terms: true as const,
};

test("application schema distinguishes SHCC licenses from application receipts", () => {
  const validLicense = applicationCreateSchema.safeParse(basePayload);
  assert.equal(validLicense.success, true);

  const invalidReceiptWithDates = applicationCreateSchema.safeParse({
    ...basePayload,
    shcc_license_status: "Applied / Awaiting License",
    shcc_issue_date: "2025-05-01",
    shcc_expiry_date: "2027-05-01",
  });
  assert.equal(invalidReceiptWithDates.success, false);

  const validReceipt = applicationCreateSchema.safeParse({
    ...basePayload,
    shcc_license_status: "Applied / Awaiting License",
    shcc_issue_date: null,
    shcc_expiry_date: null,
  });
  assert.equal(validReceipt.success, true);

  const halfCoords = applicationCreateSchema.safeParse({
    ...basePayload,
    longitude: null,
  });
  assert.equal(halfCoords.success, false);
});

test("status transition table enforces valid workflow transitions and blocks terminal state exits", () => {
  assert.equal(canTransition("Draft", "Pending Review"), true);
  assert.equal(canTransition("Draft", "Approved"), false);
  assert.equal(canTransition("Pending Review", "Under Verification"), true);
  assert.equal(canTransition("Pending Review", "Approved"), false);
  assert.equal(canTransition("Under Verification", "Additional Information Required"), true);
  assert.equal(canTransition("Additional Information Required", "Pending Review"), true);
  assert.equal(canTransition("Under Verification", "Approved"), true);
  assert.equal(canTransition("Approved", "Invitation Sent"), true);
  assert.equal(canTransition("Invitation Sent", "Activated"), true);
  for (const target of APPLICATION_STATUSES) {
    assert.equal(canTransition("Activated", target), false);
    assert.equal(canTransition("Rejected", target), false);
  }
});

test("document validation enforces MIME type, extension, magic bytes and per-slot size limits", () => {
  const pdf = Buffer.from("%PDF-1.7 synthetic certificate");
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]);

  assert.equal(validateApplicationDocument("SHCC_CERTIFICATE", pdf, "application/pdf", "shcc-license.pdf"), null);
  assert.equal(validateApplicationDocument("LOGO", png, "image/png", "logo.png"), null);

  // Logo cannot be PDF or > 2 MB
  assert.match(validateApplicationDocument("LOGO", pdf, "application/pdf", "logo.pdf") || "", /JPEG, PNG/i);
  assert.match(
    validateApplicationDocument("LOGO", Buffer.alloc(2 * 1024 * 1024 + 10, 1), "image/png", "big.png") || "",
    /2 MB limit/i,
  );

  // Oversized 10 MB+ certificate rejected
  assert.match(
    validateApplicationDocument("PMDC_CERTIFICATE", Buffer.alloc(10 * 1024 * 1024 + 1, 1), "application/pdf", "pmdc.pdf") || "",
    /10 MB limit/i,
  );

  // Extension spoofing / signature mismatch rejected
  assert.match(
    validateApplicationDocument("PMDC_CERTIFICATE", Buffer.from("<html>script</html>"), "application/pdf", "pmdc.pdf") || "",
    /content does not match/i,
  );
  assert.match(
    validateApplicationDocument("PMDC_CERTIFICATE", pdf, "application/pdf", "pmdc.exe") || "",
    /extension does not match/i,
  );
});

test("opaque tokens and references are unguessable and verified by SHA-256 hash", () => {
  const ref = newReferenceNumber(2026);
  assert.match(ref, REFERENCE_PATTERN);

  const token = newOpaqueToken();
  const digest = hashToken(token);
  assert.equal(tokenMatches(token, digest), true);
  assert.equal(tokenMatches(`${token}x`, digest), false);
  assert.equal(tokenMatches("short", digest), false);
});
