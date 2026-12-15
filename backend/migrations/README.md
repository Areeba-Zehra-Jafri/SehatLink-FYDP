# SehatLink database migration order

The checked-in schema snapshot is the base schema. The following application features require the pending migrations in order:

1. `001_patient_auth_vault.sql` — patient vault sessions, hospital access requests, notifications, and the patient record blob reference used by the Phase 3 routes.
2. `002_hospital_registration.sql` — hospital registration and administrator onboarding. It requires migration 001.
3. `003_hospital_administration_ops.sql` — facility operations, staff permissions (including `RECORDS_VIEW`, `RECORDS_UPLOAD`, and `RECORDS_DOWNLOAD`), and Phase 2 administration fields. It requires the core schema and migration 001; it is independent of 002, but run after 002 for the complete portal.

Phase 3 reuses the existing `medical_record`, `consent`, `consent_record`, `hospital_patient_link`, `hospital_access_request`, and `audit_log` structures. It adds no tables or columns, so there is no Phase 3 migration 004. Apply the three pending migrations through the approved database process before enabling the complete portal. Do not treat repository SQL files as already applied.
