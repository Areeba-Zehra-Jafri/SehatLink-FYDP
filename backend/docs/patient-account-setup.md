# Patient account and Vault setup

This change extends the existing backend and existing Azure PostgreSQL database. It does not add a backend or create a database. No schema migration has been applied to Azure in this work.

## Local configuration

1. Keep the current backend `.env` connection values private. Copy the updated `backend/.env.example` to `backend/.env`, then use the existing Azure connection and verified SSL CA settings. The frontend uses only `VITE_API_URL`; it has no PostgreSQL settings.
2. Set `JWT_SECRET` to a cryptographically random value of at least 32 characters. Keep it in backend environment/secret storage, never in a `VITE_` variable.
3. Set `APP_DATA_MODE=synthetic` and `NODE_ENV=development` for synthetic registrations. Only synthetic non-production responses expose test verification codes.
4. Set `WEB_ORIGINS` to exact website origins. For production, use HTTPS on a same-site website/API setup so HttpOnly cookies, SameSite and CSRF work as intended.
5. Generate two independent random 32-byte values, Base64 encode them, and set `IDENTITY_ENCRYPTION_KEY` and `IDENTITY_LOOKUP_KEY`. Keep them in a secret manager. Losing the encryption key makes stored CNIC values unrecoverable; changing either key requires a reviewed rotation migration.
6. Copy `patient-website/.env.example` to `patient-website/.env`. Set `VITE_API_URL` to the backend API base. No DB host, user or password belongs in the website environment.

Example key creation in PowerShell (run twice and store results in the backend secret store):

```powershell
[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
```

## Google sign-in

- Create a Google OAuth web client in the project owner's Google Cloud account; configure authorized JavaScript origins for the deployed patient website.
- Set its client ID in both `GOOGLE_CLIENT_IDS` on the backend and `VITE_GOOGLE_CLIENT_ID` on the website. `GOOGLE_CLIENT_IDS` accepts comma-separated client IDs for multiple apps.
- Do not set a client secret in the browser. The current browser flow uses Google Identity Services ID tokens; the backend checks audience, issuer, expiry, email verification and nonce through Google's token verification endpoint.
- Native mobile Google authorization is not integrated here. Add an approved React Native identity SDK and nonce/PKCE handling before enabling the mobile UI.

## Gmail SMTP email and verification codes

The backend uses Nodemailer with Gmail SMTP for registration verification, password recovery, and Medical Vault PIN recovery. No database migration is needed; the existing `account_verification_challenge` table stores HMAC-protected codes, expiry, and attempt counts.

1. In the dedicated SehatLink Google account, enable 2-Step Verification and create an App Password for mail. A regular Gmail password will not work; wait until the App Password is available before setting SMTP credentials.
2. Add these values to the backend secret store or untracked `backend/.env` only:

   ```dotenv
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=465
   SMTP_SECURE=true
   SMTP_USER=sehatlink-account@gmail.com
   SMTP_APP_PASSWORD=GOOGLE_APP_PASSWORD
   SMTP_FROM_EMAIL=sehatlink-account@gmail.com
   SMTP_FROM_NAME=SehatLink
   ```

   Port 465 uses implicit TLS. For port 587, use `SMTP_SECURE=false` to negotiate STARTTLS. Remove spaces from the App Password or let the backend normalize them. Never put SMTP credentials in the patient website environment, source control, or chat.
3. Restart the backend. Once both SMTP username and App Password are present, verification codes are sent by email and are never included in API responses. A partial SMTP credential configuration fails closed; it does not fall back to returning development codes.
4. For local synthetic development only, leave `SMTP_USER`, `SMTP_APP_PASSWORD`, and `SMTP_FROM_EMAIL` unset, set `NODE_ENV=development` and `APP_DATA_MODE=synthetic`, and use the development code returned by the API. This fallback is disabled in production.

Codes expire after five minutes, can be resent after 60 seconds, are HMAC-SHA256 protected using the existing `JWT_SECRET`, and allow at most 10 verification attempts. A new request invalidates the previous code. The backend does not log codes or SMTP passwords. Mobile-number SMS verification remains unavailable until a separate SMS provider is configured.

## Private Azure Blob Storage

- Create/use a private Blob container in the project storage account. Public container access must remain disabled.
- Configure `AZURE_STORAGE_CONNECTION_STRING` and `AZURE_STORAGE_CONTAINER_NAME=medical-records` in `backend/.env` (or the backend secret store). Reuse the existing `sehatlinkfiles` storage account and existing `medical-records` container; the application never creates either one.
- Keep the connection string in the backend secret store only. Do not put it in the website environment, source control, logs or chat. The backend uses the official Azure Storage SDK and rejects a container configured for public access.
- Malware scanning is not integrated. Do not upload real medical documents. Add a scanning/quarantine step before use with real health data.
- The backend transfers files through an authorization check; it does not return public blob URLs. Upload uses server-generated private blob references and verifies PDF/JPEG/PNG signatures with a 10 MiB limit. Patient upload and viewing continue to require an authenticated patient and an unlocked Medical Vault session.
- To check configured storage safely, run `npm run check:blob-storage` from `backend`. It reads the existing container properties only, creates no container or blob, and prints no credentials. It requires permission to read container properties.

## Azure PostgreSQL migration

The checked-in migration is `backend/migrations/001_patient_auth_vault.sql`. It creates auth sessions, verification challenges, Google identities, patient security/terms rows, Vault state/sessions, access requests, request-record links and notifications. It grants only the needed new-table rights to the existing `sehatlink_app` role. It also uses `ADD COLUMN IF NOT EXISTS` for `medical_record.blob_reference`; the live schema inspection already found this column, so it is a no-op on that database.

Run it only through pgAdmin while connected to the existing database as the authorized `sehatlink_owner` development role, after reviewing the script and confirming the target database. Do not run it as `sehatlink_app`. In pgAdmin Query Tool:

1. Confirm the selected database is the existing SehatLink database and the connection user is `sehatlink_owner`:

   ```sql
   SELECT current_database(), current_user;
   ```

2. Open `backend/migrations/001_patient_auth_vault.sql`, review the table grants and transaction, then execute the whole file.
3. Confirm the new tables and app grants:

   ```sql
   SELECT to_regclass('sehatlink.auth_session') AS auth_session,
          to_regclass('sehatlink.patient_vault') AS patient_vault,
          to_regclass('sehatlink.hospital_access_request') AS hospital_access_request,
          to_regclass('sehatlink.notification') AS notification;

   SELECT has_table_privilege('sehatlink_app', 'sehatlink.auth_session', 'SELECT') AS app_can_read_sessions,
          has_table_privilege('sehatlink_app', 'sehatlink.patient_vault', 'UPDATE') AS app_can_update_vault;
   ```

4. Restart/reload the backend and run the tests below.

The migration is additive and transactional. Do not drop the tables or `blob_reference` to roll back after use: account/session/consent records may already exist, and the live database already had the blob-reference column before this migration. If a release must be disabled, disable the patient routes or roll forward with a corrective migration; have the database owner inspect row counts and dependencies before any manual cleanup.

For a separate read-only check of the live base-table columns and constraints, run `npx tsx scripts/inspect-account-schema.ts` from `backend`. It imports the existing `src/config/db.ts` pool and `.env`, prints catalog metadata only, and never prints connection settings or patient rows.

## Start and verify

```powershell
cd backend
npm run build
npm test
npm run dev
```

In another terminal:

```powershell
cd patient-website
npm run build
npm run dev
```

With the local backend available, run the read-only API smoke checks:

```powershell
cd backend
npm run smoke:api
```

The smoke checks confirm public guest discovery and reject unauthenticated patient/Vault/hospital calls. They deliberately do not create users or change shared Azure data.

## Scope and remaining deployment work

- The site and shared Express backend are in this checkout. No mobile app or hospital portal source is present; the API is documented for teammate integration but those clients are not claimed as integrated.
- The new patient account/vault features require the owner-run migration before they can work against Azure. It has not been executed.
- Google, email/SMS delivery, Azure Blob credentials and malware scanning are external or additional integration requirements. There is no live NADRA verification. Vault identity status remains pending until a supervised workflow explicitly changes it.
- No administrator review screen or identity-approval API is included. Keep Vault identities pending until the team defines and authorizes a documented supervised review process; CNIC entry alone must not be treated as approval.
- API rate limits are in-process for this prototype. A multi-instance deployment needs a shared rate-limit store.
- Do not use real CNICs, passwords, medical records or other patient data in this FYDP environment.
