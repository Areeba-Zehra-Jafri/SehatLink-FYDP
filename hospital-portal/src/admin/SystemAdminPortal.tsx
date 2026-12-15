import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, Route, Routes, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  HeartPulse,
  LogOut,
  Mail,
  PlayCircle,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import type { SystemAdminSession } from "../services/auth.service";
import { extractApiError, type ApplicationStatus } from "../services/registration.service";
import {
  addInternalReviewerNote,
  approveHospitalApplication,
  fetchApplicationDocumentBlob,
  getHospitalApplicationDetail,
  issueAdminInvitation,
  listHospitalApplications,
  recordRegulatoryVerification,
  rejectHospitalApplication,
  requestAdditionalInformation,
  searchDirectoryFacilities,
  startApplicationVerification,
  type AdminApplicationDetail,
  type AdminApplicationDocument,
  type FacilityCandidate,
  type QueueApplicationItem,
  type VerificationFindingStatus,
} from "../services/system-admin.service";
import { formatBytes, StatusBadge } from "../registration/PublicShell";
import "../registration/registration.css";

const QUEUE_STATUSES: Array<Exclude<ApplicationStatus, "Draft">> = [
  "Pending Review",
  "Under Verification",
  "Additional Information Required",
  "Approved",
  "Invitation Sent",
  "Activated",
  "Rejected",
];

export default function SystemAdminPortal({
  session,
  onLogout,
}: {
  session: SystemAdminSession;
  onLogout: () => void;
}) {
  return (
    <div className="sl-theme">
      <div className="sl-topline">
        <span>SehatLink Internal Regulatory &amp; Onboarding Console · Restricted to SYSTEM_ADMIN</span>
        <span>Signed in as {session.user.full_name} ({session.user.email})</span>
      </div>
      <header className="sl-header">
        <Link to="/admin/applications" className="sl-brand">
          <span className="sl-brandmark">
            <HeartPulse size={21} />
          </span>
          <span>
            SehatLink
            <small>VERIFICATION CONSOLE</small>
          </span>
        </Link>
        <div className="sl-inline-row">
          <span className="sl-badge teal">
            <ShieldCheck size={13} /> SYSTEM_ADMIN
          </span>
          <button type="button" className="sl-btn outline sm" onClick={onLogout}>
            <LogOut size={14} /> Sign out
          </button>
        </div>
      </header>
      <Routes>
        <Route path="/admin/applications" element={<ApplicationQueueView />} />
        <Route path="/admin/applications/:ref" element={<ApplicationReviewDetailView />} />
        <Route path="*" element={<Navigate to="/admin/applications" replace />} />
      </Routes>
    </div>
  );
}

function ApplicationQueueView() {
  const [params, setParams] = useSearchParams();
  const statusFilter = (params.get("status") || "") as "" | Exclude<ApplicationStatus, "Draft">;
  const queryParam = params.get("q") || "";
  const sortParam = (params.get("sort") || "submitted_desc") as "submitted_desc" | "submitted_asc" | "name";
  const page = Math.max(1, Number(params.get("page") || 1));

  const [searchText, setSearchText] = useState(queryParam);
  const [items, setItems] = useState<QueueApplicationItem[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await listHospitalApplications({
        status: statusFilter || undefined,
        q: queryParam || undefined,
        page,
        limit: 20,
        sort: sortParam,
      });
      setItems(res.data);
      setTotal(res.total);
      setCounts(res.counts || {});
    } catch (err) {
      setError(extractApiError(err, "Unable to load application queue.").message);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, queryParam, page, sortParam]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "page") next.delete("page");
    setParams(next);
  };

  const totalAll = Object.values(counts).reduce((a, b) => a + b, 0);
  const totalPages = Math.max(1, Math.ceil(total / 20));

  return (
    <>
      <section className="sl-page-hero">
        <div className="sl-eyebrow">
          <span className="sl-eyedot" /> INTERNAL ONBOARDING VERIFICATION
        </div>
        <h1>Hospital registration queue</h1>
        <p>
          Review submitted facility applications, record independent SHCC and PMDC verification findings, and issue
          single-use hospital administrator invitations.
        </p>
      </section>

      <main className="sl-container">
        <div className="sl-status-pills" role="tablist" aria-label="Filter applications by status">
          <button
            type="button"
            className={`sl-pill${statusFilter === "" ? " active" : ""}`}
            onClick={() => updateParam("status", "")}
          >
            All submitted <small>({totalAll})</small>
          </button>
          {QUEUE_STATUSES.map(st => (
            <button
              key={st}
              type="button"
              className={`sl-pill${statusFilter === st ? " active" : ""}`}
              onClick={() => updateParam("status", st)}
            >
              {st} <small>({counts[st] ?? 0})</small>
            </button>
          ))}
        </div>

        <section className="sl-card">
          <div className="sl-admin-toolbar">
            <form
              className="sl-inline-row"
              style={{ flex: 1 }}
              onSubmit={e => {
                e.preventDefault();
                updateParam("q", searchText.trim());
              }}
            >
              <label className="sl-search-box">
                <Search size={15} />
                <input
                  value={searchText}
                  onChange={e => setSearchText(e.target.value)}
                  placeholder="Search reference, facility, SHCC number or representative…"
                />
              </label>
              <button type="submit" className="sl-btn outline sm">
                Search
              </button>
              {queryParam && (
                <button
                  type="button"
                  className="sl-btn outline sm"
                  onClick={() => {
                    setSearchText("");
                    updateParam("q", "");
                  }}
                >
                  Clear
                </button>
              )}
            </form>

            <div className="sl-inline-row">
              <select
                aria-label="Sort applications"
                value={sortParam}
                onChange={e => updateParam("sort", e.target.value)}
                style={{ height: 37, borderRadius: 8, border: "1px solid #d5e5e0", padding: "0 10px", fontSize: 12 }}
              >
                <option value="submitted_desc">Newest submitted</option>
                <option value="submitted_asc">Oldest submitted</option>
                <option value="name">Facility name (A–Z)</option>
              </select>
              <button type="button" className="sl-btn outline sm" onClick={() => void loadQueue()} disabled={loading}>
                <RefreshCw size={13} /> Refresh
              </button>
            </div>
          </div>

          {error ? (
            <div className="sl-alert-error">{error}</div>
          ) : loading ? (
            <div className="sl-state-box">
              <h3>Loading verification queue…</h3>
              <p>Fetching submitted hospital applications.</p>
            </div>
          ) : items.length === 0 ? (
            <div className="sl-state-box">
              <h3>No matching applications</h3>
              <p>No submitted hospital registration applications match your current filter.</p>
            </div>
          ) : (
            <>
              <div className="sl-table-wrap">
                <table className="sl-table">
                  <thead>
                    <tr>
                      <th>Reference</th>
                      <th>Facility</th>
                      <th>Declared SHCC Basis</th>
                      <th>SHCC Check</th>
                      <th>PMDC Check</th>
                      <th>Application Status</th>
                      <th>Submitted</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map(item => (
                      <tr key={item.reference_no}>
                        <td>
                          <strong>{item.reference_no}</strong>
                        </td>
                        <td>
                          <strong>{item.facility_name}</strong>
                          <div style={{ fontSize: 11, color: "#6c8480" }}>
                            {item.facility_type} · {item.city}
                          </div>
                        </td>
                        <td style={{ fontSize: 11.5 }}>{item.shcc_license_status}</td>
                        <td>
                          <StatusBadge status={item.shcc_verification_status} />
                        </td>
                        <td>
                          <StatusBadge status={item.pmdc_verification_status} />
                        </td>
                        <td>
                          <StatusBadge status={item.status} />
                        </td>
                        <td style={{ fontSize: 11.5, color: "#5e7874" }}>
                          {item.submitted_at ? new Date(item.submitted_at).toLocaleDateString() : "—"}
                          {item.reviewer_name && (
                            <div style={{ fontSize: 10.5, color: "#7f9490" }}>Reviewer: {item.reviewer_name}</div>
                          )}
                        </td>
                        <td>
                          <Link to={`/admin/applications/${item.reference_no}`} className="sl-btn outline sm">
                            Review
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {totalPages > 1 && (
                <div className="sl-inline-row" style={{ justifyContent: "space-between", marginTop: 16 }}>
                  <span style={{ fontSize: 11.5, color: "#687e7c" }}>
                    Showing page {page} of {totalPages} ({total} applications)
                  </span>
                  <div className="sl-inline-row">
                    <button
                      type="button"
                      className="sl-btn outline sm"
                      disabled={page <= 1}
                      onClick={() => updateParam("page", String(page - 1))}
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      className="sl-btn outline sm"
                      disabled={page >= totalPages}
                      onClick={() => updateParam("page", String(page + 1))}
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </main>
    </>
  );
}

function VerificationFindingCard({
  title,
  regulatorUrl,
  regulatorLabel,
  declaredSummary,
  status,
  source,
  verifiedOn,
  notes,
  verifiedBy,
  updatedAt,
  canEdit,
  onSave,
}: {
  title: string;
  regulatorUrl: string;
  regulatorLabel: string;
  declaredSummary: string;
  status: VerificationFindingStatus;
  source: string | null;
  verifiedOn: string | null;
  notes: string | null;
  verifiedBy: string | null;
  updatedAt: string | null;
  canEdit: boolean;
  onSave: (payload: {
    result: VerificationFindingStatus;
    source?: string;
    verified_on?: string;
    notes?: string;
  }) => Promise<void>;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const [result, setResult] = useState<VerificationFindingStatus>(status);
  const [src, setSrc] = useState(source ?? "");
  const [dateVal, setDateVal] = useState(verifiedOn ?? today);
  const [noteVal, setNoteVal] = useState(notes ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [savedMsg, setSavedMsg] = useState("");

  useEffect(() => {
    setResult(status);
    setSrc(source ?? "");
    setDateVal(verifiedOn ?? new Date().toISOString().slice(0, 10));
    setNoteVal(notes ?? "");
  }, [status, source, verifiedOn, notes]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr("");
    setSavedMsg("");
    setBusy(true);
    try {
      await onSave({
        result,
        ...(result !== "Pending" ? { source: src.trim(), verified_on: dateVal } : {}),
        ...(noteVal.trim() ? { notes: noteVal.trim() } : {}),
      });
      setSavedMsg("Verification finding recorded.");
    } catch (error) {
      setErr(extractApiError(error, "Unable to save verification finding.").message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ border: "1px solid #d7e7e2", borderRadius: 11, padding: 16, background: "#fbfefd" }}>
      <div className="sl-inline-row" style={{ justifyContent: "space-between", marginBottom: 8 }}>
        <strong>{title}</strong>
        <div className="sl-inline-row">
          <StatusBadge status={status} />
          <a href={regulatorUrl} target="_blank" rel="noreferrer" className="sl-btn outline sm">
            {regulatorLabel} <ExternalLink size={12} />
          </a>
        </div>
      </div>
      <div style={{ fontSize: 11.5, color: "#587570", marginBottom: 12 }}>
        Applicant-submitted claim: <strong>{declaredSummary}</strong>
        {verifiedBy && updatedAt && (
          <div style={{ fontSize: 10.5, color: "#738b87", marginTop: 3 }}>
            Last recorded by {verifiedBy} on {new Date(updatedAt).toLocaleString()}
          </div>
        )}
      </div>

      {err && (
        <div className="sl-alert-error" style={{ marginBottom: 10 }}>
          {err}
        </div>
      )}
      {savedMsg && (
        <div className="sl-alert-success" style={{ marginBottom: 10 }}>
          {savedMsg}
        </div>
      )}

      {canEdit ? (
        <form onSubmit={e => void submit(e)} style={{ display: "grid", gap: 10 }}>
          <div className="sl-grid-2">
            <label className="sl-field">
              <span>Independent finding</span>
              <select value={result} onChange={e => setResult(e.target.value as VerificationFindingStatus)}>
                <option value="Pending">Pending manual check</option>
                <option value="Verified">Verified independently</option>
                <option value="Discrepancy">Discrepancy found</option>
                <option value="Not Verified">Not verified / invalid</option>
              </select>
            </label>
            {result !== "Pending" && (
              <label className="sl-field">
                <span>
                  Date verified<span className="req">*</span>
                </span>
                <input type="date" max={today} required value={dateVal} onChange={e => setDateVal(e.target.value)} />
              </label>
            )}
          </div>
          {result !== "Pending" && (
            <label className="sl-field">
              <span>
                Verification source<span className="req">*</span>
              </span>
              <input
                required
                value={src}
                onChange={e => setSrc(e.target.value)}
                placeholder="e.g. SHCC licensed HCE register check / PMDC online doctor verification"
              />
            </label>
          )}
          <label className="sl-field">
            <span>
              Finding notes{(result === "Discrepancy" || result === "Not Verified") && <span className="req">*</span>}
            </span>
            <textarea
              style={{ minHeight: 62 }}
              required={result === "Discrepancy" || result === "Not Verified"}
              value={noteVal}
              onChange={e => setNoteVal(e.target.value)}
              placeholder="Record certificate numbers checked, validity observations or discrepancies…"
            />
          </label>
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button type="submit" className="sl-btn outline sm" disabled={busy}>
              {busy ? "Recording…" : "Save finding"}
            </button>
          </div>
        </form>
      ) : (
        <div style={{ fontSize: 11.5, color: "#4e6d68" }}>
          <div>
            <strong>Source:</strong> {source || "Not recorded"} · <strong>Date:</strong> {verifiedOn || "—"}
          </div>
          {notes && <div style={{ marginTop: 4 }}><strong>Notes:</strong> {notes}</div>}
        </div>
      )}
    </div>
  );
}

function ApplicationReviewDetailView() {
  const { ref = "" } = useParams();
  const navigate = useNavigate();
  const [detail, setDetail] = useState<AdminApplicationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionNotice, setActionNotice] = useState("");
  const [devLink, setDevLink] = useState<{ label: string; url: string } | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  // Reviewer action inputs
  const [infoMessage, setInfoMessage] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [internalNote, setInternalNote] = useState("");
  const [resolutionMode, setResolutionMode] = useState<"create" | "link">("create");
  const [selectedFacilityId, setSelectedFacilityId] = useState("");
  const [facilityQuery, setFacilityQuery] = useState("");
  const [searchedFacilities, setSearchedFacilities] = useState<FacilityCandidate[]>([]);
  const [overrideReason, setOverrideReason] = useState("");

  // Document preview modal
  const [preview, setPreview] = useState<{ name: string; contentType: string; url: string } | null>(null);
  const [docBusyId, setDocBusyId] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getHospitalApplicationDetail(ref);
      setDetail(data);
      if (data.application.facility_resolution === "link" && data.application.matched_facility_id) {
        setResolutionMode("link");
        setSelectedFacilityId(data.application.matched_facility_id);
      } else if (data.facility_candidates.some(c => !c.has_admin)) {
        const firstAvailable = data.facility_candidates.find(c => !c.has_admin);
        if (firstAvailable) {
          setResolutionMode("link");
          setSelectedFacilityId(firstAvailable.facility_id);
        }
      }
    } catch (err) {
      setError(extractApiError(err, "Unable to load application details.").message);
    } finally {
      setLoading(false);
    }
  }, [ref]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  useEffect(() => {
    return () => {
      if (preview?.url) URL.revokeObjectURL(preview.url);
    };
  }, [preview]);

  const handlePreviewDoc = async (doc: AdminApplicationDocument, download: boolean) => {
    setDocBusyId(doc.id);
    setError("");
    try {
      const blob = await fetchApplicationDocumentBlob(ref, doc.id, download);
      const url = URL.createObjectURL(blob);
      if (download) {
        const a = document.createElement("a");
        a.href = url;
        a.download = doc.name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 3000);
      } else {
        if (preview?.url) URL.revokeObjectURL(preview.url);
        setPreview({ name: doc.name, contentType: doc.content_type, url });
      }
    } catch (err) {
      setError(extractApiError(err, "Unable to retrieve private document.").message);
    } finally {
      setDocBusyId(null);
    }
  };

  const handleStartVerification = async () => {
    setBusyAction(true);
    setError("");
    setActionNotice("");
    try {
      const updated = await startApplicationVerification(ref);
      setDetail(updated);
      setActionNotice("Application moved to Under Verification. Record your SHCC and PMDC findings below.");
    } catch (err) {
      setError(extractApiError(err, "Unable to start verification.").message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleFacilitySearch = async (e: FormEvent) => {
    e.preventDefault();
    if (facilityQuery.trim().length < 2) return;
    try {
      const found = await searchDirectoryFacilities(facilityQuery.trim());
      setSearchedFacilities(found);
    } catch (err) {
      setError(extractApiError(err, "Facility search failed.").message);
    }
  };

  const handleApprove = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setBusyAction(true);
    setError("");
    setActionNotice("");
    try {
      const facility_resolution =
        resolutionMode === "link"
          ? { mode: "link" as const, facility_id: selectedFacilityId }
          : { mode: "create" as const };
      const res = await approveHospitalApplication(ref, {
        facility_resolution,
        ...(overrideReason.trim() ? { override_reason: overrideReason.trim() } : {}),
      });
      setDetail(res.data);
      setActionNotice("Application approved. You can now issue the single-use administrator invitation.");
    } catch (err) {
      setError(extractApiError(err, "Unable to approve application.").message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleRequestInfo = async (e: FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    setError("");
    setActionNotice("");
    setDevLink(null);
    try {
      const res = await requestAdditionalInformation(ref, infoMessage.trim());
      setDetail(res.data);
      setInfoMessage("");
      setActionNotice(
        res.applicant_email_sent
          ? "Additional information request sent to the applicant."
          : "Status updated to Additional Information Required.",
      );
      if (res.development_applicant_status_url) {
        setDevLink({
          label: "Development applicant update URL (no SMTP configured)",
          url: res.development_applicant_status_url,
        });
      }
    } catch (err) {
      setError(extractApiError(err, "Unable to request additional information.").message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleReject = async (e: FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    setError("");
    setActionNotice("");
    try {
      const res = await rejectHospitalApplication(ref, rejectReason.trim());
      setDetail(res.data);
      setRejectReason("");
      setActionNotice("Application rejected and logged in the audit trail.");
    } catch (err) {
      setError(extractApiError(err, "Unable to reject application.").message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleIssueInvitation = async () => {
    setBusyAction(true);
    setError("");
    setActionNotice("");
    setDevLink(null);
    try {
      const res = await issueAdminInvitation(ref);
      setDetail(res.data);
      setActionNotice(
        res.invitation_email_sent
          ? `Single-use administrator invitation emailed (expires ${new Date(res.expires_at).toLocaleString()}).`
          : `Single-use administrator invitation created (expires ${new Date(res.expires_at).toLocaleString()}).`,
      );
      if (res.development_invitation_url) {
        setDevLink({
          label: "Development administrator activation URL (no SMTP configured)",
          url: res.development_invitation_url,
        });
      }
    } catch (err) {
      setError(extractApiError(err, "Unable to issue invitation.").message);
    } finally {
      setBusyAction(false);
    }
  };

  const handleAddNote = async (e: FormEvent) => {
    e.preventDefault();
    if (internalNote.trim().length < 2) return;
    setBusyAction(true);
    setError("");
    try {
      const updated = await addInternalReviewerNote(ref, internalNote.trim());
      setDetail(updated);
      setInternalNote("");
      setActionNotice("Internal reviewer note saved.");
    } catch (err) {
      setError(extractApiError(err, "Unable to save note.").message);
    } finally {
      setBusyAction(false);
    }
  };

  if (loading) {
    return (
      <main className="sl-container">
        <div className="sl-state-box">
          <h3>Loading application {ref}…</h3>
        </div>
      </main>
    );
  }

  if (!detail) {
    return (
      <main className="sl-container">
        <div className="sl-state-box">
          <h3>Application unavailable</h3>
          <p>{error || "Application could not be found."}</p>
          <button type="button" className="sl-btn outline" onClick={() => navigate("/admin/applications")}>
            Back to queue
          </button>
        </div>
      </main>
    );
  }

  const app = detail.application;
  const activeDocs = detail.documents.filter(d => !d.superseded_at);
  const supersededDocs = detail.documents.filter(d => d.superseded_at);
  const canVerify = app.status === "Under Verification";
  const needsApprovalOverride =
    app.shcc_verification_status !== "Verified" || app.pmdc_verification_status !== "Verified";
  const candidatePool = [
    ...detail.facility_candidates,
    ...searchedFacilities.filter(s => !detail.facility_candidates.some(c => c.facility_id === s.facility_id)),
  ];

  return (
    <>
      <section className="sl-page-hero">
        <div className="sl-inline-row" style={{ marginBottom: 12 }}>
          <Link to="/admin/applications" className="sl-btn outline sm">
            <ArrowLeft size={14} /> Verification queue
          </Link>
          <StatusBadge status={app.status} />
          <span className="sl-badge">SHCC: {app.shcc_verification_status}</span>
          <span className="sl-badge">PMDC: {app.pmdc_verification_status}</span>
        </div>
        <div className="sl-eyebrow">APPLICATION {app.reference_no}</div>
        <h1>{app.facility_name}</h1>
        <p>
          {app.facility_type} · {app.city}, {app.district}, {app.province}
          {app.submitted_at ? ` · Submitted ${new Date(app.submitted_at).toLocaleString()}` : ""}
          {app.reviewer_name ? ` · Assigned reviewer: ${app.reviewer_name}` : ""}
        </p>
      </section>

      <main className="sl-container">
        {error && (
          <div className="sl-alert-error" role="alert" style={{ marginBottom: 16 }}>
            {error}
          </div>
        )}
        {actionNotice && (
          <div className="sl-alert-success" style={{ marginBottom: 16 }}>
            <CheckCircle2 size={16} />
            <span>{actionNotice}</span>
          </div>
        )}
        {devLink && (
          <div className="sl-alert-warn" style={{ marginBottom: 16 }}>
            <div style={{ width: "100%" }}>
              <strong>{devLink.label}:</strong>
              <div className="sl-copy-box">
                <input readOnly value={devLink.url} />
                <button
                  type="button"
                  className="sl-btn outline sm"
                  onClick={() => void navigator.clipboard?.writeText(devLink.url)}
                >
                  <Copy size={13} /> Copy
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="sl-review-grid">
          {/* LEFT COLUMN: Submitted information & documents */}
          <div>
            <section className="sl-card">
              <div className="sl-card-head">
                <div>
                  <span className="sl-zone-tag">SUBMITTED BY APPLICANT · UNVERIFIED UNTIL CHECKED</span>
                  <h2 style={{ marginTop: 8 }}>Facility, regulatory &amp; representative claims</h2>
                </div>
              </div>

              <h3 style={{ fontSize: 13.5, marginBottom: 10 }}>A. Facility particulars</h3>
              <div className="sl-kv-grid" style={{ marginBottom: 18 }}>
                <div className="sl-kv">
                  <small>Official Name</small>
                  <span>{app.facility_name}</span>
                </div>
                <div className="sl-kv">
                  <small>Type</small>
                  <span>{app.facility_type}</span>
                </div>
                <div className="sl-kv">
                  <small>Phone &amp; Email</small>
                  <span>
                    {app.phone} · {app.email}
                  </span>
                </div>
                <div className="sl-kv">
                  <small>Address</small>
                  <span>
                    {app.address}, {app.city}, {app.district}, {app.province}
                  </span>
                </div>
                <div className="sl-kv">
                  <small>Website</small>
                  {app.website ? (
                    <a href={app.website} target="_blank" rel="noreferrer">
                      {app.website}
                    </a>
                  ) : (
                    <span>Not provided</span>
                  )}
                </div>
                <div className="sl-kv">
                  <small>Coordinates</small>
                  <span>
                    {app.latitude != null && app.longitude != null
                      ? `${app.latitude}, ${app.longitude}`
                      : "Not provided"}
                  </span>
                </div>
              </div>

              <h3 style={{ fontSize: 13.5, marginBottom: 10 }}>B. SHCC regulatory submission</h3>
              <div className="sl-kv-grid" style={{ marginBottom: 18 }}>
                <div className="sl-kv">
                  <small>Declared Document Basis</small>
                  <span>
                    <strong>{app.shcc_license_status}</strong>
                  </span>
                </div>
                <div className="sl-kv">
                  <small>
                    {app.shcc_license_status === "Applied / Awaiting License"
                      ? "Application Receipt Number"
                      : "License / Registration Number"}
                  </small>
                  <span>{app.shcc_number}</span>
                </div>
                <div className="sl-kv">
                  <small>Category</small>
                  <span>{app.shcc_license_category}</span>
                </div>
                <div className="sl-kv">
                  <small>Issue Date</small>
                  <span>{app.shcc_issue_date || "Not applicable / not provided"}</span>
                </div>
                <div className="sl-kv">
                  <small>Expiry Date</small>
                  <span>{app.shcc_expiry_date || "Not applicable / not provided"}</span>
                </div>
              </div>

              <h3 style={{ fontSize: 13.5, marginBottom: 10 }}>C. Medical oversight (CMO / MS)</h3>
              <div className="sl-kv-grid" style={{ marginBottom: 18 }}>
                <div className="sl-kv">
                  <small>Full Name &amp; Title</small>
                  <span>
                    {app.cmo_name} ({app.cmo_designation})
                  </span>
                </div>
                <div className="sl-kv">
                  <small>PMDC Registration Number</small>
                  <span>{app.pmdc_number}</span>
                </div>
                <div className="sl-kv">
                  <small>Contact</small>
                  <span>
                    {[app.cmo_phone, app.cmo_email].filter(Boolean).join(" · ") || "Not provided"}
                  </span>
                </div>
              </div>

              <h3 style={{ fontSize: 13.5, marginBottom: 10 }}>D. Authorized representative (future HOSPITAL_ADMIN)</h3>
              <div className="sl-kv-grid">
                <div className="sl-kv">
                  <small>Name &amp; Designation</small>
                  <span>
                    {app.rep_name} ({app.rep_designation})
                  </span>
                </div>
                <div className="sl-kv">
                  <small>Official Email</small>
                  <span>
                    {app.rep_email}{" "}
                    <span className={`sl-badge ${app.rep_email_verified ? "teal" : "amber"}`}>
                      {app.rep_email_verified ? "OTP Verified" : "Unverified"}
                    </span>
                  </span>
                </div>
                <div className="sl-kv">
                  <small>Phone</small>
                  <span>{app.rep_phone}</span>
                </div>
              </div>
              {app.rep_email_has_account && app.status !== "Activated" && (
                <div className="sl-alert-warn" style={{ marginTop: 12 }}>
                  <ShieldAlert size={16} />
                  <span>
                    An account already exists in <code>app_user</code> with email {app.rep_email}. Request a dedicated
                    official administrator email before approving.
                  </span>
                </div>
              )}
            </section>

            <section className="sl-card">
              <div className="sl-card-head">
                <div>
                  <span className="sl-zone-tag">DOCUMENTS SUPPLIED · PRIVATE AZURE BLOB STORAGE</span>
                  <h2 style={{ marginTop: 8 }}>Uploaded certificates &amp; proof ({activeDocs.length})</h2>
                  <p>Every preview or download is authenticated, streamed via the backend and recorded in audit_log.</p>
                </div>
              </div>

              <div style={{ display: "grid", gap: 10 }}>
                {activeDocs.map(doc => (
                  <div className="sl-uploaded-item" key={doc.id}>
                    <div className="sl-uploaded-meta">
                      <FileText size={16} />
                      <div>
                        <span>{doc.name}</span>
                        <small style={{ display: "block" }}>
                          {doc.type} · {formatBytes(doc.size_bytes)} · SHA-256 {doc.sha256_hex.slice(0, 12)}… ·{" "}
                          {new Date(doc.uploaded_at).toLocaleString()}
                        </small>
                      </div>
                    </div>
                    <div className="sl-inline-row">
                      <button
                        type="button"
                        className="sl-btn outline sm"
                        disabled={docBusyId === doc.id}
                        onClick={() => void handlePreviewDoc(doc, false)}
                      >
                        <Eye size={13} /> Preview
                      </button>
                      <button
                        type="button"
                        className="sl-btn outline sm"
                        disabled={docBusyId === doc.id}
                        onClick={() => void handlePreviewDoc(doc, true)}
                      >
                        <Download size={13} /> Download
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {supersededDocs.length > 0 && (
                <details style={{ marginTop: 14, fontSize: 12 }}>
                  <summary style={{ cursor: "pointer", fontWeight: 700, color: "#557671" }}>
                    Earlier replaced documents ({supersededDocs.length})
                  </summary>
                  <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
                    {supersededDocs.map(doc => (
                      <div className="sl-uploaded-item" key={doc.id} style={{ opacity: 0.78 }}>
                        <div className="sl-uploaded-meta">
                          <FileText size={14} />
                          <span>
                            {doc.name} ({doc.type}) — superseded{" "}
                            {doc.superseded_at ? new Date(doc.superseded_at).toLocaleDateString() : ""}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="sl-btn outline sm"
                          onClick={() => void handlePreviewDoc(doc, true)}
                        >
                          <Download size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </section>

            <section className="sl-card">
              <div className="sl-card-head">
                <div>
                  <span className="sl-zone-tag">INTERNAL AUDIT &amp; REVIEWER NOTES</span>
                  <h2 style={{ marginTop: 8 }}>Application history &amp; private notes</h2>
                  <p>Internal notes and verification logs are never visible to public applicants.</p>
                </div>
              </div>

              <form onSubmit={e => void handleAddNote(e)} style={{ display: "grid", gap: 10, marginBottom: 18 }}>
                <label className="sl-field">
                  <span>Add internal reviewer note</span>
                  <textarea
                    style={{ minHeight: 68 }}
                    value={internalNote}
                    onChange={e => setInternalNote(e.target.value)}
                    placeholder="Record telephone confirmation, cross-checks or internal context…"
                  />
                </label>
                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <button
                    type="submit"
                    className="sl-btn outline sm"
                    disabled={busyAction || internalNote.trim().length < 2}
                  >
                    Add internal note
                  </button>
                </div>
              </form>

              <div className="sl-timeline">
                {detail.events.map((ev, idx) => (
                  <div className="sl-timeline-item" key={`${ev.created_at}-${idx}`}>
                    <div className="sl-timeline-head">
                      <span>
                        {ev.event_type.replaceAll("_", " ")}
                        {ev.to_status ? ` → ${ev.to_status}` : ""}
                      </span>
                      <small>
                        {ev.actor_name || ev.actor_kind} · {new Date(ev.created_at).toLocaleString()}
                      </small>
                    </div>
                    {ev.message && (
                      <div style={{ color: "#2d5550", whiteSpace: "pre-wrap", marginTop: 4 }}>{ev.message}</div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN: Independent verification & workflow decisions */}
          <div>
            {detail.allowed_transitions.includes("Under Verification") && (
              <section className="sl-card">
                <div className="sl-card-head">
                  <div>
                    <div className="sl-eyebrow">STEP 1 · CLAIM FOR REVIEW</div>
                    <h2>Begin manual verification</h2>
                    <p>Move this application to Under Verification before recording SHCC and PMDC findings.</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="sl-btn primary"
                  disabled={busyAction}
                  onClick={() => void handleStartVerification()}
                >
                  <PlayCircle size={15} /> Mark Under Verification
                </button>
              </section>
            )}

            <section className="sl-card">
              <div className="sl-card-head">
                <div>
                  <span className="sl-zone-tag verified-zone">INDEPENDENT REGULATORY CHECKS</span>
                  <h2 style={{ marginTop: 8 }}>SHCC &amp; PMDC verification findings</h2>
                  <p>
                    Recorded separately from overall application status so partial progress (e.g. SHCC verified while
                    PMDC is pending) is tracked accurately.
                  </p>
                </div>
              </div>

              <div style={{ display: "grid", gap: 14 }}>
                <VerificationFindingCard
                  title="SHCC Regulatory Verification"
                  regulatorUrl="https://shcc.org.pk/"
                  regulatorLabel="shcc.org.pk"
                  declaredSummary={`${app.shcc_license_status} · ${app.shcc_number}`}
                  status={app.shcc_verification_status}
                  source={app.shcc_verification_source}
                  verifiedOn={app.shcc_verified_on}
                  notes={app.shcc_verification_notes}
                  verifiedBy={app.shcc_verified_by}
                  updatedAt={app.shcc_verification_updated_at}
                  canEdit={canVerify}
                  onSave={async payload => {
                    const updated = await recordRegulatoryVerification(ref, "shcc", payload);
                    setDetail(updated);
                  }}
                />

                <VerificationFindingCard
                  title="PMDC Medical Oversight Verification"
                  regulatorUrl="https://pmdc.pk/"
                  regulatorLabel="pmdc.pk"
                  declaredSummary={`${app.cmo_name} · PMDC ${app.pmdc_number}`}
                  status={app.pmdc_verification_status}
                  source={app.pmdc_verification_source}
                  verifiedOn={app.pmdc_verified_on}
                  notes={app.pmdc_verification_notes}
                  verifiedBy={app.pmdc_verified_by}
                  updatedAt={app.pmdc_verification_updated_at}
                  canEdit={canVerify}
                  onSave={async payload => {
                    const updated = await recordRegulatoryVerification(ref, "pmdc", payload);
                    setDetail(updated);
                  }}
                />
              </div>
            </section>

            {detail.allowed_transitions.includes("Approved") && (
              <section className="sl-card">
                <div className="sl-card-head">
                  <div>
                    <div className="sl-eyebrow">APPROVAL &amp; FACILITY RESOLUTION</div>
                    <h2>Approve application</h2>
                    <p>
                      Prevent duplicate directory records by choosing whether activation links to an existing
                      healthcare_facility row or creates a new one.
                    </p>
                  </div>
                </div>

                <form onSubmit={e => void handleApprove(e)} style={{ display: "grid", gap: 14 }}>
                  <div style={{ display: "grid", gap: 8 }}>
                    <label className={`sl-choice${resolutionMode === "create" ? " selected" : ""}`}>
                      <input
                        type="radio"
                        name="resolution_mode"
                        checked={resolutionMode === "create"}
                        onChange={() => setResolutionMode("create")}
                      />
                      <span>
                        <strong>Create a new healthcare_facility record on activation</strong>
                        <small>Use when this hospital is not yet listed in the SehatLink directory.</small>
                      </span>
                    </label>

                    <label className={`sl-choice${resolutionMode === "link" ? " selected" : ""}`}>
                      <input
                        type="radio"
                        name="resolution_mode"
                        checked={resolutionMode === "link"}
                        onChange={() => setResolutionMode("link")}
                      />
                      <span>
                        <strong>Link to an existing directory facility</strong>
                        <small>Associates the initial administrator with an existing facility without duplicating it.</small>
                      </span>
                    </label>
                  </div>

                  {resolutionMode === "link" && (
                    <div style={{ border: "1px solid #dbe8e4", borderRadius: 10, padding: 12 }}>
                      <div className="sl-inline-row" style={{ marginBottom: 8 }}>
                        <input
                          value={facilityQuery}
                          onChange={e => setFacilityQuery(e.target.value)}
                          placeholder="Search existing facilities by name…"
                          style={{
                            flex: 1,
                            height: 36,
                            padding: "0 10px",
                            borderRadius: 7,
                            border: "1px solid #d5e4e0",
                            fontSize: 12,
                          }}
                        />
                        <button
                          type="button"
                          className="sl-btn outline sm"
                          onClick={e => void handleFacilitySearch(e as unknown as FormEvent)}
                        >
                          Search
                        </button>
                      </div>

                      {candidatePool.length === 0 ? (
                        <small style={{ color: "#748b87" }}>
                          No matching directory facilities found automatically. Search above or choose "Create a new
                          healthcare_facility record".
                        </small>
                      ) : (
                        candidatePool.map(f => (
                          <label
                            key={f.facility_id}
                            className={`sl-facility-option${selectedFacilityId === f.facility_id ? " selected" : ""}${f.has_admin ? " disabled" : ""}`}
                          >
                            <input
                              type="radio"
                              name="matched_facility"
                              disabled={f.has_admin}
                              checked={selectedFacilityId === f.facility_id}
                              onChange={() => setSelectedFacilityId(f.facility_id)}
                            />
                            <div style={{ fontSize: 11.5 }}>
                              <strong>
                                {f.facility_name} ({f.facility_id})
                              </strong>
                              <div style={{ color: "#6a837f" }}>
                                {f.facility_type} · {f.area || f.city || "Karachi"}
                                {f.has_admin ? " · Already has HOSPITAL_ADMIN" : ""}
                              </div>
                            </div>
                          </label>
                        ))
                      )}
                    </div>
                  )}

                  {needsApprovalOverride && (
                    <label className="sl-field">
                      <span>
                        Supervisor override justification (required because SHCC or PMDC is not marked Verified)
                        <span className="req">*</span>
                      </span>
                      <textarea
                        required
                        minLength={20}
                        value={overrideReason}
                        onChange={e => setOverrideReason(e.target.value)}
                        placeholder="Explain why approval is granted before both checks are marked Verified (minimum 20 characters)…"
                      />
                    </label>
                  )}

                  <button
                    type="submit"
                    className="sl-btn primary"
                    disabled={busyAction || (resolutionMode === "link" && !selectedFacilityId)}
                  >
                    <CheckCircle2 size={15} /> Approve hospital application
                  </button>
                </form>
              </section>
            )}

            {(app.status === "Approved" || app.status === "Invitation Sent" || app.status === "Activated") && (
              <section className="sl-card">
                <div className="sl-card-head">
                  <div>
                    <div className="sl-eyebrow">ADMINISTRATOR ONBOARDING</div>
                    <h2>Administrator invitation &amp; activation</h2>
                    <p>
                      Facility resolution:{" "}
                      <strong>
                        {app.facility_resolution === "link"
                          ? `Linked to ${app.matched_facility_id}`
                          : "Create new facility on activation"}
                      </strong>
                      {app.activated_facility_id ? ` · Activated facility: ${app.activated_facility_id}` : ""}
                    </p>
                  </div>
                </div>

                {detail.allowed_transitions.includes("Invitation Sent") && (
                  <button
                    type="button"
                    className="sl-btn primary"
                    disabled={busyAction}
                    onClick={() => void handleIssueInvitation()}
                  >
                    <Mail size={15} />{" "}
                    {app.status === "Invitation Sent"
                      ? "Reissue single-use administrator invitation"
                      : "Issue single-use administrator invitation"}
                  </button>
                )}

                {detail.invitations.length > 0 && (
                  <div style={{ marginTop: 14, display: "grid", gap: 8 }}>
                    <strong style={{ fontSize: 12 }}>Invitation log</strong>
                    {detail.invitations.map((inv, idx) => (
                      <div className="sl-timeline-item" key={`${inv.created_at}-${idx}`}>
                        <div>
                          Issued by <strong>{inv.issued_by}</strong> on {new Date(inv.created_at).toLocaleString()}
                        </div>
                        <div style={{ color: "#5e7874", marginTop: 2 }}>
                          Expires: {new Date(inv.expires_at).toLocaleString()} ·{" "}
                          {inv.consumed_at
                            ? `Activated ${new Date(inv.consumed_at).toLocaleString()}`
                            : inv.revoked_at
                              ? "Revoked / superseded"
                              : new Date(inv.expires_at) < new Date()
                                ? "Expired"
                                : "Active (single-use hash stored)"}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {detail.allowed_transitions.includes("Additional Information Required") && (
              <section className="sl-card">
                <div className="sl-card-head">
                  <div>
                    <div className="sl-eyebrow">CLARIFICATION</div>
                    <h2>Request additional information</h2>
                    <p>Unlocks the application so the representative can update fields or replace documents.</p>
                  </div>
                </div>
                <form onSubmit={e => void handleRequestInfo(e)} style={{ display: "grid", gap: 10 }}>
                  <label className="sl-field">
                    <span>
                      Message to applicant<span className="req">*</span>
                    </span>
                    <textarea
                      required
                      minLength={10}
                      value={infoMessage}
                      onChange={e => setInfoMessage(e.target.value)}
                      placeholder="Specify clearly which certificate, authorization letter or registration number requires clarification…"
                    />
                  </label>
                  <button type="submit" className="sl-btn outline" disabled={busyAction || infoMessage.trim().length < 10}>
                    Send request for additional information
                  </button>
                </form>
              </section>
            )}

            {detail.allowed_transitions.includes("Rejected") && (
              <section className="sl-card">
                <div className="sl-card-head">
                  <div>
                    <div className="sl-eyebrow">DECLINE APPLICATION</div>
                    <h2>Reject application</h2>
                    <p>Requires a clear reason recorded in the audit trail and emailed to the applicant.</p>
                  </div>
                </div>
                <form onSubmit={e => void handleReject(e)} style={{ display: "grid", gap: 10 }}>
                  <label className="sl-field">
                    <span>
                      Mandatory rejection reason<span className="req">*</span>
                    </span>
                    <textarea
                      required
                      minLength={10}
                      value={rejectReason}
                      onChange={e => setRejectReason(e.target.value)}
                      placeholder="State the verification finding or regulatory reason for rejecting this application…"
                    />
                  </label>
                  <button type="submit" className="sl-btn danger" disabled={busyAction || rejectReason.trim().length < 10}>
                    <XCircle size={15} /> Reject application
                  </button>
                </form>
              </section>
            )}
          </div>
        </div>
      </main>

      {preview && (
        <div className="sl-modal-backdrop" onClick={() => setPreview(null)}>
          <div className="sl-modal" onClick={e => e.stopPropagation()}>
            <div className="sl-modal-head">
              <strong>{preview.name}</strong>
              <button type="button" className="sl-btn outline sm" onClick={() => setPreview(null)}>
                <X size={15} /> Close
              </button>
            </div>
            <div className="sl-modal-body">
              {preview.contentType === "application/pdf" ? (
                <iframe title={preview.name} src={preview.url} />
              ) : (
                <img src={preview.url} alt={preview.name} />
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
