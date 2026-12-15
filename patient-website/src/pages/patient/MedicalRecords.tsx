import { useCallback, useEffect, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { FileHeart, LockKeyhole, ShieldCheck, Upload } from "lucide-react";
import api, { markVaultActivity } from "../../services/api";
import { apiErrorMessage, apiErrorRetryAfter } from "../../services/apiError";

type RecordRow = { record_id:number; record_title:string; record_category:string; record_date?:string|null; file_name?:string|null; file_type?:string|null; storage_status:string; source_type:string };
type HospitalLink = {link_id:number;facility_name:string;local_mrn:string;verification_status:string};
const categories = ["Prescription", "Lab Report", "Medical Report", "Discharge Summary", "Other"];
const FIVE_MINUTES = 5 * 60 * 1000;

export default function MedicalRecords() {
  const [statusLoaded,setStatusLoaded] = useState(false);
  const [activated,setActivated] = useState(false);
  const [unlocked,setUnlocked] = useState(false);
  const [verification,setVerification] = useState("Pending");
  const [cnic,setCnic] = useState("");
  const [pin,setPin] = useState("");
  const [confirmPin,setConfirmPin] = useState("");
  const [records,setRecords] = useState<RecordRow[]>([]);
  const [hospitalLinks,setHospitalLinks] = useState<HospitalLink[]>([]);
  const [category,setCategory] = useState(categories[0]);
  const [title,setTitle] = useState("");
  const [file,setFile] = useState<File|null>(null);
  const fileInputRef = useRef<HTMLInputElement|null>(null);
  const [resetOpen,setResetOpen] = useState(false);
  const [resetCode,setResetCode] = useState("");
  const [developmentCode,setDevelopmentCode] = useState("");
  const [resendSeconds,setResendSeconds] = useState(0);
  const [currentPassword,setCurrentPassword] = useState("");
  const [newPin,setNewPin] = useState("");
  const [confirmNewPin,setConfirmNewPin] = useState("");
  const [message,setMessage] = useState("");
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const idle = useRef<number|undefined>(undefined);
  const lastInteraction = useRef(0);
  const lastActivityApi = useRef(0);

  useEffect(()=>{if(resendSeconds<=0)return;const timer=window.setTimeout(()=>setResendSeconds(value=>Math.max(0,value-1)),1000);return()=>window.clearTimeout(timer)},[resendSeconds]);

  const lock = useCallback(async(notify=true) => {
    if(idle.current) window.clearTimeout(idle.current);
    if(unlocked) { try { await api.post("/vault/lock"); } catch { /* Clear protected UI even if the server is unreachable. */ } }
    setUnlocked(false); setRecords([]); setHospitalLinks([]); setResetOpen(false);
    if(notify) setMessage("Medical Vault locked after inactivity.");
  },[unlocked]);

  const loadRecords = useCallback(async() => {
    const [response,links] = await Promise.all([api.get("/vault/records"),api.get("/hospital-links")]);
    setRecords(response.data.data||[]);setHospitalLinks(links.data.data||[]);
  },[]);

  const scheduleLock = useCallback((delay=FIVE_MINUTES) => {
    if(idle.current) window.clearTimeout(idle.current);
    idle.current = window.setTimeout(() => { void lock(); },delay);
  },[lock]);

  useEffect(() => {
    api.post("/vault/lock").catch(()=>{}).then(()=>api.get("/vault/status")).then(response => {
      setActivated(Boolean(response.data.data.activated));
      setVerification(response.data.data.verification_status||"Pending");
    }).catch(error => setError(apiErrorMessage(error,"Vault status could not be loaded.")))
      .finally(() => setStatusLoaded(true));
    return () => { if(idle.current) window.clearTimeout(idle.current); };
  },[]);

  useEffect(() => () => {if(unlocked)void api.post("/vault/lock").catch(()=>{});},[unlocked]);

  useEffect(() => {
    if(!unlocked) return;
    const interaction = () => {
      lastInteraction.current = Date.now();
      scheduleLock();
      if(Date.now()-lastActivityApi.current<45000) return;
      lastActivityApi.current = Date.now();
      markVaultActivity();
      void api.post("/vault/activity").catch(() => void lock());
    };
    const visibility = () => {
      if(document.visibilityState==="hidden") return;
      const remaining = FIVE_MINUTES-(Date.now()-lastInteraction.current);
      if(remaining<=0) void lock(); else scheduleLock(remaining);
    };
    window.addEventListener("pointerdown",interaction);
    window.addEventListener("keydown",interaction);
    window.addEventListener("touchstart",interaction);
    document.addEventListener("visibilitychange",visibility);
    scheduleLock();
    return () => {
      window.removeEventListener("pointerdown",interaction);
      window.removeEventListener("keydown",interaction);
      window.removeEventListener("touchstart",interaction);
      document.removeEventListener("visibilitychange",visibility);
    };
  },[unlocked,scheduleLock,lock]);

  const activate = async(event:FormEvent) => {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const response=await api.post("/vault/activate",{cnic,pin,confirm_pin:confirmPin});
      setActivated(true); setVerification(response.data.data.verification_status);
      setCnic("");setPin("");setConfirmPin("");
      setMessage("Vault activated. Identity status is pending supervised review; no NADRA verification was performed.");
    } catch(error:unknown) { setError(apiErrorMessage(error,"Vault activation failed.")); }
    finally { setBusy(false); }
  };

  const unlockVault = async(event:FormEvent) => {
    event.preventDefault(); setBusy(true); setError("");
    try {
      await api.post("/vault/unlock",{pin,device_label:navigator.userAgent.slice(0,100)});
      setUnlocked(true); setPin(""); lastInteraction.current=Date.now();
      await loadRecords(); setMessage("Vault unlocked. It will lock after five minutes without activity.");
    } catch(error:unknown) { setError(apiErrorMessage(error,"Unable to unlock the Vault.")); }
    finally { setBusy(false); }
  };

  const requestPinReset = async() => {
    setBusy(true);setError("");setMessage("");
    try {
      const response=await api.post("/vault/reset-pin/request");
      setDevelopmentCode(response.data.development_verification_code||"");setResetCode("");setResetOpen(true);setMessage(response.data.message);setResendSeconds(response.data.resend_after_seconds??60);
    } catch(error:unknown) { setResendSeconds(apiErrorRetryAfter(error));setError(apiErrorMessage(error,"PIN recovery is unavailable.")); }
    finally { setBusy(false); }
  };

  const resetPin = async(event:FormEvent) => {
    event.preventDefault();setBusy(true);setError("");setMessage("");
    try {
      await api.post("/vault/reset-pin",{code:resetCode,current_password:currentPassword,new_pin:newPin,confirm_pin:confirmNewPin});
      setResetOpen(false);setResetCode("");setDevelopmentCode("");setCurrentPassword("");setNewPin("");setConfirmNewPin("");
      setMessage("PIN reset. Unlock the Vault with your new PIN.");
    } catch(error:unknown) { setError(apiErrorMessage(error,"PIN reset failed.")); }
    finally { setBusy(false); }
  };

  const changePin = async(event:FormEvent) => {
    event.preventDefault();setBusy(true);setError("");setMessage("");
    try {
      await api.post("/vault/change-pin",{current_password:currentPassword,new_pin:newPin,confirm_pin:confirmNewPin});
      setCurrentPassword("");setNewPin("");setConfirmNewPin("");await lock(false);setMessage("PIN changed. Unlock the Vault again.");
    } catch(error:unknown) { setError(apiErrorMessage(error,"PIN change failed.")); }
    finally { setBusy(false); }
  };

  const upload = async(event:FormEvent) => {
    event.preventDefault();if(!file)return;setBusy(true);setError("");setMessage("");
    try {
      const created=await api.post("/records",{record_title:title,record_category:category,description:""});
      await api.post(`/records/${created.data.data.record_id}/file`,await file.arrayBuffer(),{headers:{"Content-Type":file.type,"X-File-Name":file.name}});
      setTitle("");setFile(null);if(fileInputRef.current)fileInputRef.current.value="";await loadRecords();setMessage("Document uploaded to private Azure storage.");
    } catch(error:unknown) { setError(apiErrorMessage(error,"Document upload failed. Check Azure Blob configuration.")); }
    finally { setBusy(false); }
  };

  const download = async(record:RecordRow) => {
    try {
      const response=await api.get(`/records/${record.record_id}/file`,{responseType:"blob"});
      const url=URL.createObjectURL(response.data);const anchor=document.createElement("a");anchor.href=url;anchor.download=record.file_name||record.record_title;anchor.click();URL.revokeObjectURL(url);
    } catch(error:unknown) { setError(apiErrorMessage(error,"Unable to open this document.")); }
  };

  if(!statusLoaded) return <section className="patient-page"><p>Loading Medical Vault…</p></section>;
  return <section className="patient-page vault-page">
    <div className="eyebrow">PRIVATE PATIENT SPACE</div><h1><FileHeart size={28}/> Medical Vault</h1>
    <p className="muted">Your medical documents are private. A PIN is required each time this device opens the Vault.</p>
    {error&&<p className="form-error" role="alert">{error}</p>}{message&&<p className="form-note">{message} {developmentCode&&<strong>{developmentCode}</strong>}</p>}
    {!activated?<div className="vault-setup"><div className="quick-icon teal"><LockKeyhole/></div><h2>Your medical records. Your identity. Your control.</h2><p>Vault activation stores your CNIC encrypted and creates a separate six-digit PIN. This FYDP prototype does not verify identities with NADRA; hospital identity mapping remains restricted until supervised verification.</p><form className="account-form" onSubmit={activate}><label>CNIC<input required inputMode="numeric" placeholder="XXXXX-XXXXXXX-X" value={cnic} onChange={event=>setCnic(event.target.value)}/></label><label>Create six-digit Vault PIN<input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={pin} onChange={event=>setPin(event.target.value)}/></label><label>Confirm PIN<input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={confirmPin} onChange={event=>setConfirmPin(event.target.value)}/></label><button className="button primary" disabled={busy}>{busy?"Activating…":"Activate Medical Vault"}</button></form></div>
      :!unlocked?<div className="vault-setup"><div className="quick-icon teal"><LockKeyhole/></div><h2>Unlock your Medical Vault</h2><p>Identity verification status: {verification}. Hospital access requires an independently verified hospital-patient link.</p><form className="account-form" onSubmit={unlockVault}><label>Six-digit PIN<input required type="password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" value={pin} onChange={event=>setPin(event.target.value)}/></label><button className="button primary" disabled={busy}>{busy?"Checking…":"Unlock Vault"}</button></form>
        {!resetOpen?<button className="textlink" type="button" onClick={()=>void requestPinReset()} disabled={busy}>Forgot your PIN?</button>:<><form className="account-form" onSubmit={resetPin}><p>Confirm your account password and enter the code sent to your verified email.</p><label>Recovery code<input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" value={resetCode} onChange={event=>setResetCode(event.target.value)}/></label><small>The recovery code expires after five minutes.</small><label>Current account password<input required type="password" autoComplete="current-password" value={currentPassword} onChange={event=>setCurrentPassword(event.target.value)}/></label><label>New six-digit Vault PIN<input required type="password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={newPin} onChange={event=>setNewPin(event.target.value)}/></label><label>Confirm new PIN<input required type="password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={confirmNewPin} onChange={event=>setConfirmNewPin(event.target.value)}/></label><button className="button primary" disabled={busy}>{busy?"Resetting…":"Reset PIN"}</button></form><button className="textlink" type="button" disabled={busy||resendSeconds>0} onClick={()=>void requestPinReset()}>{resendSeconds>0?`Resend code in ${resendSeconds}s`:"Resend recovery code"}</button></>}</div>
      :<><div className="vault-toolbar"><span className="badge">Unlocked · idle lock in 5 minutes</span><button className="button outline" onClick={()=>void lock(false)}>Lock Vault</button></div><div className="vault-content"><section><h2>My Medical Records</h2>{records.length?<div className="record-list">{records.map(record=><article key={record.record_id}><FileHeart/><div><strong>{record.record_title}</strong><small>{record.record_category} · {record.record_date||"Date not set"} · {record.source_type} · {record.storage_status}</small></div>{record.storage_status==="Uploaded"&&<button className="button outline" onClick={()=>void download(record)}>Open</button>}</article>)}</div>:<div className="empty-inline">No documents in your Vault yet.</div>}</section><section className="vault-upload"><h2><Upload/> Add a medical document</h2><p>Choose a PDF, JPEG or PNG document up to 10 MB. It is uploaded to private storage and can only be retrieved through an authorized Medical Vault session.</p><form onSubmit={upload} className="account-form"><label>Document title<input required maxLength={150} value={title} onChange={event=>setTitle(event.target.value)}/></label><label>Category<select value={category} onChange={event=>setCategory(event.target.value)}>{categories.map(item=><option key={item}>{item}</option>)}</select></label><label>Choose document<input ref={fileInputRef} required type="file" accept="application/pdf,image/jpeg,image/png" onChange={(event:ChangeEvent<HTMLInputElement>)=>{const selected=event.target.files?.[0]||null;if(selected&&selected.size>10*1024*1024){setError("Choose a document no larger than 10 MB.");event.target.value="";setFile(null);return;}setError("");setFile(selected);}}/></label>{file&&<div className="empty-inline" role="status">Selected: {file.name} · {(file.size/(1024*1024)).toFixed(2)} MB</div>}<button className="button primary" disabled={busy||!file}>{busy?"Uploading securely…":"Upload document"}</button></form></section></div><section className="vault-upload"><h2>Linked hospitals</h2>{hospitalLinks.length?<div className="record-list">{hospitalLinks.map(link=><article key={link.link_id}><ShieldCheck/><div><strong>{link.facility_name}</strong><small>MRN {link.local_mrn} · {link.verification_status}</small></div></article>)}</div>:<div className="empty-inline">No verified hospital links yet.</div>}</section><section className="vault-upload"><h2>Change Vault PIN</h2><form onSubmit={changePin} className="account-form"><label>Current account password<input required type="password" autoComplete="current-password" value={currentPassword} onChange={event=>setCurrentPassword(event.target.value)}/></label><label>New six-digit Vault PIN<input required type="password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={newPin} onChange={event=>setNewPin(event.target.value)}/></label><label>Confirm new PIN<input required type="password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={confirmNewPin} onChange={event=>setConfirmNewPin(event.target.value)}/></label><button className="button outline" disabled={busy}>Change PIN</button></form></section></>}
    <p className="notice">Do not upload real patient documents to this development system. Azure Blob Storage and malware scanning must be configured before use with any real health information.</p>
  </section>;
}
