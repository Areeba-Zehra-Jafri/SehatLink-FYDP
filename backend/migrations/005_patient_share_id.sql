-- Stable cross-hospital patient identifier. It identifies an account only;
-- hospital access still requires an explicit patient-approved consent.
ALTER TABLE sehatlink.patient_vault
  ADD COLUMN IF NOT EXISTS share_id UUID;

UPDATE sehatlink.patient_vault
SET share_id = gen_random_uuid()
WHERE share_id IS NULL;

ALTER TABLE sehatlink.patient_vault
  ALTER COLUMN share_id SET DEFAULT gen_random_uuid(),
  ALTER COLUMN share_id SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS patient_vault_share_id_uq
  ON sehatlink.patient_vault(share_id);

GRANT SELECT, UPDATE ON sehatlink.patient_vault TO sehatlink_app;
