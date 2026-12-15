import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Activity, ArrowDownToLine, CalendarDays, Clock3, FileText, Filter, History, LockKeyhole, RefreshCw, Search, ShieldCheck, Upload, Users, X } from "lucide-react";
import {
  getMedicalRecord,
  getMedicalRecordFile,
  getRecordAccessHistory,
  listHospitalAccessRequests,
  listLinkedPatients,
  listMedicalRecords,
  listPatientConsentStatuses,
  requestRecordAccess,
  uploadMedicalRecord,
  type HospitalAccessRequest,
  type LinkedPatient,
  type MedicalRecord,
  type PatientConsentStatus,
  type RecordAccessEvent,
  type RecordCategory,
} from "../services/medical-records.service";
import "./medical-records.css";

const categories: RecordCategory[] = ["Prescription", "Lab Report", "Medical Report", "Discharge Summary", "Other"];
const errorText = (error: unknown) => {
  const candidate = error as { response?: { data?: { message?: string } }; message?: string };
  return candidate.response?.data?.message || candidate.message || "Unable to complete the request. Try again.";
};
const fmtDate = (value: string | null | undefined) => value ? new Date(value).toLocaleDateString() : "Not provided";
const fmtDateTime = (value: string | null | undefined) => value ? new Date(value).toLocaleString() : "Not recorded";

export default function MedicalRecords({ canUpload, canDownload }: { canUpload: boolean; canDownload: boolean }) {
  const [tab, setTab] = useState<"records" | "patients" | "consents" | "requests">("records");
  const [patients, setPatients] = useState<LinkedPatient[]>([]);
  const [records, setRecords] = useState<MedicalRecord[]>([]);
  const [requests, setRequests] = useState<HospitalAccessRequest[]>([]);
  const [consents, setConsents] = useState<PatientConsentStatus[]>([]);
  const [selected, setSelected] = useState<MedicalRecord | null>(null);
  const [detail, setDetail] = useState<MedicalRecord | null>(null);
  const [history, setHistory] = useState<RecordAccessEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [consentsLoading, setConsentsLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [patientFilter, setPatientFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadPatient, setUploadPatient] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<RecordCategory>("Medical Report");
  const [recordDate, setRecordDate] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [shareId, setShareId] = useState("");
  const [purpose, setPurpose] = useState("");
  const [scope, setScope] = useState<RecordCategory[]>(["Lab Report"]);
  const [duration, setDuration] = useState(30);

  const filters = useMemo(() => ({
    ...(patientFilter ? { patient_id: Number(patientFilter) } : {}),
    ...(categoryFilter ? { record_category: categoryFilter as RecordCategory } : {}),
    ...(from ? { from } : {}), ...(to ? { to } : {}),
  }), [patientFilter, categoryFilter, from, to]);

  const loadBase = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [patientRows, recordRows] = await Promise.all([listLinkedPatients(), listMedicalRecords(filters)]);
      setPatients(patientRows);
      setRecords(recordRows);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => { void loadBase(); }, [loadBase]);
  useEffect(() => {
    if (tab !== "records") return;
    const refresh = () => { if (document.visibilityState === "visible") void listMedicalRecords(filters).then(setRecords).catch(() => undefined); };
    const timer = window.setInterval(refresh, 5000);
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", onFocus); };
  }, [tab, filters]);
  useEffect(() => {
    if (tab !== "requests") return;
    const refresh = (showLoading = false) => {
      if (showLoading) setRequestsLoading(true);
      listHospitalAccessRequests().then(setRequests).catch(e => setError(errorText(e))).finally(() => { if (showLoading) setRequestsLoading(false); });
    };
    refresh(true);
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") refresh(); }, 5000);
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", onFocus); };
  }, [tab]);
  useEffect(() => {
    if (tab !== "consents") return;
    const refresh = (showLoading = false) => {
      if (showLoading) setConsentsLoading(true);
      listPatientConsentStatuses().then(setConsents).catch(e => setError(errorText(e))).finally(() => { if (showLoading) setConsentsLoading(false); });
    };
    refresh(true);
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") refresh(); }, 5000);
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", onFocus); };
  }, [tab]);

  const openDetails = async (record: MedicalRecord) => {
    setSelected(record);
    setDetail(null);
    setHistory([]);
    setError("");
    try {
      const [recordDetail, events] = await Promise.all([getMedicalRecord(record.record_id), getRecordAccessHistory(record.record_id)]);
      setDetail(recordDetail);
      setHistory(events);
    } catch (e) {
      setError(errorText(e));
    }
  };

  const handleUpload = async (event: FormEvent) => {
    event.preventDefault();
    if (!file || !uploadPatient) { setError("Choose a verified patient and a medical document."); return; }
    setBusy(true); setError(""); setSuccess("");
    try {
      await uploadMedicalRecord({
        patient_id: Number(uploadPatient), record_title: title, record_category: category,
        ...(recordDate ? { record_date: recordDate } : {}), ...(description.trim() ? { description: description.trim() } : {}), file,
      });
      setUploadOpen(false); setTitle(""); setRecordDate(""); setDescription(""); setFile(null);
      setSuccess("Hospital-contributed record uploaded securely.");
      await loadBase();
    } catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  };

  const handleRequest = async (event: FormEvent) => {
    event.preventDefault();
    if (!shareId.trim() || scope.length === 0) {
      setError("Enter the patient's SehatLink Share ID and at least one record category."); return;
    }
    setBusy(true); setError(""); setSuccess("");
    try {
      await requestRecordAccess({ share_id: shareId.trim(), purpose: purpose.trim(), requested_scope: scope, duration_days: duration });
      setShareId("");
      setPurpose("");
      setSuccess("Access request sent. The patient must approve selected records in their Medical Vault.");
      setRequests(await listHospitalAccessRequests());
    } catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  };

  const openFile = async (record: MedicalRecord, view: boolean) => {
    setBusy(true); setError("");
    const preview = view ? window.open("about:blank", "_blank") : null;
    if (view && !preview) { setBusy(false); setError("Your browser blocked the preview. Use Download instead."); return; }
    if (preview) preview.opener = null;
    try {
      const blob = await getMedicalRecordFile(record.record_id, view);
      const url = URL.createObjectURL(blob);
      if (view) {
        preview!.location.href = url;
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      } else {
        const anchor = document.createElement("a");
        anchor.href = url; anchor.download = record.file_name || `${record.record_title}.document`;
        document.body.appendChild(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(url);
      }
    } catch (e) { preview?.close(); setError(errorText(e)); }
    finally { setBusy(false); }
  };

  const toggleScope = (item: RecordCategory) => setScope(current => current.includes(item) ? current.filter(value => value !== item) : [...current, item]);

  return <div className="medical-records-page">
    <div className="medical-records-heading">
      <div><span className="eyebrow">CARE COORDINATION</span><h1>Medical records</h1><p>Manage hospital-contributed files and patient-authorized record access.</p></div>
      {canUpload && <button className="button primary" onClick={() => { setUploadOpen(true); setError(""); }}><Upload size={16}/> Upload record</button>}
    </div>

    <div className="records-privacy-note"><ShieldCheck size={18}/><span><strong>Patient consent remains in control</strong><small>Hospital uploads stay attributed to this facility. They do not unlock a patient’s Medical Vault or other records.</small></span></div>
    {error && <div className="records-alert error" role="alert">{error}<button onClick={() => setError("")} aria-label="Dismiss"><X size={16}/></button></div>}
    {success && <div className="records-alert success" role="status">{success}<button onClick={() => setSuccess("")} aria-label="Dismiss"><X size={16}/></button></div>}

    <div className="records-tabs" role="tablist" aria-label="Medical record sections">
      <button className={tab === "records" ? "active" : ""} onClick={() => setTab("records")}><FileText size={16}/> Records <span>{records.length}</span></button>
      <button className={tab === "patients" ? "active" : ""} onClick={() => setTab("patients")}><Users size={16}/> Linked patients <span>{patients.length}</span></button>
      <button className={tab === "consents" ? "active" : ""} onClick={() => setTab("consents")}><ShieldCheck size={16}/> Consent status <span>{consents.length}</span></button>
      <button className={tab === "requests" ? "active" : ""} onClick={() => setTab("requests")}><LockKeyhole size={16}/> Access requests</button>
    </div>

    {tab === "records" && <section className="card records-panel">
      <div className="records-toolbar">
        <div><h2>Authorized records</h2><p>Only verified patient links and active, record-specific consent are used for patient-shared files.</p></div>
        <button className="button outline small-button" onClick={() => void loadBase()} disabled={loading}><RefreshCw size={15}/> Refresh</button>
      </div>
      <div className="records-filters">
        <label><Users size={15}/><select value={patientFilter} onChange={e => setPatientFilter(e.target.value)} aria-label="Filter by linked patient"><option value="">All verified patients</option>{patients.filter(p => p.verification_status === "Verified").map(p => <option key={p.link_id} value={p.patient_id}>{p.patient_name} · {p.local_mrn}</option>)}</select></label>
        <label><Filter size={15}/><select value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)} aria-label="Filter by record type"><option value="">All record types</option>{categories.map(value => <option key={value}>{value}</option>)}</select></label>
        <label><CalendarDays size={15}/><input type="date" value={from} max={to || undefined} onChange={e => setFrom(e.target.value)} aria-label="Start date"/></label>
        <label><span>to</span><input type="date" value={to} min={from || undefined} onChange={e => setTo(e.target.value)} aria-label="End date"/></label>
      </div>
      {loading ? <div className="records-state"><span className="spinner"/> Loading authorized records…</div> : records.length === 0 ? <div className="records-state empty"><Search size={24}/><strong>No authorized records found</strong><span>Patient-shared records appear after patient approval. Hospital uploads require a verified patient link.</span></div> :
        <div className="records-table-wrap"><table className="records-table"><thead><tr><th>Record / Patient</th><th>Category</th><th>Source</th><th>Consent</th><th>Record date</th><th/></tr></thead><tbody>{records.map(record => <tr key={record.record_id}>
          <td><button className="record-link" onClick={() => void openDetails(record)}><strong>{record.record_title}</strong><small>{record.patient_name} · Record no. SLR-{record.record_number} · {record.file_name || "No file"}</small></button></td>
          <td>{record.record_category}</td>
          <td><span className={`record-source ${record.access_source}`}><span/>{record.access_source === "hospital_contributed" ? "Hospital-contributed" : "Patient-shared"}</span><small className="record-source-facility">{record.source_facility_name || record.source_type}</small></td>
          <td><span className={`record-consent ${record.consent_status === "Active" ? "active" : "neutral"}`}>{record.consent_status}</span>{record.consent_expires_at && <small className="record-expires">Until {fmtDate(record.consent_expires_at)}</small>}</td>
          <td>{fmtDate(record.record_date)}</td>
          <td><button className="icon-button tiny" onClick={() => void openDetails(record)} aria-label={`View ${record.record_title} details`}><Activity size={16}/></button></td>
        </tr>)}</tbody></table></div>}
    </section>}

    {tab === "patients" && <section className="card records-panel">
      <div className="records-toolbar"><div><h2>Linked patients</h2><p>Only verified links can authorize record access, uploads or access requests.</p></div></div>
      {loading ? <div className="records-state"><span className="spinner"/> Loading linked patients…</div> : patients.length === 0 ? <div className="records-state empty"><Users size={24}/><strong>No patients linked</strong><span>Verified patient relationships will appear here.</span></div> :
        <div className="records-table-wrap"><table className="records-table"><thead><tr><th>Patient</th><th>Hospital MRN</th><th>Relationship status</th><th>Linked</th></tr></thead><tbody>{patients.map(patient => <tr key={patient.link_id}><td><strong>{patient.patient_name}</strong></td><td>{patient.local_mrn}</td><td><span className={`record-consent ${patient.verification_status === "Verified" ? "active" : "neutral"}`}>{patient.verification_status}</span></td><td>{fmtDateTime(patient.created_at)}</td></tr>)}</tbody></table></div>}
    </section>}

    {tab === "consents" && <section className="card records-panel">
      <div className="records-toolbar"><div><h2>Patient consent status</h2><p>Consent controls only the explicitly selected records. Revoked and expired grants cannot retrieve files.</p></div></div>
      {consentsLoading ? <div className="records-state"><span className="spinner"/> Loading consent status…</div> : consents.length === 0 ? <div className="records-state empty"><ShieldCheck size={24}/><strong>No patient grants for this hospital</strong><span>Patient-approved consent grants and their current status will appear here.</span></div> :
        <div className="records-table-wrap"><table className="records-table"><thead><tr><th>Patient</th><th>Purpose</th><th>Shared records</th><th>Status</th><th>Granted</th><th>Expires</th></tr></thead><tbody>{consents.map(consent => <tr key={consent.consent_id}><td><strong>{consent.patient_name}</strong></td><td>{consent.purpose || "Not specified"}</td><td>{consent.shared_record_count}</td><td><span className={`record-consent ${consent.access_status === "Active" ? "active" : "neutral"}`}>{consent.access_status}</span></td><td>{fmtDateTime(consent.granted_at)}</td><td>{fmtDate(consent.expires_at)}</td></tr>)}</tbody></table></div>}
    </section>}

    {tab === "requests" && <div className="records-request-grid">
      <section className="card records-panel"><div className="records-toolbar"><div><h2>Request record access</h2><p>The patient controls which records are shared and can revoke access at any time.</p></div></div>
        <form className="records-form" onSubmit={handleRequest}>
          <label>Patient SehatLink Share ID<input required value={shareId} onChange={e => setShareId(e.target.value)} placeholder="SL-xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx" autoCapitalize="characters" autoComplete="off"/></label>
          <p className="muted">The Share ID identifies the account only. The patient must approve specific records before this hospital can view them; no hospital link is created.</p>
          <label>Purpose<input required minLength={3} maxLength={500} value={purpose} onChange={e => setPurpose(e.target.value)} placeholder="Reason for requesting access"/></label>
          <fieldset><legend>Requested record categories</legend><div className="records-scope-grid">{categories.map(item => <label key={item}><input type="checkbox" checked={scope.includes(item)} onChange={() => toggleScope(item)}/>{item}</label>)}</div></fieldset>
          <label>Requested duration<select value={duration} onChange={e => setDuration(Number(e.target.value))}><option value={7}>7 days</option><option value={30}>30 days</option><option value={60}>60 days</option><option value={90}>90 days</option></select></label>
          <button className="button primary" disabled={busy || !shareId.trim()}><LockKeyhole size={15}/>{busy ? "Sending…" : "Send patient request"}</button>
        </form>
      </section>
      <section className="card records-panel"><div className="records-toolbar"><div><h2>Request history</h2><p>Approval does not include records outside the selected scope.</p></div></div>
        {requestsLoading ? <div className="records-state"><span className="spinner"/> Loading access requests…</div> : requests.length === 0 ? <div className="records-state empty compact"><Clock3 size={22}/><strong>No access requests</strong><span>Requests you send will appear here.</span></div> : <div className="records-request-list">{requests.map(request => <article key={request.request_id}><div><strong>{request.patient_name}</strong><small>{request.purpose}</small><small>{request.requested_scope.join(", ")} · {request.requested_duration_days} days</small></div><span className={`record-consent ${request.status === "Active" ? "active" : "neutral"}`}>{request.status}</span><small>Requested {fmtDateTime(request.created_at)}{request.consent_expires_at ? ` · Access ends ${fmtDate(request.consent_expires_at)}` : ""}</small></article>)}</div>}
      </section>
    </div>}

    {uploadOpen && <div className="modal-backdrop" onClick={() => !busy && setUploadOpen(false)}><form className="modal records-upload-modal" onSubmit={handleUpload} onClick={e => e.stopPropagation()}>
      <div className="modal-heading"><div><span className="eyebrow">HOSPITAL-CONTRIBUTED</span><h2>Upload medical record</h2></div><button type="button" className="icon-button" onClick={() => setUploadOpen(false)} aria-label="Close"><X size={20}/></button></div>
      <p>Upload is attached to a verified patient link. It does not provide access to other patient records.</p>
      <label className="field">Verified patient<select required value={uploadPatient} onChange={e => setUploadPatient(e.target.value)}><option value="">Select patient</option>{patients.filter(p => p.verification_status === "Verified").map(p => <option key={p.link_id} value={p.patient_id}>{p.patient_name} · {p.local_mrn}</option>)}</select></label>
      <label className="field">Record title<input required minLength={2} maxLength={250} value={title} onChange={e => setTitle(e.target.value)}/></label>
      <label className="field">Record category<select value={category} onChange={e => setCategory(e.target.value as RecordCategory)}>{categories.map(value => <option key={value}>{value}</option>)}</select></label>
      <label className="field">Record date<input type="date" value={recordDate} onChange={e => setRecordDate(e.target.value)}/></label>
      <label className="field">Description<textarea maxLength={2000} value={description} onChange={e => setDescription(e.target.value)} rows={3}/></label>
      <label className="field">PDF, JPEG or PNG · maximum 10 MB<input required type="file" accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png" onChange={e => setFile(e.target.files?.[0] || null)}/></label>
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="modal-actions"><button type="button" className="button outline" disabled={busy} onClick={() => setUploadOpen(false)}>Cancel</button><button className="button primary" disabled={busy || patients.every(p => p.verification_status !== "Verified")}><Upload size={15}/>{busy ? "Uploading…" : "Upload securely"}</button></div>
    </form></div>}

    {selected && <div className="modal-backdrop" onClick={() => setSelected(null)}><section className="modal record-detail-modal" onClick={e => e.stopPropagation()}>
      <div className="modal-heading"><div><span className="eyebrow">{detail?.access_source === "hospital_contributed" ? "HOSPITAL-CONTRIBUTED" : "PATIENT-SHARED"}</span><h2>{detail?.record_title || selected.record_title}</h2></div><button className="icon-button" onClick={() => setSelected(null)} aria-label="Close"><X size={20}/></button></div>
      {!detail ? <div className="records-state"><span className="spinner"/> Loading record details…</div> : <>
        <div className="record-detail-grid"><div><small>Patient</small><strong>{detail.patient_name}</strong></div><div><small>Category</small><strong>{detail.record_category}</strong></div><div><small>Source</small><strong>{detail.source_facility_name || detail.source_type}</strong></div><div><small>Consent</small><strong>{detail.consent_status}{detail.consent_expires_at ? ` · through ${fmtDate(detail.consent_expires_at)}` : ""}</strong></div><div><small>Record date</small><strong>{fmtDate(detail.record_date)}</strong></div><div><small>Uploaded by</small><strong>{detail.uploaded_by_name || "Unavailable"}</strong></div><div><small>Added</small><strong>{fmtDateTime(detail.created_at)}</strong></div><div><small>File</small><strong>{detail.file_name || "Not uploaded"}{detail.file_size_bytes ? ` · ${(detail.file_size_bytes / 1024 / 1024).toFixed(1)} MB` : ""}</strong></div></div>
        {detail.description && <p className="record-detail-description">{detail.description}</p>}
        {detail.consent_purpose && <p className="record-consent-purpose"><ShieldCheck size={16}/> Purpose approved: {detail.consent_purpose}</p>}
        <div className="record-actions">{detail.storage_status === "Uploaded" && <>{canDownload && <><button className="button outline" disabled={busy} onClick={() => void openFile(detail, true)}><Search size={15}/> View file</button><button className="button primary" disabled={busy} onClick={() => void openFile(detail, false)}><ArrowDownToLine size={15}/> Download</button></>}</>}</div>
        <div className="record-history"><h3><History size={17}/> Access history</h3>{history.length === 0 ? <p>No access history is recorded yet.</p> : history.map(event => <div className="record-history-event" key={event.audit_id}><span className={`history-dot ${event.outcome.toLowerCase()}`}/><span><strong>{event.action.replaceAll("_", " ")}</strong><small>{event.actor_name || "Unknown actor"}{event.staff_id ? ` · Staff #${event.staff_id}` : ""} · {event.hospital_name || event.actor_type}</small></span><span className={`history-outcome ${event.outcome.toLowerCase()}`}>{event.outcome}</span><time>{fmtDateTime(event.created_at)}</time></div>)}</div>
      </>}
    </section></div>}
  </div>;
}
