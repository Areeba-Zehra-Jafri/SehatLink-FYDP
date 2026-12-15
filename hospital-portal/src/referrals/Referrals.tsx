import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Activity, ArrowDownLeft, ArrowUpRight, Check, Clock3, Eye, Plus, RefreshCw, Search, ShieldCheck, X } from "lucide-react";
import { createReferral, downloadReferralAttachment, getReferral, getReferralHistory, listFacilityDoctors, listFacilitySpecialties, listReferralAttachments, listReferralFacilities, listReferrals, referralError, updateReferralStatus, uploadReferralAttachment, type Referral, type ReferralAttachment, type ReferralDoctor, type ReferralFacility, type ReferralHistory, type ReferralSpecialty, type ReferralStatus } from "../services/referrals.service";

const statuses: ReferralStatus[] = ["Draft", "Created", "Submitted", "Received", "Under Review", "Accepted", "Rejected", "Completed"];
const dateLabel = (value: string) => new Date(value).toLocaleString();

export default function Referrals({ canCreate = true, canManage = true }: { canCreate?: boolean; canManage?: boolean }) {
  const [items, setItems] = useState<Referral[]>([]);
  const [facilities, setFacilities] = useState<ReferralFacility[]>([]);
  const [tab, setTab] = useState<"Outgoing" | "Incoming">("Outgoing");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All statuses");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<Referral | null>(null);
  const [detail, setDetail] = useState<Referral | null>(null);
  const [history, setHistory] = useState<ReferralHistory[]>([]);
  const [patientId, setPatientId] = useState("");
  const [facilityId, setFacilityId] = useState("");
  const [specialties, setSpecialties] = useState<ReferralSpecialty[]>([]);
  const [doctors, setDoctors] = useState<ReferralDoctor[]>([]);
  const [doctorId, setDoctorId] = useState("");
  const [priority, setPriority] = useState<"Routine" | "Urgent" | "Emergency">("Routine");
  const [attachments, setAttachments] = useState<ReferralAttachment[]>([]);
  const [specialtyId, setSpecialtyId] = useState("");
  const [reason, setReason] = useState("");
  const [clinicalSummary, setClinicalSummary] = useState("");
  const [nextStatus, setNextStatus] = useState<ReferralStatus | "">("");
  const [remarks, setRemarks] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");

  const refresh = async () => {
    setLoading(true); setError("");
    try { const response = await listReferrals(); setItems(response.data); }
    catch (e) { setError(referralError(e, "Unable to load referrals. Please try again.")); }
    finally { setLoading(false); }
  };
  useEffect(() => {
    void refresh();
    if (canCreate) listReferralFacilities().then(f => setFacilities(f.data)).catch(e => setError(referralError(e, "Unable to load referral options.")));
  }, [canCreate]);
  useEffect(() => { const timer = window.setInterval(() => { void refresh(); }, 5000); return () => window.clearInterval(timer); }, []);
  useEffect(() => {
    const hasOutgoing = items.some(item => item.referral_direction === "Outgoing");
    const hasIncoming = items.some(item => item.referral_direction === "Incoming");
    if (!hasOutgoing && hasIncoming) setTab("Incoming");
  }, [items]);
  useEffect(() => {
    if (!facilityId || !canCreate) { setSpecialties([]); setSpecialtyId(""); setDoctors([]); setDoctorId(""); return; }
    Promise.all([listFacilitySpecialties(facilityId), listFacilityDoctors(facilityId)]).then(([s, d]) => { setSpecialties(s.data); setDoctors(d.data); }).catch(e => setError(referralError(e, "Unable to load receiving hospital options.")));
  }, [facilityId, canCreate]);
  const filtered = useMemo(() => items.filter(item => item.referral_direction === tab && `${item.request_reference} ${item.patient_name} ${item.sending_hospital} ${item.receiving_hospital} ${item.status}`.toLowerCase().includes(query.toLowerCase()) && (filter === "All statuses" || item.status === filter)), [items, tab, query, filter]);

  const openDetail = async (item: Referral) => {
    setSelected(item); setDetail(null); setHistory([]); setError("");
    try {
      const [d, h, a] = await Promise.all([getReferral(item.referral_id), getReferralHistory(item.referral_id), listReferralAttachments(item.referral_id)]);
      setDetail(d.data); setHistory(h.data); setAttachments(a.data);
      setNextStatus(item.referral_direction === "Outgoing" && ["Draft", "Created"].includes(item.status) ? "Submitted" : item.status === "Submitted" ? "Received" : item.status === "Received" ? "Under Review" : item.status === "Under Review" ? "Accepted" : item.status === "Accepted" ? "Completed" : "");
    } catch (e) { setError(referralError(e, "Unable to load referral details.")); }
  };
  const onCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!window.confirm("Create this referral for the selected patient and receiving facility?")) return;
    setSaving(true); setError(""); setSuccess("");
    try {
      await createReferral({ patient_referral_id: patientId.trim().toUpperCase(), receiving_facility_id: facilityId, ...(specialtyId ? { specialty_id: Number(specialtyId) } : {}), ...(doctorId ? { doctor_id: Number(doctorId) } : {}), priority, referral_reason: reason.trim(), clinical_summary: clinicalSummary.trim() });
      setSuccess("Referral submitted. The receiving hospital can now see it under Incoming referrals."); setCreateOpen(false); setPatientId(""); setFacilityId(""); setReason(""); setClinicalSummary(""); setSpecialtyId(""); setDoctorId(""); setPriority("Routine"); await refresh();
    } catch (e) { setError(referralError(e, "Unable to create referral.")); }
    finally { setSaving(false); }
  };
  const onStatus = async (e: FormEvent) => {
    e.preventDefault(); if (!detail || !nextStatus) return;
    if (!window.confirm(`Confirm changing this referral to ${nextStatus}?`)) return;
    setSaving(true); setError(""); setSuccess("");
    try {
      await updateReferralStatus(detail.referral_id, { status: nextStatus, ...(remarks.trim() ? { remarks: remarks.trim() } : {}), ...(nextStatus === "Rejected" ? { rejection_reason: rejectionReason.trim() } : {}) });
      const fresh = await getReferral(detail.referral_id); setDetail(fresh.data); setRemarks(""); setRejectionReason(""); setSuccess(`Referral status updated to ${nextStatus}.`);
      setNextStatus(fresh.data.referral_direction === "Outgoing" ? (["Draft", "Created"].includes(fresh.data.status) ? "Submitted" : "") : fresh.data.status === "Submitted" ? "Received" : fresh.data.status === "Received" ? "Under Review" : fresh.data.status === "Under Review" ? "Accepted" : fresh.data.status === "Accepted" ? "Completed" : "");
      const h = await getReferralHistory(detail.referral_id); setHistory(h.data); await refresh();
    } catch (e) { setError(referralError(e, "Unable to update referral status.")); }
    finally { setSaving(false); }
  };
  const closeDetail = () => { setSelected(null); setDetail(null); setHistory([]); setError(""); };
  const allowedNext = detail?.referral_direction === "Outgoing" ? (["Draft", "Created"].includes(detail.status) ? "Submitted" : "") : detail?.status === "Submitted" ? "Received" : detail?.status === "Received" ? "Under Review" : detail?.status === "Under Review" ? "Accepted" : detail?.status === "Accepted" ? "Completed" : "";
  const onAttachment = async (file?: File) => {
    if (!file || !detail) return;
    setSaving(true); setError(""); setSuccess("");
    try { await uploadReferralAttachment(detail.referral_id, file); setAttachments((await listReferralAttachments(detail.referral_id)).data); setSuccess("Supporting document uploaded."); }
    catch (e) { setError(referralError(e, "Unable to upload supporting document.")); }
    finally { setSaving(false); }
  };

  return <div className="referrals-page">
    <header className="referrals-heading"><div><span className="eyebrow">CARE COORDINATION</span><h1>Referrals</h1><p>Create and track referrals between verified SehatLink facilities.</p></div>{canCreate && <button className="button primary" onClick={() => { setError(""); setCreateOpen(true); }}><Plus size={17}/> Create referral</button>}</header>
    <div className="referral-info"><ShieldCheck size={18}/><span>Only verified patients linked to your hospital can be referred. A referral does not grant access to the patient’s other records.</span></div>
    {error && !selected && <div className="referral-alert error" role="alert">{error}</div>}{success && <div className="referral-alert success" role="status"><Check size={16}/>{success}</div>}
    <div className="referral-toolbar"><div className="referral-tabs"><button className={tab === "Outgoing" ? "active" : ""} onClick={() => setTab("Outgoing")}><ArrowUpRight size={17}/> Outgoing <b>{items.filter(x => x.referral_direction === "Outgoing").length}</b></button><button className={tab === "Incoming" ? "active" : ""} onClick={() => setTab("Incoming")}><ArrowDownLeft size={17}/> Incoming <b>{items.filter(x => x.referral_direction === "Incoming").length}</b></button></div><div className="referral-filters"><label><Search size={16}/><input placeholder="Search patient, facility or reference" value={query} onChange={e => setQuery(e.target.value)}/></label><select value={filter} onChange={e => setFilter(e.target.value)} aria-label="Filter by status"><option>All statuses</option>{statuses.map(s => <option key={s}>{s}</option>)}</select><button className="button outline" onClick={() => void refresh()} disabled={loading}><RefreshCw size={15}/> Refresh</button></div></div>
    <section className="card referrals-list"><div className="referrals-list-head"><div><h2>{tab} referrals</h2><p>{tab === "Outgoing" ? "Referrals created by your hospital" : "Submitted referrals addressed to your hospital"}</p></div><span>{filtered.length} shown</span></div>
      {loading ? <div className="referral-empty"><span className="spinner"/> Loading referrals…</div> : filtered.length === 0 ? <div className="referral-empty"><Activity size={23}/><strong>{query || filter !== "All statuses" ? "No matching referrals" : `No ${tab.toLowerCase()} referrals yet`}</strong><span>{query || filter !== "All statuses" ? "Adjust your search or status filter." : tab === "Outgoing" ? "Create a referral for a verified patient to get started." : "Incoming referrals will appear here after they are submitted."}</span></div> : <div className="referral-table-wrap"><table><thead><tr><th>REFERENCE / PATIENT</th><th>{tab === "Outgoing" ? "RECEIVING FACILITY" : "REFERRING FACILITY"}</th><th>REASON</th><th>STATUS</th><th>UPDATED</th><th/></tr></thead><tbody>{filtered.map(item => <tr key={item.referral_id}><td><strong className="ref-code">{item.request_reference}</strong><span className="ref-patient">{item.patient_name}</span></td><td>{tab === "Outgoing" ? item.receiving_hospital : item.sending_hospital}</td><td className="ref-reason">{item.referral_reason}</td><td><span className={`status-pill status-${item.status.toLowerCase().replaceAll(" ", "-")}`}><i/>{item.status}</span></td><td>{dateLabel(item.updated_at)}</td><td><button className="button outline small" onClick={() => void openDetail(item)}><Eye size={15}/> Details</button></td></tr>)}</tbody></table></div>}
    </section>
    {createOpen && canCreate && <div className="modal-backdrop" onClick={() => !saving && setCreateOpen(false)}><form className="modal referral-modal" onSubmit={onCreate} onClick={e => e.stopPropagation()}><div className="modal-heading"><div><span className="eyebrow">NEW REFERRAL</span><h2>Create referral</h2></div><button type="button" className="icon-button" aria-label="Close" onClick={() => setCreateOpen(false)}><X size={20}/></button></div><p className="ref-modal-help">Select a verified patient and an eligible receiving facility. Referral details are visible to both hospitals.</p>
      {error && <div className="referral-alert error" role="alert">{error}</div>}
      <label className="field">Patient SehatLink ID<input required value={patientId} onChange={e => setPatientId(e.target.value)} placeholder="SLP-0123456789ABCDEF" maxLength={20} autoCapitalize="characters"/><small>Enter the ID provided by the patient. It identifies the account; verify the patient’s identity before submitting.</small></label>
      <label className="field">Receiving facility<select required value={facilityId} onChange={e => setFacilityId(e.target.value)}><option value="">Select facility</option>{facilities.map(f => <option key={f.facility_id} value={f.facility_id}>{f.facility_name} · {f.city}{f.area ? `, ${f.area}` : ""}</option>)}</select></label>
      <label className="field">Specialty (optional)<select value={specialtyId} onChange={e => setSpecialtyId(e.target.value)} disabled={!facilityId}><option value="">No specialty selected</option>{specialties.map(s => <option key={s.specialty_id} value={s.specialty_id}>{s.specialty_name}</option>)}</select></label>
      <label className="field">Receiving doctor (optional)<select value={doctorId} onChange={e => setDoctorId(e.target.value)} disabled={!facilityId}><option value="">No doctor selected</option>{doctors.filter(d => !specialtyId || d.specialty_id === Number(specialtyId)).map(d => <option key={d.doctor_id} value={d.doctor_id}>{d.doctor_name}</option>)}</select></label>
      <label className="field">Urgency<select value={priority} onChange={e => setPriority(e.target.value as typeof priority)}><option value="Routine">Routine</option><option value="Urgent">Urgent</option><option value="Emergency">Emergency</option></select></label>
      <label className="field">Referral reason<textarea required minLength={5} maxLength={1000} rows={3} value={reason} onChange={e => setReason(e.target.value)} placeholder="Why is this referral needed?"/></label>
      <label className="field">Clinical summary<textarea required minLength={5} maxLength={5000} rows={5} value={clinicalSummary} onChange={e => setClinicalSummary(e.target.value)} placeholder="Relevant history, findings and treatment to date"/></label>
      <div className="modal-actions"><button type="button" className="button outline" onClick={() => setCreateOpen(false)} disabled={saving}>Cancel</button><button className="button primary" disabled={saving || facilities.length === 0}>{saving ? "Creating…" : <><Plus size={16}/> Create referral</>}</button></div>
    </form></div>}
    {selected && <div className="modal-backdrop" onClick={closeDetail}><section className="modal referral-detail-modal" onClick={e => e.stopPropagation()}><div className="modal-heading"><div><span className="eyebrow">{selected.referral_direction} REFERRAL</span><h2>{selected.request_reference}</h2></div><button type="button" className="icon-button" aria-label="Close" onClick={closeDetail}><X size={20}/></button></div>
      {error && <div className="referral-alert error" role="alert">{error}</div>}{success && <div className="referral-alert success" role="status">{success}</div>}
      {!detail ? <div className="referral-empty"><span className="spinner"/> Loading referral details…</div> : <><div className="ref-detail-summary"><div><small>Patient</small><strong>{detail.patient_name}</strong>{detail.patient_referral_id && <small>SehatLink ID: {detail.patient_referral_id}</small>}</div><div><small>Current status</small><span className={`status-pill status-${detail.status.toLowerCase().replaceAll(" ", "-")}`}><i/>{detail.status}</span></div><div><small>Referring hospital</small><strong>{detail.sending_hospital}</strong></div><div><small>Receiving hospital</small><strong>{detail.receiving_hospital}</strong></div><div><small>Priority</small><strong>{detail.priority ?? "Routine"}</strong></div><div><small>Specialty / doctor</small><strong>{detail.specialty_name ?? "—"}{detail.doctor_name ? ` · ${detail.doctor_name}` : ""}</strong></div><div className="wide"><small>Referral reason</small><p>{detail.referral_reason}</p></div>{detail.clinical_summary && <div className="wide"><small>Clinical summary</small><p>{detail.clinical_summary}</p></div>}{detail.rejection_reason && <div className="wide rejection-reason"><small>Rejection reason</small><p>{detail.rejection_reason}</p></div>}</div>
      <div className="ref-history"><h3>Supporting documents</h3>{attachments.length === 0 ? <p>No supporting documents attached.</p> : <ul>{attachments.map(a => <li key={a.attachment_id}><span>{a.original_file_name} · {Math.ceil(a.byte_size / 1024)} KB</span><button type="button" className="button outline small" onClick={() => void downloadReferralAttachment(detail.referral_id, a.attachment_id, a.original_file_name)}>Download</button></li>)}</ul>}{canManage && !["Rejected", "Completed"].includes(detail.status) && <label className="field">Add supporting document (PDF, JPG or PNG, max 10 MB)<input type="file" accept="application/pdf,image/jpeg,image/png" disabled={saving} onChange={e => { void onAttachment(e.target.files?.[0]); e.currentTarget.value = ""; }}/></label>}</div>
      <div className="ref-history"><h3><Clock3 size={17}/> Status history</h3>{history.length === 0 ? <p>No status history is available.</p> : <ol>{history.map(h => <li key={h.history_id}><span className="timeline-dot"/><div><strong>{h.new_status}</strong><small>{h.changed_by_name ? `${h.changed_by_name} · ` : ""}{h.changed_by_hospital ?? "Hospital staff"} · {dateLabel(h.changed_at)}</small>{h.remarks && <p>{h.remarks}</p>}</div></li>)}</ol>}</div>
      {allowedNext && canManage && <form className="ref-status-form" onSubmit={onStatus}><h3>{allowedNext === "Submitted" ? "Send referral" : "Respond to referral"}</h3>{allowedNext === "Under Review" && <p>Mark this submitted referral as received for review.</p>}<label className="field">Next status<select value={nextStatus} onChange={e => setNextStatus(e.target.value as ReferralStatus)}>{(detail.status === "Under Review" ? ["Accepted", "Rejected"] as ReferralStatus[] : [allowedNext as ReferralStatus]).map(s => <option key={s}>{s}</option>)}</select></label>{nextStatus === "Rejected" && <label className="field">Rejection reason (required)<textarea required minLength={3} maxLength={1000} rows={3} value={rejectionReason} onChange={e => setRejectionReason(e.target.value)}/></label>}<label className="field">Update note (optional)<textarea maxLength={1000} rows={2} value={remarks} onChange={e => setRemarks(e.target.value)} placeholder="Add a note to the shared status history"/></label><button className="button primary" disabled={saving}>{saving ? "Saving…" : <><Check size={16}/> Update status</>}</button></form>}
      {!allowedNext && <div className="ref-terminal-note"><ShieldCheck size={16}/>{detail.status === "Rejected" || detail.status === "Completed" ? "This referral is in a final status." : "No status action is available to your hospital at this stage."}</div>}</>}
    </section></div>}
  </div>;
}
