# SehatLink database migration order

The checked-in schema snapshot is the base schema. The following application features require the pending migrations in order:

1. `001_patient_auth_vault.sql` — patient vault sessions, hospital access requests, notifications, and the patient record blob reference used by the Phase 3 routes.
2. `002_hospital_registration.sql` — hospital registration and administrator onboarding. It requires migration 001.
3. `003_hospital_administration_ops.sql` — facility operations, staff permissions (including `RECORDS_VIEW`, `RECORDS_UPLOAD`, and `RECORDS_DOWNLOAD`), and Phase 2 administration fields. It requires the core schema and migration 001; it is independent of 002, but run after 002 for the complete portal.

Phase 3 reuses the existing `medical_record`, `consent`, `consent_record`, `hospital_patient_link`, `hospital_access_request`, and `audit_log` structures.

4. `004_referral_management.sql` â€” referral Draft/Completed statuses, urgency, clinical summary, receiving-doctor link, and referral-specific private attachment metadata. It depends on the base schema and migrations 001â€“003 (in particular the Phase 2 `hospital_staff` permissions and Phase 3 application environment). It is additive and preserves existing `Created` referrals.

Apply pending migrations only through the approved database process and in numeric order. Do not treat repository SQL files as already applied.

5. 005_patient_share_id.sql — assigns each activated Medical Vault a permanent random Share ID for cross-hospital access requests. The ID identifies an account only; record access still requires patient-approved consent.

6. `006_patient_referral_id.sql` � adds permanent SehatLink Patient IDs used for referral lookup.
7. `007_operational_status_only.sql` � replaces numeric operational capacity figures with categorical ICU status and removes stored bed-count columns. This intentionally deletes historical numeric capacity values.
8. `008_secure_medical_record_number.sql` � assigns each medical record a random UUID public number while preserving internal relational IDs.
