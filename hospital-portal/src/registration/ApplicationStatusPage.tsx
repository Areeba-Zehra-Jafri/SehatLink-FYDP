import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Copy, FileText, MailCheck, RefreshCw, Search, Send } from "lucide-react";
import {
  buildStatusTrackingLink,
  confirmRepresentativeEmailCode,
  extractApiError,
  getApplicationStatus,
  parseHashParams,
  readSavedCredentials,
  requestRepresentativeEmailCode,
  saveCredentials,
  submitApplication,
  updateApplicationDraft,
  type ApplicantApplicationView,
  type SavedApplicationCredentials,
} from "../services/registration.service";
import {
  ApplicationFormSections,
  formStateToPayload,
  INITIAL_FORM_STATE,
  recordToFormState,
  type FormDraftState,
} from "./ApplicationFormFields";
import { ApplicationDocumentsSection } from "./DocumentUploader";
import { formatBytes, PublicOnboardingShell, StatusBadge } from "./PublicShell";

const STATUS_GUIDANCE: Record<string, string> = {
  Draft: "Your application is saved as a draft and has not yet been submitted to the SehatLink verification queue.",
  "Pending Review":
    "Your application has been received and is queued for manual review by the SehatLink verification team.",
  "Under Verification":
    "A SehatLink reviewer is currently verifying your SHCC regulatory documents, PMDC registration and representative authorization.",
  "Additional Information Required":
    "The verification team requested clarification or updated documentation. Review their message below, update your details or documents, and resubmit.",
  Approved:
    "Your hospital registration application has been approved. You will receive a single-use administrator activation link at the verified representative email address.",
  "Invitation Sent":
    "An administrator activation invitation has been issued to the verified representative email address. Open that link to set your password and activate your HOSPITAL_ADMIN account.",
  Activated:
    "Your initial hospital administrator account is active. You can now sign in to the SehatLink Hospital Portal.",
  Rejected:
    "This application was not approved. Review the reason provided below.",
};

export default function ApplicationStatusPage() {
  const location = useLocation();
  const [refInput, setRefInput] = useState("");
  const [tokenInput, setTokenInput] = useState("");
  const [creds, setCreds] = useState<SavedApplicationCredentials | null>(null);
  const [view, setView] = useState<ApplicantApplicationView | null>(null);
  const [form, setForm] = useState<FormDraftState>(INITIAL_FORM_STATE);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);

  const [otpCode, setOtpCode] = useState("");
  const [devCode, setDevCode] = useState("");
  const [otpBusy, setOtpBusy] = useState(false);

  const load = useCallback(async (target: SavedApplicationCredentials, justSubmitted = false) => {
    setLoading(true);
    setError("");
    try {
      const data = await getApplicationStatus(target.reference_no.trim().toUpperCase(), target.access_token.trim());
      const normalized = { reference_no: data.application.reference_no, access_token: target.access_token.trim() };
      setCreds(normalized);
      saveCredentials(normalized);
      setView(data);
      setForm(recordToFormState(data.application));
      if (justSubmitted) {
        setNotice(
          `Application ${data.application.reference_no} has been submitted for manual verification. Save your tracking link below for your records.`,
        );
      }
    } catch (err) {
      setView(null);
      setError(extractApiError(err, "Application not found, or the access key is invalid.").message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const hash = parseHashParams(location.hash);
    if (hash.ref && hash.token) {
      setRefInput(hash.ref);
      setTokenInput(hash.token);
      void load({ reference_no: hash.ref, access_token: hash.token }, hash.submitted === "1");
      return;
    }
    const saved = readSavedCredentials();
    if (saved) {
      setRefInput(saved.reference_no);
      setTokenInput(saved.access_token);
      void load(saved);
    }
  }, [location.hash, load]);

  const handleLookup = (e: FormEvent) => {
    e.preventDefault();
    setNotice("");
    void load({ reference_no: refInput, access_token: tokenInput });
  };

  const handleSaveChanges = async (e: FormEvent) => {
    e.preventDefault();
    if (!creds) return;
    setError("");
    setNotice("");
    const converted = formStateToPayload(form);
    if (!converted.payload) {
      setFieldErrors(converted.errors);
      setError("Please correct the highlighted fields.");
      return;
    }
    setSaving(true);
    try {
      const updated = await updateApplicationDraft(creds.reference_no, creds.access_token, converted.payload);
      setView(updated);
      setFieldErrors({});
      setNotice("Updated details saved. Ensure required documents and email verification are complete before resubmitting.");
    } catch (err) {
      const parsed = extractApiError(err, "Unable to save updates.");
      setFieldErrors(parsed.fieldErrors);
      setError(parsed.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSendOtp = async () => {
    if (!creds) return;
    setOtpBusy(true);
    setError("");
    try {
      const res = await requestRepresentativeEmailCode(creds.reference_no, creds.access_token);
      setDevCode(res.development_verification_code || "");
      if (res.development_verification_code) setOtpCode(res.development_verification_code);
      setNotice(res.message || "Verification code sent.");
    } catch (err) {
      setError(extractApiError(err, "Unable to send verification code.").message);
    } finally {
      setOtpBusy(false);
    }
  };

  const handleConfirmOtp = async (e: FormEvent) => {
    e.preventDefault();
    if (!creds) return;
    setOtpBusy(true);
    setError("");
    try {
      await confirmRepresentativeEmailCode(creds.reference_no, creds.access_token, otpCode.trim());
      const fresh = await getApplicationStatus(creds.reference_no, creds.access_token);
      setView(fresh);
      setDevCode("");
      setNotice("Representative email verified.");
    } catch (err) {
      setError(extractApiError(err, "Invalid or expired verification code.").message);
    } finally {
      setOtpBusy(false);
    }
  };

  const handleResubmit = async () => {
    if (!creds) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const submitted = await submitApplication(creds.reference_no, creds.access_token);
      const nextCreds = { reference_no: submitted.reference_no, access_token: submitted.access_token };
      saveCredentials(nextCreds);
      await load(nextCreds);
      setNotice(`Application ${submitted.reference_no} has been resubmitted and returned to Pending Review.`);
    } catch (err) {
      setError(extractApiError(err, "Unable to submit application.").message);
    } finally {
      setSaving(false);
    }
  };

  const trackingLink = creds ? buildStatusTrackingLink(creds) : "";

  return (
    <PublicOnboardingShell
      eyebrow="APPLICATION TRACKER"
      title="Track hospital registration status"
      subtitle="Open the private tracking link from your confirmation email, or enter your application reference and access key below."
    >
      <section className="sl-card" style={{ marginBottom: 18 }}>
        <form onSubmit={handleLookup} className="sl-grid-3" style={{ alignItems: "end" }}>
          <label className="sl-field">
            <span>Application reference</span>
            <input
              required
              value={refInput}
              onChange={e => setRefInput(e.target.value.toUpperCase())}
              placeholder="SLH-2026-XXXXXXXX"
            />
          </label>
          <label className="sl-field">
            <span>Private access key</span>
            <input
              type="password"
              required
              value={tokenInput}
              onChange={e => setTokenInput(e.target.value)}
              placeholder="Paste access key from your tracking link"
            />
          </label>
          <div className="sl-inline-row">
            <button type="submit" className="sl-btn primary" disabled={loading}>
              <Search size={14} /> {loading ? "Loading…" : "View status"}
            </button>
            {creds && (
              <button type="button" className="sl-btn outline" disabled={loading} onClick={() => void load(creds)}>
                <RefreshCw size={14} /> Refresh
              </button>
            )}
          </div>
        </form>
      </section>

      {error && (
        <div className="sl-alert-error" role="alert" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}
      {notice && (
        <div className="sl-alert-success" style={{ marginBottom: 16 }}>
          <CheckCircle2 size={16} />
          <span>{notice}</span>
        </div>
      )}

      {view && creds && (
        <>
          <section className="sl-card">
            <div className="sl-card-head">
              <div>
                <div className="sl-eyebrow">APPLICATION {view.application.reference_no}</div>
                <h2>{view.application.facility_name}</h2>
                <p>
                  {view.application.facility_type} · {view.application.city}, {view.application.province}
                  {view.application.submitted_at
                    ? ` · Submitted ${new Date(view.application.submitted_at).toLocaleString()}`
                    : " · Not yet submitted"}
                </p>
              </div>
              <StatusBadge status={view.status} />
            </div>

            <div className="sl-notice" style={{ marginBottom: 14 }}>
              <span>{STATUS_GUIDANCE[view.status] || "Application is on file with SehatLink."}</span>
            </div>

            {view.reviewer_message && (
              <div
                className={view.status === "Rejected" ? "sl-alert-error" : "sl-alert-warn"}
                style={{ marginBottom: 16 }}
              >
                <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <strong>
                    {view.status === "Rejected"
                      ? "Reason from SehatLink verification team:"
                      : "Additional information requested by SehatLink:"}
                  </strong>
                  <div style={{ marginTop: 4, whiteSpace: "pre-wrap" }}>{view.reviewer_message}</div>
                </div>
              </div>
            )}

            <div className="sl-copy-box">
              <input readOnly value={trackingLink} aria-label="Private tracking URL" />
              <button
                type="button"
                className="sl-btn outline sm"
                onClick={() => {
                  void navigator.clipboard?.writeText(trackingLink);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
              >
                <Copy size={13} /> {copied ? "Copied" : "Copy tracking link"}
              </button>
            </div>

            {view.status === "Activated" && (
              <div style={{ marginTop: 16 }}>
                <Link to="/login" className="sl-btn primary">
                  Sign in to Hospital Portal
                </Link>
              </div>
            )}
          </section>

          {view.editable ? (
            <>
              <form onSubmit={e => void handleSaveChanges(e)} style={{ marginTop: 18 }}>
                <ApplicationFormSections
                  form={form}
                  onChange={(k, v) => setForm(prev => ({ ...prev, [k]: v }))}
                  fieldErrors={fieldErrors}
                  disabled={saving}
                />
                <section className="sl-card">
                  <div className="sl-inline-row" style={{ justifyContent: "flex-end" }}>
                    <button type="submit" className="sl-btn outline" disabled={saving}>
                      {saving ? "Saving…" : "Save updated details"}
                    </button>
                  </div>
                </section>
              </form>

              {!view.application.rep_email_verified && (
                <section className="sl-card" style={{ marginTop: 18 }}>
                  <div className="sl-card-head">
                    <div>
                      <div className="sl-eyebrow">EMAIL CONFIRMATION REQUIRED</div>
                      <h2>Confirm {view.application.rep_email}</h2>
                    </div>
                  </div>
                  <div className="sl-inline-row" style={{ marginBottom: 12 }}>
                    <button type="button" className="sl-btn outline" disabled={otpBusy} onClick={() => void handleSendOtp()}>
                      <MailCheck size={15} /> Send verification code
                    </button>
                  </div>
                  {devCode && (
                    <div className="sl-alert-warn" style={{ marginBottom: 12 }}>
                      Development code: <code>{devCode}</code>
                    </div>
                  )}
                  <form className="sl-inline-row" onSubmit={e => void handleConfirmOtp(e)}>
                    <input
                      inputMode="numeric"
                      maxLength={6}
                      value={otpCode}
                      onChange={e => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="6-digit code"
                      style={{ height: 40, padding: "0 12px", borderRadius: 8, border: "1px solid #d5e4e0" }}
                    />
                    <button type="submit" className="sl-btn primary" disabled={otpBusy || otpCode.length !== 6}>
                      Confirm email
                    </button>
                  </form>
                </section>
              )}

              <div style={{ marginTop: 18 }}>
                <ApplicationDocumentsSection
                  referenceNo={creds.reference_no}
                  accessToken={creds.access_token}
                  licenseStatus={view.application.shcc_license_status}
                  documents={view.documents}
                  editable={view.editable}
                  onChanged={async () => {
                    const fresh = await getApplicationStatus(creds.reference_no, creds.access_token);
                    setView(fresh);
                  }}
                />
              </div>

              <section className="sl-card" style={{ marginTop: 18 }}>
                <div className="sl-inline-row" style={{ justifyContent: "space-between" }}>
                  <span style={{ fontSize: 12, color: "#4f6f6a" }}>
                    {view.missing_documents.length > 0
                      ? `Upload required documents before submitting (${view.missing_documents.join(", ")}).`
                      : !view.application.rep_email_verified
                        ? "Verify the representative email address before submitting."
                        : "Ready to submit to the SehatLink verification team."}
                  </span>
                  <button
                    type="button"
                    className="sl-btn primary"
                    disabled={saving || !view.application.rep_email_verified || view.missing_documents.length > 0}
                    onClick={() => void handleResubmit()}
                  >
                    <Send size={15} />{" "}
                    {saving
                      ? "Submitting…"
                      : view.status === "Draft"
                        ? "Submit application"
                        : "Resubmit updated application"}
                  </button>
                </div>
              </section>
            </>
          ) : (
            <section className="sl-card" style={{ marginTop: 18 }}>
              <div className="sl-card-head">
                <div>
                  <div className="sl-eyebrow">SUBMITTED RECORD</div>
                  <h2>Summary of submitted information &amp; documents</h2>
                  <p>Submitted applications are locked during review to preserve verification integrity.</p>
                </div>
              </div>
              <div className="sl-kv-grid">
                <div className="sl-kv">
                  <small>Address</small>
                  <span>
                    {view.application.address}, {view.application.city}, {view.application.district},{" "}
                    {view.application.province}
                  </span>
                </div>
                <div className="sl-kv">
                  <small>Facility Contact</small>
                  <span>
                    {view.application.phone} · {view.application.email}
                  </span>
                </div>
                <div className="sl-kv">
                  <small>SHCC Declaration</small>
                  <span>
                    {view.application.shcc_license_status} · {view.application.shcc_number} (
                    {view.application.shcc_license_category})
                  </span>
                </div>
                <div className="sl-kv">
                  <small>Medical Oversight</small>
                  <span>
                    {view.application.cmo_name} ({view.application.cmo_designation}) · PMDC{" "}
                    {view.application.pmdc_number}
                  </span>
                </div>
                <div className="sl-kv">
                  <small>Authorized Representative</small>
                  <span>
                    {view.application.rep_name} ({view.application.rep_designation}) · {view.application.rep_email}
                  </span>
                </div>
              </div>

              <div style={{ marginTop: 18 }}>
                <strong style={{ fontSize: 12.5, display: "block", marginBottom: 8 }}>
                  Documents on file ({view.documents.length})
                </strong>
                <div style={{ display: "grid", gap: 8 }}>
                  {view.documents.map(doc => (
                    <div className="sl-uploaded-item" key={doc.id}>
                      <div className="sl-uploaded-meta">
                        <FileText size={15} />
                        <span>{doc.name}</span>
                        <small>
                          · {doc.type} · {formatBytes(doc.size_bytes)} ·{" "}
                          {new Date(doc.uploaded_at).toLocaleDateString()}
                        </small>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}
        </>
      )}
    </PublicOnboardingShell>
  );
}
