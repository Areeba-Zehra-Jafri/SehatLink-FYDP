import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowRight, CheckCircle2, KeyRound, ShieldCheck } from "lucide-react";
import {
  activateAdministratorAccount,
  extractApiError,
  inspectInvitation,
  parseHashParams,
  type InvitationSummary,
} from "../services/registration.service";
import { PublicOnboardingShell } from "./PublicShell";

export default function ActivateAdminPage() {
  const location = useLocation();
  const [token, setToken] = useState("");
  const [manualToken, setManualToken] = useState("");
  const [summary, setSummary] = useState<InvitationSummary | null>(null);
  const [checking, setChecking] = useState(false);
  const [inspectError, setInspectError] = useState("");

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [activatedFacility, setActivatedFacility] = useState<string | null>(null);

  const checkToken = useCallback(async (candidate: string) => {
    const trimmed = candidate.trim();
    if (!trimmed) return;
    setChecking(true);
    setInspectError("");
    setSummary(null);
    try {
      const info = await inspectInvitation(trimmed);
      setToken(trimmed);
      setSummary(info);
      setFullName(info.full_name);
      setPhone(info.phone);
    } catch (err) {
      setInspectError(
        extractApiError(err, "This administrator invitation is invalid, has expired, or has already been used.").message,
      );
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    const hash = parseHashParams(location.hash);
    if (hash.token) {
      setManualToken(hash.token);
      void checkToken(hash.token);
    }
  }, [location.hash, checkToken]);

  const handleActivate = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError("");
    setFieldErrors({});
    if (password.length < 12) {
      setFieldErrors({ password: "Password must be at least 12 characters." });
      return;
    }
    if (password !== confirmPassword) {
      setFieldErrors({ confirm_password: "Passwords do not match." });
      return;
    }
    if (!acceptTerms) {
      setSubmitError("Confirm the administrator security declaration to activate your account.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await activateAdministratorAccount({
        token,
        full_name: fullName.trim(),
        phone: phone.trim(),
        password,
        confirm_password: confirmPassword,
        accept_terms: true,
      });
      setActivatedFacility(res.data.facility_name);
    } catch (err) {
      const parsed = extractApiError(err, "Unable to activate account.");
      setFieldErrors(parsed.fieldErrors);
      setSubmitError(parsed.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicOnboardingShell
      eyebrow="ADMINISTRATOR ACCOUNT ACTIVATION"
      title="Activate your Hospital Administrator account"
      subtitle="Complete your credentials using the single-use invitation issued after SehatLink approved your facility registration."
      narrow
    >
      {activatedFacility ? (
        <section className="sl-card">
          <div className="sl-alert-success" style={{ marginBottom: 18 }}>
            <CheckCircle2 size={18} />
            <div>
              <strong>Account activated for {activatedFacility}</strong>
              <div style={{ marginTop: 4 }}>
                Your initial <code>HOSPITAL_ADMIN</code> account has been created and this single-use invitation has
                been permanently invalidated.
              </div>
            </div>
          </div>
          <Link to="/login" className="sl-btn primary">
            Proceed to Hospital Portal sign in <ArrowRight size={15} />
          </Link>
        </section>
      ) : (
        <>
          {!summary && (
            <section className="sl-card">
              <div className="sl-card-head">
                <div>
                  <div className="sl-eyebrow">VERIFY INVITATION</div>
                  <h2>Enter or open your invitation token</h2>
                  <p>
                    Open the activation link directly from your invitation email, or paste the invitation token below to
                    confirm its validity.
                  </p>
                </div>
              </div>

              {inspectError && (
                <div className="sl-alert-error" role="alert" style={{ marginBottom: 14 }}>
                  {inspectError}
                </div>
              )}

              <form
                onSubmit={e => {
                  e.preventDefault();
                  void checkToken(manualToken);
                }}
                style={{ display: "grid", gap: 14 }}
              >
                <label className="sl-field">
                  <span>Invitation token</span>
                  <input
                    required
                    value={manualToken}
                    onChange={e => setManualToken(e.target.value)}
                    placeholder="Paste single-use invitation token"
                  />
                </label>
                <div>
                  <button type="submit" className="sl-btn primary" disabled={checking}>
                    <KeyRound size={15} /> {checking ? "Verifying invitation…" : "Verify invitation"}
                  </button>
                </div>
              </form>
            </section>
          )}

          {summary && (
            <section className="sl-card">
              <div className="sl-card-head">
                <div>
                  <div className="sl-eyebrow">APPROVED FACILITY · {summary.reference_no}</div>
                  <h2>{summary.facility_name}</h2>
                  <p>
                    Single-use invitation valid until <strong>{new Date(summary.expires_at).toLocaleString()}</strong>
                  </p>
                </div>
                <span className="sl-badge teal">
                  <ShieldCheck size={13} /> Valid invitation
                </span>
              </div>

              <div className="sl-kv-grid" style={{ marginBottom: 18 }}>
                <div className="sl-kv">
                  <small>Verified administrator email</small>
                  <span>{summary.email}</span>
                </div>
                <div className="sl-kv">
                  <small>Official designation</small>
                  <span>{summary.designation}</span>
                </div>
                <div className="sl-kv">
                  <small>Assigned role</small>
                  <span>HOSPITAL_ADMIN</span>
                </div>
              </div>

              {submitError && (
                <div className="sl-alert-error" role="alert" style={{ marginBottom: 14 }}>
                  {submitError}
                </div>
              )}

              <form onSubmit={e => void handleActivate(e)} style={{ display: "grid", gap: 14 }}>
                <div className="sl-grid-2">
                  <label className="sl-field">
                    <span>
                      Administrator full name<span className="req">*</span>
                    </span>
                    <input required value={fullName} onChange={e => setFullName(e.target.value)} />
                    {fieldErrors.full_name && <small className="sl-field-error">{fieldErrors.full_name}</small>}
                  </label>
                  <label className="sl-field">
                    <span>
                      Contact phone number<span className="req">*</span>
                    </span>
                    <input required value={phone} onChange={e => setPhone(e.target.value)} />
                    {fieldErrors.phone && <small className="sl-field-error">{fieldErrors.phone}</small>}
                  </label>
                  <label className="sl-field">
                    <span>
                      Create password<span className="req">*</span>
                    </span>
                    <input
                      type="password"
                      required
                      minLength={12}
                      autoComplete="new-password"
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      placeholder="At least 12 characters"
                    />
                    {fieldErrors.password && <small className="sl-field-error">{fieldErrors.password}</small>}
                  </label>
                  <label className="sl-field">
                    <span>
                      Confirm password<span className="req">*</span>
                    </span>
                    <input
                      type="password"
                      required
                      minLength={12}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={e => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                    />
                    {fieldErrors.confirm_password && (
                      <small className="sl-field-error">{fieldErrors.confirm_password}</small>
                    )}
                  </label>
                </div>

                <label className="sl-check-row">
                  <input type="checkbox" checked={acceptTerms} onChange={e => setAcceptTerms(e.target.checked)} />
                  <span>
                    I accept responsibility for administering {summary.facility_name} on SehatLink, managing authorized
                    staff accounts accurately, and safeguarding patient privacy and consent controls.
                  </span>
                </label>

                <div className="sl-inline-row" style={{ justifyContent: "flex-end", marginTop: 6 }}>
                  <button type="submit" className="sl-btn primary" disabled={submitting}>
                    {submitting ? "Activating account…" : "Activate Hospital Administrator account"}{" "}
                    <ArrowRight size={15} />
                  </button>
                </div>
              </form>
            </section>
          )}
        </>
      )}
    </PublicOnboardingShell>
  );
}
