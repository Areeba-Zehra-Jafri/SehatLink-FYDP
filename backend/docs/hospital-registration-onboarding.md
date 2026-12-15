# Hospital Registration, Manual Verification & Administrator Onboarding

This document describes Phase 1 of the SehatLink Hospital Portal onboarding architecture: public facility registration, private regulatory document storage, restricted `SYSTEM_ADMIN` manual verification, email notifications, and single-use `HOSPITAL_ADMIN` invitation activation.

## 1. Database Migration Instructions

> **Important:** Per project database rules, migrations are **not** run automatically against the shared Azure PostgreSQL database. Review and apply `002_hospital_registration.sql` explicitly as `sehatlink_owner` (after `001_patient_auth_vault.sql` has been applied).

### Objects Created (`backend/migrations/002_hospital_registration.sql`)
- `sehatlink.registered_facility_seq` — sequence used to generate deterministic `REG-000001` IDs when an approved facility is not already in `sehatlink.healthcare_facility`.
- `sehatlink.hospital_application` — stores facility particulars, SHCC regulatory submission (`Regular License`, `Provisional License`, or `Applied / Awaiting License`), CMO/PMDC medical oversight details, authorized representative contact & OTP verification timestamps, **independent** `shcc_verification_*` and `pmdc_verification_*` columns, overall status (`Draft`, `Pending Review`, `Under Verification`, `Additional Information Required`, `Approved`, `Rejected`, `Invitation Sent`, `Activated`), SHA-256 `access_token_hash`, and facility resolution (`link` vs `create`).
  - Partial unique indexes (`hospital_application_active_shcc_idx`, `hospital_application_active_identity_idx`) prevent duplicate active applications for the same normalized SHCC registration number or normalized `(facility_name, city)`.
- `sehatlink.hospital_application_document` — metadata and private Azure Blob Storage references (`hospital-applications/<uuid>`) with `public_id` UUIDs, SHA-256 file checksums, and `superseded_at` tracking when documents are replaced during `Additional Information Required`.
- `sehatlink.hospital_application_event` — immutable event log and internal reviewer notes (never exposed to public applicants).
- `sehatlink.hospital_admin_invitation` — single-use administrator activation invitations storing only `token_hash` (SHA-256), expiration timestamp, `consumed_at`, and `revoked_at`, with a partial unique index ensuring at most one open invitation per application.

### Applying the Migration

```powershell
psql "host=<DB_HOST> port=5432 dbname=sehatlink user=sehatlink_owner sslmode=verify-full sslrootcert=<PATH_TO_CA>" -f backend/migrations/002_hospital_registration.sql
```

### Provisioning an Internal Reviewer (`SYSTEM_ADMIN`)

To create an authorized `SYSTEM_ADMIN` reviewer account in a local or approved development database:

```powershell
cd backend
npm run provision:system-admin
```

## 2. Environment Variables

Configure in `backend/.env` (never commit secrets):

| Variable | Purpose |
| --- | --- |
| `WEB_ORIGINS` | Comma-separated allowed CORS origins (e.g. `http://localhost:5173,http://localhost:5174,http://localhost:3000`). |
| `PORTAL_BASE_URL` | Base URL of the hospital portal used in review, status, and activation email links (default `http://localhost:5174`). |
| `VERIFICATION_TEAM_EMAIL` | Internal SehatLink email address notified whenever a hospital submits or resubmits an application. |
| `HOSPITAL_INVITATION_TTL_HOURS` | Expiration window in hours for single-use administrator invitations (default `72`). |
| `AZURE_STORAGE_CONNECTION_STRING` | Private Azure Storage connection string. Public container access must be disabled. |
| `AZURE_STORAGE_CONTAINER_NAME` | Existing private container (`medical-records`); registration documents are isolated under `hospital-applications/<uuid>`. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_APP_PASSWORD`, `SMTP_FROM_EMAIL`, `SMTP_FROM_NAME` | Existing Nodemailer SMTP configuration. |

Configure in `hospital-portal/.env`:

| Variable | Purpose |
| --- | --- |
| `VITE_API_URL` | Backend API base URL (e.g. `http://localhost:5000/api`). |

## 3. API Endpoints

### Public Registration & Activation (`/api/hospital-registration`)
- `POST /applications` — Validate facility, SHCC, PMDC & representative fields, block duplicates, create `Draft` application, return `{ reference_no, access_token }`.
- `GET /applications/:ref` — Read applicant-safe status, submitted fields, documents, and applicant-facing reviewer request/rejection reason (`x-application-token` header required).
- `PUT /applications/:ref` — Update application fields while status is `Draft` or `Additional Information Required`.
- `POST /applications/:ref/email-verification/request` — Send 6-digit OTP to representative email.
- `POST /applications/:ref/email-verification/confirm` — Confirm 6-digit OTP for representative email.
- `POST /applications/:ref/documents?document_type=...` — Validate size, MIME, extension and magic-byte file signature; store in private Azure Blob Storage (`SHCC_CERTIFICATE`, `PMDC_CERTIFICATE`, `AUTHORIZATION_PROOF`, `LOGO`, `SUPPORTING`).
- `DELETE /applications/:ref/documents/:documentId` — Remove/supersede a document while editable.
- `POST /applications/:ref/submit` — Verify email + mandatory documents, transition `Draft | Additional Information Required -> Pending Review`, notify verification team (without sensitive attachments) and applicant.
- `POST /invitations/inspect` — Validate single-use, unexpired administrator invitation token.
- `POST /invitations/activate` — Transactionally resolve `healthcare_facility` (link existing or create new without duplicating), create `app_user` (`HOSPITAL_ADMIN`) and `hospital_staff` (`is_authorized = true`), consume invitation, mark application `Activated`, and record `audit_log`.

### Internal Verification Console (`/api/system-admin/hospital-applications`, `SYSTEM_ADMIN` only)
- `GET /` — Paginated queue with status filter, search, sort, and per-status counts.
- `GET /facility-search?q=...` — Search existing `healthcare_facility` rows and check whether an active `HOSPITAL_ADMIN` already exists.
- `GET /:ref` — Full application details, documents (including SHA-256 checksums and superseded history), verification findings, invitations, candidate directory matches, and internal event timeline.
- `POST /:ref/start-verification` — Transition `Pending Review -> Under Verification`.
- `PUT /:ref/verification/:kind` (`shcc` | `pmdc`) — Record independent verification result (`Pending`, `Verified`, `Not Verified`, `Discrepancy`), source, date, and notes.
- `POST /:ref/notes` — Append private internal reviewer note.
- `POST /:ref/request-info` — Transition to `Additional Information Required` and email applicant.
- `POST /:ref/approve` — Validate verification findings (or mandatory supervisor override reason) and facility resolution, transition `Under Verification -> Approved`, and email applicant.
- `POST /:ref/reject` — Require rejection reason, revoke any open invitation, transition to `Rejected`, and email applicant.
- `POST /:ref/invitation` — Issue or reissue single-use hashed invitation token and email activation link to verified representative address.
- `GET /:ref/documents/:documentId` — Stream private document from Azure Blob Storage with `Content-Security-Policy: default-src 'none'; sandbox` and `X-Content-Type-Options: nosniff`, recording access in `audit_log`.
