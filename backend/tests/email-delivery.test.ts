import test from "node:test";
import assert from "node:assert/strict";
import { emailOtpDeliveryMode, renderOtpEmail } from "../src/services/email-delivery";
import { createOtp, hashOtp, otpHashCandidates } from "../src/services/otp";

const smtpKeys = ["SMTP_HOST", "SMTP_PORT", "SMTP_SECURE", "SMTP_USER", "SMTP_APP_PASSWORD", "SMTP_FROM_EMAIL", "SMTP_FROM_NAME"];
function preserveEnv(keys: string[]) {
  const old = new Map(keys.map(key => [key, process.env[key]]));
  return () => { for (const [key, value] of old) value === undefined ? delete process.env[key] : process.env[key] = value; };
}

test("synthetic OTP delivery is available only in non-production without SMTP credentials", () => {
  const restore = preserveEnv([...smtpKeys, "NODE_ENV", "APP_DATA_MODE"]);
  try {
    process.env.NODE_ENV = "development";
    process.env.APP_DATA_MODE = "synthetic";
    for (const key of smtpKeys) delete process.env[key];
    assert.equal(emailOtpDeliveryMode(), "development");
    process.env.SMTP_USER = "sehatlink@example.test";
    assert.equal(emailOtpDeliveryMode(), "unavailable");
    process.env.SMTP_APP_PASSWORD = "test-only-app-password";
    assert.equal(emailOtpDeliveryMode(), "smtp");
    process.env.NODE_ENV = "production";
    for (const key of smtpKeys) delete process.env[key];
    assert.equal(emailOtpDeliveryMode(), "unavailable");
  } finally { restore(); }
});

test("OTP codes are six digits and stored as a keyed HMAC", () => {
  const restore = preserveEnv(["JWT_SECRET"]);
  try {
    process.env.JWT_SECRET = "test-only-sealing-secret-that-is-long-enough";
    const code = createOtp();
    assert.match(code, /^\d{6}$/);
    const hmac = hashOtp(code);
    const candidates = otpHashCandidates(code);
    assert.deepEqual(candidates[0], hmac);
    assert.notDeepEqual(hmac, candidates[1]);
  } finally { restore(); }
});

test("SehatLink email template is branded, time-limited, and escapes the recipient name", () => {
  const email = renderOtpEmail({ code: "123456", purpose: "verify", recipientName: "<script>alert(1)</script>" });
  assert.equal(email.subject, "Verify your SehatLink account");
  assert.match(email.html, /SehatLink/);
  assert.match(email.html, /123456/);
  assert.match(email.html, /expires in 5 minutes/i);
  assert.doesNotMatch(email.html, /<script>/);
  assert.match(email.text, /expires in 5 minutes/i);
});
