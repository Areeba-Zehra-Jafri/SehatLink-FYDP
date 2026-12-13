/* eslint-disable react-hooks/set-state-in-effect -- page entry fetches authoritative remote request/consent state */
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Check, ShieldCheck, X } from "lucide-react";
import api, { markVaultActivity } from "../../services/api";
import { apiErrorMessage, apiErrorStatus } from "../../services/apiError";

type RequestRow={request_id:number;facility_name:string;purpose:string;requested_scope:string[];requested_duration_days:number;status:string;created_at:string};
type RecordRow={record_id:number;record_title:string;record_category:string;storage_status:string};
type ConsentRow={consent_id:number;facility_name:string;purpose:string;status:string;granted_at:string;expires_at:string};

export default function Consents(){
  const [requests,setRequests]=useState<RequestRow[]>([]);const [consents,setConsents]=useState<ConsentRow[]>([]);const [records,setRecords]=useState<RecordRow[]>([]);const [selected,setSelected]=useState<Record<number,number[]>>({});const [error,setError]=useState("");const [message,setMessage]=useState("");const [loading,setLoading]=useState(true);const [vaultLocked,setVaultLocked]=useState(false);
  const load=useCallback(async()=>{
    setLoading(true);setError("");
    try{const permissions=await api.get("/consents");setConsents(permissions.data.data||[]);}catch(error:unknown){setError(apiErrorMessage(error,"Hospital permissions could not be loaded."));}
    try{const [access,recordsResult]=await Promise.all([api.get("/access-requests"),api.get("/vault/records")]);setRequests(access.data.data||[]);setRecords(recordsResult.data.data||[]);setVaultLocked(false);}
    catch(error:unknown){setRequests([]);setRecords([]);if(apiErrorStatus(error)===423)setVaultLocked(true);else setError(apiErrorMessage(error,"Hospital requests could not be loaded."));}
    setLoading(false);
  },[]);
  useEffect(()=>{void load();},[load]);
  const toggle=(requestId:number,recordId:number)=>setSelected(prev=>({...prev,[requestId]:prev[requestId]?.includes(recordId)?prev[requestId].filter(x=>x!==recordId):[...(prev[requestId]||[]),recordId]}));
  const decide=async(requestId:number,grant:boolean)=>{try{if(grant)markVaultActivity();if(grant)await api.post(`/access-requests/${requestId}/grant`,{record_ids:selected[requestId]||[]});else await api.post(`/access-requests/${requestId}/decline`,{});setMessage(grant?"Selected records shared within the requested scope.":"Request declined.");await load();}catch(error:unknown){setError(apiErrorMessage(error,"Could not update the request."));}};
  const revoke=async(id:number)=>{try{await api.patch(`/consents/${id}/revoke`);setMessage("Hospital permission revoked. Future record requests will be denied.");await load();}catch(error:unknown){setError(apiErrorMessage(error,"Unable to revoke permission."));}};
  const pending=requests.filter(request=>request.status==="Pending");
  return <section className="patient-page"><div className="eyebrow">PATIENT CONTROL</div><h1>Hospital access &amp; consent</h1><p className="muted">A pending request is not permission. Granting access applies only to the records you select and expires on the date shown.</p>{error&&<div className="notice access-warning"><AlertTriangle/>{error}</div>}{message&&<p className="form-note">{message}</p>}
    <h2>Pending access requests {vaultLocked?"":"("+pending.length+")"}</h2>{vaultLocked&&<div className="notice access-warning">Unlock your Medical Vault to review request details and choose records. Existing permissions remain visible and can be revoked here.<Link to="/vault">Open Medical Vault</Link></div>}
    {loading?<p>Loading permissions…</p>:!vaultLocked&&<>{pending.map(request=>{const allowed=records.filter(record=>request.requested_scope?.includes(record.record_category)&&record.storage_status==="Uploaded");return <article className="access-request-card" key={request.request_id}><div className="access-request-head"><span className="quick-icon teal"><ShieldCheck/></span><div><strong>{request.facility_name}</strong><small>{request.purpose}</small><small>Requested scope: {request.requested_scope?.join(", ")||"Not specified"} · Up to {request.requested_duration_days} days</small></div></div><p>Select the specific uploaded records you want to share. The hospital will not receive access to other records.</p>{allowed.length?allowed.map(record=><label className="check-row record-check" key={record.record_id}><input type="checkbox" checked={selected[request.request_id]?.includes(record.record_id)||false} onChange={()=>toggle(request.request_id,record.record_id)}/>{record.record_title} <small>{record.record_category}</small></label>):<p className="muted">No uploaded records currently match the requested categories.</p>}<div className="inline-actions"><button className="button primary" disabled={!selected[request.request_id]?.length} onClick={()=>void decide(request.request_id,true)}><Check size={16}/> Grant selected</button><button className="button outline" onClick={()=>void decide(request.request_id,false)}><X size={16}/> Decline</button></div></article>;})}{!pending.length&&<div className="empty-inline">No pending access requests.</div>}</>}
    <h2 className="spaced">Active and past permissions</h2>{consents.length?<div className="record-list">{consents.map(consent=><article key={consent.consent_id}><ShieldCheck/><div><strong>{consent.facility_name}</strong><small>{consent.status} · Expires {new Date(consent.expires_at).toLocaleDateString()}</small><small>{consent.purpose}</small></div>{consent.status==="Active"&&<button className="button outline danger" onClick={()=>void revoke(consent.consent_id)}>Revoke</button>}</article>)}</div>:!loading&&<div className="empty-inline">No hospital permissions yet.</div>}
  </section>;
}
