-- Reviewed candidate update for the live Azure database.
-- Coordinates are from an OpenStreetMap-derived map listing and should remain
-- marked for review until a staff member confirms the pin.
BEGIN;

UPDATE sehatlink.healthcare_facility
SET latitude = 24.86619,
    longitude = 67.02762,
    location = ST_SetSRID(ST_MakePoint(67.02762, 24.86619), 4326)::geography,
    location_source_url = 'https://www.openstreetmap.org/way/723897308',
    location_verification = 'OSM Matched - Review Pending',
    location_checked_at = CURRENT_TIMESTAMP,
    source_url = 'https://7kah.org/contact',
    last_checked = CURRENT_TIMESTAMP
WHERE facility_id = 'KHI-0082'
  AND is_mock = false
  AND latitude IS NULL
  AND longitude IS NULL
RETURNING facility_id, facility_name, latitude, longitude,
          location_source_url, location_verification, last_checked;

-- Review the returned row before committing. If the row is correct, run COMMIT;
-- if no row was returned or anything looks wrong, run ROLLBACK;
