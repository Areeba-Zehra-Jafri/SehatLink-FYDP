-- Replace bed counts with categorical emergency readiness statuses.
-- Historical numeric capacity values are intentionally removed per product decision.
BEGIN;
ALTER TABLE sehatlink.hospital_operational_info
  ADD COLUMN IF NOT EXISTS icu_status VARCHAR(30);

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='sehatlink.hospital_operational_info'::regclass
      AND conname='hospital_operational_info_icu_status_check'
  ) THEN
    ALTER TABLE sehatlink.hospital_operational_info
      ADD CONSTRAINT hospital_operational_info_icu_status_check
      CHECK (icu_status IS NULL OR icu_status IN ('Available','Limited','Under Pressure','Unavailable','Unknown'));
  END IF;
END $$;

ALTER TABLE sehatlink.hospital_operational_info
  DROP CONSTRAINT IF EXISTS hospital_operational_info_bed_breakdown_check,
  DROP COLUMN IF EXISTS total_capacity,
  DROP COLUMN IF EXISTS occupied_beds,
  DROP COLUMN IF EXISTS available_capacity,
  DROP COLUMN IF EXISTS general_ward_total,
  DROP COLUMN IF EXISTS general_ward_available,
  DROP COLUMN IF EXISTS icu_total,
  DROP COLUMN IF EXISTS icu_available,
  DROP COLUMN IF EXISTS emergency_beds_total,
  DROP COLUMN IF EXISTS emergency_beds_available;
COMMIT;
