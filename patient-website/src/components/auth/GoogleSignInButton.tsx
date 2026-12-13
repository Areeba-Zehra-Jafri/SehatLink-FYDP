import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import { authService } from "../../services/authservice";
import { apiErrorCode, apiErrorMessage } from "../../services/apiError";

type GoogleCredentialResponse = { credential: string };
type GoogleIdentityOptions = {
  client_id: string;
  nonce: string;
  callback: (response: GoogleCredentialResponse) => void | Promise<void>;
};
type GoogleIdentityApi = {
  accounts: {
    id: {
      initialize: (options: GoogleIdentityOptions) => void;
      renderButton: (host: HTMLElement, options: { theme: string; size: string; shape: string; text: string; width: number }) => void;
    };
  };
};
type PendingCredential = { idToken: string; nonce: string };
type GoogleFlowStep = "none" | "onboarding" | "link";

declare global {
  interface Window { google?: GoogleIdentityApi; }
}

export default function GoogleSignInButton({ onSuccess, onError }: { onSuccess: () => void; onError: (message: string) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const handlers = useRef({ onSuccess, onError });
  const [ready, setReady] = useState(false);
  const [sdkError, setSdkError] = useState(false);
  const [step, setStep] = useState<GoogleFlowStep>("none");
  const [pendingCredential, setPendingCredential] = useState<PendingCredential | null>(null);
  const [verifiedProfile, setVerifiedProfile] = useState<{ email: string; full_name: string } | null>(null);
  const [phone, setPhone] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [flowError, setFlowError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { handlers.current = { onSuccess, onError }; }, [onSuccess, onError]);
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

  useEffect(() => {
    if (!clientId || !host.current) return;
    let script = document.querySelector<HTMLScriptElement>('script[data-google-identity="true"]');
    const initialize = () => {
      if (!window.google?.accounts?.id || !host.current) return;
      try {
        const nonce = crypto.randomUUID() + crypto.randomUUID();
        window.google.accounts.id.initialize({
          client_id: clientId,
          nonce,
          callback: async ({ credential }: GoogleCredentialResponse) => {
            try {
              const result = await authService.google(credential, nonce);
              if (result.requires_onboarding && result.onboarding) {
                setPendingCredential({ idToken: credential, nonce });
                setVerifiedProfile(result.onboarding);
                setStep("onboarding");
                setFlowError("");
                return;
              }
              if (!result.user) throw new Error("Google sign-in returned no account session.");
              handlers.current.onSuccess();
            } catch (error: unknown) {
              if (apiErrorCode(error) === "ACCOUNT_LINK_REQUIRED") {
                setPendingCredential({ idToken: credential, nonce });
                setStep("link");
                setFlowError("");
                return;
              }
              handlers.current.onError(apiErrorMessage(error, "Google sign-in failed."));
            }
          },
        });
        window.google.accounts.id.renderButton(host.current, { theme: "outline", size: "large", shape: "rectangular", text: "continue_with", width: host.current.clientWidth || 320 });
        setReady(true);
        setSdkError(false);
      } catch {
        setSdkError(true);
      }
    };
    const loadFailed = () => setSdkError(true);
    if (!script) {
      script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.dataset.googleIdentity = "true";
      script.onload = initialize;
      script.onerror = loadFailed;
      document.head.appendChild(script);
    } else if (window.google) initialize();
    else {
      script.addEventListener("load", initialize, { once: true });
      script.addEventListener("error", loadFailed, { once: true });
    }
    return () => {
      script?.removeEventListener("load", initialize);
      script?.removeEventListener("error", loadFailed);
    };
  }, [clientId]);

  const completeOnboarding = async (event: FormEvent) => {
    event.preventDefault();
    if (!pendingCredential || !acceptedTerms) return;
    setBusy(true); setFlowError("");
    try {
      const result = await authService.google(pendingCredential.idToken, pendingCredential.nonce, true, phone);
      if (result.requires_onboarding || !result.user) throw new Error("Enter a valid mobile number to finish creating your account.");
      handlers.current.onSuccess();
    } catch (error: unknown) {
      setFlowError(apiErrorMessage(error, "Google account setup failed."));
    } finally { setBusy(false); }
  };

  const linkExistingAccount = async (event: FormEvent) => {
    event.preventDefault();
    if (!pendingCredential) return;
    setBusy(true); setFlowError("");
    try {
      await authService.login(email, password);
      await authService.linkGoogle(pendingCredential.idToken, pendingCredential.nonce, password);
      handlers.current.onSuccess();
    } catch (error: unknown) {
      setFlowError(apiErrorMessage(error, "Could not link Google to this account."));
    } finally { setBusy(false); }
  };

  return <div className="google-auth-flow">
    {!clientId
      ? <button className="button outline full" type="button" disabled title="Set VITE_GOOGLE_CLIENT_ID in patient-website/.env and restart Vite">Continue with Google</button>
      : <div className="google-signin"><div ref={host}/>{!ready && !sdkError && <span className="muted" role="status">Loading Google sign-in…</span>}{sdkError && <span className="form-error" role="alert">Google sign-in could not load. Check network access and the authorized website origin in Google Cloud Console.</span>}</div>}

    {step === "onboarding" && <form className="google-onboarding account-form" onSubmit={completeOnboarding}>
      <p className="eyebrow">FINISH YOUR PATIENT ACCOUNT</p>
      <p className="muted">Google verified {verifiedProfile?.email}. Add your mobile number and accept the Terms and Privacy information to continue.</p>
      <label>Mobile number<input required type="tel" autoComplete="tel" placeholder="03XX XXXXXXX or +923XX XXXXXXX" value={phone} onChange={event => setPhone(event.target.value)}/></label>
      <label className="check-row"><input type="checkbox" checked={acceptedTerms} onChange={event => setAcceptedTerms(event.target.checked)}/>I accept the <Link to="/terms" target="_blank" rel="noreferrer">Terms and Privacy information</Link>.</label>
      {flowError && <p className="form-error" role="alert">{flowError}</p>}
      <button className="button primary full" disabled={busy || !acceptedTerms}>{busy ? "Creating account…" : "Continue and create account"}</button>
    </form>}

    {step === "link" && <form className="google-onboarding account-form" onSubmit={linkExistingAccount}>
      <p className="eyebrow">LINK TO YOUR EXISTING ACCOUNT</p>
      <p className="muted">This verified Google email already has a SehatLink account. Sign in with that account and re-enter its password to link Google securely.</p>
      <label>Account email<input required type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)}/></label>
      <label>Password<input required type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)}/></label>
      {flowError && <p className="form-error" role="alert">{flowError}</p>}
      <button className="button primary full" disabled={busy}>{busy ? "Linking account…" : "Sign in and link Google"}</button>
    </form>}
  </div>;
}
