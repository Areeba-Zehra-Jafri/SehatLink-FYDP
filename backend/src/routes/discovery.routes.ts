import { Router } from "express";
import { pool } from "../config/db";
import { isMockMode } from "../middleware/auth.middleware";

const router = Router();
const idPattern = /^[A-Za-z0-9_-]{1,30}$/;
const positiveInt = (value: unknown) => /^\d+$/.test(String(value ?? "")) && Number(value) > 0;
const sendError = (res: Parameters<Parameters<typeof router.get>[1]>[1], error: unknown, message: string) => {
  console.error(error);
  res.status(500).json({ success: false, message });
};

// Public, read-only snapshot of each hospital's latest facility or service report.
router.get("/operational-status", async (_req, res) => {
  try {
    const result = await pool.query(
      `SELECT DISTINCT ON (h.facility_id)
         h.facility_id,h.facility_name,h.city,h.area,s.service_name,
         oi.operational_status,oi.emergency_status,oi.icu_status,
         oi.verification_status,oi.last_updated,
         (oi.last_updated < NOW() - make_interval(hours => $1::int)) AS is_stale
       FROM sehatlink.hospital_operational_info oi
       JOIN sehatlink.healthcare_facility h ON h.facility_id=oi.facility_id
       LEFT JOIN sehatlink.service s ON s.service_id=oi.service_id
       WHERE (oi.is_mock=false OR oi.is_mock=$2)
         AND (h.is_mock=false OR h.is_mock=$2)
       ORDER BY h.facility_id, (oi.is_mock=$2) DESC, oi.last_updated DESC NULLS LAST, oi.operational_id DESC
       LIMIT 20`,
      [Number(process.env.OPERATIONAL_STALE_HOURS || 24), isMockMode()],
    );
    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.json({ success: true, total: result.rowCount, data: result.rows });
  } catch (error) { sendError(res, error, "Unable to load live hospital operational information"); }
});

router.get("/discovery-filters", async (_req, res) => {
  try {
    const [areas, types, ownerships] = await Promise.all([
      pool.query(`SELECT DISTINCT area AS value FROM sehatlink.healthcare_facility WHERE is_mock=false AND area IS NOT NULL AND btrim(area)<>'' ORDER BY area`),
      pool.query(`SELECT DISTINCT facility_type AS value FROM sehatlink.healthcare_facility WHERE is_mock=false AND facility_type IS NOT NULL AND btrim(facility_type)<>'' ORDER BY facility_type`),
      pool.query(`SELECT DISTINCT ownership AS value FROM sehatlink.healthcare_facility WHERE is_mock=false AND ownership IS NOT NULL AND btrim(ownership)<>'' ORDER BY ownership`),
    ]);
    res.json({ success: true, data: { areas: areas.rows.map(r => r.value), facility_types: types.rows.map(r => r.value), ownerships: ownerships.rows.map(r => r.value) } });
  } catch (error) { sendError(res, error, "Unable to fetch discovery filters"); }
});

router.get("/facilities", async (req, res) => {
  const search = String(req.query.search ?? "").trim().slice(0, 120);
  const area = String(req.query.area ?? "").trim().slice(0, 120);
  const type = String(req.query.facility_type ?? "").trim().slice(0, 100);
  const ownership = String(req.query.ownership ?? "").trim().slice(0, 100);
  const status = String(req.query.operational_status ?? "").trim();
  const ids = ["specialty_id", "service_id", "department_id"] as const;
  for (const key of ids) if (req.query[key] && !positiveInt(req.query[key])) return res.status(400).json({ success: false, message: `Invalid ${key}` });
  if (status && !["Available", "Limited", "Under Pressure", "Unavailable", "Unknown"].includes(status)) return res.status(400).json({ success: false, message: "Invalid operational_status" });
  const page = Number(req.query.page ?? 1), limit = Number(req.query.limit ?? 100);
  if (!Number.isInteger(page) || page < 1 || page > 100000 || !Number.isInteger(limit) || limit < 1 || limit > 100) return res.status(400).json({ success: false, message: "page must be positive and limit must be between 1 and 100" });
  const sort = String(req.query.sort ?? "name");
  const orderBy: Record<string, string> = { name: "h.facility_name ASC", area: "h.area ASC NULLS LAST, h.facility_name ASC", updated: "h.last_checked DESC NULLS LAST, h.facility_name ASC" };
  if (!orderBy[sort]) return res.status(400).json({ success: false, message: "Invalid sort option" });
  const params: unknown[] = [];
  const bind = (v: unknown) => { params.push(v); return `$${params.length}`; };
  const where = ["h.is_mock = false"];
  if (search) {
    const p = bind(`%${search}%`);
    where.push(`(h.facility_name ILIKE ${p} OR COALESCE(h.area,'') ILIKE ${p} OR COALESCE(h.address,'') ILIKE ${p} OR COALESCE(h.facility_type,'') ILIKE ${p} OR COALESCE(h.ownership,'') ILIKE ${p} OR COALESCE(h.published_emergency,'') ILIKE ${p} OR COALESCE(h.published_timings,'') ILIKE ${p} OR EXISTS (SELECT 1 FROM sehatlink.facility_specialty fs JOIN sehatlink.specialty s USING (specialty_id) WHERE fs.facility_id=h.facility_id AND fs.is_mock=false AND s.specialty_name ILIKE ${p}) OR EXISTS (SELECT 1 FROM sehatlink.facility_service fs JOIN sehatlink.service sv USING (service_id) WHERE fs.facility_id=h.facility_id AND fs.is_mock=false AND sv.service_name ILIKE ${p}) OR EXISTS (SELECT 1 FROM sehatlink.facility_department fd JOIN sehatlink.department d USING (department_id) WHERE fd.facility_id=h.facility_id AND fd.is_mock=false AND d.department_name ILIKE ${p}) OR EXISTS (SELECT 1 FROM sehatlink.doctor d JOIN sehatlink.specialty s USING (specialty_id) WHERE d.facility_id=h.facility_id AND d.is_mock=false AND (d.doctor_name ILIKE ${p} OR s.specialty_name ILIKE ${p})))`);
  }
  if (area) where.push(`COALESCE(h.area,'') ILIKE ${bind(`%${area}%`)}`);
  if (type) where.push(`h.facility_type ILIKE ${bind(type)}`);
  if (ownership) where.push(`COALESCE(h.ownership,'') ILIKE ${bind(ownership)}`);
  if (req.query.specialty_id) where.push(`EXISTS (SELECT 1 FROM sehatlink.facility_specialty fs WHERE fs.facility_id=h.facility_id AND fs.is_mock=false AND fs.specialty_id=${bind(Number(req.query.specialty_id))})`);
  if (req.query.service_id) where.push(`EXISTS (SELECT 1 FROM sehatlink.facility_service fs WHERE fs.facility_id=h.facility_id AND fs.is_mock=false AND fs.service_id=${bind(Number(req.query.service_id))})`);
  if (req.query.department_id) where.push(`EXISTS (SELECT 1 FROM sehatlink.facility_department fd WHERE fd.facility_id=h.facility_id AND fd.is_mock=false AND fd.department_id=${bind(Number(req.query.department_id))})`);
  if (status) where.push(`EXISTS (SELECT 1 FROM sehatlink.hospital_operational_info oi WHERE oi.facility_id=h.facility_id AND oi.is_mock=false AND oi.operational_status=${bind(status)})`);
  const predicate = where.join(" AND ");
  try {
    const count = await pool.query(`SELECT count(*)::int AS total FROM sehatlink.healthcare_facility h WHERE ${predicate}`, params);
    const offset = (page - 1) * limit;
    const rows = await pool.query(`SELECT h.facility_id,h.facility_name,h.facility_type,h.ownership,h.area,h.city,h.district,h.province,h.address,h.phone,h.email,h.website,h.published_timings,h.published_emergency,h.latitude,h.longitude,h.verification_status,h.location_verification,h.source_url,h.source_type,h.source_document_date,h.last_checked,h.location_source_url,h.location_checked_at,
      CASE WHEN h.location IS NOT NULL AND h.location_verification='Verified - OpenStreetMap' THEN 'Mapped - Verified via OpenStreetMap' WHEN h.location IS NOT NULL THEN 'Mapped - Review Required' WHEN EXISTS(SELECT 1 FROM sehatlink_research.provisional_facility_location pl WHERE pl.facility_id=h.facility_id) THEN 'Provisional' ELSE 'Not Collected' END AS location_status,
      (SELECT count(*)::int FROM sehatlink.facility_department x WHERE x.facility_id=h.facility_id AND x.is_mock=false) AS total_departments,
      (SELECT count(*)::int FROM sehatlink.facility_specialty x WHERE x.facility_id=h.facility_id AND x.is_mock=false) AS total_specialties,
      (SELECT count(*)::int FROM sehatlink.facility_service x WHERE x.facility_id=h.facility_id AND x.is_mock=false) AS total_services,
      (SELECT count(*)::int FROM sehatlink.doctor x WHERE x.facility_id=h.facility_id AND x.is_mock=false) AS total_doctors
      FROM sehatlink.healthcare_facility h WHERE ${predicate} ORDER BY ${orderBy[sort]} LIMIT ${bind(limit)} OFFSET ${bind(offset)}`, params);
    const total = count.rows[0]?.total ?? 0;
    res.json({ success: true, total, page, limit, total_pages: Math.ceil(total / limit), data: rows.rows });
  } catch (error) { sendError(res, error, "Unable to fetch facilities"); }
});

router.get("/facilities/nearby", async (req, res) => {
  const lat = Number(req.query.lat), lng = Number(req.query.lng), radius = Number(req.query.radius ?? 5);
  const facilityType = String(req.query.facility_type ?? "").trim().slice(0,100);
  const search = String(req.query.search ?? "").trim().slice(0,120);
  if (req.query.lat === undefined || req.query.lng === undefined || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat)>90 || Math.abs(lng)>180 || !Number.isFinite(radius) || radius<=0 || radius>100) return res.status(400).json({ success:false,message:"Invalid coordinates or radius" });
  for (const key of ["specialty_id","service_id"] as const) if(req.query[key] && !positiveInt(req.query[key])) return res.status(400).json({success:false,message:`Invalid ${key}`});
  if (facilityType.length > 100) return res.status(400).json({success:false,message:"Invalid facility_type"});
  try {
    const rows = await pool.query(`SELECT h.facility_id,h.facility_name,h.facility_type,h.ownership,h.address,h.area,h.phone,h.latitude,h.longitude,h.verification_status,h.location_verification,h.location_source_url,ROUND((ST_Distance(h.location,ST_SetSRID(ST_MakePoint($2,$1),4326)::geography)/1000)::numeric,2) AS distance_km FROM sehatlink.healthcare_facility h WHERE h.location IS NOT NULL AND h.is_mock=false AND h.latitude IS NOT NULL AND h.longitude IS NOT NULL AND ST_DWithin(h.location,ST_SetSRID(ST_MakePoint($2,$1),4326)::geography,$3*1000) AND ($4::int IS NULL OR EXISTS(SELECT 1 FROM sehatlink.facility_specialty fs WHERE fs.facility_id=h.facility_id AND fs.is_mock=false AND fs.specialty_id=$4)) AND ($5::int IS NULL OR EXISTS(SELECT 1 FROM sehatlink.facility_service fs WHERE fs.facility_id=h.facility_id AND fs.is_mock=false AND fs.service_id=$5)) AND ($6='' OR h.facility_type ILIKE $6) AND ($7='' OR h.facility_name ILIKE $7 OR COALESCE(h.address,'') ILIKE $7 OR EXISTS(SELECT 1 FROM sehatlink.facility_service fs JOIN sehatlink.service s USING(service_id) WHERE fs.facility_id=h.facility_id AND fs.is_mock=false AND s.service_name ILIKE $7) OR EXISTS(SELECT 1 FROM sehatlink.facility_specialty fs JOIN sehatlink.specialty s USING(specialty_id) WHERE fs.facility_id=h.facility_id AND fs.is_mock=false AND s.specialty_name ILIKE $7)) ORDER BY h.location <-> ST_SetSRID(ST_MakePoint($2,$1),4326)::geography LIMIT 100`, [lat,lng,radius,req.query.specialty_id?Number(req.query.specialty_id):null,req.query.service_id?Number(req.query.service_id):null,facilityType,search?`%${search}%`:""]);
    res.json({success:true,radius_km:radius,total:rows.rowCount,data:rows.rows});
  } catch(error) { sendError(res,error,"Nearby search failed"); }
});

router.get("/facilities/:id/departments", async(req,res)=>relation(req,res,"department"));
router.get("/facilities/:id/specialties", async(req,res)=>relation(req,res,"specialty"));
router.get("/facilities/:id/services", async(req,res)=>relation(req,res,"service"));
async function relation(req: Parameters<Parameters<typeof router.get>[1]>[0], res: Parameters<Parameters<typeof router.get>[1]>[1], kind: "department"|"specialty"|"service") {
  if(!idPattern.test(String(req.params.id))) return res.status(400).json({success:false,message:"Invalid facility ID"});
  const config = {
    department: ["facility_department","department","department_id","department_name"],
    specialty: ["facility_specialty","specialty","specialty_id","specialty_name"],
    service: ["facility_service","service","service_id","service_name"],
  }[kind];
  try { const result=await pool.query(`SELECT r.${config[2]},r.${config[3]},r.description,fr.verification_status,fr.source_url FROM sehatlink.${config[0]} fr JOIN sehatlink.${config[1]} r USING (${config[2]}) WHERE fr.facility_id=$1 AND fr.is_mock=false ORDER BY r.${config[3]}`,[req.params.id]); res.json({success:true,total:result.rowCount,data:result.rows}); }
  catch(error){sendError(res,error,`Unable to fetch facility ${kind}`);}
}

router.get("/facilities/:id/operational-info", async(req,res)=>{
  if(!idPattern.test(String(req.params.id))) return res.status(400).json({success:false,message:"Invalid facility ID"});
  try { const result=await pool.query(`SELECT oi.operational_id,oi.facility_id,oi.service_id,s.service_name,oi.operational_status,oi.emergency_status,oi.icu_status,oi.source_url,oi.verification_status,oi.last_updated FROM sehatlink.hospital_operational_info oi LEFT JOIN sehatlink.service s USING(service_id) WHERE oi.facility_id=$1 AND oi.is_mock=false ORDER BY oi.last_updated DESC NULLS LAST`,[req.params.id]); res.json({success:true,total:result.rowCount,data:result.rows}); }
  catch(error){sendError(res,error,"Unable to fetch operational information");}
});

router.get("/facilities/:id", async(req,res)=>{
  if(!idPattern.test(String(req.params.id))) return res.status(400).json({success:false,message:"Invalid facility ID"});
  try { const result=await pool.query(`SELECT h.facility_id,h.facility_name,h.facility_type,h.ownership,h.area,h.city,h.district,h.province,h.address,h.phone,h.email,h.website,h.published_timings,h.published_emergency,h.latitude,h.longitude,h.verification_status,h.location_verification,h.source_url,h.source_type,h.source_document_date,h.last_checked,h.location_source_url,h.location_checked_at,CASE WHEN h.location IS NOT NULL AND h.location_verification='Verified - OpenStreetMap' THEN 'Mapped - Verified via OpenStreetMap' WHEN h.location IS NOT NULL THEN 'Mapped - Review Required' WHEN EXISTS(SELECT 1 FROM sehatlink_research.provisional_facility_location pl WHERE pl.facility_id=h.facility_id) THEN 'Provisional' ELSE 'Not Collected' END AS location_status,(SELECT count(*)::int FROM sehatlink.facility_department x WHERE x.facility_id=h.facility_id AND x.is_mock=false) AS total_departments,(SELECT count(*)::int FROM sehatlink.facility_specialty x WHERE x.facility_id=h.facility_id AND x.is_mock=false) AS total_specialties,(SELECT count(*)::int FROM sehatlink.facility_service x WHERE x.facility_id=h.facility_id AND x.is_mock=false) AS total_services,(SELECT count(*)::int FROM sehatlink.doctor x WHERE x.facility_id=h.facility_id AND x.is_mock=false) AS total_doctors FROM sehatlink.healthcare_facility h WHERE h.facility_id=$1 AND h.is_mock=false`,[req.params.id]); if(!result.rowCount)return res.status(404).json({success:false,message:"Facility not found"}); res.json({success:true,data:result.rows[0]}); }
  catch(error){sendError(res,error,"Unable to fetch facility");}
});

router.get("/doctors", async(req,res)=>{
  const search=String(req.query.search??"").trim().slice(0,120), facilityId=String(req.query.facility_id??""), specialty=String(req.query.specialty_id??"");
  const minFeeRaw=String(req.query.min_fee??""),maxFeeRaw=String(req.query.max_fee??"");
  if(facilityId&&!idPattern.test(facilityId))return res.status(400).json({success:false,message:"Invalid facility_id"});
  if(specialty&&!positiveInt(specialty))return res.status(400).json({success:false,message:"Invalid specialty_id"});
  const validFee=(value:string)=>value===""||(Number.isFinite(Number(value))&&Number(value)>=0&&Number(value)<=100000000);
  if(!validFee(minFeeRaw)||!validFee(maxFeeRaw))return res.status(400).json({success:false,message:"Fees must be numbers between 0 and 100000000"});
  if(minFeeRaw&&maxFeeRaw&&Number(minFeeRaw)>Number(maxFeeRaw))return res.status(400).json({success:false,message:"min_fee cannot exceed max_fee"});
  const page=Number(req.query.page??1),limit=Number(req.query.limit??100); if(!Number.isInteger(page)||page<1||!Number.isInteger(limit)||limit<1||limit>100)return res.status(400).json({success:false,message:"Invalid page or limit"});
  try { const values:unknown[]=[`%${search}%`,facilityId,specialty?Number(specialty):null]; let where=`d.is_mock=false AND f.is_mock=false AND ($2='' OR d.facility_id=$2) AND ($3::int IS NULL OR d.specialty_id=$3) AND ($1='%%' OR d.doctor_name ILIKE $1 OR COALESCE(s.specialty_name,'') ILIKE $1 OR COALESCE(f.facility_name,'') ILIKE $1 OR COALESCE(f.area,'') ILIKE $1)`; if(minFeeRaw){values.push(Number(minFeeRaw));where+=` AND d.consultation_fee >= $${values.length}`} if(maxFeeRaw){values.push(Number(maxFeeRaw));where+=` AND d.consultation_fee <= $${values.length}`} const c=await pool.query(`SELECT count(*)::int AS total FROM sehatlink.doctor d JOIN sehatlink.healthcare_facility f USING(facility_id) LEFT JOIN sehatlink.specialty s USING(specialty_id) WHERE ${where}`,values); const rows=await pool.query(`SELECT d.doctor_id,d.doctor_name,d.qualification,d.experience_years,d.consultation_fee,d.opd_days,d.opd_timings,d.facility_id,d.verification_status,d.source_url,s.specialty_id,s.specialty_name,f.facility_name,f.area,f.phone AS facility_phone FROM sehatlink.doctor d JOIN sehatlink.healthcare_facility f USING(facility_id) LEFT JOIN sehatlink.specialty s USING(specialty_id) WHERE ${where} ORDER BY d.doctor_name LIMIT $${values.length+1} OFFSET $${values.length+2}`,[...values,limit,(page-1)*limit]); const total=c.rows[0].total;res.json({success:true,total,page,limit,total_pages:Math.ceil(total/limit),data:rows.rows}); }
  catch(error){sendError(res,error,"Unable to fetch doctors");}
});

router.get("/doctors/:id/schedules", async(req,res)=>{
  if(!positiveInt(req.params.id))return res.status(400).json({success:false,message:"Invalid doctor ID"});
  try{const result=await pool.query(`SELECT ds.doctor_id,ds.day_name,ds.timings,ds.venue,ds.source_url,ds.verification_status,ds.collected_at FROM sehatlink.doctor_schedule ds JOIN sehatlink.doctor d USING(doctor_id) WHERE ds.doctor_id=$1 AND d.is_mock=false ORDER BY ds.day_name,ds.timings`,[Number(req.params.id)]);res.json({success:true,total:result.rowCount,data:result.rows});}catch(error){sendError(res,error,"Unable to fetch schedules");}
});
router.get("/doctors/:id", async(req,res)=>{
  if(!positiveInt(req.params.id))return res.status(400).json({success:false,message:"Invalid doctor ID"});
  try{const result=await pool.query(`SELECT d.doctor_id,d.doctor_name,d.qualification,d.experience_years,d.consultation_fee,d.opd_days,d.opd_timings,d.facility_id,d.verification_status,d.source_url,s.specialty_name,f.facility_name,f.area,f.address,f.phone AS facility_phone,f.website AS facility_website FROM sehatlink.doctor d JOIN sehatlink.healthcare_facility f USING(facility_id) LEFT JOIN sehatlink.specialty s USING(specialty_id) WHERE d.doctor_id=$1 AND d.is_mock=false AND f.is_mock=false`,[Number(req.params.id)]);if(!result.rowCount)return res.status(404).json({success:false,message:"Doctor not found"});res.json({success:true,data:result.rows[0]});}catch(error){sendError(res,error,"Unable to fetch doctor");}
});
router.get("/departments",async(_req,res)=>{try{const r=await pool.query(`SELECT * FROM sehatlink.department ORDER BY department_name`);res.json({success:true,total:r.rowCount,data:r.rows});}catch(error){sendError(res,error,"Unable to fetch departments");}});
router.get("/specialties",async(_req,res)=>{try{const r=await pool.query(`SELECT s.specialty_id,s.specialty_name,s.description,(SELECT count(DISTINCT fs.facility_id)::int FROM sehatlink.facility_specialty fs JOIN sehatlink.healthcare_facility h USING(facility_id) WHERE fs.specialty_id=s.specialty_id AND fs.is_mock=false AND h.is_mock=false) AS facility_count FROM sehatlink.specialty s ORDER BY s.specialty_name`);res.json({success:true,total:r.rowCount,data:r.rows});}catch(error){sendError(res,error,"Unable to fetch specialties");}});
router.get("/services",async(_req,res)=>{try{const r=await pool.query(`SELECT s.service_id,s.service_name,s.description,(SELECT count(DISTINCT fs.facility_id)::int FROM sehatlink.facility_service fs JOIN sehatlink.healthcare_facility h USING(facility_id) WHERE fs.service_id=s.service_id AND fs.is_mock=false AND h.is_mock=false) AS facility_count FROM sehatlink.service s ORDER BY s.service_name`);res.json({success:true,total:r.rowCount,data:r.rows});}catch(error){sendError(res,error,"Unable to fetch services");}});

export default router;
