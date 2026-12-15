import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Clock3,
  FileText,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  Stethoscope,
  Users,
} from "lucide-react";
import {
  loadSession,
  login,
  logout as signOutSession,
  PortalAuthError,
  type PortalSession,
  type Session,
} from "./services/auth.service";
import StaffManagement from "./staff/StaffManagement";
import DepartmentsServices from "./offerings/DepartmentsServices";
import Referrals from "./referrals/Referrals";
import Doctors from "./doctors/Doctors";
import HospitalProfile from "./profile/HospitalProfile";
import MedicalRecords from "./records/MedicalRecords";
import HospitalRegistrationPage from "./registration/HospitalRegistrationPage";
import ApplicationStatusPage from "./registration/ApplicationStatusPage";
import ActivateAdminPage from "./registration/ActivateAdminPage";
import SystemAdminPortal from "./admin/SystemAdminPortal";
import { getDashboard, type DashboardData } from "./services/dashboard.service";

const navGroups = [
  {
    title: "WORKSPACE",
    items: [
      { label: "Dashboard", path: "/dashboard", icon: LayoutDashboard },
      { label: "Hospital Profile", path: "/profile", icon: Building2 },
      { label: "Staff Management", path: "/staff", icon: Users },
      { label: "Departments & Services", path: "/departments", icon: ClipboardList },
      { label: "Doctors", path: "/doctors", icon: Stethoscope },
    ],
  },
  {
    title: "CARE COORDINATION",
    items: [
      { label: "Patient Records", path: "/records", icon: FileText },
      { label: "Referrals", path: "/referrals", icon: Activity },
    ],
  },
];

export default function App() {
  const [session, setSession] = useState<PortalSession | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const location = useLocation();

  useEffect(() => {
    let active = true;
    loadSession()
      .then(next => {
        if (active) setSession(next);
      })
      .catch(() => {
        if (active) setSession(null);
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const logout = () => {
    void signOutSession().finally(() => setSession(null));
  };

  // Public hospital onboarding routes do not block on authenticated session bootstrap.
  const isPublicOnboardingRoute =
    location.pathname === "/apply" ||
    location.pathname === "/apply/status" ||
    location.pathname === "/activate";

  if (checkingSession && !isPublicOnboardingRoute) {
    return (
      <div className="auth-loading">
        <span className="spinner" /> Verifying your SehatLink session…
      </div>
    );
  }

  const defaultSignedInPath = session?.kind === "system_admin" ? "/admin/applications" : "/dashboard";

  return (
    <Routes>
      <Route path="/apply" element={<HospitalRegistrationPage />} />
      <Route path="/apply/status" element={<ApplicationStatusPage />} />
      <Route path="/activate" element={<ActivateAdminPage />} />
      <Route
        path="/login"
        element={session ? <Navigate to={defaultSignedInPath} replace /> : <Login onLogin={setSession} />}
      />
      <Route path="/" element={<Navigate to={session ? defaultSignedInPath : "/login"} replace />} />
      <Route
        path="/admin/*"
        element={
          !session ? (
            <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />
          ) : session.kind === "system_admin" ? (
            <SystemAdminPortal session={session} onLogout={logout} />
          ) : (
            <SystemAdminAccessDenied onLogout={logout} />
          )
        }
      />
      <Route
        path="/*"
        element={
          !session ? (
            <Navigate to="/login" replace />
          ) : session.kind === "system_admin" ? (
            <Navigate to="/admin/applications" replace />
          ) : (
            <Portal session={session} onLogout={logout} />
          )
        }
      />
    </Routes>
  );
}

function Login({ onLogin }: { onLogin: (session: PortalSession) => void }) {
  const nav = useNavigate();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const next = await login(email, password);
      onLogin(next);
      const requested = searchParams.get("next") || "";
      const safeNext = requested.startsWith("/") && !requested.startsWith("//") ? requested : "";
      if (next.kind === "system_admin") {
        nav(safeNext.startsWith("/admin/") ? safeNext : "/admin/applications", { replace: true });
      } else {
        nav(safeNext && !safeNext.startsWith("/admin") ? safeNext : "/dashboard", { replace: true });
      }
    } catch (err) {
      setError(err instanceof PortalAuthError ? err.message : "Sign in failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="login-page">
      <section className="login-brand-panel">
        <Link to="/login" className="brand">
          <span className="brand-symbol">
            <Activity size={24} />
          </span>
          <span>
            SehatLink<small>HOSPITAL PORTAL</small>
          </span>
        </Link>
        <div className="login-message">
          <div className="eyebrow">
            <span /> HOSPITAL MANAGEMENT
          </div>
          <h1>
            Better care starts
            <br />
            with <em>connection.</em>
          </h1>
          <p>A single workspace to coordinate your people, services and patient care.</p>
          <div className="login-trust">
            <span>
              <ShieldCheck size={16} /> Private hospital workspace
            </span>
            <span>
              <Activity size={16} /> Connected care coordination
            </span>
          </div>
        </div>
        <div className="login-panel-footer">© 2026 SehatLink · Hospital portal</div>
      </section>
      <section className="login-form-panel">
        <div className="login-form-wrap">
          <span className="login-icon">
            <Building2 size={23} />
          </span>
          <div className="eyebrow">WELCOME BACK</div>
          <h2>Sign in to your portal</h2>
          <p className="muted">Use your authorized SehatLink hospital or verification account.</p>
          <form onSubmit={submit} className="login-form">
            <label>
              Work email
              <input
                type="email"
                required
                autoComplete="username"
                placeholder="you@hospital.org"
                value={email}
                onChange={e => setEmail(e.target.value)}
              />
            </label>
            <label>
              Password
              <div className="password-field">
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                />
              </div>
            </label>
            <div className="login-options">
              <span className="muted">Protected cookie session with automatic refresh.</span>
            </div>
            {error && (
              <div className="form-error" role="alert">
                {error}
              </div>
            )}
            <button className="button primary wide" disabled={loading}>
              {loading ? (
                <>
                  <span className="button-spinner" /> Signing in…
                </>
              ) : (
                <>
                  Sign in <ArrowRight size={17} />
                </>
              )}
            </button>
          </form>
          <div className="demo-note">
            <span className="demo-dot" />
            <span>
              <strong>New facility on SehatLink?</strong>
              <br />
              <Link to="/apply" style={{ color: "#087d78", fontWeight: 700, textDecoration: "underline" }}>
                Apply for hospital registration
              </Link>{" "}
              ·{" "}
              <Link to="/apply/status" style={{ color: "#087d78", fontWeight: 600, textDecoration: "underline" }}>
                Track application
              </Link>{" "}
              ·{" "}
              <Link to="/activate" style={{ color: "#087d78", fontWeight: 600, textDecoration: "underline" }}>
                Activate invitation
              </Link>
            </span>
          </div>
          <p className="login-legal">Patient accounts are not permitted in this portal.</p>
        </div>
      </section>
    </main>
  );
}

function Portal({ session, onLogout }: { session: Session; onLogout: () => void }) {
  const [mobileNav, setMobileNav] = useState(false);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const location = useLocation();
  const activeItem = navGroups.flatMap(g => g.items).find(i => location.pathname.startsWith(i.path));
  const title = activeItem?.label ?? "Dashboard";
  const isAdmin = session.user.role === "HOSPITAL_ADMIN";
  const can = (permission: string) => isAdmin || session.hospital.permissions.includes(permission);
  const navPermission: Record<string, string> = { "/profile": "PROFILE_VIEW", "/staff": "STAFF_VIEW", "/departments": "DEPARTMENTS_VIEW", "/doctors": "DOCTORS_VIEW", "/records": "RECORDS_VIEW", "/referrals": "REFERRALS_VIEW" };
  const initials = session.user.full_name
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part[0])
    .join("")
    .toUpperCase();
  return (
    <div className="portal-shell">
      <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
        <Link to="/dashboard" className="brand">
          <span className="brand-symbol">
            <Activity size={23} />
          </span>
          <span>
            SehatLink<small>HOSPITAL PORTAL</small>
          </span>
        </Link>
        <div className="hospital-switch">
          <span className="hospital-avatar">
            {session.hospital.facility_name
              .split(/\s+/)
              .slice(0, 2)
              .map(part => part[0])
              .join("")
              .toUpperCase()}
          </span>
          <span>
            <strong>{session.hospital.facility_name}</strong>
            <small>Authorized facility</small>
          </span>
          <ChevronDown size={15} />
        </div>
        <nav className="side-nav">
          {navGroups.map(group => (
            <div className="nav-group" key={group.title}>
              <div className="nav-label">{group.title}</div>
              {group.items
                .filter(item => item.path === "/departments" ? can("DEPARTMENTS_VIEW") || can("SERVICES_VIEW") : !navPermission[item.path] || can(navPermission[item.path]))
                .map(item => (
                  <NavLink
                    onClick={() => setMobileNav(false)}
                    to={item.path}
                    key={item.path}
                    className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
                  >
                    <item.icon size={18} />
                    <span>{item.label}</span>
                  </NavLink>
                ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="support-card">
            <span className="support-icon">
              <LifeBuoy size={18} />
            </span>
            <strong>Need a hand?</strong>
            <small>Visit the help centre for support.</small>
            <button>
              Get support <ArrowRight size={14} />
            </button>
          </div>
          <button className="nav-item settings-item">
            <Settings size={18} />
            Portal settings
          </button>
          <div className="user-card">
            <span className="user-avatar">{initials}</span>
            <span>
              <strong>{session.user.full_name}</strong>
              <small>{isAdmin ? "Hospital Admin" : "Hospital Staff"}</small>
            </span>
            <button aria-label="Sign out" onClick={onLogout} title="Sign out">
              <LogOut size={16} /> <span>Sign out</span>
            </button>
          </div>
        </div>
      </aside>
      {mobileNav && <button className="scrim" aria-label="Close navigation" onClick={() => setMobileNav(false)} />}
      <div className="main-column">
        <header className="topbar">
          <button className="mobile-menu" aria-label="Open menu" onClick={() => setMobileNav(true)}>
            <Menu size={21} />
          </button>
          <div className="breadcrumb">
            <span>Workspace</span>
            <ChevronRight size={15} />
            <strong>{title}</strong>
          </div>
          <div className="topbar-actions">
            <label className="global-search">
              <Search size={16} />
              <input placeholder="Search anything…" />
              <kbd>⌘ K</kbd>
            </label>
            <button
              className="icon-button notification-button"
              aria-label="Notifications"
              onClick={() => setNoticeOpen(!noticeOpen)}
            >
              <Bell size={19} />
            </button>
            {noticeOpen && (
              <div className="notice-popover">
                <strong>Notifications</strong>
                <p>No new notifications.</p>
              </div>
            )}
            <span className="topbar-divider" />
            <button className="topbar-user">
              <span className="user-avatar small">{initials}</span>
              <ChevronDown size={15} />
            </button>
            <button type="button" className="topbar-signout" onClick={onLogout}>
              <LogOut size={15} /> Sign out
            </button>
          </div>
        </header>
        <main className="page-content">
          <Routes>
            <Route path="/dashboard" element={<Dashboard session={session} />} />
            <Route path="/profile" element={can("PROFILE_VIEW") ? <HospitalProfile canManageOperations={can("OPERATIONS_MANAGE")} /> : <AccessDenied />} />
            <Route path="/staff" element={can("STAFF_VIEW") ? <StaffManagement canManage={isAdmin} /> : <AccessDenied />} />
            <Route path="/departments" element={can("DEPARTMENTS_VIEW") || can("SERVICES_VIEW") ? <DepartmentsServices canManage={isAdmin} canViewDepartments={can("DEPARTMENTS_VIEW")} canViewServices={can("SERVICES_VIEW")} /> : <AccessDenied />} />
            <Route path="/doctors" element={can("DOCTORS_VIEW") || can("DOCTORS_MANAGE") ? <Doctors canManage={can("DOCTORS_MANAGE")} /> : <AccessDenied />} />
            <Route path="/records" element={can("RECORDS_VIEW") ? <MedicalRecords canUpload={can("RECORDS_UPLOAD")} canDownload={can("RECORDS_DOWNLOAD")} /> : <AccessDenied />} />
            <Route path="/referrals" element={can("REFERRALS_VIEW") || can("REFERRALS_CREATE") || can("REFERRALS_MANAGE") ? <Referrals canCreate={can("REFERRALS_CREATE")} canManage={can("REFERRALS_MANAGE")} /> : <AccessDenied />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}

function Dashboard({ session }: { session: Session }) {
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    setError("");
    getDashboard().then(setData).catch(err => setError((err as { response?: { data?: { message?: string } } })?.response?.data?.message || "Unable to load facility dashboard.")).finally(() => setLoading(false));
  };
  useEffect(() => { load(); const timer = window.setInterval(() => load(false), 5000); return () => window.clearInterval(timer); }, []);
  const stats = data?.statistics;
  const report = data?.operational.current_facility_report;
  const count = (value: number | null | undefined) => value == null ? "Not reported" : value.toLocaleString();
  return <>
    <PageHeading eyebrow="HOSPITAL WORKSPACE" title={`Welcome, ${session.user.full_name}`} description={session.hospital.facility_name} action={<button className="button outline" onClick={() => load()}><Activity size={16}/> Refresh</button>} />
    {error && <div className="form-error" role="alert">{error}</div>}
    {loading && <div className="dashboard-loading"><span className="spinner"/> Loading facility data…</div>}
    {!loading && data && <>
      <section className="dashboard-facility-banner"><div><span className="eyebrow">FACILITY VERIFICATION</span><h2>{data.facility.facility_name}</h2><p>Verification status: <strong>{data.facility.verification_status || "Not reported"}</strong></p></div><button className="button outline" onClick={() => navigate("/profile")}>View profile <ArrowRight size={15}/></button></section>
      <section className="dashboard-metric-grid">
        {[{label:"Staff",value:stats?.total_staff,icon:Users},{label:"Active staff",value:stats?.active_staff,icon:Check},{label:"Doctors",value:stats?.total_doctors,icon:Stethoscope},{label:"Departments",value:stats?.total_departments,icon:ClipboardList},{label:"Services",value:stats?.total_services,icon:Activity},{label:"Verified linked patients",value:stats?.linked_patients,icon:Users},{label:"Incoming referrals",value:stats?.incoming_referrals,icon:ArrowDownRight},{label:"Outgoing referrals",value:stats?.outgoing_referrals,icon:ArrowUpRight},{label:"Pending referrals",value:stats?.pending_referrals,icon:Clock3}].map(({label,value,icon:Icon})=><article className="dashboard-metric card" key={label}><span className="stat-icon cyan"><Icon size={19}/></span><strong>{count(value)}</strong><small>{label}</small></article>)}
      </section>
      <div className="dashboard-grid">
        <section className="card dashboard-ops"><div className="card-heading"><div><h3>Operational overview</h3><p>Latest facility report</p></div><button className="button outline small-button" onClick={() => navigate("/profile")}>Manage operations</button></div>
          {!report ? <p>No facility operational report has been submitted.</p> : <><div className="dashboard-ops-values"><div><small>General ward</small><strong>{report.operational_status || "Unknown"}</strong></div><div><small>ICU</small><strong>{report.icu_status || "Unknown"}</strong></div><div><small>Emergency ward</small><strong>{report.emergency_status || "Unknown"}</strong></div></div><p className={report.is_stale ? "dashboard-stale" : "muted"}>{report.is_stale ? `This report is stale (older than ${data.stale_after_hours} hours).` : `Updated ${report.last_updated ? new Date(report.last_updated).toLocaleString() : "at an unknown time"}${report.updated_by_name ? ` by ${report.updated_by_name}` : ""}.`}</p></>}
          <p>Services: {count(data.operational.services_summary.available)} available · {count(data.operational.services_summary.limited)} limited · {count(data.operational.services_summary.unavailable)} unavailable · {count(data.operational.services_summary.unreported)} unreported</p>
        </section>
        <section className="card"><div className="card-heading"><div><h3>Recent activity</h3><p>Facility-scoped updates</p></div><Activity size={20}/></div>
          <div className="dashboard-activity-list">{data.recent_activity.recent_audit_activity?.map((item, i) => <div key={`${item.action}-${item.created_at}-${i}`}><span className="stat-icon blue"><Check size={16}/></span><span><strong>{item.action.replaceAll("_", " ")}</strong><small>{item.actor_name || "Facility user"} · {new Date(item.created_at).toLocaleString()} · {item.outcome}</small></span></div>)}
          {(!data.recent_activity.recent_audit_activity || data.recent_activity.recent_audit_activity.length === 0) && data.recent_activity.recent_referrals.map(item => <div key={item.referral_id}><span className="stat-icon cyan"><Activity size={16}/></span><span><strong>{item.direction} referral · {item.status}</strong><small>{item.patient_name} · {item.request_reference}</small></span></div>)}
          {(!data.recent_activity.recent_audit_activity || data.recent_activity.recent_audit_activity.length === 0) && data.recent_activity.recent_referrals.length === 0 && data.recent_activity.recent_operational_updates.map(item => <div key={item.operational_id}><span className="stat-icon cyan"><Activity size={16}/></span><span><strong>{item.service_name || "Facility"} operational report · {item.operational_status || "Unreported"}</strong><small>{item.updated_by_name || "Staff member"} · {item.last_updated ? new Date(item.last_updated).toLocaleString() : "Time not recorded"}</small></span></div>)}
          {(!data.recent_activity.recent_audit_activity || data.recent_activity.recent_audit_activity.length === 0) && data.recent_activity.recent_referrals.length === 0 && data.recent_activity.recent_operational_updates.length === 0 && data.recent_activity.recent_staff.map(item => <div key={item.staff_id}><span className="stat-icon blue"><Users size={16}/></span><span><strong>{item.full_name} joined the team</strong><small>{item.designation || item.role_name} · {item.created_at ? new Date(item.created_at).toLocaleString() : "Time not recorded"}</small></span></div>)}
          {(!data.recent_activity.recent_audit_activity || data.recent_activity.recent_audit_activity.length === 0) && data.recent_activity.recent_referrals.length === 0 && data.recent_activity.recent_operational_updates.length === 0 && data.recent_activity.recent_staff.length === 0 && <p>No recent activity is available.</p>}</div>
        </section>
      </div>
    </>}
    {!loading && !data && !error && <div className="empty-state">Dashboard data is unavailable.</div>}
  </>;
}

function AccessDenied() {
  return (
    <section className="card access-denied">
      <ShieldCheck size={25} />
      <h2>Administrator access required</h2>
      <p>Your hospital staff account does not have permission to manage hospital configuration or staff accounts.</p>
      <Link className="button outline" to="/dashboard">
        Return to dashboard
      </Link>
    </section>
  );
}

function SystemAdminAccessDenied({ onLogout }: { onLogout: () => void }) {
  return (
    <div className="sl-theme" style={{ justifyContent: "center", alignItems: "center", padding: 24 }}>
      <section className="sl-card" style={{ maxWidth: 520, textAlign: "center" }}>
        <div className="sl-eyebrow" style={{ justifyContent: "center" }}>
          RESTRICTED INTERNAL CONSOLE
        </div>
        <h2>SehatLink Verification Team access required</h2>
        <p style={{ fontSize: 12.5, color: "#5f7975", lineHeight: 1.6 }}>
          Hospital administrators and hospital staff cannot access internal SehatLink verification routes or APIs.
        </p>
        <div className="sl-inline-row" style={{ justifyContent: "center", marginTop: 18 }}>
          <Link className="sl-btn primary" to="/dashboard">
            Return to Hospital Workspace
          </Link>
          <button type="button" className="sl-btn outline" onClick={onLogout}>
            Sign out
          </button>
        </div>
      </section>
    </div>
  );
}
