-- Merge duplicate and explicitly reviewed alias service names while preserving
-- facility_service and hospital_operational_info references.
-- The migration runner wraps this file in one transaction and reports counts.

LOCK TABLE sehatlink.service, sehatlink.facility_service, sehatlink.hospital_operational_info
  IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE service_catalog_labels (
  input_key text PRIMARY KEY,
  canonical_key text NOT NULL,
  canonical_name text NOT NULL
) ON COMMIT DROP;

INSERT INTO service_catalog_labels (input_key, canonical_key, canonical_name) VALUES
  ('blood bank', 'blood bank', 'Blood Bank'),
  ('cardiac surgery', 'cardiac surgery', 'Cardiac Surgery'),
  ('cataract surgery', 'cataract surgery', 'Cataract Surgery'),
  ('childhood cancer care', 'childhood cancer care', 'Childhood Cancer Care'),
  ('clinical laboratory', 'clinical laboratory', 'Clinical Laboratory'),
  ('ct scan', 'ct scan', 'CT Scan'),
  ('dexa scan', 'dexa scan', 'DEXA Scan'),
  ('emergency services', 'emergency services', 'Emergency Services'),
  ('home healthcare', 'home healthcare', 'Home Healthcare'),
  ('inpatient care', 'inpatient care', 'Inpatient Care'),
  ('laboratory tests', 'laboratory tests', 'Laboratory Tests'),
  ('medicine delivery', 'medicine delivery', 'Medicine Delivery'),
  ('pediatric emergency', 'pediatric emergency', 'Pediatric Emergency'),
  ('private rooms', 'private rooms', 'Private Rooms'),
  ('sleep study', 'sleep study', 'Sleep Study'),
  ('speech therapy', 'speech therapy', 'Speech Therapy'),
  ('urgent care', 'urgent care', 'Urgent Care'),
  ('x-ray', 'x-ray', 'X-Ray'),
  ('blood testing', 'blood tests', 'Blood Tests'),
  ('blood tests', 'blood tests', 'Blood Tests'),
  ('urine testing', 'urine tests', 'Urine Tests'),
  ('urine tests', 'urine tests', 'Urine Tests'),
  ('pft (pulmonary function test)', 'pulmonary function test', 'Pulmonary Function Test'),
  ('pulmonary function test', 'pulmonary function test', 'Pulmonary Function Test'),
  ('pulmonary function testing', 'pulmonary function test', 'Pulmonary Function Test');

CREATE TEMP TABLE service_catalog_merge_map ON COMMIT DROP AS
WITH normalized AS (
  SELECT s.service_id,
         COALESCE(l.canonical_key, lower(regexp_replace(btrim(s.service_name), '\s+', ' ', 'g'))) AS canonical_key
  FROM sehatlink.service s
  LEFT JOIN service_catalog_labels l
    ON l.input_key=lower(regexp_replace(btrim(s.service_name), '\s+', ' ', 'g'))
), groups AS (
  SELECT canonical_key, min(service_id) AS canonical_id, count(*) AS member_count
  FROM normalized
  GROUP BY canonical_key
  HAVING count(*) > 1
)
SELECT n.service_id AS source_id, g.canonical_id, g.canonical_key
FROM normalized n
JOIN groups g USING (canonical_key)
WHERE n.service_id <> g.canonical_id;

CREATE TEMP TABLE service_catalog_members ON COMMIT DROP AS
SELECT canonical_id, canonical_key, canonical_id AS service_id
FROM service_catalog_merge_map
UNION
SELECT canonical_id, canonical_key, source_id AS service_id
FROM service_catalog_merge_map;

CREATE TEMP TABLE facility_service_merge_keep ON COMMIT DROP AS
SELECT m.canonical_id, fs.facility_id, min(fs.service_id) AS keep_service_id
FROM sehatlink.facility_service fs
JOIN service_catalog_members m ON m.service_id=fs.service_id
GROUP BY m.canonical_id,fs.facility_id;

-- Overlapping facility links may be collapsed only when the provenance/status
-- fields match. If they do not, abort the whole transaction for manual review.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM facility_service_merge_keep k
    JOIN service_catalog_members m ON m.canonical_id=k.canonical_id
    JOIN sehatlink.facility_service a ON a.facility_id=k.facility_id AND a.service_id=m.service_id
    JOIN service_catalog_members other_m ON other_m.canonical_id=k.canonical_id AND other_m.service_id<>m.service_id
    JOIN sehatlink.facility_service b ON b.facility_id=k.facility_id AND b.service_id=other_m.service_id
    WHERE a.verification_status IS DISTINCT FROM b.verification_status
       OR a.source_url IS DISTINCT FROM b.source_url
       OR a.is_mock IS DISTINCT FROM b.is_mock
  ) THEN
    RAISE EXCEPTION 'Overlapping facility service rows have conflicting metadata; review required';
  END IF;
END $$;

DELETE FROM sehatlink.facility_service source
USING service_catalog_members m, facility_service_merge_keep keep
WHERE source.service_id=m.service_id
  AND source.facility_id=keep.facility_id
  AND m.canonical_id=keep.canonical_id
  AND source.service_id<>keep.keep_service_id;

UPDATE sehatlink.facility_service fs
SET service_id=keep.canonical_id
FROM facility_service_merge_keep keep
WHERE fs.service_id=keep.keep_service_id
  AND fs.facility_id=keep.facility_id
  AND fs.service_id<>keep.canonical_id;

UPDATE sehatlink.hospital_operational_info oi
SET service_id=m.canonical_id
FROM service_catalog_merge_map m
WHERE oi.service_id=m.source_id;

DELETE FROM sehatlink.service s
USING service_catalog_merge_map m
WHERE s.service_id=m.source_id;

UPDATE sehatlink.service canonical
SET service_name=l.canonical_name,
    description=CASE
      WHEN canonical.description LIKE 'Healthcare service category:%'
        THEN 'Healthcare service category: ' || l.canonical_name || '. Confirm availability with the listed facility.'
      ELSE canonical.description
    END
FROM service_catalog_merge_map m
JOIN service_catalog_labels l ON l.canonical_key=m.canonical_key
WHERE canonical.service_id=m.canonical_id;

CREATE UNIQUE INDEX IF NOT EXISTS service_name_normalized_uq
ON sehatlink.service (lower(regexp_replace(btrim(service_name), '\s+', ' ', 'g')));

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM sehatlink.service
    GROUP BY lower(regexp_replace(btrim(service_name), '\s+', ' ', 'g'))
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Duplicate normalized service names remain after merge';
  END IF;
  IF EXISTS (
    SELECT 1 FROM sehatlink.facility_service fs
    LEFT JOIN sehatlink.service s USING (service_id)
    WHERE s.service_id IS NULL
  ) OR EXISTS (
    SELECT 1 FROM sehatlink.hospital_operational_info oi
    LEFT JOIN sehatlink.service s USING (service_id)
    WHERE oi.service_id IS NOT NULL AND s.service_id IS NULL
  ) THEN
    RAISE EXCEPTION 'Service merge created a dangling service reference';
  END IF;
END $$;
