import { writeFile } from "node:fs/promises";

// Read-only audit through the currently running Express API, which uses the
// backend's existing PostgreSQL pool and environment configuration.
const base = process.env.SEHATLINK_API_URL || "http://localhost:5000/api";
const fields = {
  facility_type: "facility type", ownership: "ownership", area: "area", address: "address",
  phone: "phone", email: "email", website: "website", latitude: "latitude", longitude: "longitude",
  published_timings: "published timings", published_emergency: "published emergency info",
  source_document_date: "source document date", last_checked: "last checked date",
};
const fetchJson = async (url) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Read-only API request failed (${response.status})`);
  return response.json();
};
const first = await fetchJson(`${base}/facilities?limit=100&page=1`);
const facilities = [...first.data];
for (let page = 2; page <= (first.total_pages || 1); page++) {
  facilities.push(...(await fetchJson(`${base}/facilities?limit=100&page=${page}`)).data);
}
const missing = (f, key) => f[key] == null || String(f[key]).trim() === "";
const csv = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
const lines = [["facility_id", "facility_name", "area", "missing_facility_fields", "missing_field_count", "doctors", "specialties", "services", "departments"]];
for (const f of facilities) {
  const absent = Object.entries(fields).filter(([key]) => missing(f, key)).map(([, label]) => label);
  lines.push([f.facility_id, f.facility_name, f.area, absent.join("; ") || "None", absent.length,
    f.total_doctors, f.total_specialties, f.total_services, f.total_departments]);
}
const out = new URL("../data/live-facility-completeness-audit.csv", import.meta.url);
await writeFile(out, "\uFEFF" + lines.map(row => row.map(csv).join(",")).join("\r\n") + "\r\n", "utf8");

console.log(`Live facilities returned by the running backend: ${facilities.length}`);
for (const [key, label] of Object.entries(fields)) {
  console.log(`Missing ${label}: ${facilities.filter(f => missing(f, key)).length}`);
}
for (const key of ["total_doctors", "total_specialties", "total_services", "total_departments"]) {
  console.log(`No ${key.replace("total_", "").replaceAll("_", " ")}: ${facilities.filter(f => !Number(f[key])).length}`);
}
console.log(`Per-hospital report: ${out.pathname}`);
console.log("Most incomplete facilities:");
for (const f of facilities.map(f => ({ f, n: Object.keys(fields).filter(key => missing(f, key)).length }))
  .sort((a, b) => b.n - a.n || String(a.f.facility_name).localeCompare(String(b.f.facility_name))).slice(0, 20)) {
  console.log(`${f.f.facility_id} | ${f.f.facility_name} | ${f.n} missing fields`);
}
