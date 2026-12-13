import { useEffect, useState, type FormEvent } from "react";
import { Check, Clock3, Copy, MoreHorizontal, Plus, Search, ShieldCheck, UserRound, Users, X } from "lucide-react";
import { createStaff, errorMessage, getStaff, listStaff, setStaffActive, type HospitalStaff, type NewStaff } from "../services/staff.service";

const blankForm: NewStaff = { full_name: "", email: "", phone: "", designation: "", employee_code: "", role: "HOSPITAL_STAFF" };

export default function StaffManagement() {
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
  const [initialPassword, setInitialPassword] = useState("");
  const [selected, setSelected] = useState<HospitalStaff | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busyStaffId, setBusyStaffId] = useState<number | null>(null);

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

  const submit = async (event: FormEvent) => {
    event.preventDefault(); setSaving(true); setFormError(""); setMessage("");
    try {
      const reply = await createStaff({ ...form, full_name: form.full_name.trim(), email: form.email.trim(), phone: form.phone.trim(), designation: form.designation.trim(), employee_code: form.employee_code.trim() });
      setStaff(previous => [reply.data, ...previous]);
      setInitialPassword(reply.data.initial_password);
      setShowForm(false); setForm(blankForm);
      setMessage("Staff account created successfully.");
    } catch (error) { setFormError(errorMessage(error, "Unable to create staff account.")); }
    finally { setSaving(false); }
  };

  const changeStatus = async (person: HospitalStaff) => {
    setBusyStaffId(person.staff_id); setMessage(""); setLoadError("");
    try {
      const result = await setStaffActive(person.staff_id, !person.is_active);
      setStaff(previous => previous.map(item => item.staff_id === person.staff_id ? { ...item, is_active: result.is_active } : item));
      setMessage(`${person.full_name}'s account is now ${result.is_active ? "active" : "inactive"}.`);
    } catch (error) { setLoadError(errorMessage(error, "Unable to update this account.")); }
    finally { setBusyStaffId(null); }
  };

  const openDetails = async (person: HospitalStaff) => {
    setSelected(person); setDetailLoading(true);
    try { setSelected(await getStaff(person.staff_id)); }
    catch (error) { setLoadError(errorMessage(error, "Unable to load staff details.")); }
    finally { setDetailLoading(false); }
  };

  return <>
    <div className="page-heading"><div><div className="eyebrow">YOUR TEAM</div><h1>Staff Management</h1><p>Manage team members and their access to your hospital portal.</p></div><button className="button primary" onClick={() => { setForm(blankForm); setFormError(""); setShowForm(true); }}><Plus size={17}/> Add staff member</button></div>
    {message && <div className="inline-success" role="status"><Check size={16}/>{message}<button aria-label="Dismiss message" onClick={() => setMessage("")}><X size={15}/></button></div>}
    {loadError && <div className="staff-error" role="alert"><span>{loadError}</span><button className="button outline small-button" onClick={() => void load()}>Retry</button></div>}
    <div className="management-stats"><div><span className="stat-icon blue"><Users size={19}/></span><span><strong>{staff.length}</strong><small>Team members</small></span></div><div><span className="stat-icon cyan"><Check size={18}/></span><span><strong>{activeCount}</strong><small>Active accounts</small></span></div><div><span className="stat-icon orange"><Clock3 size={18}/></span><span><strong>{staff.length - activeCount}</strong><small>Inactive accounts</small></span></div><div className="management-note"><ShieldCheck size={17}/><span>Staff access is limited to your hospital</span></div></div>
    <section className="card management-card"><div className="management-toolbar"><label className="table-search"><Search size={17}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search by name, email or employee code"/></label><div className="toolbar-right"><select aria-label="Filter by account status" value={filter} onChange={event => setFilter(event.target.value)}><option>All accounts</option><option>Active</option><option>Inactive</option></select><button className="button outline export-button" onClick={() => void load()}><MoreHorizontal size={17}/> Refresh</button></div></div>
      <div className="table-wrap"><table><thead><tr><th>STAFF MEMBER</th><th>ROLE & DESIGNATION</th><th>ACCOUNT</th><th>EMPLOYEE CODE</th><th>ADDED</th><th/></tr></thead><tbody>
        {!loading && !loadError && filtered.map((person, index) => <tr key={person.staff_id}>
          <td><button className="staff-person" onClick={() => void openDetails(person)}><span className={`entry-avatar entry-${index % 4}`}>{person.full_name.split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase()}</span><span><strong>{person.full_name}</strong><small>{person.email}</small></span></button></td>
          <td><span className="staff-role">Hospital Staff</span><small className="staff-subtext">{person.designation || "Designation not set"}</small></td>
          <td><span className={`status-pill ${person.is_active ? "status-active" : "status-inactive"}`}><i/>{person.is_active ? "Active" : "Inactive"}</span></td>
          <td>{person.employee_code || "—"}</td><td>{new Date(person.created_at).toLocaleDateString()}</td>
          <td><div className="staff-row-actions"><button className="button outline staff-toggle" disabled={busyStaffId === person.staff_id} onClick={() => void changeStatus(person)}>{busyStaffId === person.staff_id ? "Saving…" : person.is_active ? "Deactivate" : "Activate"}</button><button className="icon-button tiny" aria-label={`View ${person.full_name}`} onClick={() => void openDetails(person)}><MoreHorizontal size={18}/></button></div></td>
        </tr>)}
      </tbody></table>
      {loading && <div className="staff-state"><span className="spinner"/> Loading hospital staff…</div>}
      {!loading && !loadError && filtered.length === 0 && <div className="empty-state"><Search size={22}/><strong>{staff.length ? "No matching staff" : "No staff accounts yet"}</strong><span>{staff.length ? "Try another search or account filter." : "Add an authorized member of your hospital team to get started."}</span></div>}
      </div><div className="table-footer"><span>Showing <strong>{filtered.length}</strong> of <strong>{staff.length}</strong> staff members</span><span>Facility-scoped list</span></div>
    </section>

    {showForm && <div className="modal-backdrop" onClick={() => !saving && setShowForm(false)}><form className="modal staff-form-modal" onSubmit={submit} onClick={event => event.stopPropagation()}><div className="modal-heading"><div><span className="eyebrow">YOUR TEAM</span><h2>Add staff member</h2></div><button type="button" className="icon-button" onClick={() => setShowForm(false)} aria-label="Close" disabled={saving}><X size={20}/></button></div><p>Create an authorized staff account for your hospital. A secure initial password is shown once after creation.</p><div className="staff-form-grid">
        <label className="field">Full name<input required minLength={2} maxLength={150} autoComplete="name" value={form.full_name} onChange={event => updateForm("full_name", event.target.value)} placeholder="Full name"/></label>
        <label className="field">Work email<input required type="email" maxLength={250} autoComplete="email" value={form.email} onChange={event => updateForm("email", event.target.value)} placeholder="name@hospital.org"/></label>
        <label className="field">Phone<input required type="tel" minLength={7} maxLength={30} autoComplete="tel" value={form.phone} onChange={event => updateForm("phone", event.target.value)} placeholder="+92 300 0000000"/></label>
        <label className="field">Designation<input required minLength={2} maxLength={150} value={form.designation} onChange={event => updateForm("designation", event.target.value)} placeholder="e.g. Medical Officer"/></label>
        <label className="field">Employee code<input required minLength={1} maxLength={50} value={form.employee_code} onChange={event => updateForm("employee_code", event.target.value)} placeholder="e.g. KHC-104"/></label>
        <label className="field">Role<select value={form.role} onChange={() => updateForm("role", "HOSPITAL_STAFF")}><option value="HOSPITAL_STAFF">Hospital Staff</option></select><small>Only Hospital Staff can be assigned here. Admin roles require trusted provisioning.</small></label>
      </div>{formError && <div className="form-error" role="alert">{formError}</div>}<div className="modal-actions"><button type="button" className="button outline" disabled={saving} onClick={() => setShowForm(false)}>Cancel</button><button className="button primary" disabled={saving}>{saving ? <><span className="button-spinner"/> Creating…</> : <><Plus size={16}/> Create staff account</>}</button></div></form></div>}

    {initialPassword && <div className="modal-backdrop" onClick={() => setInitialPassword("")}><section className="modal initial-password-modal" onClick={event => event.stopPropagation()}><div className="modal-heading"><div><span className="eyebrow">ACCOUNT CREATED</span><h2>Share initial password securely</h2></div><button className="icon-button" onClick={() => setInitialPassword("")} aria-label="Close"><X size={20}/></button></div><div className="inline-success"><Check size={16}/> Staff account created. The password will not be shown again.</div><label className="field">Initial password<div className="password-copy"><input readOnly value={initialPassword}/><button type="button" className="button outline" onClick={() => void navigator.clipboard.writeText(initialPassword)}><Copy size={15}/> Copy</button></div></label><p className="credential-note">Share this credential with the new staff member through a secure channel. This preview does not include a forced first-login password change workflow.</p><div className="modal-actions"><button className="button primary" onClick={() => setInitialPassword("")}>Done</button></div></section></div>}

    {selected && <div className="modal-backdrop" onClick={() => setSelected(null)}><section className="modal staff-detail-modal" onClick={event => event.stopPropagation()}><div className="modal-heading"><div><span className="eyebrow">STAFF DETAILS</span><h2>{selected.full_name}</h2></div><button className="icon-button" onClick={() => setSelected(null)} aria-label="Close"><X size={20}/></button></div>{detailLoading ? <div className="staff-state"><span className="spinner"/> Loading details…</div> : <><div className="staff-detail-avatar"><UserRound size={25}/></div><div className="staff-detail-list"><Detail label="Email" value={selected.email}/><Detail label="Phone" value={selected.phone || "Not provided"}/><Detail label="Role" value="Hospital Staff"/><Detail label="Designation" value={selected.designation || "Not provided"}/><Detail label="Employee code" value={selected.employee_code || "Not provided"}/><Detail label="Portal access" value={selected.is_authorized ? "Authorized" : "Not authorized"}/><Detail label="Account status" value={selected.is_active ? "Active" : "Inactive"}/><Detail label="Added" value={new Date(selected.created_at).toLocaleString()}/></div><div className="modal-actions"><button className="button outline" onClick={() => setSelected(null)}>Close</button></div></>}</section></div>}
  </>;
}

function Detail({ label, value }: { label: string; value: string }) { return <div><small>{label}</small><span>{value}</span></div>; }
