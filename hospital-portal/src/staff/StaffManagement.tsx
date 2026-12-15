import { useEffect, useState, type FormEvent } from "react";
import { Check, Clock3, Copy, MoreHorizontal, Plus, Search, ShieldCheck, UserRound, Users, X } from "lucide-react";
import { createStaff, errorMessage, getStaff, issueStaffInvitation, listStaff, setStaffActive, updateStaff, type HospitalStaff, type NewStaff } from "../services/staff.service";

const STAFF_PERMISSIONS = [
  ["PROFILE_VIEW", "View hospital profile"], ["STAFF_VIEW", "View staff"], ["DEPARTMENTS_VIEW", "View departments"], ["SERVICES_VIEW", "View services"],
  ["DOCTORS_VIEW", "View doctors"], ["DOCTORS_MANAGE", "Manage doctors and schedules"], ["RECORDS_VIEW", "View patient records"], ["RECORDS_UPLOAD", "Upload patient records"],
  ["RECORDS_DOWNLOAD", "Download patient records"], ["REFERRALS_VIEW", "View referrals"], ["REFERRALS_CREATE", "Create referrals"], ["REFERRALS_MANAGE", "Manage referrals"],
  ["OPERATIONS_VIEW", "View operations"], ["OPERATIONS_MANAGE", "Manage operations"],
] as const;
const blankForm: NewStaff = { full_name: "", email: "", phone: "", designation: "", employee_code: "", role: "HOSPITAL_STAFF", permissions: ["REFERRALS_VIEW", "OPERATIONS_VIEW"] };

export default function StaffManagement({ canManage = true }: { canManage?: boolean }) {
  const [staff, setStaff] = useState<HospitalStaff[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All accounts");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<NewStaff>(blankForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [message, setMessage] = useState("");
  const [invitationUrl, setInvitationUrl] = useState("");
  const [selected, setSelected] = useState<HospitalStaff | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busyStaffId, setBusyStaffId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState({ full_name: "", phone: "", designation: "", employee_code: "" });
  const [savingDetails, setSavingDetails] = useState(false);
  const [editingDetails, setEditingDetails] = useState(false);

  const load = async () => {
    setLoading(true); setLoadError("");
    try { const reply = await listStaff(); setStaff(reply.data); }
    catch (error) { setLoadError(errorMessage(error, "Unable to load staff. Please try again.")); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const activeCount = staff.filter(person => person.is_active).length;
  const filtered = staff.filter(person => {
    const matchesText = `${person.full_name} ${person.email} ${person.designation ?? ""} ${person.employee_code ?? ""}`.toLowerCase().includes(query.toLowerCase());
    return matchesText && (filter === "All accounts" || (filter === "Active" ? person.is_active : !person.is_active));
  });
  const updateForm = (key: keyof NewStaff, value: string) => setForm(previous => ({ ...previous, [key]: value }));
  const togglePermission = (permission: string) => setForm(previous => {
    const current = previous.permissions || [];
    return { ...previous, permissions: current.includes(permission) ? current.filter(item => item !== permission) : [...current, permission] };
  });
  const toggleSelectedPermission = (permission: string) => {
    if (!selected) return;
    const current = selected.permissions || [];
    setSelected({ ...selected, permissions: current.includes(permission) ? current.filter(item => item !== permission) : [...current, permission] });
  };
  const saveStaffDetails = async () => {
    if (!selected) return;
    setSavingDetails(true); setLoadError("");
    try {
      const updated = await updateStaff(selected.staff_id, { ...editForm, permissions: selected.permissions || [] });
      setSelected({ ...selected, ...editForm, permissions: updated.data.permissions || selected.permissions });
      await load(); setEditingDetails(false); setMessage(`${selected.full_name}'s staff details and permissions were updated.`);
    } catch (error) { setLoadError(errorMessage(error, "Unable to update staff details or permissions.")); }
    finally { setSavingDetails(false); }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault(); setSaving(true); setFormError(""); setMessage("");
    try {
      const reply = await createStaff({ ...form, full_name: form.full_name.trim(), email: form.email.trim(), phone: form.phone.trim(), designation: form.designation.trim(), employee_code: form.employee_code.trim() });
      await load();
      setShowForm(false); setForm(blankForm);
      setMessage(reply.invitation_email_sent ? "Staff account created. An activation invitation was emailed." : "Staff account created. Email delivery is unavailable; configure delivery or issue a new invitation.");
      setInvitationUrl(reply.development_invitation_url || "");
    } catch (error) { setFormError(errorMessage(error, "Unable to create staff account.")); }
    finally { setSaving(false); }
  };

  const changeStatus = async (person: HospitalStaff) => {
    setBusyStaffId(person.staff_id); setMessage(""); setLoadError("");
    try {
      if (person.is_active) {
        const result = await setStaffActive(person.staff_id, false);
        setStaff(previous => previous.map(item => item.staff_id === person.staff_id ? { ...item, is_active: result.is_active, account_state: "Inactive" } : item));
        setMessage(`${person.full_name}'s account has been deactivated and active sessions revoked.`);
      } else {
        const invite = await issueStaffInvitation(person.staff_id);
        await load();
        setInvitationUrl(invite.development_invitation_url || "");
        setMessage(invite.invitation_email_sent ? `An activation invitation was emailed to ${person.full_name}.` : "A new activation invitation was issued but email delivery is unavailable.");
      }
    } catch (error) { setLoadError(errorMessage(error, "Unable to update this account.")); }
    finally { setBusyStaffId(null); }
  };

  const openDetails = async (person: HospitalStaff) => {
    setSelected(person); setDetailLoading(true);
    try { const detail = await getStaff(person.staff_id); setSelected(detail); setEditForm({ full_name: detail.full_name, phone: detail.phone || "", designation: detail.designation || "", employee_code: detail.employee_code || "" }); }
    catch (error) { setLoadError(errorMessage(error, "Unable to load staff details.")); }
    finally { setDetailLoading(false); }
  };

  return <>
    <div className="page-heading"><div><div className="eyebrow">YOUR TEAM</div><h1>Staff Management</h1><p>Manage team members and their access to your hospital portal.</p></div>{canManage && <button className="button primary" onClick={() => { setForm(blankForm); setFormError(""); setShowForm(true); }}><Plus size={17}/> Add staff member</button>}</div>
    {message && <div className="inline-success" role="status"><Check size={16}/>{message}<button aria-label="Dismiss message" onClick={() => setMessage("")}><X size={15}/></button></div>}
    {loadError && <div className="staff-error" role="alert"><span>{loadError}</span><button className="button outline small-button" onClick={() => void load()}>Retry</button></div>}
    <div className="management-stats"><div><span className="stat-icon blue"><Users size={19}/></span><span><strong>{staff.length}</strong><small>Team members</small></span></div><div><span className="stat-icon cyan"><Check size={18}/></span><span><strong>{activeCount}</strong><small>Active accounts</small></span></div><div><span className="stat-icon orange"><Clock3 size={18}/></span><span><strong>{staff.length - activeCount}</strong><small>Inactive accounts</small></span></div><div className="management-note"><ShieldCheck size={17}/><span>Staff access is limited to your hospital</span></div></div>
    <section className="card management-card"><div className="management-toolbar"><label className="table-search"><Search size={17}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search by name, email or employee code"/></label><div className="toolbar-right"><select aria-label="Filter by account status" value={filter} onChange={event => setFilter(event.target.value)}><option>All accounts</option><option>Active</option><option>Inactive</option></select><button className="button outline export-button" onClick={() => void load()}><MoreHorizontal size={17}/> Refresh</button></div></div>
      <div className="table-wrap"><table><thead><tr><th>STAFF MEMBER</th><th>ROLE & DESIGNATION</th><th>ACCOUNT</th><th>EMPLOYEE CODE</th><th>ADDED</th><th/></tr></thead><tbody>
        {!loading && !loadError && filtered.map((person, index) => <tr key={person.staff_id}>
          <td><button className="staff-person" onClick={() => void openDetails(person)}><span className={`entry-avatar entry-${index % 4}`}>{person.full_name.split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase()}</span><span><strong>{person.full_name}</strong><small>{person.email}</small></span></button></td>
          <td><span className="staff-role">{person.role_name.replaceAll("_", " ")}</span><small className="staff-subtext">{person.designation || "Designation not set"}</small></td>
          <td><span className={`status-pill ${person.is_active ? "status-active" : "status-inactive"}`}><i/>{person.account_state || (person.is_active ? "Active" : "Inactive")}</span></td>
          <td>{person.employee_code || "—"}</td><td>{new Date(person.created_at).toLocaleDateString()}</td>
          <td><div className="staff-row-actions">{canManage && person.role_name.toUpperCase() === "HOSPITAL_STAFF" && <button className="button outline staff-toggle" disabled={busyStaffId === person.staff_id} onClick={() => void changeStatus(person)}>{busyStaffId === person.staff_id ? "Saving…" : person.is_active ? "Deactivate" : "Send invite"}</button>}<button className="icon-button tiny" aria-label={`View ${person.full_name}`} onClick={() => void openDetails(person)}><MoreHorizontal size={18}/></button></div></td>
        </tr>)}
      </tbody></table>
      {loading && <div className="staff-state"><span className="spinner"/> Loading hospital staff…</div>}
      {!loading && !loadError && filtered.length === 0 && <div className="empty-state"><Search size={22}/><strong>{staff.length ? "No matching staff" : "No staff accounts yet"}</strong><span>{staff.length ? "Try another search or account filter." : "Add an authorized member of your hospital team to get started."}</span></div>}
      </div><div className="table-footer"><span>Showing <strong>{filtered.length}</strong> of <strong>{staff.length}</strong> staff members</span><span>Facility-scoped list</span></div>
    </section>

    {showForm && <div className="modal-backdrop" onClick={() => !saving && setShowForm(false)}><form className="modal staff-form-modal" onSubmit={submit} onClick={event => event.stopPropagation()}><div className="modal-heading"><div><span className="eyebrow">YOUR TEAM</span><h2>Add staff member</h2></div><button type="button" className="icon-button" onClick={() => setShowForm(false)} aria-label="Close" disabled={saving}><X size={20}/></button></div><p>Create an inactive account. The staff member sets their password through a single-use activation invitation.</p><div className="staff-form-grid">
        <label className="field">Full name<input required minLength={2} maxLength={150} autoComplete="name" value={form.full_name} onChange={event => updateForm("full_name", event.target.value)} placeholder="Full name"/></label>
        <label className="field">Work email<input required type="email" maxLength={250} autoComplete="email" value={form.email} onChange={event => updateForm("email", event.target.value)} placeholder="name@hospital.org"/></label>
        <label className="field">Phone<input required type="tel" minLength={7} maxLength={30} autoComplete="tel" value={form.phone} onChange={event => updateForm("phone", event.target.value)} placeholder="+92 300 0000000"/></label>
        <label className="field">Designation<input required minLength={2} maxLength={150} value={form.designation} onChange={event => updateForm("designation", event.target.value)} placeholder="e.g. Medical Officer"/></label>
        <label className="field">Employee code<input required minLength={1} maxLength={50} value={form.employee_code} onChange={event => updateForm("employee_code", event.target.value)} placeholder="e.g. KHC-104"/></label>
        <label className="field">Role<select value={form.role} onChange={() => updateForm("role", "HOSPITAL_STAFF")}><option value="HOSPITAL_STAFF">Hospital Staff</option></select><small>Only Hospital Staff can be assigned here. Admin roles require trusted provisioning.</small></label>
      </div><fieldset className="staff-permission-picker"><legend>Portal permissions</legend>{STAFF_PERMISSIONS.map(([key, label])=><label key={key}><input type="checkbox" checked={form.permissions?.includes(key) || false} onChange={()=>togglePermission(key)}/>{label}</label>)}</fieldset>{formError && <div className="form-error" role="alert">{formError}</div>}<div className="modal-actions"><button type="button" className="button outline" disabled={saving} onClick={() => setShowForm(false)}>Cancel</button><button className="button primary" disabled={saving}>{saving ? <><span className="button-spinner"/> Creating…</> : <><Plus size={16}/> Send activation invitation</>}</button></div></form></div>}

    {invitationUrl && <div className="modal-backdrop" onClick={() => setInvitationUrl("")}><section className="modal initial-password-modal" onClick={event => event.stopPropagation()}><div className="modal-heading"><div><span className="eyebrow">DEVELOPMENT INVITATION</span><h2>Secure activation link</h2></div><button className="icon-button" onClick={() => setInvitationUrl("")} aria-label="Close"><X size={20}/></button></div><div className="inline-success"><Check size={16}/> This single-use link expires automatically and is only returned in development mode.</div><label className="field">Invitation link<div className="password-copy"><input readOnly value={invitationUrl}/><button type="button" className="button outline" onClick={() => void navigator.clipboard.writeText(invitationUrl)}><Copy size={15}/> Copy</button></div></label><p className="credential-note">Production invitations are delivered by email and are never returned by the API.</p><div className="modal-actions"><button className="button primary" onClick={() => setInvitationUrl("")}>Done</button></div></section></div>}

    {selected && <div className="modal-backdrop" onClick={() => { setSelected(null); setEditingDetails(false); }}><section className="modal staff-detail-modal" onClick={event => event.stopPropagation()}><div className="modal-heading"><div><span className="eyebrow">STAFF DETAILS</span><h2>{selected.full_name}</h2></div><button className="icon-button" onClick={() => { setSelected(null); setEditingDetails(false); }} aria-label="Close"><X size={20}/></button></div>{detailLoading ? <div className="staff-state"><span className="spinner"/> Loading details…</div> : editingDetails ? <><div className="staff-form-grid"><label className="field">Full name<input value={editForm.full_name} onChange={e=>setEditForm({...editForm,full_name:e.target.value})} required minLength={2}/></label><label className="field">Phone<input value={editForm.phone} onChange={e=>setEditForm({...editForm,phone:e.target.value})} required minLength={7}/></label><label className="field">Designation<input value={editForm.designation} onChange={e=>setEditForm({...editForm,designation:e.target.value})} required minLength={2}/></label><label className="field">Employee code<input value={editForm.employee_code} onChange={e=>setEditForm({...editForm,employee_code:e.target.value})} required/></label></div><fieldset className="staff-permission-picker"><legend>Portal permissions</legend>{STAFF_PERMISSIONS.map(([key,label])=><label key={key}><input type="checkbox" checked={selected.permissions?.includes(key) || false} onChange={()=>toggleSelectedPermission(key)}/>{label}</label>)}</fieldset><div className="modal-actions"><button className="button outline" onClick={()=>setEditingDetails(false)}>Cancel</button><button className="button primary" disabled={savingDetails} onClick={()=>void saveStaffDetails()}>{savingDetails ? "Saving…" : "Save changes"}</button></div></> : <><div className="staff-detail-avatar"><UserRound size={25}/></div><div className="staff-detail-list"><Detail label="Email" value={selected.email}/><Detail label="Phone" value={selected.phone || "Not provided"}/><Detail label="Role" value={selected.role_name.replaceAll("_", " ")}/><Detail label="Designation" value={selected.designation || "Not provided"}/><Detail label="Employee code" value={selected.employee_code || "Not provided"}/><Detail label="Portal access" value={selected.is_authorized ? "Authorized" : "Not authorized"}/><Detail label="Account status" value={selected.account_state || (selected.is_active ? "Active" : "Inactive")}/><Detail label="Added" value={new Date(selected.created_at).toLocaleString()}/></div><div className="modal-actions">{canManage && selected.role_name.toUpperCase() === "HOSPITAL_STAFF" && <button className="button outline" onClick={() => setEditingDetails(true)}>Edit details & permissions</button>}<button className="button outline" onClick={() => setSelected(null)}>Close</button></div></>}</section></div>}
  </>;
}

function Detail({ label, value }: { label: string; value: string }) { return <div><small>{label}</small><span>{value}</span></div>; }
