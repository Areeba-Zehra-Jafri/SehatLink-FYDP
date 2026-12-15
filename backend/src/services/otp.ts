import { createHmac, createHash, randomInt } from "node:crypto";
import { getJwtSecret } from "../middleware/auth.middleware";

export type EmailOtpPurpose = "verify" | "reset" | "vault_reset";

export function createOtp(): string {
  return String(randomInt(100000, 1000000));
}

/** HMAC prevents a database-only leak from making six-digit codes cheaply brute-forceable. */
export function hashOtp(code: string): Buffer {
  return createHmac("sha256", getJwtSecret()).update(`sehatlink:email-otp:v1:${code}`).digest();
}

/** Includes the former plain SHA-256 form only during the short validity window for in-flight codes. */
export function otpHashCandidates(code: string): Buffer[] {
  return [hashOtp(code), createHash("sha256").update(code).digest()];
}
