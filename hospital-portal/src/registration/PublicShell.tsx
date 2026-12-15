import type { ReactNode } from "react";
import { Link, NavLink } from "react-router-dom";
import { HeartPulse, ShieldCheck } from "lucide-react";
import "./registration.css";

export function PublicOnboardingShell({
  eyebrow,
  title,
  subtitle,
  children,
  narrow = false,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  children: ReactNode;
  narrow?: boolean;
}) {
  return (
    <div className="sl-theme">
      <div className="sl-topline">
        <span>SehatLink Healthcare Facility Onboarding</span>
        <span>Manual SHCC &amp; PMDC Verification · Private Document Handling</span>
      </div>
      <header className="sl-header">
        <Link to="/apply" className="sl-brand">
          <span className="sl-brandmark">
            <HeartPulse size={21} />
          </span>
          <span>
            SehatLink
            <small>HOSPITAL ONBOARDING</small>
          </span>
        </Link>
        <nav className="sl-nav" aria-label="Onboarding navigation">
          <NavLink to="/apply" end>
            Register a facility
          </NavLink>
          <NavLink to="/apply/status">Track application</NavLink>
          <NavLink to="/activate">Activate invitation</NavLink>
          <Link to="/login" className="sl-btn outline sm">
            Portal sign in
          </Link>
        </nav>
      </header>
      <section className="sl-page-hero">
        <div className="sl-eyebrow">
          <span className="sl-eyedot" /> {eyebrow}
        </div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </section>
      <main className={`sl-container${narrow ? " narrow" : ""}`}>{children}</main>
      <footer className="sl-footer">
        <span>
          <ShieldCheck size={14} style={{ verticalAlign: "-2px", marginRight: 6 }} />
          Regulatory certificates are stored in private Azure Blob Storage and reviewed manually by SehatLink.
        </span>
        <span>
          References:{" "}
          <a href="https://shcc.org.pk/" target="_blank" rel="noreferrer">
            SHCC
          </a>{" "}
          ·{" "}
          <a href="https://pmdc.pk/" target="_blank" rel="noreferrer">
            PMDC
          </a>{" "}
          · <Link to="/login">Existing hospital sign in</Link>
        </span>
      </footer>
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const tone =
    status === "Approved" || status === "Activated" || status === "Verified"
      ? "teal"
      : status === "Rejected" || status === "Not Verified" || status === "Discrepancy"
        ? "red"
        : status === "Under Verification" || status === "Invitation Sent"
          ? "blue"
          : "amber";
  return <span className={`sl-badge ${tone}`}>{status}</span>;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
