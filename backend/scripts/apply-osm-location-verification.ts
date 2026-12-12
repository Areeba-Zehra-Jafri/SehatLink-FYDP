import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pool } from "../src/config/db";

type Location = {
  facility_id: string;
  facility_name: string;
  latitude: number;
  longitude: number;
  location_source_url: string;
};

const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
const locations = JSON.parse(readFileSync(resolve(process.cwd(), "data/osm-location-verification.json"), "utf8").replace(/^\uFEFF/, "")) as Location[];

async function main() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const item of locations) {
      if (!Number.isFinite(item.latitude) || Math.abs(item.latitude) > 90 || !Number.isFinite(item.longitude) || Math.abs(item.longitude) > 180) {
        throw new Error(`Invalid coordinates for ${item.facility_id}`);
      }
      if (!/^https:\/\/www\.openstreetmap\.org\/(node|way|relation)\/\d+$/.test(item.location_source_url)) {
        throw new Error(`Invalid OSM source URL for ${item.facility_id}`);
      }
      const facility = await client.query(
        `SELECT facility_name,is_mock FROM sehatlink.healthcare_facility WHERE facility_id=$1 FOR UPDATE`,
        [item.facility_id],
      );
      if (!facility.rowCount || facility.rows[0].is_mock || normalize(facility.rows[0].facility_name) !== normalize(item.facility_name)) {
        throw new Error(`Facility identity check failed for ${item.facility_id}`);
      }
      await client.query(
        `UPDATE sehatlink.healthcare_facility
         SET latitude=$2,longitude=$3,
             location=ST_SetSRID(ST_MakePoint($3,$2),4326)::geography,
             location_source_url=$4,location_verification='Verified - OpenStreetMap',
             location_checked_at=now()
         WHERE facility_id=$1 AND is_mock=false`,
        [item.facility_id,item.latitude,item.longitude,item.location_source_url],
      );
    }
    await client.query("COMMIT");
    console.log(`Verified and updated ${locations.length} facility locations from exact OSM name matches.`);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch(error => { console.error(error.message); process.exitCode=1; });
