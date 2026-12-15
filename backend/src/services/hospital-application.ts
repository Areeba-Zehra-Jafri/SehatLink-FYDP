import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { validateFile } from "./blob-storage";

/* ---------- Status workflow ---------- */

export const APPLICATION_STATUSES = [
  "Draft", "Pending Review", "Under Verification", "Additional Information Required",
  "Approved", "Rejected", "Invitation Sent", "Activated",
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

/** Every status change is validated against this table on the backend. */
export const STATUS_TRANSITIONS: Record<ApplicationStatus, readonly ApplicationStatus[]> = {
  "Draft": ["Pending Review"],
  "Pending Review": ["Under Verification", "Additional Information Required", "Rejected"],
  "Under Verification": ["Additional Information Required", "Approved", "Rejected"],
  "Additional Information Required": ["Pending Review", "Rejected"],
  "Approved": ["Invitation Sent", "Rejected"],
  "Invitation Sent": ["Invitation Sent", "Activated", "Rejected"],
  "Activated": [],
  "Rejected": [],
};
export const canTransition = (from: ApplicationStatus, to: ApplicationStatus) => STATUS_TRANSITIONS[from]?.includes(to) ?? false;
/** Statuses in which the applicant may still edit or upload. */
export const APPLICANT_EDITABLE: readonly ApplicationStatus[] = ["Draft", "Additional Information Required"];

export const VERIFICATION_RESULTS = ["Pending", "Verified", "Not Verified", "Discrepancy"] as const;

/* ---------- Tokens and references ---------- */

const REF_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function newReferenceNumber(year = new Date().getFullYear()) {
  let suffix = "";
  for (let i = 0; i < 8; i++) suffix += REF_ALPHABET[randomInt(REF_ALPHABET.length)];
  return `SLH-${year}-${suffix}`;
}
export const REFERENCE_PATTERN = /^SLH-\d{4}-[A-HJKMNP-Z2-9]{8}$/;

export const newOpaqueToken = () => randomBytes(32).toString("base64url");
export const hashToken = (token: string) => createHash("sha256").update(token).digest();
export function tokenMatches(token: unknown, storedHash: Buffer | null | undefined) {
  if (typeof token !== "string" || token.length < 20 || token.length > 100 || !storedHash) return false;
  const candidate = hashToken(token);
  return candidate.length === storedHash.length && timingSafeEqual(candidate, storedHash);
}
export const invitationTtlHours = () => {
  const value = Number(process.env.HOSPITAL_INVITATION_TTL_HOURS || 72);
  return Number.isFinite(value) && value >= 1 && value <= 24 * 30 ? value : 72;
};

/* ---------- Input validation ---------- */

const text = (min: number, max: number) => z.string().trim().min(min).max(max);
const optionalText = (max: number) => z.string().trim().max(max).nullish().transform(value => value || null);
const phone = z.string().trim().regex(/^\+?[0-9()\s-]{7,30}$/, "Enter a valid phone number");
const email = z.string().trim().toLowerCase().email().max(250);
const optionalEmail = z.string().trim().toLowerCase().max(250).nullish()
  .refine(value => !value || z.string().email().safeParse(value).success, "Enter a valid email address").transform(value => value || null);
const httpUrl = z.string().trim().max(500).nullish()
  .refine(value => {
    if (!value) return true;
    try { return ["http:", "https:"].includes(new URL(value).protocol); } catch { return false; }
  }, "Website must start with http:// or https://").transform(value => value || null);
const isoDate = z.string().trim().nullish()
  .refine(value => !value || (/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))), "Use a valid date (YYYY-MM-DD)")
  .transform(value => value || null);
const coordinate = (limit: number) => z.number().finite().min(-limit).max(limit).nullish().transform(value => value ?? null);

export const LICENSE_STATUSES = ["Regular License", "Provisional License", "Applied / Awaiting License"] as const;

const applicationFields = {
  facility_name: text(3, 250),
  facility_type: text(2, 100),
  address: text(10, 1000),
  city: text(2, 100),
  district: text(2, 100),
  province: text(2, 100),
  phone,
  email,
  website: httpUrl,
  latitude: coordinate(90),
  longitude: coordinate(180),
  shcc_number: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9/\-. ]{2,79}$/, "Enter the number exactly as printed on the SHCC document"),
  shcc_license_category: text(2, 100),
  shcc_license_status: z.enum(LICENSE_STATUSES),
  shcc_issue_date: isoDate,
  shcc_expiry_date: isoDate,
  cmo_name: text(3, 150),
  cmo_designation: z.string().trim().min(2).max(150).default("Medical Superintendent"),
  pmdc_number: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9/\- ]{2,59}$/, "Enter the PMDC registration number"),
  cmo_phone: phone.nullish().transform(value => value || null),
  cmo_email: optionalEmail,
  rep_name: text(3, 150),
  rep_designation: text(2, 150),
  rep_email: email,
  rep_phone: phone,
};

function refineApplication(data: Partial<Record<keyof typeof applicationFields, unknown>>, ctx: z.RefinementCtx) {
  const issue = data.shcc_issue_date as string | null | undefined;
  const expiry = data.shcc_expiry_date as string | null | undefined;
  const status = data.shcc_license_status as string | undefined;
  const lat = data.latitude as number | null | undefined;
  const lng = data.longitude as number | null | undefined;
  if ((lat == null) !== (lng == null)) ctx.addIssue({ code: "custom", path: ["latitude"], message: "Provide both latitude and longitude, or neither" });
  if (status === "Applied / Awaiting License") {
    // An application receipt is not a license: it has no license issue/expiry dates.
    if (issue) ctx.addIssue({ code: "custom", path: ["shcc_issue_date"], message: "An application receipt has no license issue date" });
    if (expiry) ctx.addIssue({ code: "custom", path: ["shcc_expiry_date"], message: "An application receipt has no license expiry date" });
    return;
  }
  const today = new Date().toISOString().slice(0, 10);
  if (issue && issue > today) ctx.addIssue({ code: "custom", path: ["shcc_issue_date"], message: "Issue date cannot be in the future" });
  if (issue && expiry && expiry < issue) ctx.addIssue({ code: "custom", path: ["shcc_expiry_date"], message: "Expiry date must be after the issue date" });
  if (expiry && expiry < today) ctx.addIssue({ code: "custom", path: ["shcc_expiry_date"], message: "This license has expired; apply for renewal first" });
}

export const applicationUpdateSchema = z.object(applicationFields).strict().superRefine(refineApplication);
export const applicationCreateSchema = z.object({ ...applicationFields, accept_terms: z.literal(true) }).strict().superRefine(refineApplication);
export type ApplicationInput = z.infer<typeof applicationUpdateSchema>;

export const passwordSchema = z.string().min(12).max(200).refine(value => Buffer.byteLength(value, "utf8") <= 72, "Password is too long");

/* ---------- Documents ---------- */

export type DocumentType = "SHCC_CERTIFICATE" | "PMDC_CERTIFICATE" | "AUTHORIZATION_PROOF" | "SUPPORTING" | "LOGO";
export const DOCUMENT_RULES: Record<DocumentType, { label: string; required: boolean; single: boolean; maxBytes: number; types: readonly string[] }> = {
  SHCC_CERTIFICATE: { label: "SHCC certificate or application receipt", required: true, single: true, maxBytes: 10 * 1024 * 1024, types: ["application/pdf", "image/jpeg", "image/png"] },
  PMDC_CERTIFICATE: { label: "PMDC certificate", required: true, single: true, maxBytes: 10 * 1024 * 1024, types: ["application/pdf", "image/jpeg", "image/png"] },
  AUTHORIZATION_PROOF: { label: "Proof of representative authorization", required: true, single: true, maxBytes: 10 * 1024 * 1024, types: ["application/pdf", "image/jpeg", "image/png"] },
  SUPPORTING: { label: "Additional supporting document", required: false, single: false, maxBytes: 10 * 1024 * 1024, types: ["application/pdf", "image/jpeg", "image/png"] },
  LOGO: { label: "Hospital logo", required: false, single: true, maxBytes: 2 * 1024 * 1024, types: ["image/jpeg", "image/png"] },
};
export const MAX_SUPPORTING_DOCUMENTS = 5;
export const isDocumentType = (value: unknown): value is DocumentType => typeof value === "string" && Object.hasOwn(DOCUMENT_RULES, value);

const EXTENSIONS: Record<string, string[]> = { "application/pdf": ["pdf"], "image/jpeg": ["jpg", "jpeg"], "image/png": ["png"] };

/** Returns an error message, or null when the file is acceptable. Checks size, MIME, extension and signature. */
export function validateApplicationDocument(type: DocumentType, bytes: Buffer, contentType: string, fileName: string): string | null {
  const rule = DOCUMENT_RULES[type];
  if (!rule.types.includes(contentType)) return `${rule.label}: only ${rule.types.map(t => t.split("/")[1].toUpperCase()).join(", ")} files are accepted.`;
  if (!bytes.length) return "The uploaded file is empty.";
  if (bytes.length > rule.maxBytes) return `The file exceeds the ${Math.round(rule.maxBytes / 1024 / 1024)} MB limit.`;
  const safeName = fileName.split(/[\\/]/).pop() ?? "";
  if (!safeName || safeName.length > 250 || /[\r\n\0]/.test(safeName)) return "The file name is invalid.";
  const extension = safeName.split(".").pop()?.toLowerCase() ?? "";
  if (!EXTENSIONS[contentType]?.includes(extension)) return "The file extension does not match its content type.";
  if (!validateFile(bytes, contentType)) return "The file content does not match its declared type.";
  return null;
}
export const sha256Hex = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

/* ---------- Duplicate-detection helpers (mirror the generated DB columns) ---------- */
export const normalizeShcc = (value: string) => value.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
export const normalizeName = (value: string) => value.replace(/[^A-Za-z0-9]/g, "").toLowerCase();
