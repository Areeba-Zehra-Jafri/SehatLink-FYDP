import assert from "node:assert/strict";
import test from "node:test";
import { appClientForRequest, authCookieNames } from "../src/middleware/auth.middleware";

const request = (headers: Record<string, string>) => ({
  header: (name: string) => headers[name.toLowerCase()],
}) as never;

test("patient and hospital origins resolve separate auth and CSRF cookie names", () => {
  const previousPatient = process.env.PATIENT_WEB_ORIGINS;
  const previousHospital = process.env.HOSPITAL_WEB_ORIGINS;
  process.env.PATIENT_WEB_ORIGINS = "https://patient.example.test";
  process.env.HOSPITAL_WEB_ORIGINS = "https://hospital.example.test";
  try {
    const patientRequest = request({ origin: "https://patient.example.test" });
    const hospitalRequest = request({ origin: "https://hospital.example.test" });
    assert.equal(appClientForRequest(patientRequest), "patient");
    assert.deepEqual(authCookieNames(patientRequest), {
      access: "sehatlink_patient_access",
      refresh: "sehatlink_patient_refresh",
      csrf: "sehatlink_patient_csrf",
    });
    assert.equal(appClientForRequest(hospitalRequest), "hospital");
    assert.deepEqual(authCookieNames(hospitalRequest), {
      access: "sehatlink_hospital_access",
      refresh: "sehatlink_hospital_refresh",
      csrf: "sehatlink_hospital_csrf",
    });
    assert.equal(appClientForRequest(request({ origin: "https://hospital.example.test", "x-sehatlink-client": "patient" })), "hospital");
  } finally {
    if (previousPatient === undefined) delete process.env.PATIENT_WEB_ORIGINS;
    else process.env.PATIENT_WEB_ORIGINS = previousPatient;
    if (previousHospital === undefined) delete process.env.HOSPITAL_WEB_ORIGINS;
    else process.env.HOSPITAL_WEB_ORIGINS = previousHospital;
  }
});
