import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Activity, ArrowRight, Building2, Check, ExternalLink, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { listServices, type ServiceOffering } from "../services/offerings.service";
import { addFacilitySpecialty, createOperationalReport, getOperationalReports, getProfile, getSpecialtyCatalog, profileError, removeFacilitySpecialty, updateProfile, type FacilityAssociation, type FacilityProfile, type OperationalInput, type OperationalReport, type ProfileBundle } from "../services/profile.service";

type ProfileForm = Omit<FacilityProfile, "facility_id" | "verification_status" | "location_verification" | "last_checked" | "can_manage" | "location_status" | "total_departments" | "total_specialties" | "total_services" | "total_doctors">;
const operationalStatuses: OperationalInput["operational_status"][] = ["Available", "Limited", "Under Pressure", "Unavailable", "Unknown"];
function profileToForm(profile: FacilityProfile): ProfileForm {
  return { facility_name: profile.facility_name, facility_type: profile.facility_type, ownership: profile.ownership, country: profile.country ?? "", province: profile.province ?? "", city: profile.city ?? "", district: profile.district, area: profile.area, address: profile.address, phone: profile.phone, email: profile.email, website: profile.website, latitude: profile.latitude, longitude: profile.longitude, published_specialties: profile.published_specialties, published_emergency: profile.published_emergency, published_timings: profile.published_timings };
}
function localDateTimeNow() { const date = new Date(); date.setMinutes(date.getMinutes() - date.getTimezoneOffset()); return date.toISOString().slice(0, 16); }
function safeLink(value: string | null) { if (!value) return null; try { const url = new URL(value); return ["https:", "http:"].includes(url.protocol) ? url.href : null; } catch { return null; } }
function readableDate(value: string | null | undefined) { return value ? new Date(value).toLocaleString() : "Not recorded"; }

export default function HospitalProfile({ canManageOperations = true }: { canManageOperations?: boolean }) {
  const [bundle, setBundle] = useState<ProfileBundle | null>(null);
  const [reports, setReports] = useState<OperationalReport[]>([]);
  const [services, setServices] = useState<ServiceOffering[]>([]);
  const [specialtyCatalog, setSpecialtyCatalog] = useState<{ specialty_id: number; specialty_name: string; description: string | null }[]>([]);
  const [profileForm, setProfileForm] = useState<ProfileForm | null>(null);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [reportOpen, setReportOpen] = useState(false);
  const [specialtyId, setSpecialtyId] = useState("");
  const [reportForm, setReportForm] = useState<OperationalInput>({ service_id: null, operational_status: "Unknown", emergency_status: null, total_capacity: null, occupied_beds: null, available_capacity: null, general_ward_total: null, general_ward_available: null, icu_total: null, icu_available: null, emergency_beds_total: null, emergency_beds_available: null, operating_hours: null, emergency_operating_hours: null, last_updated: localDateTimeNow(), source_url: null, notes: "" });
  const [historyFilter, setHistoryFilter] = useState("all");

  const load = async () => {
    setLoading(true); setError("");
    try {
      const [profileReply, reportsReply, servicesReply, specialtyReply] = await Promise.all([getProfile(), getOperationalReports(), listServices(), getSpecialtyCatalog()]);
      setBundle(profileReply.data); setProfileForm(profileToForm(profileReply.data.profile));
      setReports(reportsReply.data); setServices(servicesReply.data); setSpecialtyCatalog(specialtyReply.data);
    } catch (e) { setError(profileError(e, "Unable to load hospital profile and operational information.")); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const currentReports = useMemo(() => {
    const newest = new Map<string, OperationalReport>();
    for (const report of reports) {
      const key = report.service_id == null ? "facility" : String(report.service_id);
      if (!newest.has(key)) newest.set(key, report);
    }
    return [...newest.values()];
  }, [reports]);
  const visibleHistory = useMemo(() => reports.filter(report => historyFilter === "all" || (historyFilter === "facility" ? report.service_id == null : String(report.service_id) === historyFilter)), [reports, historyFilter]);
  const updateProfileField = <K extends keyof ProfileForm>(key: K, value: ProfileForm[K]) => setProfileForm(current => current ? { ...current, [key]: value } : current);

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault(); if (!profileForm) return;
    if ((profileForm.latitude === null) !== (profileForm.longitude === null)) { setError("Enter both latitude and longitude, or leave both blank."); return; }
    setSaving(true); setError(""); setSuccess("");
    try { const result = await updateProfile(profileForm); setBundle(current => current ? { ...current, profile: { ...current.profile, ...result.data } } : current); setProfileForm(profileToForm({ ...bundle!.profile, ...result.data })); setEditing(false); setSuccess("Hospital profile updated."); }
    catch (e) { setError(profileError(e, "Unable to update hospital profile.")); }
    finally { setSaving(false); }
  };
  const submitReport = async (event: FormEvent) => {
    event.preventDefault();
    const capacityPairs = [[reportForm.available_capacity, reportForm.total_capacity, "Available beds"], [reportForm.general_ward_available, reportForm.general_ward_total, "General ward availability"], [reportForm.icu_available, reportForm.icu_total, "ICU availability"], [reportForm.emergency_beds_available, reportForm.emergency_beds_total, "Emergency bed availability"]] as const;
    const invalidPair = capacityPairs.find(([available, total]) => available !== null && total !== null && available > total);
    if (invalidPair) { setError(`${invalidPair[2]} cannot exceed its total capacity.`); return; }
    if (reportForm.occupied_beds !== null && reportForm.total_capacity !== null && reportForm.occupied_beds > reportForm.total_capacity) { setError("Occupied beds cannot exceed total capacity."); return; }
    if (reportForm.occupied_beds !== null && reportForm.available_capacity !== null && reportForm.total_capacity !== null && reportForm.occupied_beds + reportForm.available_capacity > reportForm.total_capacity) { setError("Occupied and available beds cannot exceed total capacity."); return; }
    if (!window.confirm("Submit this operational report? It will be added to the report history.")) return;
    setSaving(true); setError(""); setSuccess("");
    try { await createOperationalReport({ ...reportForm, last_updated: new Date(reportForm.last_updated).toISOString() }); setReportOpen(false); setReportForm({ service_id: null, operational_status: "Unknown", emergency_status: null, total_capacity: null, occupied_beds: null, available_capacity: null, general_ward_total: null, general_ward_available: null, icu_total: null, icu_available: null, emergency_beds_total: null, emergency_beds_available: null, operating_hours: null, emergency_operating_hours: null, last_updated: localDateTimeNow(), source_url: null, notes: "" }); setSuccess("Operational report submitted and added to history."); await load(); }
    catch (e) { setError(profileError(e, "Unable to submit operational report.")); }
    finally { setSaving(false); }
  };
  const addSpecialty = async (event: FormEvent) => {
    event.preventDefault(); if (!specialtyId) return;
    setSaving(true); setError(""); setSuccess("");
    try { await addFacilitySpecialty(Number(specialtyId)); setSpecialtyId(""); setSuccess("Specialty association added and submitted for review."); await load(); }
    catch (e) { setError(profileError(e, "Unable to add specialty.")); }
    finally { setSaving(false); }
  };
  const removeSpecialty = async (specialty: FacilityAssociation) => {
    if (!specialty.specialty_id || !window.confirm(`Remove ${specialty.specialty_name} from this facility? The shared specialty catalog remains unchanged.`)) return;
    setSaving(true); setError(""); setSuccess("");
    try { await removeFacilitySpecialty(specialty.specialty_id); setSuccess("Specialty association removed."); await load(); }
    catch (e) { setError(profileError(e, "Unable to remove specialty association.")); }
    finally { setSaving(false); }
  };
  const editField = (label: string, key: keyof ProfileForm, options: { type?: string; wide?: boolean; maxLength?: number } = {}) => <label className={`profile-api-field ${options.wide ? "wide" : ""}`} key={key}>{label}<input type={options.type ?? "text"} maxLength={options.maxLength} disabled={!editing || !bundle?.profile.can_manage} value={profileForm?.[key] == null ? "" : String(profileForm[key])} onChange={e => {
    const value = e.target.value;
    if (key === "latitude" || key === "longitude") updateProfileField(key, value === "" ? null : Number(value));
    else updateProfileField(key, value as ProfileForm[typeof key]);
  }}/></label>;
  const currentServices = services.filter(s => s.can_manage);

  if (loading && !bundle) return <div className="profile-api-loading"><span className="spinner"/> Loading hospital profile…</div>;
  if (!bundle || !profileForm) return <div className="profile-api-error" role="alert">{error || "Hospital profile is unavailable."}<button className="button outline" onClick={() => void load()}>Retry</button></div>;
  const profile = bundle.profile;

  return <div className="hospital-profile-page">
    <header className="profile-api-heading"><div><span className="eyebrow">FACILITY SETTINGS</span><h1>Hospital Profile</h1><p>Manage facility information and review operational reports.</p></div><div className="profile-heading-actions">{profile.can_manage && <button className="button primary" disabled={saving} onClick={() => { setEditing(v => !v); setError(""); }}>{editing ? "Discard edits" : "Edit profile"}</button>}<button className="button outline" onClick={() => void load()} disabled={loading}>Refresh</button></div></header>
    {error && !reportOpen && <div className="profile-api-alert error" role="alert">{error}</div>}{success && !reportOpen && <div className="profile-api-alert success" role="status"><Check size={16}/>{success}</div>}
    {!profile.can_manage && <div className="profile-api-alert notice"><ShieldCheck size={17}/> This facility is not marked as a mock facility. Its canonical profile is read-only in the development portal.</div>}
    <section className="profile-status-banner"><span className="facility-emblem"><Building2 size={25}/></span><div><h2>{profile.facility_name}</h2><p>{profile.facility_type}{profile.ownership ? ` · ${profile.ownership}` : ""} · {profile.city || "Location not listed"}</p></div><div className="profile-verification"><small>FACILITY VERIFICATION</small><strong>{profile.verification_status || "Not stated"}</strong><span>{profile.location_verification || "Location review unavailable"}</span></div></section>
    <div className="profile-api-grid"><div className="profile-api-main">
      <section className="card profile-api-card"><div className="profile-api-section-title"><div><h3>Facility information</h3><p>Approval and verification information is read-only.</p></div></div>
        <form onSubmit={saveProfile}><div className="profile-api-fields">
          {editField("Facility name", "facility_name", { maxLength: 250 })}{editField("Facility type", "facility_type", { maxLength: 100 })}{editField("Ownership", "ownership", { maxLength: 100 })}{editField("Country", "country", { maxLength: 100 })}{editField("Province", "province", { maxLength: 100 })}{editField("City", "city", { maxLength: 100 })}{editField("District", "district", { maxLength: 100 })}{editField("Area", "area", { maxLength: 150 })}{editField("Phone", "phone", { maxLength: 150 })}{editField("Email", "email", { type: "email", maxLength: 250 })}{editField("Website", "website", { type: "url" })}{editField("Address", "address", { wide: true })}
          {editField("Latitude", "latitude", { type: "number" })}{editField("Longitude", "longitude", { type: "number" })}
          <label className="profile-api-field wide">Published specialties summary<textarea disabled={!editing || !profile.can_manage} rows={2} maxLength={5000} value={profileForm.published_specialties ?? ""} onChange={e => updateProfileField("published_specialties", e.target.value)}/></label>
          <label className="profile-api-field wide">Published emergency information<textarea disabled={!editing || !profile.can_manage} rows={2} maxLength={5000} value={profileForm.published_emergency ?? ""} onChange={e => updateProfileField("published_emergency", e.target.value)}/></label>
          <label className="profile-api-field wide">Published timings<textarea disabled={!editing || !profile.can_manage} rows={2} maxLength={5000} value={profileForm.published_timings ?? ""} onChange={e => updateProfileField("published_timings", e.target.value)}/></label>
        </div>{editing && profile.can_manage && <div className="profile-api-form-actions"><span>Location coordinates update the facility’s mapped point.</span><button className="button primary" disabled={saving}>{saving ? "Saving…" : <><Check size={15}/> Save changes</>}</button></div>}</form>
        <div className="profile-readonly-meta"><span>Location status <strong>{profile.location_status || "Not available"}</strong></span><span>Last reviewed <strong>{readableDate(profile.last_checked)}</strong></span><span>Facility ID <strong>{profile.facility_id}</strong></span></div>
      </section>

      <section className="card profile-api-card"><div className="profile-api-section-title"><div><h3>Departments & specialties</h3><p>Facility associations and their review states.</p></div><Link to="/departments" className="text-link">Manage departments <ArrowRight size={14}/></Link></div>
        <div className="association-columns"><div><h4>Departments <span>{bundle.departments.length}</span></h4>{bundle.departments.length ? <div className="association-list">{bundle.departments.map(item => <div className="association-item" key={item.department_id}><span><strong>{item.department_name}</strong><small>{item.verification_status || "Unspecified"}</small></span>{safeLink(item.source_url) && <a href={safeLink(item.source_url)!} target="_blank" rel="noreferrer" aria-label="Department source"><ExternalLink size={14}/></a>}</div>)}</div> : <p className="profile-api-empty">No departments associated.</p>}</div>
        <div><h4>Specialties <span>{bundle.specialties.length}</span></h4>{bundle.specialties.length ? <div className="association-list">{bundle.specialties.map(item => <div className="association-item" key={item.specialty_id}><span><strong>{item.specialty_name}</strong><small>{item.verification_status || "Unspecified"}</small></span>{item.is_mock && profile.can_manage && <button disabled={saving} className="icon-button danger" onClick={() => void removeSpecialty(item)} aria-label={`Remove ${item.specialty_name}`}><Trash2 size={15}/></button>}</div>)}</div> : <p className="profile-api-empty">No specialties associated.</p>}
          {profile.can_manage && <form className="specialty-add-form" onSubmit={addSpecialty}><select aria-label="Existing specialty" required value={specialtyId} onChange={e => setSpecialtyId(e.target.value)}><option value="">Add existing specialty…</option>{specialtyCatalog.map(s => <option key={s.specialty_id} value={s.specialty_id}>{s.specialty_name}</option>)}</select><button className="button outline" disabled={saving || !specialtyId}><Plus size={15}/> Add</button></form>}
        </div></div>
      </section>
      {bundle.published_details.length > 0 && <section className="card profile-api-card"><div className="profile-api-section-title"><div><h3>Published directory details</h3><p>Externally collected information shown for reference only.</p></div></div><div className="published-detail-list">{bundle.published_details.slice(0, 12).map((item, i) => <div key={`${item.field_name}-${item.collected_at}-${i}`}><span><strong>{item.field_name}</strong><small>{item.field_value || "No value"}</small></span><span>{safeLink(item.source_url) ? <a href={safeLink(item.source_url)!} target="_blank" rel="noreferrer">Source</a> : "Source unavailable"}<small>{readableDate(item.collected_at)}</small></span></div>)}</div></section>}
    </div><aside className="profile-api-aside"><section className="card profile-count-card"><div><span><Building2 size={18}/></span><strong>{profile.location_status || "Location status unknown"}</strong><small>Discovery map status</small></div><div className="profile-counts">{[[profile.total_departments, "Departments"], [profile.total_specialties, "Specialties"], [profile.total_services, "Services"], [profile.total_doctors, "Doctors"]].map(([value, label]) => <span key={String(label)}><strong>{value}</strong><small>{label}</small></span>)}</div></section>
      <section className="card operational-current"><div className="profile-api-section-title"><div><h3><Activity size={17}/> Current operational state</h3><p>Latest report for the facility or each service.</p></div>{canManageOperations && <button className="button primary" onClick={() => { setError(""); setReportOpen(true); }}><Plus size={15}/> New report</button>}</div>
        {currentReports.length ? <div className="current-report-list">{currentReports.map(report => <article key={report.operational_id}><div className="current-report-top"><strong>{report.service_name || "Whole facility"}</strong><span className={`operational-pill state-${report.operational_status.toLowerCase().replaceAll(" ", "-")}`}>{report.operational_status}</span></div><div className="capacity-line">Occupied <strong>{report.occupied_beds ?? "Not reported"}</strong><span>/</span>Available <strong>{report.available_capacity ?? "Not reported"}</strong><span>/</span>Total <strong>{report.total_capacity ?? "Not reported"}</strong></div><div className="capacity-line">General {report.general_ward_available ?? "Not reported"}/{report.general_ward_total ?? "Not reported"} | ICU {report.icu_available ?? "Not reported"}/{report.icu_total ?? "Not reported"} | Emergency {report.emergency_beds_available ?? "Not reported"}/{report.emergency_beds_total ?? "Not reported"}</div><small>{report.is_stale ? "STALE" : "CURRENT"} | {readableDate(report.last_updated)} | {report.verification_status || "Unspecified review"}</small>{report.notes && <p>{report.notes}</p>}</article>)}</div> : <div className="profile-api-empty">No operational reports yet. Submit one to establish the current state.</div>}
      </section>
    </aside></div>

    <section className="card operational-history"><div className="profile-api-section-title"><div><h3>Operational report history</h3><p>Reports are retained as historical entries; new reports never replace older ones.</p></div><select aria-label="Filter report history" value={historyFilter} onChange={e => setHistoryFilter(e.target.value)}><option value="all">All reports</option><option value="facility">Facility-wide</option>{services.map(s => <option key={s.service_id} value={s.service_id}>{s.service_name}</option>)}</select></div>
      {visibleHistory.length ? <div className="operational-history-table"><table><thead><tr><th>REPORTED AT</th><th>SERVICE</th><th>STATUS</th><th>CAPACITY</th><th>REPORTED BY</th><th>REVIEW</th><th>NOTES</th></tr></thead><tbody>{visibleHistory.map(report => <tr key={report.operational_id}><td>{readableDate(report.last_updated)}</td><td>{report.service_name || "Whole facility"}</td><td><span className={`operational-pill state-${report.operational_status.toLowerCase().replaceAll(" ", "-")}`}>{report.operational_status}</span></td><td>Occupied {report.occupied_beds ?? "Not reported"}; Available {report.available_capacity ?? "Not reported"} / {report.total_capacity ?? "Not reported"}<small>General {report.general_ward_available ?? "Not reported"}/{report.general_ward_total ?? "Not reported"} | ICU {report.icu_available ?? "Not reported"}/{report.icu_total ?? "Not reported"} | Emergency {report.emergency_beds_available ?? "Not reported"}/{report.emergency_beds_total ?? "Not reported"}</small></td><td>{report.updated_by_name || "Not recorded"}</td><td>{report.verification_status || "Unspecified"}</td><td>{report.notes || "—"}</td></tr>)}</tbody></table></div> : <div className="profile-api-empty">{loading ? "Loading report history…" : "No operational reports match this filter."}</div>}
    </section>

    {reportOpen && canManageOperations && <div className="modal-backdrop" onClick={() => !saving && setReportOpen(false)}><form className="modal operational-report-modal" onClick={e => e.stopPropagation()} onSubmit={submitReport}><div className="modal-heading"><div><span className="eyebrow">OPERATIONAL INFORMATION</span><h2>Submit new report</h2></div><button className="icon-button" type="button" aria-label="Close" onClick={() => setReportOpen(false)}>×</button></div><p className="operational-modal-note">This report is appended to operational history. Select a service to report service-level availability, or leave facility-wide selected.</p>{error && <div className="profile-api-alert error" role="alert">{error}</div>}
      <label className="profile-api-field">Report scope<select value={reportForm.service_id ?? ""} onChange={e => setReportForm(f => ({ ...f, service_id: e.target.value ? Number(e.target.value) : null }))}><option value="">Whole facility</option>{currentServices.map(service => <option key={service.service_id} value={service.service_id}>{service.service_name}</option>)}</select><small>For emergency availability, select the hospital’s existing Emergency service if listed.</small></label>
      <label className="profile-api-field">Operational status<select required value={reportForm.operational_status} onChange={e => setReportForm(f => ({ ...f, operational_status: e.target.value as OperationalInput["operational_status"] }))}>{operationalStatuses.map(s => <option key={s}>{s}</option>)}</select></label>
      <div className="profile-form-two"><label className="profile-api-field">Total capacity<input type="number" min="0" step="1" value={reportForm.total_capacity ?? ""} onChange={e => setReportForm(f => ({ ...f, total_capacity: e.target.value === "" ? null : Number(e.target.value) }))}/></label><label className="profile-api-field">Available capacity<input type="number" min="0" step="1" value={reportForm.available_capacity ?? ""} onChange={e => setReportForm(f => ({ ...f, available_capacity: e.target.value === "" ? null : Number(e.target.value) }))}/></label></div>
      <div className="profile-form-two"><label className="profile-api-field">Occupied beds<input type="number" min="0" step="1" value={reportForm.occupied_beds ?? ""} onChange={e => setReportForm(f => ({ ...f, occupied_beds: e.target.value === "" ? null : Number(e.target.value) }))}/></label><label className="profile-api-field">Emergency status<select value={reportForm.emergency_status ?? ""} onChange={e => setReportForm(f => ({ ...f, emergency_status: e.target.value ? e.target.value as OperationalInput["operational_status"] : null }))}><option value="">Not reported</option>{operationalStatuses.map(s => <option key={s}>{s}</option>)}</select></label></div>
      <div className="profile-form-two"><label className="profile-api-field">General ward total<input type="number" min="0" step="1" value={reportForm.general_ward_total ?? ""} onChange={e => setReportForm(f => ({ ...f, general_ward_total: e.target.value === "" ? null : Number(e.target.value) }))}/></label><label className="profile-api-field">General ward available<input type="number" min="0" step="1" value={reportForm.general_ward_available ?? ""} onChange={e => setReportForm(f => ({ ...f, general_ward_available: e.target.value === "" ? null : Number(e.target.value) }))}/></label></div>
      <div className="profile-form-two"><label className="profile-api-field">ICU total<input type="number" min="0" step="1" value={reportForm.icu_total ?? ""} onChange={e => setReportForm(f => ({ ...f, icu_total: e.target.value === "" ? null : Number(e.target.value) }))}/></label><label className="profile-api-field">ICU available<input type="number" min="0" step="1" value={reportForm.icu_available ?? ""} onChange={e => setReportForm(f => ({ ...f, icu_available: e.target.value === "" ? null : Number(e.target.value) }))}/></label></div>
      <div className="profile-form-two"><label className="profile-api-field">Emergency beds total<input type="number" min="0" step="1" value={reportForm.emergency_beds_total ?? ""} onChange={e => setReportForm(f => ({ ...f, emergency_beds_total: e.target.value === "" ? null : Number(e.target.value) }))}/></label><label className="profile-api-field">Emergency beds available<input type="number" min="0" step="1" value={reportForm.emergency_beds_available ?? ""} onChange={e => setReportForm(f => ({ ...f, emergency_beds_available: e.target.value === "" ? null : Number(e.target.value) }))}/></label></div>
      <div className="profile-form-two"><label className="profile-api-field">Operating hours<input maxLength={250} value={reportForm.operating_hours ?? ""} onChange={e => setReportForm(f => ({ ...f, operating_hours: e.target.value || null }))}/></label><label className="profile-api-field">Emergency operating hours<input maxLength={250} value={reportForm.emergency_operating_hours ?? ""} onChange={e => setReportForm(f => ({ ...f, emergency_operating_hours: e.target.value || null }))}/></label></div>
      <label className="profile-api-field">Reporting date and time<input required type="datetime-local" max={localDateTimeNow()} value={reportForm.last_updated.slice(0, 16)} onChange={e => setReportForm(f => ({ ...f, last_updated: e.target.value }))}/></label>
      <label className="profile-api-field">Source URL (optional)<input type="url" value={reportForm.source_url ?? ""} onChange={e => setReportForm(f => ({ ...f, source_url: e.target.value || null }))}/></label>
      <label className="profile-api-field">Notes<textarea rows={3} maxLength={5000} value={reportForm.notes ?? ""} onChange={e => setReportForm(f => ({ ...f, notes: e.target.value }))}/></label>
      <div className="modal-actions"><button type="button" className="button outline" onClick={() => setReportOpen(false)} disabled={saving}>Cancel</button><button className="button primary" disabled={saving}>{saving ? "Submitting…" : "Submit report"}</button></div>
    </form></div>}
  </div>;
}
