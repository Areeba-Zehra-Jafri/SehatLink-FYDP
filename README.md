# SehatLink public healthcare discovery

SehatLink is an FYDP prototype for patient-centric healthcare coordination. This repository's public patient website provides guest access to healthcare facility, doctor, specialty, service and nearby discovery. It does not imply deployment at listed facilities or connection to live hospital systems.

## What is implemented

- Responsive public website with Home, Hospitals, Doctors, Specialties, Services, Nearby and About pages.
- Facility search by name, area, type, ownership, published emergency/timing information, associated doctor/specialty/service/department text, plus composable specialty, service, department, ownership and reported operational-status filters.
- Shareable URL search state, bounded pagination, sorting, dynamic filter values, empty/error states and retry controls.
- Hospital profiles with associated departments, specialties, services, published doctor profiles, sources, verification context and non-mock reported operational information.
- Doctor profiles with OPD schedules, source information and hospital contact details.
- Nearby PostGIS discovery with explicit browser permission, radius selection, OpenStreetMap/Leaflet facility markers, popups and directions links.
- Public healthcare discovery remains available without patient login.
- Patient website includes patient registration/login, profile, Google sign-in setup, optional PIN-protected Medical Vault, document upload/retrieval, consent/access-request, referral and notification screens.
- Shared backend includes patient and hospital access requests, identity linking, consent enforcement and authorized document retrieval. See `backend/docs/patient-account-integration.md` and `backend/docs/openapi.yaml`.

All public healthcare data is retrieved through the existing Express API. The SQL backup is not used as the source of truth. An additive, transactional location update was applied to the live database for OSM hospital listings with exact facility-name matches; each updated row records the OSM object URL and check time.

## Architecture

`React + TypeScript + Vite → Axios API client → Express REST API → PostgreSQL/PostGIS`

Frontend routes and presentation are in `patient-website/src/App.tsx`; shared responsive styles are in `patient-website/src/index.css`. The existing Axios client remains in `patient-website/src/services/api.ts`. The public discovery endpoints are in `backend/src/routes/discovery.routes.ts`.

## API additions and extensions

- `GET /api/discovery-filters` — actual areas, facility types and ownership values for non-mock facilities.
- `GET /api/facilities` — supports `search`, `area`, `facility_type`, `specialty_id`, `service_id`, `department_id`, `ownership`, `operational_status`, `page`, `limit` (1–100), and `sort` (`name`, `area`, `updated`). Multiple filters combine with AND. The response preserves `success`, `total`, and `data` and adds pagination metadata.
- `GET /api/facilities/nearby?lat=24.86&lng=67.01&radius=5` — PostGIS search; radius is in km and bounded to 100. Optional `specialty_id` and `service_id` are applied with the distance filter.
- `GET /api/facilities/:id` — includes public source, ownership, verification, location-verification and checked-date fields.
- Existing department, specialty and service relation endpoints now include relationship verification and source fields.
- `GET /api/facilities/:id/operational-info` — read-only public fields only; mock rows, updater IDs and private notes are excluded.
- `GET /api/doctors` — supports `search`, `facility_id`, `specialty_id`, `page` and `limit` (1–100).
- `GET /api/doctors/:id` — public doctor profile.
- `GET /api/doctors/:id/schedules` — schedule rows are returned only for non-mock doctors.
- `GET /api/specialties` and `/api/services` — include counts of actual associated non-mock facilities.

The auditable location batch is `backend/data/osm-location-verification.json`; `backend/scripts/apply-osm-location-verification.ts` validates facility identity and coordinate bounds, then applies it in a transaction. The current batch contains 74 exact-name OSM matches (40 already mapped and 34 newly mapped). It marks locations `Verified - OpenStreetMap` and records `location_source_url` and `location_checked_at`.

Example queries:

```text
GET /api/facilities?search=cardiology&area=Gulshan&facility_type=Hospital&page=1&limit=12
GET /api/facilities?specialty_id=12&service_id=4&ownership=Private
GET /api/doctors?search=neurology&facility_id=KHI-0001&page=1&limit=12
GET /api/facilities/nearby?lat=24.86&lng=67.01&radius=5&specialty_id=12
```

## Information and freshness policy

- Facilities, doctors, relationships and operational rows marked mock are excluded from ordinary public discovery.
- Source URLs are only linked when they use HTTP or HTTPS. Missing source, verification, capacity and timestamps remain visibly unavailable; missing capacity is never shown as zero.
- Facility verification and location verification are displayed separately. Verified locations show their OpenStreetMap source. Other pins remain marked pending. For facilities without coordinates, the profile provides an OpenStreetMap name/address search link and labels its results as suggestions rather than a verified pin.
- Operational information is hospital-reported, not live availability. The frontend flags reports older than 30 days by default. Configure that threshold with `VITE_OPERATIONAL_STALE_DAYS`.
- Confirm hospital services, appointments, location, contact details and OPD times directly with the provider.

## Configuration and startup

Copy `backend/.env.example` to `backend/.env` and provide the existing PostgreSQL connection values and JWT secret. Copy `patient-website/.env.example` to `patient-website/.env` and set `VITE_API_URL` to the API base URL (for example `http://localhost:5000/api`). Do not commit `.env` files.

Requirements: Node.js, PostgreSQL with the existing SehatLink schema and PostGIS, and the database access configured for the backend. Patient account APIs require `backend/migrations/001_patient_auth_vault.sql`; it has not been run against Azure. See `backend/docs/patient-account-setup.md` for owner-role execution instructions.

```powershell
cd backend
npm install
npm run dev
```

In another terminal:

```powershell
cd patient-website
npm install
npm run dev
```

The backend CORS allowlist reads `WEB_ORIGINS`; set exact development/deployment website origins.

## Checks performed

- `backend`: `npm run build` — passed.
- `patient-website`: `npm run build` — passed; current production build completes without a bundle-size warning.
- Live API: health check returned PostgreSQL connected; facility listing returned 214 rows total; specialties returned 96 entries; dynamic filters returned 52 areas, 25 facility types and 12 ownership values.
- Live API: nephrology association filter returned 16 associated facilities; a combined search returned 2 matching results; an unmatched search returned 0; invalid specialty ID returned HTTP 400.
- Live API: free-text nephrology search returned 16 facilities, all with an actual nephrology association; emergency search returned 28 facilities; area plus type filtering returned 7; facility and doctor pagination returned separate records across pages.
- Live API: doctor list returned 597 non-mock doctors; a doctor profile and three schedule entries loaded; operational endpoint returned zero non-mock rows for the sampled facility; nearby PostGIS search returned 14 facilities.
- Location update: 74 of 145 hospital records now have a name-matched OSM listing marked verified; 85 have coordinates total. Sixty hospital records still have no saved pin, and 11 existing pins remain pending because their OSM names did not exactly match the directory name.
- `patient-website`: `npm run lint` — passed.
- `backend`: `npm test` — 7 unit tests passed for CNIC/identity crypto, private document validation, OTP hashing, SMTP/development-mode selection and email templates.
- `backend`: `npm run smoke:api` — passed against the running backend: public discovery succeeds; guest patient, record, Vault and hospital access is rejected; invalid registration is rejected before database writes.
- Browser automation was not available in this environment; responsive behavior was implemented through CSS breakpoints but not verified by browser screenshots.
- Backend unit tests cover identity crypto and document validation. Read-only API smoke checks cover guest discovery and authentication guards. Patient-account database flows cannot be integration-tested until the owner applies the migration.

## Limitations and next phase

- Current source and location verification values are incomplete; many mapped coordinates are pending review. Confirm candidate points before relying on directions.
- No genuine non-mock operational rows were present for the sampled facility. Empty operational sections state that current operational information is unavailable.
- The map depends on external OpenStreetMap tiles and therefore needs network access in the visitor's browser.
- No mobile app or hospital portal source is present in this checkout. Their shared API contract is documented, but teammate integration is not complete.
- Google requires OAuth client configuration. Registration, password recovery and Vault PIN recovery use configurable Gmail SMTP; synthetic OTPs are development-only when SMTP credentials are absent. SMS verification still requires an SMS provider. Azure Blob requires a private container SAS; malware scanning is not implemented. CNIC is not verified by NADRA.
- API throttling is process-local and needs a shared store for multi-instance deployments. Appointments, push notifications and live HMIS/FHIR are not implemented.
- Do not enter real patient information or upload real medical files to this development system.
- Recommended next work: apply the additive migration through `sehatlink_owner` after review, configure external providers/storage, and integrate the documented APIs with teammate mobile and hospital clients.
