import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CalendarClock, Check, Clock3, Eye, Pencil, Plus, Search, ShieldCheck, Trash2, X } from "lucide-react";
import { createDoctor, createDoctorSchedule, doctorError, getDoctor, getDoctorCatalog, listDoctorSchedules, listDoctors, removeDoctor, removeDoctorSchedule, updateDoctor, updateDoctorSchedule, type Doctor, type DoctorSchedule, type ScheduleInput } from "../services/doctors.service";
import type { DoctorInput } from "../services/doctors.service";

const blankDoctor = (): DoctorInput => ({ doctor_name: "", qualification: "", pmdc_number: "", is_active: true, experience_years: null, consultation_fee: null, specialty_id: null, opd_days: "", opd_timings: "", source_url: "" });
const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
function safeExternalUrl(value: string | null | undefined) {
  if (!value) return null;
  try { const url = new URL(value); return url.protocol === "https:" || url.protocol === "http:" ? url.href : null; }
  catch { return null; }
}
function scheduleForm(schedule?: DoctorSchedule): ScheduleInput {
  const match = schedule?.timings.match(/(\d{1,2}:\d{2})\s*(AM|PM)?\s*(?:-|–|to)\s*(\d{1,2}:\d{2})\s*(AM|PM)?/i);
  const convert = (time: string, period?: string) => {
    let [hour, minute] = time.split(":").map(Number);
    if (period) hour = hour % 12 + (/PM/i.test(period) ? 12 : 0);
    return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  };
  return { day_name: schedule?.day_name ?? "Monday", start_time: match ? convert(match[1], match[2]) : "09:00", end_time: match ? convert(match[3], match[4]) : "17:00", venue: schedule?.venue ?? "", source_url: schedule?.source_url ?? "" };
}

export default function Doctors({ canManage = true }: { canManage?: boolean }) {
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [departments, setDepartments] = useState<{ department_id: number; department_name: string }[]>([]);
  const [specialties, setSpecialties] = useState<{ specialty_id: number; specialty_name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [query, setQuery] = useState("");
  const [specialtyFilter, setSpecialtyFilter] = useState("all");
  const [editor, setEditor] = useState<Doctor | "new" | null>(null);
  const [form, setForm] = useState<DoctorInput>(blankDoctor());
  const [detail, setDetail] = useState<Doctor | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [schedules, setSchedules] = useState<DoctorSchedule[]>([]);
  const [scheduleEditor, setScheduleEditor] = useState<DoctorSchedule | "new" | null>(null);
  const [scheduleFormData, setScheduleFormData] = useState<ScheduleInput>(scheduleForm());

  const refresh = async () => {
    setLoading(true); setError("");
    try { const response = await listDoctors(); setDoctors(response.data); }
    catch (e) { setError(doctorError(e, "Unable to load doctors.")); }
    finally { setLoading(false); }
  };
  useEffect(() => {
    void refresh();
    getDoctorCatalog().then(r => { setDepartments(r.data.departments); setSpecialties(r.data.specialties); }).catch(e => setError(doctorError(e, "Unable to load hospital departments and specialties.")));
  }, []);
  const filtered = useMemo(() => doctors.filter(d => `${d.doctor_name} ${d.qualification ?? ""} ${d.specialty_name ?? ""}`.toLowerCase().includes(query.toLowerCase()) && (specialtyFilter === "all" || String(d.specialty_id ?? "none") === specialtyFilter)), [doctors, query, specialtyFilter]);

  const openEditor = (doctor?: Doctor) => {
    setError(""); setSuccess(""); setEditor(doctor ?? "new");
    setForm(doctor ? { doctor_name: doctor.doctor_name, qualification: doctor.qualification, pmdc_number: doctor.pmdc_number, is_active: doctor.is_active, experience_years: doctor.experience_years, consultation_fee: doctor.consultation_fee == null ? null : Number(doctor.consultation_fee), specialty_id: doctor.specialty_id, opd_days: doctor.opd_days, opd_timings: doctor.opd_timings, source_url: doctor.source_url } : blankDoctor());
  };
  const saveDoctor = async (e: FormEvent) => {
    e.preventDefault(); setSaving(true); setError(""); setSuccess("");
    const payload: DoctorInput = { ...form, doctor_name: form.doctor_name.trim(), qualification: form.qualification?.trim() || null, opd_days: form.opd_days?.trim() || null, opd_timings: form.opd_timings?.trim() || null, source_url: form.source_url?.trim() || null };
    try {
      if (editor === "new") await createDoctor(payload); else if (editor) await updateDoctor(editor.doctor_id, payload);
      setEditor(null); setSuccess(editor === "new" ? "Doctor added." : "Doctor profile updated."); await refresh();
    } catch (e) { setError(doctorError(e, "Unable to save doctor profile.")); }
    finally { setSaving(false); }
  };
  const openDetails = async (doctor: Doctor) => {
    setDetail(doctor); setSchedules([]); setError(""); setSuccess(""); setDetailLoading(true);
    try {
      const [d, s] = await Promise.all([getDoctor(doctor.doctor_id), listDoctorSchedules(doctor.doctor_id)]);
      setDetail(d.data); setSchedules(s.data);
    } catch (e) { setError(doctorError(e, "Unable to load doctor details and schedules.")); }
    finally { setDetailLoading(false); }
  };
  const saveSchedule = async (e: FormEvent) => {
    e.preventDefault(); if (!detail) return;
    if (scheduleFormData.start_time >= scheduleFormData.end_time) { setError("End time must be after start time."); return; }
    setSaving(true); setError(""); setSuccess("");
    try {
      if (scheduleEditor === "new") await createDoctorSchedule(detail.doctor_id, scheduleFormData);
      else if (scheduleEditor) await updateDoctorSchedule(detail.doctor_id, scheduleEditor.schedule_id, scheduleFormData);
      setScheduleEditor(null); const refreshed = await listDoctorSchedules(detail.doctor_id); setSchedules(refreshed.data); setSuccess("Schedule saved."); await refresh();
    } catch (e) { setError(doctorError(e, "Unable to save schedule. Check for conflicting times.")); }
    finally { setSaving(false); }
  };
  const deleteSchedule = async (schedule: DoctorSchedule) => {
    if (!detail || !window.confirm(`Remove the ${schedule.day_name} schedule?`)) return;
    setSaving(true); setError(""); setSuccess("");
    try { await removeDoctorSchedule(detail.doctor_id, schedule.schedule_id); setSchedules((current) => current.filter(s => s.schedule_id !== schedule.schedule_id)); setSuccess("Schedule removed."); await refresh(); }
    catch (e) { setError(doctorError(e, "Unable to remove schedule.")); }
    finally { setSaving(false); }
  };
  const deleteDoctor = async (doctor: Doctor) => {
    if (!window.confirm(`Remove ${doctor.doctor_name} and all schedules attached to this doctor?`)) return;
    setSaving(true); setError(""); setSuccess("");
    try { await removeDoctor(doctor.doctor_id); setDetail(null); setSuccess("Doctor and attached schedules removed."); await refresh(); }
    catch (e) { setError(doctorError(e, "Unable to remove doctor.")); }
    finally { setSaving(false); }
  };
  const updateField = <K extends keyof DoctorInput>(key: K, value: DoctorInput[K]) => setForm(current => ({ ...current, [key]: value }));

  return <div className="doctors-page">
    <header className="doctors-heading"><div><span className="eyebrow">CLINICAL TEAM</span><h1>Doctors & schedules</h1><p>Manage doctors associated with {doctors[0]?.facility_id ? "your hospital" : "your facility"} and their weekly availability.</p></div>{canManage && <button className="button primary" onClick={() => openEditor()}><Plus size={17}/> Add doctor</button>}</header>
    <div className="doctor-schema-note"><ShieldCheck size={18}/><span>Doctor profiles support qualifications, experience, fees, OPD details, and specialties. Department assignment and an active/inactive flag are not available in the current schema.</span></div>
    {error && !editor && !detail && <div className="doctor-alert error" role="alert">{error}</div>}{success && !editor && !detail && <div className="doctor-alert success" role="status"><Check size={16}/>{success}</div>}
    <div className="doctor-toolbar"><label><Search size={16}/><input placeholder="Search doctor, qualification or specialty" value={query} onChange={e => setQuery(e.target.value)}/></label><select aria-label="Filter by specialty" value={specialtyFilter} onChange={e => setSpecialtyFilter(e.target.value)}><option value="all">All specialties</option><option value="none">No specialty assigned</option>{specialties.map(s => <option key={s.specialty_id} value={s.specialty_id}>{s.specialty_name}</option>)}</select><span>{filtered.length} doctors</span></div>
    <section className="card doctor-list">{loading ? <div className="doctor-empty"><span className="spinner"/> Loading doctors…</div> : !filtered.length ? <div className="doctor-empty"><Eye size={24}/><strong>{query || specialtyFilter !== "all" ? "No matching doctors" : "No doctors listed for this facility"}</strong><span>{query || specialtyFilter !== "all" ? "Change the filters and try again." : "Add a doctor profile to begin managing the clinical team."}</span></div> : <div className="doctor-table-wrap"><table><thead><tr><th>DOCTOR</th><th>SPECIALTY</th><th>QUALIFICATION</th><th>EXPERIENCE</th><th>CONSULTATION FEE</th><th>OPD DAYS</th><th>REVIEW</th><th/></tr></thead><tbody>{filtered.map(doctor => <tr key={doctor.doctor_id}><td><strong className="doctor-name">{doctor.doctor_name}</strong><small>Doctor #{doctor.doctor_id}</small></td><td>{doctor.specialty_name ?? "—"}</td><td>{doctor.qualification || "—"}</td><td>{doctor.experience_years == null ? "—" : `${doctor.experience_years} yrs`}</td><td>{doctor.consultation_fee == null ? "—" : `PKR ${Number(doctor.consultation_fee).toLocaleString()}`}</td><td>{doctor.opd_days || "—"}</td><td><span className="doctor-review">{doctor.verification_status || "Unspecified"}</span></td><td className="doctor-actions"><button className="button outline small" onClick={() => void openDetails(doctor)}>Details</button>{doctor.can_manage && canManage && <button className="icon-button" onClick={() => openEditor(doctor)} title="Edit doctor"><Pencil size={16}/></button>}</td></tr>)}</tbody></table></div>}</section>
    {departments.length > 0 && <p className="doctor-department-context">Hospital departments: {departments.map(d => d.department_name).join(" · ")}. Doctor assignment is unsupported by the current relationships.</p>}

    {editor && <div className="modal-backdrop" onClick={() => !saving && setEditor(null)}><form className="modal doctor-modal" onSubmit={saveDoctor} onClick={e => e.stopPropagation()}><div className="modal-heading"><div><span className="eyebrow">DOCTOR PROFILE</span><h2>{editor === "new" ? "Add doctor" : "Edit doctor"}</h2></div><button type="button" className="icon-button" aria-label="Close" onClick={() => setEditor(null)}><X size={20}/></button></div>{error && <div className="doctor-alert error" role="alert">{error}</div>}
      <label className="field">Doctor name<input required minLength={2} maxLength={150} value={form.doctor_name} onChange={e => updateField("doctor_name", e.target.value)}/></label>
      <label className="field">Qualification<input maxLength={250} value={form.qualification ?? ""} onChange={e => updateField("qualification", e.target.value)}/></label>
      <div className="doctor-form-row"><label className="field">PMDC number<input maxLength={60} value={form.pmdc_number ?? ""} onChange={e => updateField("pmdc_number", e.target.value)}/></label><label className="field doctor-active-field"><input type="checkbox" checked={form.is_active} onChange={e => updateField("is_active", e.target.checked)}/> Active at this facility</label></div>
      <div className="doctor-form-row"><label className="field">Specialty<select value={form.specialty_id ?? ""} onChange={e => updateField("specialty_id", e.target.value ? Number(e.target.value) : null)}><option value="">No specialty</option>{specialties.map(s => <option key={s.specialty_id} value={s.specialty_id}>{s.specialty_name}</option>)}</select></label><label className="field">Experience (years)<input type="number" min="0" step="1" value={form.experience_years ?? ""} onChange={e => updateField("experience_years", e.target.value === "" ? null : Number(e.target.value))}/></label></div>
      <div className="doctor-form-row"><label className="field">Consultation fee (PKR)<input type="number" min="0" max="99999999.99" step="0.01" value={form.consultation_fee ?? ""} onChange={e => updateField("consultation_fee", e.target.value === "" ? null : Number(e.target.value))}/></label><label className="field">OPD days<input maxLength={150} placeholder="e.g. Monday, Wednesday" value={form.opd_days ?? ""} onChange={e => updateField("opd_days", e.target.value)}/></label></div>
      <label className="field">OPD timings<input maxLength={150} placeholder="e.g. 09:00 AM – 01:00 PM" value={form.opd_timings ?? ""} onChange={e => updateField("opd_timings", e.target.value)}/></label>
      <label className="field">Source URL<input type="url" placeholder="https://…" value={form.source_url ?? ""} onChange={e => updateField("source_url", e.target.value)}/><small>Leave blank when there is no published profile source.</small></label>
      <div className="doctor-form-foot">Changes return the doctor profile to Pending review.</div><div className="modal-actions"><button type="button" className="button outline" onClick={() => setEditor(null)} disabled={saving}>Cancel</button><button className="button primary" disabled={saving}>{saving ? "Saving…" : <><Check size={16}/> Save doctor</>}</button></div>
    </form></div>}

    {detail && <div className="modal-backdrop" onClick={() => !saving && setDetail(null)}><section className="modal doctor-detail-modal" onClick={e => e.stopPropagation()}><div className="modal-heading"><div><span className="eyebrow">DOCTOR DETAILS</span><h2>{detail.doctor_name}</h2></div><button type="button" className="icon-button" aria-label="Close" onClick={() => setDetail(null)}><X size={20}/></button></div>{error && <div className="doctor-alert error" role="alert">{error}</div>}{success && <div className="doctor-alert success" role="status"><Check size={16}/>{success}</div>}
      <div className="doctor-detail-grid"><div><small>Specialty</small><strong>{detail.specialty_name || "Not assigned"}</strong></div><div><small>Qualification</small><strong>{detail.qualification || "Not listed"}</strong></div><div><small>PMDC number</small><strong>{detail.pmdc_number || "Not listed"}</strong></div><div><small>Facility status</small><strong>{detail.is_active ? "Active" : "Inactive"}</strong></div><div><small>Experience</small><strong>{detail.experience_years == null ? "Not listed" : `${detail.experience_years} years`}</strong></div><div><small>Consultation fee</small><strong>{detail.consultation_fee == null ? "Not listed" : `PKR ${Number(detail.consultation_fee).toLocaleString()}`}</strong></div><div><small>OPD days and timings</small><strong>{[detail.opd_days, detail.opd_timings].filter(Boolean).join(" · ") || "Not listed"}</strong></div><div><small>Profile review status</small><strong>{detail.verification_status || "Unspecified"}</strong></div><div className="wide"><small>Profile source</small><strong>{safeExternalUrl(detail.source_url) ? <a href={safeExternalUrl(detail.source_url)!} target="_blank" rel="noreferrer">{detail.source_url}</a> : detail.source_url || "Not provided"}</strong></div></div>
      <div className="doctor-schedules-head"><div><h3><CalendarClock size={18}/> Weekly schedules</h3><p>Schedule rows use the day, time, venue, source, and review status recorded in the database.</p></div>{detail.can_manage && canManage && <button className="button primary" onClick={() => { setScheduleFormData(scheduleForm()); setScheduleEditor("new"); setError(""); }}><Plus size={15}/> Add schedule</button>}</div>
      {detailLoading ? <div className="doctor-schedule-empty"><span className="spinner"/> Loading doctor details and schedules…</div> : schedules.length ? <div className="schedule-list">{schedules.map(s => <article className="schedule-card" key={s.schedule_id}><div className="schedule-day"><CalendarClock size={16}/><strong>{s.day_name}</strong></div><div className="schedule-time"><Clock3 size={15}/>{s.timings}</div><div><strong>{s.venue}</strong><small>{s.verification_status}</small></div>{safeExternalUrl(s.source_url) ? <a href={safeExternalUrl(s.source_url)!} target="_blank" rel="noreferrer">Source</a> : <span>Source unavailable</span>}{detail.can_manage && canManage && <div className="schedule-actions"><button className="icon-button" title="Edit schedule" onClick={() => { setScheduleFormData(scheduleForm(s)); setScheduleEditor(s); setError(""); }}><Pencil size={15}/></button><button className="icon-button danger" title="Remove schedule" disabled={saving} onClick={() => void deleteSchedule(s)}><Trash2 size={15}/></button></div>}</article>)}</div> : <div className="doctor-schedule-empty">No schedules recorded for this doctor.</div>}
      {detail.can_manage && canManage && <div className="doctor-detail-actions"><button className="button outline" onClick={() => openEditor(detail)}><Pencil size={15}/> Edit profile</button><button className="button danger-outline" disabled={saving} onClick={() => void deleteDoctor(detail)}><Trash2 size={15}/> Remove doctor</button></div>}
      {scheduleEditor && <form className="schedule-editor" onSubmit={saveSchedule}><div className="schedule-editor-head"><strong>{scheduleEditor === "new" ? "Add schedule" : "Edit schedule"}</strong><button type="button" className="icon-button" onClick={() => setScheduleEditor(null)} aria-label="Close schedule form"><X size={17}/></button></div>{error && <div className="doctor-alert error">{error}</div>}<div className="doctor-form-row"><label className="field">Day<select value={scheduleFormData.day_name} onChange={e => setScheduleFormData(s => ({ ...s, day_name: e.target.value }))}>{weekdays.map(day => <option key={day}>{day}</option>)}</select></label><label className="field">Venue<input required maxLength={2000} value={scheduleFormData.venue} onChange={e => setScheduleFormData(s => ({ ...s, venue: e.target.value }))}/></label></div><div className="doctor-form-row"><label className="field">Start time<input required type="time" value={scheduleFormData.start_time} onChange={e => setScheduleFormData(s => ({ ...s, start_time: e.target.value }))}/></label><label className="field">End time<input required type="time" value={scheduleFormData.end_time} onChange={e => setScheduleFormData(s => ({ ...s, end_time: e.target.value }))}/></label></div><label className="field">Source URL<input required type="url" value={scheduleFormData.source_url} onChange={e => setScheduleFormData(s => ({ ...s, source_url: e.target.value }))}/></label><div className="schedule-editor-foot">Times are stored as a range in the existing timings field. Overlapping ranges on the same weekday are rejected.</div><div className="modal-actions"><button type="button" className="button outline" onClick={() => setScheduleEditor(null)} disabled={saving}>Cancel</button><button className="button primary" disabled={saving}>{saving ? "Saving…" : "Save schedule"}</button></div></form>}
    </section></div>}
  </div>;
}
