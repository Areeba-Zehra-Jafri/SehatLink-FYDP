# Patient account and hospital integration API

The API is served by the existing Express backend under `/api`. PostgreSQL remains authoritative. The patient website and future mobile app should use the same endpoints and patient IDs. The mobile and hospital portal folders are not in this checkout, so this is the shared API contract for those teams.

## Authentication and request protections

- Website sessions use `sehatlink_access` and `sehatlink_refresh` HttpOnly cookies. Access cookies last 15 minutes; the refresh session lasts 30 days and rotates on refresh. The website never stores long-lived tokens in localStorage.
- Website state-changing requests send `x-csrf-token`, matching the readable `sehatlink_csrf` cookie. Use the same origin/site for the website and API, or configure deployment cookies and CORS deliberately.
- A mobile client sends `x-client-type: mobile`, `Authorization: Bearer <access_token>`, and stores access/refresh tokens only in platform secure storage. Send the `refresh_token` in `POST /api/auth/refresh`; session client type is bound in the database. Send `x-vault-session` for protected Vault calls and `x-vault-activity: user` only after real user interaction. Each Vault token is bound to the exact auth session that unlocked it, so another device's session cannot reuse it.
- Patient routes require the `patient` role. Hospital routes require an authorized `HOSPITAL_STAFF` or `HOSPITAL_ADMIN` account linked to one facility. Cookie-authenticated writes also require CSRF.
- Sensitive API responses use `Cache-Control: no-store`. Refreshing pages re-fetch current state; there is no push or websocket synchronization.
- Patient and hospital API requests select the `is_mock` data partition using `APP_DATA_MODE`. Set `APP_DATA_MODE=synthetic` for development and `APP_DATA_MODE=production` only after production provisioning is ready.

## Endpoint reference

Every response is JSON unless a file download is specified. Common errors are `400` invalid input, `401` missing/expired authentication, `403` insufficient role/CSRF/ownership, `404` missing or inaccessible resource, `409` duplicate/conflicting state, `423` Vault locked, `429` rate limited, and `503` migration or external configuration unavailable.

| Method and endpoint | Who can call | Body / behavior |
| --- | --- | --- |
| `POST /api/auth/register` | Guest | `{full_name,email,phone,password,confirm_password,accept_terms:true}`. Pakistani mobile is normalized to E.164; password is at least 12 chars and at most 72 UTF-8 bytes; account, patient and challenge are inserted transactionally. SMTP sends the code; only synthetic development without SMTP returns it in the response. |
| `POST /api/auth/verify-email/request` | Guest | `{email}`. Resends the registration code after a 60-second cooldown; unknown/verified addresses receive an enumeration-safe response. |
| `POST /api/auth/verify-email` | Guest | `{email,code}` six digits. Consumes a single-use five-minute challenge (maximum 10 attempts) and starts a website or mobile session. |
| `POST /api/auth/login` | Guest | `{email,password}`. Email must be verified. Returns generic credential failures. |
| `POST /api/auth/google` | Guest | `{id_token,nonce}`. Backend verifies Google issuer, audience, expiry, verified email and nonce. Linked Google users receive a session immediately. A first-time identity receives `{requires_onboarding:true,onboarding:{email,full_name}}`; submit the same verified token again with `{accept_terms:true,phone}` after onboarding. Account creation currently works only in synthetic non-production mode. Existing email match returns `409 ACCOUNT_LINK_REQUIRED`; it is never auto-linked. |
| `POST /api/auth/google/link` | Signed-in account | `{id_token,nonce,current_password}`. Google email must be verified and exactly match the signed-in account email. The website first signs in with the existing email/password, then reauthenticates to link the Google subject. |
| `POST /api/auth/refresh` | Refresh cookie, or mobile refresh token | Web cookie refresh requires CSRF. Mobile sends `{refresh_token}` and `x-client-type: mobile`; the session retains its client type. Refresh tokens rotate. |
| `POST /api/auth/logout` | Signed-in account | Empty body for web; mobile may include `{refresh_token}`. Revokes the session and its Vault sessions. |
| `GET /api/auth/me` | Signed-in account | Returns account, patient ID, verification state and Vault activation state. |
| `POST /api/auth/forgot-password` | Guest | `{email}`. Sends an enumeration-safe reset email and enforces a 60-second resend cooldown. Development may return a code only when SMTP is not configured. |
| `POST /api/auth/reset-password` | Guest | `{email,code,password}`. Requires a five-minute, single-use code with a 10-attempt limit; revokes all account and Vault sessions. |
| `POST /api/auth/verify-phone/request` | Signed-in patient | Empty body. Development returns a test code; production SMS delivery is not configured. |
| `POST /api/auth/verify-phone/confirm` | Signed-in patient | `{code}` six digits. |
| `GET /api/patients/me` | Signed-in patient | Profile fields. |
| `PATCH /api/patients/me` | Signed-in patient | Any subset of `full_name,phone,city,district,area,date_of_birth,gender,blood_group`. Empty profile strings should be omitted. A changed mobile number loses its prior verified flag. |
| `GET /api/vault/status` | Signed-in patient | Vault activation and identity review state. Does not return CNIC. |
| `POST /api/vault/activate` | Signed-in patient | `{cnic,pin,confirm_pin}`. CNIC accepts 13 digits or `12345-1234567-1`; PINs are six digits. Stores encrypted CNIC, keyed lookup digest and bcrypt PIN hash. Status starts `Pending`; this is not NADRA verification. |
| `POST /api/vault/unlock` | Signed-in patient | `{pin,device_label?}`. Five failed attempts trigger a 15-minute lock. Returns a short-lived HttpOnly vault cookie for web, or a Vault token for mobile. Idle limit is five minutes; absolute limit is one hour. |
| `POST /api/vault/lock` | Signed-in patient | Revokes this device/session Vault token without logging the patient out. |
| `POST /api/vault/activity` | Signed-in patient with unlocked Vault | Empty body. Call after a user action; background polling must not send the activity marker. |
| `POST /api/vault/change-pin` | Signed-in patient with unlocked Vault | `{current_password,new_pin,confirm_pin}`. Reauthentication and active Vault authorization are required; revokes Vault sessions. |
| `POST /api/vault/reset-pin/request` | Signed-in patient | Empty body. Requires verified account email. Sends a five-minute recovery email, with a 60-second resend cooldown; development returns a code only when SMTP is not configured. |
| `POST /api/vault/reset-pin` | Signed-in patient | `{code,current_password,new_pin,confirm_pin}`. Reauthentication plus a five-minute, single-use verified-email challenge with a 10-attempt limit; revokes all Vault sessions. |
| `GET /api/vault/records` | Signed-in patient with unlocked Vault | Lists own record metadata; no-store. |
| `POST /api/records` | Signed-in patient with unlocked Vault | `{record_title,record_category,record_date?,description?}` creates a patient-authored pending metadata row. |
| `POST /api/records/{id}/file` | Signed-in patient with unlocked Vault | Raw PDF/JPEG/PNG body, matching `Content-Type`, `X-File-Name`; max 10 MiB. File is signature checked and stored in private Azure Blob Storage. |
| `GET /api/records/{id}/file` | Signed-in patient with unlocked Vault | Streams a private, owned document through the API after each request authorization check. |
| `GET /api/hospital-links` | Signed-in patient with unlocked Vault | Own verified hospital links and local MRNs. |
| `POST /api/hospital/patients/link` | Authorized hospital staff | `{cnic,local_mrn}`. Only matches a supervised/verified Vault identity; scopes the match to staff's own facility; returns link/patient IDs but never returns CNIC or a patient search result. Five attempts per staff/IP per hour. Conflicts return `409`. |
| `POST /api/hospital/access-requests` | Authorized hospital staff | `{local_mrn,purpose,requested_scope,duration_days}`. Scope is a list of record categories; duration 1–90 days. Requires an existing verified link at that facility. Request itself grants no access and expires for response after seven days. |
| `GET /api/hospital/access-requests` | Authorized hospital staff | Lists requests for the staff member's facility only. |
| `GET /api/hospital/records` | Authorized hospital staff | Lists metadata only where the staff facility has a verified link and an active, unexpired, non-revoked consent that includes that record. |
| `GET /api/hospital/records/{id}/file` | Authorized hospital staff | Downloads only after repeating facility, verified link, record selection, active consent and expiry checks. Revocation blocks subsequent calls. Previously downloaded copies cannot be recalled. |
| `GET /api/access-requests` | Signed-in patient with unlocked Vault | Own pending and historical hospital requests. |
| `POST /api/access-requests/{id}/grant` | Signed-in patient with unlocked Vault | `{record_ids:[...]}`. Every record must belong to the patient and fit the requested category scope. Creates consent and links selected records in a transaction. |
| `POST /api/access-requests/{id}/decline` | Signed-in patient | Optional `{note}`; does not grant access. |
| `GET /api/consents` | Signed-in patient | Own permission summaries. Does not expose clinical record contents and remains available when the Vault is locked. |
| `POST /api/consents` | Signed-in patient with unlocked Vault | Patient-initiated sharing: `{recipient_facility_id,purpose,duration_days,record_ids}`. |
| `PATCH /api/consents/{id}/revoke` | Signed-in patient | No Vault PIN needed. Revocation is enforced on every hospital read/download authorization. |
| `GET /api/notifications` | Signed-in patient | Latest 100 account notifications; clients re-fetch when opened/focused. |
| `PATCH /api/notifications/{id}/read` | Signed-in patient | Marks an owned notification read. |
| `GET /api/referrals` | Signed-in patient | Existing patient referral history. |
| `GET /api/hospital/referrals` | Authorized hospital staff | Existing facility-scoped referral list. |

### Synthetic examples

```http
POST /api/auth/register
Content-Type: application/json

{"full_name":"Demo Patient","email":"demo@example.test","phone":"03001234567","password":"Synthetic-only-Password-42","confirm_password":"Synthetic-only-Password-42","accept_terms":true}
```

```http
POST /api/hospital/access-requests
Authorization: Bearer <short-lived-staff-access-token>
Content-Type: application/json

{"local_mrn":"DEMO-1042","purpose":"Review recent laboratory results","requested_scope":["Lab Report"],"duration_days":14}
```

The hospital must first create a verified link through the supervised workflow. No real identity or clinical record should be used for these examples.

## TypeScript integration shapes

```ts
export type AccessRequest = {
  request_id: number;
  patient_id?: number; // returned only to the authorized requesting facility
  facility_id: string;
  facility_name?: string;
  purpose: string;
  requested_scope: Array<"Prescription" | "Lab Report" | "Medical Report" | "Discharge Summary" | "Other">;
  requested_duration_days: number;
  status: "Pending" | "Granted" | "Declined" | "Expired" | "Cancelled";
  expires_at: string;
};

export type ConsentPermission = {
  consent_id: number;
  recipient_facility_id: string;
  status: "Active" | "Revoked" | "Expired";
  granted_at: string;
  expires_at: string;
};

export type MobileSession = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
};
```

## Integration boundaries

- The current checkout contains only the patient website. No actual mobile or hospital frontend has been integrated or tested here.
- Gmail SMTP email delivery is implemented and requires the configured Google App Password. Development codes are never returned when SMTP is configured or when `NODE_ENV=production` or `APP_DATA_MODE=production`. SMS delivery is not configured.
- Google sign-in requires Google OAuth client configuration and outbound backend access to Google's token verification endpoint. GIS web sign-in is implemented; a native mobile authorization-code/PKCE adapter still needs to be added by the mobile integration.
- Push notifications, websockets, appointments and live HMIS/FHIR are not implemented. UI refreshes from PostgreSQL-backed APIs; no real-time delivery is claimed.
- Azure Blob access must be configured with `AZURE_STORAGE_CONNECTION_STRING` and the existing private container name before synthetic document upload can be exercised. Run `npm run check:blob-storage` for a read-only connectivity check. Malware scanning is not implemented.
- Hospital matching is available only after a Vault identity is marked `Supervised` or `Verified` by a future authorized review workflow. No administrator review screen or API exists yet; CNIC entry alone never marks it verified.
