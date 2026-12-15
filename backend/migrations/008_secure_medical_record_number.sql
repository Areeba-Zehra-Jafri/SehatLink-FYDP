-- Add a random public identifier while preserving the internal relational key.
BEGIN;
ALTER TABLE sehatlink.medical_record
  ADD COLUMN IF NOT EXISTS record_number UUID DEFAULT gen_random_uuid();

UPDATE sehatlink.medical_record
SET record_number = gen_random_uuid()
WHERE record_number IS NULL;

ALTER TABLE sehatlink.medical_record
  ALTER COLUMN record_number SET DEFAULT gen_random_uuid(),
  ALTER COLUMN record_number SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS medical_record_record_number_uidx
  ON sehatlink.medical_record(record_number);
COMMIT;
