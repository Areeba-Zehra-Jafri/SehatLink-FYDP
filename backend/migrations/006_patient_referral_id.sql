-- Stable, non-sensitive patient identifier for referral lookup.
BEGIN;
CREATE TABLE IF NOT EXISTS sehatlink.patient_referral_id (
  patient_id INTEGER NOT NULL REFERENCES sehatlink.patient(patient_id) ON DELETE CASCADE,
  is_mock BOOLEAN NOT NULL DEFAULT false,
  referral_id VARCHAR(24) NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (patient_id, is_mock),
  CHECK (referral_id ~ '^SLP-[A-F0-9]{16}$')
);
INSERT INTO sehatlink.patient_referral_id(patient_id,is_mock,referral_id)
SELECT p.patient_id,u.is_mock,'SLP-'||upper(encode(gen_random_bytes(8),'hex'))
FROM sehatlink.patient p JOIN sehatlink.app_user u USING(user_id)
ON CONFLICT (patient_id,is_mock) DO NOTHING;
GRANT SELECT, INSERT, UPDATE ON sehatlink.patient_referral_id TO sehatlink_app;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='sehatlink_dev2') THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE ON sehatlink.patient_referral_id TO sehatlink_dev2';
  END IF;
END $$;
COMMIT;
