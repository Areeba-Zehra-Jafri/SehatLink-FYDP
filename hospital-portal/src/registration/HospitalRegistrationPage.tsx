import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, CheckCircle2, Copy, MailCheck, RotateCcw, Send, ShieldCheck } from "lucide-react";
import {
  buildStatusTrackingLink,
  clearSavedCredentials,
  confirmRepresentativeEmailCode,
  createApplicationDraft,
  extractApiError,
  getApplicationStatus,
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
import { PublicOnboardingShell, StatusBadge } from "./PublicShell";

export default function HospitalRegistrationPage() {
  const navigate = useNavigate();
  const [creds, setCreds] = useState<SavedApplicationCredentials | null>(() => readSavedCredentials());
  const [view, setView] = useState<ApplicantApplicationView | null>(null);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [form, setForm] = useState<FormDraftState>(INITIAL_FORM_STATE);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);

  // Representative email OTP verification
  const [otpCode, setOtpCode] = useState("");
  const [devCode, setDevCode] = useState("");
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpNotice, setOtpNotice] = useState("");
  const [copied, setCopied] = useState(false);

  const loadDraft = useCallback(async (activeCreds: SavedApplicationCredentials) => {
    try {
      const data = await getApplicationStatus(activeCreds.reference_no, activeCreds.access_token);
      setView(data);
      setForm(recordToFormState(data.application));
      setAcceptTerms(true);
      if (data.status !== "Draft") {
        // Already submitted; direct applicant to the status tracker.
        navigate(`/apply/status#ref=${encodeURIComponent(activeCreds.reference_no)}&token=${encodeURIComponent(activeCreds.access_token)}`, { replace: true });
      }
    } catch {
      clearSavedCredentials();
      setCreds(null);
      setView(null);
    }
  }, [navigate]);

  useEffect(() => {
    if (creds) void loadDraft(creds);
  }, [creds, loadDraft]);

  const updateField = <K extends keyof FormDraftState>(key: K, value: FormDraftState[K]) => {
    setForm(prev => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors(prev => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleSaveStep1 = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    const converted = formStateToPayload(form);
    if (!converted.payload) {
      setFieldErrors(converted.errors);
      setError("Please review the highlighted fields.");
      return;
    }
    if (!creds && !acceptTerms) {
      setError("Please confirm the accuracy declaration before continuing.");
      return;
    }

    setSaving(true);
    try {
      if (!creds) {
        const created = await createApplicationDraft({ ...converted.payload, accept_terms: true });
        const nextCreds = { reference_no: created.reference_no, access_token: created.access_token };
        saveCredentials(nextCreds);
        setCreds(nextCreds);
        const fresh = await getApplicationStatus(nextCreds.reference_no, nextCreds.access_token);
        setView(fresh);
        setNotice(`Draft ${created.reference_no} created. Save your tracking link below, verify your email and attach your documents.`);
      } else {
        const updated = await updateApplicationDraft(creds.reference_no, creds.access_token, converted.payload);
        setView(updated);
        setNotice("Application details saved.");
      }
      setFieldErrors({});
      setStep(2);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      const parsed = extractApiError(err, "Unable to save application details.");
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
    setOtpNotice("");
    try {
      const reply = await requestRepresentativeEmailCode(creds.reference_no, creds.access_token);
      if (reply.already_verified) {
        await loadDraft(creds);
        setOtpNotice("Representative email is already verified.");
      } else {
        setDevCode(reply.development_verification_code || "");
        if (reply.development_verification_code) {
          setOtpCode(reply.development_verification_code);
        }
        setOtpNotice(
          reply.development_verification_code
            ? "Synthetic development mode (no SMTP configured): six-digit code generated below."
            : reply.message || "Verification code sent to the authorized representative's email.",
        );
      }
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
      setOtpNotice("Representative email verified.");
    } catch (err) {
      setError(extractApiError(err, "Invalid or expired verification code.").message);
    } finally {
      setOtpBusy(false);
    }
  };

  const handleFinalSubmit = async () => {
    if (!creds) return;
    setSaving(true);
    setError("");
    try {
      const submitted = await submitApplication(creds.reference_no, creds.access_token);
      const nextCreds = { reference_no: submitted.reference_no, access_token: submitted.access_token };
      saveCredentials(nextCreds);
      navigate(
        `/apply/status#ref=${encodeURIComponent(nextCreds.reference_no)}&token=${encodeURIComponent(nextCreds.access_token)}&submitted=1`,
      );
    } catch (err) {
      setError(extractApiError(err, "Unable to submit application.").message);
    } finally {
      setSaving(false);
    }
  };

  const resetToFreshApplication = () => {
    clearSavedCredentials();
    setCreds(null);
    setView(null);
    setForm(INITIAL_FORM_STATE);
    setAcceptTerms(false);
    setFieldErrors({});
    setOtpCode("");
    setDevCode("");
    setError("");
    setNotice("");
    setStep(1);
  };

  const trackingUrl = creds ? buildStatusTrackingLink(creds) : "";
  const emailVerified = Boolean(view?.application.rep_email_verified);
  const missingDocs = view?.missing_documents ?? ["SHCC_CERTIFICATE", "PMDC_CERTIFICATE", "AUTHORIZATION_PROOF"];
  const readyToSubmit = emailVerified && missingDocs.length === 0;

  return (
    <PublicOnboardingShell
      eyebrow="HEALTHCARE FACILITY REGISTRATION"
      title="Register your hospital with SehatLink"
      subtitle="Submit your facility details, SHCC regulatory basis, PMDC clinical oversight credentials and representative authorization for manual verification by the SehatLink team."
    >
      <div className="sl-stepper" aria-label="Registration steps">
        <div className={`sl-step${step === 1 ? " active" : creds ? " done" : ""}`}>
          <span className="sl-step-num">1</span>
          <div>
            <strong>Facility &amp; governance details</strong>
            <small>Facility, SHCC, PMDC &amp; representative</small>
          </div>
        </div>
        <div className={`sl-step${step === 2 ? " active" : readyToSubmit ? " done" : ""}`}>
          <span className="sl-step-num">2</span>
          <div>
            <strong>Email &amp; private documents</strong>
            <small>Verify representative &amp; upload files</small>
          </div>
        </div>
        <div className={`sl-step${step === 3 ? " active" : ""}`}>
          <span className="sl-step-num">3</span>
          <div>
            <strong>Review &amp; submit</strong>
            <small>Queue for manual verification</small>
          </div>
        </div>
      </div>

      {creds && (
        <div className="sl-notice" style={{ marginBottom: 18, justifyContent: "space-between", flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 260 }}>
            <strong>
              Active draft: {creds.reference_no} <StatusBadge status={view?.status ?? "Draft"} />
            </strong>
            <div style={{ marginTop: 4 }}>
              Bookmark or copy your private tracking link to resume or check verification progress at any time:
            </div>
            <div className="sl-copy-box">
              <input readOnly value={trackingUrl} aria-label="Private application tracking link" />
              <button
                type="button"
                className="sl-btn outline sm"
                onClick={() => {
                  void navigator.clipboard?.writeText(trackingUrl);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
              >
                <Copy size={13} /> {copied ? "Copied" : "Copy link"}
              </button>
            </div>
          </div>
          <button type="button" className="sl-btn outline sm" onClick={resetToFreshApplication}>
            <RotateCcw size={13} /> Start a different application
          </button>
        </div>
      )}

      {error && (
        <div className="sl-alert-error" role="alert" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}
      {notice && (
        <div className="sl-alert-success" style={{ marginBottom: 16 }}>
          {notice}
        </div>
      )}

      {step === 1 && (
        <form onSubmit={e => void handleSaveStep1(e)}>
          <ApplicationFormSections form={form} onChange={updateField} fieldErrors={fieldErrors} disabled={saving} />

          <section className="sl-card">
            <label className="sl-check-row">
              <input
                type="checkbox"
                checked={acceptTerms}
                disabled={Boolean(creds)}
                onChange={e => setAcceptTerms(e.target.checked)}
              />
              <span>
                I confirm that I am authorized by this healthcare facility to submit this application, that all SHCC,
                PMDC and facility particulars provided are accurate, and that I understand submission initiates manual
                review and does not confer verified status until approved by SehatLink.
              </span>
            </label>
            <div className="sl-inline-row" style={{ marginTop: 18, justifyContent: "space-between" }}>
              <span style={{ fontSize: 11.5, color: "#687e7c" }}>
                Already submitted an application? <Link to="/apply/status" style={{ color: "#087d78", fontWeight: 700 }}>Check application status →</Link>
              </span>
              <button type="submit" className="sl-btn primary" disabled={saving}>
                {saving ? "Saving draft…" : creds ? "Save & continue to documents" : "Save draft & continue"}{" "}
                <ArrowRight size={15} />
              </button>
            </div>
          </section>
        </form>
      )}

      {step === 2 && creds && view && (
        <>
          <section className="sl-card">
            <div className="sl-card-head">
              <div>
                <div className="sl-eyebrow">REPRESENTATIVE EMAIL CONFIRMATION</div>
                <h2>Verify {view.application.rep_email}</h2>
                <p>
                  Because the administrator invitation will be sent to this address upon approval, confirm ownership
                  before submitting.
                </p>
              </div>
              {emailVerified ? (
                <span className="sl-badge teal">
                  <CheckCircle2 size={13} /> Verified
                </span>
              ) : (
                <span className="sl-badge amber">Verification required</span>
              )}
            </div>

            {emailVerified ? (
              <div className="sl-alert-success">
                <MailCheck size={16} />
                <span>
                  <strong>{view.application.rep_email}</strong> has been confirmed for this application.
                </span>
              </div>
            ) : (
              <div style={{ display: "grid", gap: 12 }}>
                <div className="sl-inline-row">
                  <button type="button" className="sl-btn outline" disabled={otpBusy} onClick={() => void handleSendOtp()}>
                    <MailCheck size={15} /> {otpBusy ? "Sending…" : "Send 6-digit verification code"}
                  </button>
                  <button type="button" className="sl-btn outline sm" onClick={() => setStep(1)}>
                    Change representative email
                  </button>
                </div>

                {otpNotice && <div className="sl-notice">{otpNotice}</div>}
                {devCode && (
                  <div className="sl-alert-warn">
                    <strong>Development verification code:</strong> <code>{devCode}</code>
                  </div>
                )}

                <form className="sl-inline-row" onSubmit={e => void handleConfirmOtp(e)}>
                  <label className="sl-field" style={{ minWidth: 210 }}>
                    <span>Six-digit verification code</span>
                    <input
                      inputMode="numeric"
                      pattern="\d{6}"
                      maxLength={6}
                      required
                      value={otpCode}
                      onChange={e => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="123456"
                    />
                  </label>
                  <button
                    type="submit"
                    className="sl-btn primary"
                    style={{ alignSelf: "end" }}
                    disabled={otpBusy || otpCode.length !== 6}
                  >
                    Confirm code
                  </button>
                </form>
              </div>
            )}
          </section>

          <ApplicationDocumentsSection
            referenceNo={creds.reference_no}
            accessToken={creds.access_token}
            licenseStatus={view.application.shcc_license_status}
            documents={view.documents}
            editable={view.editable}
            onChanged={async () => {
              const refreshed = await getApplicationStatus(creds.reference_no, creds.access_token);
              setView(refreshed);
            }}
          />

          <section className="sl-card">
            <div className="sl-inline-row" style={{ justifyContent: "space-between" }}>
              <button type="button" className="sl-btn outline" onClick={() => setStep(1)}>
                <ArrowLeft size={15} /> Edit facility details
              </button>
              <button type="button" className="sl-btn primary" onClick={() => setStep(3)}>
                Continue to final review <ArrowRight size={15} />
              </button>
            </div>
          </section>
        </>
      )}

      {step === 3 && creds && view && (
        <>
          <section className="sl-card">
            <div className="sl-card-head">
              <div>
                <div className="sl-eyebrow">PRE-SUBMISSION CHECKLIST</div>
                <h2>Review application {view.application.reference_no}</h2>
                <p>Verify all details below before queuing your application for SehatLink manual verification.</p>
              </div>
            </div>

            <div style={{ display: "grid", gap: 10, marginBottom: 20 }}>
              <div className={emailVerified ? "sl-alert-success" : "sl-alert-warn"}>
                <ShieldCheck size={16} />
                <span>
                  Representative email ({view.application.rep_email}):{" "}
                  <strong>{emailVerified ? "Verified" : "Pending verification — complete Step 2 before submitting"}</strong>
                </span>
              </div>
              <div className={missingDocs.length === 0 ? "sl-alert-success" : "sl-alert-warn"}>
                <ShieldCheck size={16} />
                <span>
                  Mandatory regulatory &amp; authorization documents:{" "}
                  <strong>
                    {missingDocs.length === 0
                      ? `All required documents uploaded (${view.documents.length} total)`
                      : `Missing: ${missingDocs.join(", ")}`}
                  </strong>
                </span>
              </div>
            </div>

            <div className="sl-kv-grid">
              <div className="sl-kv">
                <small>Facility</small>
                <span>
                  {view.application.facility_name} ({view.application.facility_type})
                </span>
              </div>
              <div className="sl-kv">
                <small>Location</small>
                <span>
                  {view.application.city}, {view.application.district}, {view.application.province}
                </span>
              </div>
              <div className="sl-kv">
                <small>Facility Contact</small>
                <span>
                  {view.application.phone} · {view.application.email}
                </span>
              </div>
              <div className="sl-kv">
                <small>SHCC Basis &amp; Number</small>
                <span>
                  {view.application.shcc_license_status} · {view.application.shcc_number}
                </span>
              </div>
              <div className="sl-kv">
                <small>SHCC Category &amp; Validity</small>
                <span>
                  {view.application.shcc_license_category}
                  {view.application.shcc_expiry_date ? ` (exp. ${view.application.shcc_expiry_date})` : ""}
                </span>
              </div>
              <div className="sl-kv">
                <small>CMO / Medical Superintendent</small>
                <span>
                  {view.application.cmo_name} ({view.application.cmo_designation}) · PMDC {view.application.pmdc_number}
                </span>
              </div>
              <div className="sl-kv">
                <small>Authorized Representative</small>
                <span>
                  {view.application.rep_name} ({view.application.rep_designation})
                </span>
              </div>
              <div className="sl-kv">
                <small>Representative Contact</small>
                <span>
                  {view.application.rep_email} · {view.application.rep_phone}
                </span>
              </div>
              <div className="sl-kv">
                <small>Documents Attached</small>
                <span>{view.documents.map(d => d.name).join(", ") || "None"}</span>
              </div>
            </div>

            <div className="sl-inline-row" style={{ marginTop: 22, justifyContent: "space-between" }}>
              <button type="button" className="sl-btn outline" onClick={() => setStep(2)} disabled={saving}>
                <ArrowLeft size={15} /> Back to documents
              </button>
              <button
                type="button"
                className="sl-btn primary"
                disabled={!readyToSubmit || saving}
                onClick={() => void handleFinalSubmit()}
              >
                <Send size={15} /> {saving ? "Submitting…" : "Submit application for verification"}
              </button>
            </div>
          </section>
        </>
      )}
    </PublicOnboardingShell>
  );
}
