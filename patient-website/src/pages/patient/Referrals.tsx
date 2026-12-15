import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../services/api";
type Referral = { referral_id: number; sending_hospital: string; receiving_hospital: string; referral_reason: string; status: string; created_at: string };
export default function Referrals() {
  const [items, setItems] = useState<Referral[]>([]);
  const [patientId, setPatientId] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const load = () => api.get("/referrals").then(r => setItems(r.data.data || [])).catch(e => setError(e?.response?.data?.message || "Referrals could not be loaded."));
    void load();
    api.get("/patients/referral-id").then(r => setPatientId(r.data.data?.referral_id || "")).catch(() => {});
    const timer = window.setInterval(() => { void load(); }, 5000);
    return () => window.clearInterval(timer);
  }, []);
  return <section className="patient-page"><div className="eyebrow">CARE COORDINATION</div><h1>My Referrals</h1><p className="muted">Your permanent SehatLink Patient ID identifies your account for referrals. Keep it private and provide it to hospital staff when needed.</p>{patientId && <article className="record-card"><strong>Your SehatLink Patient ID</strong><p><code>{patientId}</code></p><small>This ID is for referral lookup. It does not grant access to your medical records.</small></article>}{error && <p className="form-error">{error}</p>}{items.length ? <div className="record-list">{items.map(r => <article key={r.referral_id}><span className="badge">{r.status}</span><div><strong>{r.sending_hospital} → {r.receiving_hospital}</strong><small>{r.referral_reason}</small><small>{new Date(r.created_at).toLocaleDateString()}</small></div></article>)}</div> : !error && <div className="empty-inline">No referrals are currently linked to your patient account.</div>}<Link to="/hospitals" className="textlink">Continue discovering care</Link></section>;
}
