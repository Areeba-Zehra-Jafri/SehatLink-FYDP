import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Activity, Building2, Check, ExternalLink, Plus, Search, ShieldCheck, Trash2, X } from "lucide-react";
import {
  addService, createDepartment, listDepartments, listServiceCatalog, listServices,
  offeringError, removeDepartment, removeService, updateDepartment, updateService,
  type DepartmentInput, type DepartmentOffering, type ServiceCatalogEntry,
  type ServiceOffering, type ServiceUpdateInput,
} from "../services/offerings.service";

type Tab = "departments" | "services";
type DepartmentForm = DepartmentInput;
type ServiceForm = { service_id: string };
type ServiceEditForm = {
  description: string;
  source_url: string;
  operational_status: NonNullable<ServiceOffering["operational_status"]>;
  total_capacity: string;
  available_capacity: string;
  notes: string;
};
const blankDepartment: DepartmentForm = { department_name: "", description: "", source_url: "" };
const statuses: NonNullable<ServiceOffering["operational_status"]>[] = ["Available", "Limited", "Under Pressure", "Unavailable", "Unknown"];

export default function DepartmentsServices({ canManage = true, canViewDepartments = true, canViewServices = true }: { canManage?: boolean; canViewDepartments?: boolean; canViewServices?: boolean }) {
  const [tab, setTab] = useState<Tab>(canViewDepartments ? "departments" : "services");
  const [departments, setDepartments] = useState<DepartmentOffering[]>([]);
  const [services, setServices] = useState<ServiceOffering[]>([]);
  const [catalog, setCatalog] = useState<ServiceCatalogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("");
  const [formError, setFormError] = useState("");
  const [departmentModal, setDepartmentModal] = useState(false);
  const [editingDepartment, setEditingDepartment] = useState<DepartmentOffering | null>(null);
  const [departmentForm, setDepartmentForm] = useState<DepartmentForm>(blankDepartment);
  const [serviceModal, setServiceModal] = useState(false);
  const [serviceForm, setServiceForm] = useState<ServiceForm>({ service_id: "" });
  const [editingService, setEditingService] = useState<ServiceOffering | null>(null);
  const [serviceEditForm, setServiceEditForm] = useState<ServiceEditForm>({ description: "", source_url: "", operational_status: "Unknown", total_capacity: "", available_capacity: "", notes: "" });
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true); setLoadError("");
    try {
      const [deptReply, serviceReply, catalogReply] = await Promise.all([
        canViewDepartments ? listDepartments() : Promise.resolve({ data: [] as DepartmentOffering[] }),
        canViewServices ? listServices() : Promise.resolve({ data: [] as ServiceOffering[] }),
        canManage ? listServiceCatalog() : Promise.resolve({ data: [] as ServiceCatalogEntry[] }),
      ]);
      setDepartments(deptReply.data); setServices(serviceReply.data); setCatalog(catalogReply.data);
    } catch (error) { setLoadError(offeringError(error, "Unable to load departments and services.")); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const shownDepartments = useMemo(() => departments.filter(item => `${item.department_name} ${item.description ?? ""}`.toLowerCase().includes(search.toLowerCase())), [departments, search]);
  const shownServices = useMemo(() => services.filter(item => `${item.service_name} ${item.description ?? ""} ${item.operational_status ?? ""}`.toLowerCase().includes(search.toLowerCase())), [services, search]);
  const setDeptValue = (key: keyof DepartmentForm, value: string) => setDepartmentForm(current => ({ ...current, [key]: value }));

  const openAddDepartment = () => { setEditingDepartment(null); setDepartmentForm(blankDepartment); setFormError(""); setDepartmentModal(true); };
  const openEditDepartment = (department: DepartmentOffering) => {
    setEditingDepartment(department);
    setDepartmentForm({ department_name: department.department_name, description: department.description ?? "", source_url: department.source_url ?? "" });
    setFormError(""); setDepartmentModal(true);
  };
  const saveDepartment = async (event: FormEvent) => {
    event.preventDefault(); setSaving(true); setFormError(""); setMessage("");
    const body: DepartmentInput = { ...departmentForm, department_name: departmentForm.department_name.trim(), description: departmentForm.description.trim(), source_url: (departmentForm.source_url ?? "").trim() || null };
    try {
      if (editingDepartment) await updateDepartment(editingDepartment.department_id, body);
      else await createDepartment(body);
      setDepartmentModal(false); setMessage(editingDepartment ? "Department details updated." : "Department added to your hospital."); await load();
    } catch (error) { setFormError(offeringError(error, "Unable to save department.")); }
    finally { setSaving(false); }
  };
  const deleteDepartment = async (department: DepartmentOffering) => {
    if (!window.confirm(`Remove ${department.department_name} from this hospital? The shared catalog entry will remain.`)) return;
    setMessage(""); setLoadError("");
    try { await removeDepartment(department.department_id); setMessage("Department removed from this hospital."); await load(); }
    catch (error) { setLoadError(offeringError(error, "Unable to remove department.")); }
  };

  const saveServiceLink = async (event: FormEvent) => {
    event.preventDefault(); setSaving(true); setFormError(""); setMessage("");
    try { await addService(Number(serviceForm.service_id)); setServiceModal(false); setServiceForm({ service_id: "" }); setMessage("Existing service added to your hospital."); await load(); }
    catch (error) { setFormError(offeringError(error, "Unable to add service.")); }
    finally { setSaving(false); }
  };
  const openEditService = (service: ServiceOffering) => {
    setEditingService(service);
    setServiceEditForm({
      description: service.description ?? "",
      source_url: service.source_url ?? "",
      operational_status: service.operational_status ?? "Unknown",
      total_capacity: service.total_capacity === null ? "" : String(service.total_capacity),
      available_capacity: service.available_capacity === null ? "" : String(service.available_capacity),
      notes: service.operational_notes ?? "",
    });
    setFormError(""); setServiceModal(true);
  };
  const saveServiceDetails = async (event: FormEvent) => {
    event.preventDefault();
    const total = serviceEditForm.total_capacity.trim() === "" ? null : Number(serviceEditForm.total_capacity);
    const available = serviceEditForm.available_capacity.trim() === "" ? null : Number(serviceEditForm.available_capacity);
    if ((total !== null && (!Number.isInteger(total) || total < 0)) || (available !== null && (!Number.isInteger(available) || available < 0))) {
      setFormError("Capacity values must be whole numbers at least zero."); return;
    }
    if (total !== null && available !== null && available > total) { setFormError("Available capacity cannot exceed total capacity."); return; }
    setSaving(true); setFormError(""); setMessage("");
    const body: ServiceUpdateInput = {
      description: serviceEditForm.description.trim(),
      source_url: serviceEditForm.source_url.trim() || null,
      operational_status: serviceEditForm.operational_status,
      total_capacity: total,
      available_capacity: available,
      notes: serviceEditForm.notes.trim() || null,
    };
    try { await updateService(editingService!.service_id, body); setServiceModal(false); setEditingService(null); setMessage("Service details and latest availability report updated."); await load(); }
    catch (error) { setFormError(offeringError(error, "Unable to update service details.")); }
    finally { setSaving(false); }
  };
  const deleteService = async (service: ServiceOffering) => {
    if (!window.confirm(`Remove ${service.service_name} from this hospital? Its operational report history will remain.`)) return;
    setMessage(""); setLoadError("");
    try { await removeService(service.service_id); setMessage("Service removed from this hospital."); await load(); }
    catch (error) { setLoadError(offeringError(error, "Unable to remove service.")); }
  };

  return <>
    <div className="page-heading"><div><div className="eyebrow">CARE OFFERINGS</div><h1>Departments & Services</h1><p>Manage your hospital's departments, service catalog links and latest operational reports.</p></div>{canManage && <button className="button primary" onClick={tab === "departments" ? openAddDepartment : () => { setEditingService(null); setServiceForm({ service_id: "" }); setFormError(""); setServiceModal(true); }}><Plus size={17}/>{tab === "departments" ? "Add department" : "Add existing service"}</button>}</div>
    {message && <div className="inline-success" role="status"><Check size={16}/>{message}<button aria-label="Dismiss message" onClick={() => setMessage("")}><X size={15}/></button></div>}
    {loadError && <div className="staff-error" role="alert"><span>{loadError}</span><button className="button outline small-button" onClick={() => void load()}>Retry</button></div>}
    <section className="card offerings-card"><div className="offerings-toolbar"><div className="offerings-tabs" role="tablist">{canViewDepartments && <button role="tab" aria-selected={tab === "departments"} className={tab === "departments" ? "selected" : ""} onClick={() => { setTab("departments"); setSearch(""); setMessage(""); }}><Building2 size={16}/> Departments <span>{departments.length}</span></button>} {canViewServices && <button role="tab" aria-selected={tab === "services"} className={tab === "services" ? "selected" : ""} onClick={() => { setTab("services"); setSearch(""); setMessage(""); }}><Activity size={16}/> Services <span>{services.length}</span></button>}</div><label className="table-search"><Search size={17}/><input value={search} onChange={event => setSearch(event.target.value)} placeholder={`Search ${tab}...`}/></label></div>
      {tab === "departments" ? <div className="offerings-list">
        {loading ? <LoadingOfferings/> : shownDepartments.length ? shownDepartments.map(department => <article className="offering-row" key={department.department_id}><span className="offering-icon department-icon"><Building2 size={18}/></span><div className="offering-main"><div className="offering-title"><h3>{department.department_name}</h3><span className={`status-pill ${department.verification_status.toLowerCase() === "verified" ? "status-active" : "status-pending"}`}><i/>{department.verification_status}</span>{!department.can_manage && <span className="catalog-pill">Published</span>}</div><p>{department.description || "No department description has been provided."}</p><div className="offering-meta"><span><ShieldCheck size={13}/> {department.can_manage && canManage ? "Mock facility entry" : "Read-only directory entry"}</span>{department.source_url && <a href={department.source_url} target="_blank" rel="noreferrer">Source <ExternalLink size={12}/></a>}</div></div><div className="offering-actions">{department.can_manage && canManage ? <><button className="button outline" onClick={() => openEditDepartment(department)}>Edit</button><button className="icon-button remove-offering" aria-label={`Remove ${department.department_name}`} onClick={() => void deleteDepartment(department)}><Trash2 size={16}/></button></> : <span className="read-only"><ShieldCheck size={13}/> Read only</span>}</div></article>) : !loadError && <EmptyOfferings title={departments.length ? "No departments match" : "No departments listed"} text={departments.length ? "Try a different search." : "Add a department to associate it with your hospital."}/>}
        <div className="offering-footnote">Departments use a shared name and description catalog. Editing shared catalog details is restricted when another hospital is linked to that entry. The schema has no department active flag; removal detaches it from your hospital.</div>
      </div> : <div className="offerings-list">
        {loading ? <LoadingOfferings/> : shownServices.length ? shownServices.map(service => <article className="offering-row service-offering" key={service.service_id}><span className="offering-icon service-icon"><Activity size={19}/></span><div className="offering-main"><div className="offering-title"><h3>{service.service_name}</h3><span className={`status-pill ${service.operational_status ? service.operational_status === "Available" ? "status-active" : service.operational_status === "Unavailable" ? "status-on-leave" : "status-pending" : "status-inactive"}`}><i/>{service.operational_status ?? "Not reported"}</span>{!service.can_manage && <span className="catalog-pill">Published</span>}</div><p>{service.description || "No service description is available in the shared catalog."}</p><div className="service-facts"><span><strong>Capacity</strong> {service.available_capacity ?? "—"} available / {service.total_capacity ?? "—"} total</span><span><strong>Listing</strong> {service.verification_status}</span>{service.last_updated && <span><strong>Reported</strong> {new Date(service.last_updated).toLocaleString()}</span>}</div><div className="offering-meta"><span><ShieldCheck size={13}/> {service.can_manage && canManage ? "Mock facility entry" : "Read-only directory entry"}</span>{(service.operational_source_url || service.source_url) && <a href={service.operational_source_url || service.source_url || undefined} target="_blank" rel="noreferrer">Source <ExternalLink size={12}/></a>}</div>{service.operational_notes && <div className="operational-notes"><strong>Latest report:</strong> {service.operational_notes}</div>}</div><div className="offering-actions">{service.can_manage && canManage ? <><button className="button outline" onClick={() => openEditService(service)}>Edit</button><button className="icon-button remove-offering" aria-label={`Remove ${service.service_name}`} onClick={() => void deleteService(service)}><Trash2 size={16}/></button></> : <span className="read-only"><ShieldCheck size={13}/> Read only</span>}</div></article>) : !loadError && <EmptyOfferings title={services.length ? "No services match" : "No services listed"} text={services.length ? "Try a different search." : "Add an existing service from the shared catalog."}/>}
        <div className="offering-footnote">Availability and capacity come from the latest hospital operational report. Pricing is not stored in this schema. Removing a service detaches it from this hospital and preserves report history.</div>
      </div>}
    </section>

    {departmentModal && <div className="modal-backdrop" onClick={() => !saving && setDepartmentModal(false)}><form className="modal offerings-modal" onSubmit={saveDepartment} onClick={event => event.stopPropagation()}><div className="modal-heading"><div><span className="eyebrow">DEPARTMENTS</span><h2>{editingDepartment ? "Edit department" : "Add department"}</h2></div><button type="button" className="icon-button" onClick={() => setDepartmentModal(false)} disabled={saving} aria-label="Close"><X size={20}/></button></div><p>Department name and description use the shared catalog; the source URL is specific to your facility.</p><div className="offerings-form-grid"><label className="field">Department name<input required minLength={2} maxLength={150} value={departmentForm.department_name} onChange={event => setDeptValue("department_name", event.target.value)} placeholder="e.g. Cardiology"/></label><label className="field field-wide">Description<textarea maxLength={5000} rows={3} value={departmentForm.description} onChange={event => setDeptValue("description", event.target.value)} placeholder="Describe the department"/></label><label className="field field-wide">Facility source URL<input type="url" value={departmentForm.source_url ?? ""} onChange={event => setDeptValue("source_url", event.target.value)} placeholder="https://hospital.example/departments"/></label></div>{formError && <div className="form-error" role="alert">{formError}</div>}<div className="modal-actions"><button type="button" className="button outline" onClick={() => setDepartmentModal(false)} disabled={saving}>Cancel</button><button className="button primary" disabled={saving}>{saving ? "Saving…" : editingDepartment ? "Save changes" : "Add department"}</button></div></form></div>}

    {serviceModal && !editingService && <div className="modal-backdrop" onClick={() => !saving && setServiceModal(false)}><form className="modal offerings-modal" onSubmit={saveServiceLink} onClick={event => event.stopPropagation()}><div className="modal-heading"><div><span className="eyebrow">SERVICES</span><h2>Add existing service</h2></div><button type="button" className="icon-button" onClick={() => setServiceModal(false)} disabled={saving} aria-label="Close"><X size={20}/></button></div><p>Select a service already in the SehatLink catalog. A duplicate service record will not be created.</p><label className="field">Service catalog<select required value={serviceForm.service_id} onChange={event => setServiceForm({ service_id: event.target.value })}><option value="">Choose a service</option>{catalog.map(item => <option key={item.service_id} value={item.service_id}>{item.service_name}{item.description ? ` — ${item.description}` : ""}</option>)}</select></label>{catalog.length === 0 && !loading && <div className="inline-notice">There are no unlinked services in the existing catalog.</div>}{formError && <div className="form-error" role="alert">{formError}</div>}<div className="modal-actions"><button type="button" className="button outline" onClick={() => setServiceModal(false)} disabled={saving}>Cancel</button><button className="button primary" disabled={saving || catalog.length === 0}>{saving ? "Adding…" : "Add to hospital"}</button></div></form></div>}

    {serviceModal && editingService && <div className="modal-backdrop" onClick={() => !saving && setServiceModal(false)}><form className="modal offerings-modal" onSubmit={saveServiceDetails} onClick={event => event.stopPropagation()}><div className="modal-heading"><div><span className="eyebrow">SERVICE DETAILS</span><h2>{editingService.service_name}</h2></div><button type="button" className="icon-button" onClick={() => setServiceModal(false)} disabled={saving} aria-label="Close"><X size={20}/></button></div><p>Service description belongs to the shared catalog; editing is allowed only when it is not linked to another hospital.</p><div className="offerings-form-grid"><label className="field field-wide">Description<textarea rows={3} maxLength={5000} value={serviceEditForm.description} onChange={event => setServiceEditForm(current => ({ ...current, description: event.target.value }))} placeholder="Describe this service"/></label><label className="field field-wide">Listing source URL<input type="url" value={serviceEditForm.source_url} onChange={event => setServiceEditForm(current => ({ ...current, source_url: event.target.value }))} placeholder="https://hospital.example/services"/></label><label className="field">Operational status<select value={serviceEditForm.operational_status} onChange={event => setServiceEditForm(current => ({ ...current, operational_status: event.target.value as ServiceEditForm["operational_status"] }))}>{statuses.map(status => <option key={status}>{status}</option>)}</select><small>Saved as a new dated operational report.</small></label><label className="field">Total capacity<input type="number" min="0" step="1" value={serviceEditForm.total_capacity} onChange={event => setServiceEditForm(current => ({ ...current, total_capacity: event.target.value }))} placeholder="Not specified"/></label><label className="field">Available capacity<input type="number" min="0" step="1" value={serviceEditForm.available_capacity} onChange={event => setServiceEditForm(current => ({ ...current, available_capacity: event.target.value }))} placeholder="Not specified"/></label><label className="field field-wide">Operational notes<textarea rows={3} maxLength={2000} value={serviceEditForm.notes} onChange={event => setServiceEditForm(current => ({ ...current, notes: event.target.value }))} placeholder="Optional context for this status report"/></label></div>{formError && <div className="form-error" role="alert">{formError}</div>}<div className="modal-actions"><button type="button" className="button outline" onClick={() => setServiceModal(false)} disabled={saving}>Cancel</button><button className="button primary" disabled={saving}>{saving ? "Saving…" : "Save service report"}</button></div></form></div>}
  </>;
}

function LoadingOfferings() { return <div className="staff-state"><span className="spinner"/> Loading departments and services…</div>; }
function EmptyOfferings({ title, text }: { title: string; text: string }) { return <div className="empty-state"><Search size={22}/><strong>{title}</strong><span>{text}</span></div>; }
