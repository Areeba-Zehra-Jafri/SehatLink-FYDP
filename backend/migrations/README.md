# SehatLink database migration order

The checked-in schema snapshot is the base schema. The following application features require the pending migrations in order:

1. `001_patient_auth_vault.sql` — patient vault sessions, hospital access requests, notifications, and the patient record blob reference used by the Phase 3 routes.
2. `002_hospital_registration.sql` — hospital registration and administrator onboarding. It requires migration 001.
3. `003_hospital_administration_ops.sql` — facility operations, staff permissions (including `RECORDS_VIEW`, `RECORDS_UPLOAD`, and `RECORDS_DOWNLOAD`), and Phase 2 administration fields. It requires the core schema and migration 001; it is independent of 002, but run after 002 for the complete portal.

Phase 3 reuses the existing `medical_record`, `consent`, `consent_record`, `hospital_patient_link`, `hospital_access_request`, and `audit_log` structures. It adds no schema migration.

4. `004_referral_management.sql` â€” referral Draft/Completed statuses, urgency, clinical summary, receiving-doctor link, and referral-specific private attachment metadata. It depends on the base schema and migrations 001â€“003 (in particular the Phase 2 `hospital_staff` permissions and Phase 3 application environment). It is additive and preserves existing `Created` referrals.

Apply pending migrations only through the approved database process and in numeric order. Do not treat repository SQL files as already applied.
