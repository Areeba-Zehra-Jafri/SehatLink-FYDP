
# SehatLink FYDP - Development Instructions

## Working Style
- Act as a hands-on software developer.
- Prioritize implementing working features over explanations.
- Inspect existing code before modifying it.
- Make changes directly in the workspace.
- Avoid unnecessary questions, repeated analysis, and lengthy plans.
- Do not ask the user to paste files that you can inspect yourself.
- Keep responses concise: summarize changes, files modified, and test results.
- If something is unclear, inspect the code and database schema first.
- Do not stop after proposing a solution. Implement it.

## Project Architecture

SehatLink is a healthcare discovery and referral platform.

Existing backend:
- Node.js, Express, TypeScript
- PostgreSQL with PostGIS
- Azure Database for PostgreSQL
- Azure Blob Storage

Existing patient website:
- React
- TypeScript
- Vite
- React Router
- Axios
- Lucide React

A separate hospital portal will be developed using React, TypeScript and Vite.

All applications share the existing backend API and database.

## Important Existing Resources
- Backend: /backend
- Patient website: /patient-website
- Hospital portal: /hospital-portal (create if needed)
- Database schema: sehatlink
- Existing discovery view: vw_healthcare_discovery
- Azure Blob container: medical-records

Azure Blob environment variables already configured:
- AZURE_STORAGE_CONNECTION_STRING
- AZURE_STORAGE_CONTAINER_NAME

Never print, expose, commit or overwrite secrets.

## Database Rules
- Reuse existing database tables wherever possible.
- Inspect actual columns, constraints and relationships before writing SQL.
- Do not create duplicate tables or parallel data models unnecessarily.
- Do not modify existing Azure infrastructure or database records without justification.
- Never run destructive SQL, migrations or bulk updates without approval.
- Keep hospital profiles synchronized with the existing discovery data model.
- Preserve existing patient and referral functionality.

Important existing tables include:
- healthcare_facility
- hospital_staff
- hospital_patient_link
- medical_record
- consent
- consent_record
- facility_service
- facility_specialty
- doctor
- doctor_schedule
- hospital_operational_info
- referral
- referral_status_history
- audit_log
- role
- app_user

## Roles
- PATIENT
- HOSPITAL_ADMIN
- HOSPITAL_STAFF
- SYSTEM_ADMIN

Hospital admins manage their own hospital profile, services, doctors and staff.

Hospital staff handle authorized patient, medical-record and referral workflows.

Every hospital operation must enforce hospital-level data isolation on the backend.

Never trust frontend role checks as authorization.

## Security Requirements
- Medical documents must remain in private Azure Blob Storage.
- Never expose Azure credentials to frontend code.
- All uploads and downloads must pass through authorized backend workflows.
- Validate file content, MIME type and size.
- Generate unique Blob names.
- Use parameterized SQL queries.
- Validate API inputs.
- Enforce authentication, authorization and hospital assignment.
- Patient consent must be checked independently where required.
- MRN matching does not automatically grant medical-record access.
- Record sensitive actions in audit_log.
- Never use real patient documents for development tests.

Existing hospital routes contain mock-data restrictions.
Do not silently remove or weaken them. Identify compatibility issues before changing authentication behavior.

## Development Rules
- Follow existing project conventions.
- Prefer small, complete, maintainable implementations.
- Reuse existing middleware and utilities.
- Keep backend and frontend types consistent.
- Handle errors properly.
- Do not hardcode credentials, IDs or production data.
- Do not introduce unnecessary dependencies.
- Do not rewrite working modules without a clear reason.
- Keep existing patient website functionality intact.

## Verification
After implementation:
- Run the relevant TypeScript build.
- Run relevant tests.
- Fix errors introduced by your changes.
- Report anything that could not be verified.

## Priority
1. Azure Blob Storage integration.
2. Hospital registration and approval workflow.
3. Hospital admin authentication and dashboard.
4. Hospital profile and service management.
5. Doctor and schedule management.
6. Hospital staff management.
7. Authorized medical records and referrals.
8. Patient website integration.
