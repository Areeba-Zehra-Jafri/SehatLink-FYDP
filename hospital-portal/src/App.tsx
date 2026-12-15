import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Building2,
  CalendarDays,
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
  MoreHorizontal,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Stethoscope,
  Users,
  X,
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
import HospitalRegistrationPage from "./registration/HospitalRegistrationPage";
import ApplicationStatusPage from "./registration/ApplicationStatusPage";
import ActivateAdminPage from "./registration/ActivateAdminPage";
import SystemAdminPortal from "./admin/SystemAdminPortal";

type Entry = { name: string; detail: string; status: string; date: string };
const records: Entry[] = [
  { name: "MRN-2026-0148", detail: "Fatima Noor · Laboratory report", status: "Shared", date: "12 Dec 2026" },
  { name: "MRN-2026-0147", detail: "Usman Ali · Discharge summary", status: "Consent needed", date: "11 Dec 2026" },
  { name: "MRN-2026-0146", detail: "Hira Shah · Imaging report", status: "Shared", date: "10 Dec 2026" },
  { name: "MRN-2026-0145", detail: "Hassan Raza · Prescription", status: "Pending", date: "09 Dec 2026" },
];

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
      { label: "Patient Records", path: "/records", icon: FileText, count: "12" },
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
                .filter(item => isAdmin || !["/staff", "/departments", "/doctors"].includes(item.path))
                .map(item => (
                  <NavLink
                    onClick={() => setMobileNav(false)}
                    to={item.path}
                    key={item.path}
                    className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
                  >
                    <item.icon size={18} />
                    <span>{item.label}</span>
                    {"count" in item && typeof item.count === "string" ? (
                      <span className="nav-count">{item.count}</span>
                    ) : null}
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
            <button aria-label="Sign out" onClick={onLogout}>
              <LogOut size={16} />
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
              <input placeholder="Search anything..." />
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
          </div>
        </header>
        <main className="page-content">
          <Routes>
            <Route path="/dashboard" element={<Dashboard session={session} />} />
            <Route path="/profile" element={isAdmin ? <HospitalProfile /> : <AccessDenied />} />
            <Route path="/staff" element={isAdmin ? <StaffManagement /> : <AccessDenied />} />
            <Route path="/departments" element={isAdmin ? <DepartmentsServices /> : <AccessDenied />} />
            <Route path="/doctors" element={isAdmin ? <Doctors /> : <AccessDenied />} />
            <Route path="/records" element={<ManagementPage type="records" initial={records} />} />
            <Route path="/referrals" element={<Referrals />} />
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
  return (
    <>
      <PageHeading
        eyebrow="HOSPITAL WORKSPACE"
        title={`Welcome, ${session.user.full_name}`}
        description={`Here's what's happening at ${session.hospital.facility_name} today.`}
        action={
          <button className="button outline">
            <CalendarDays size={16} /> Dec 2026 <ChevronDown size={15} />
          </button>
        }
      />
      <div className="welcome-banner">
        <div className="welcome-copy">
          <span className="banner-tag">
            <span /> FACILITY STATUS
          </span>
          <h2>Your hospital is looking good.</h2>
          <p>Your facility profile is verified and visible in the SehatLink directory.</p>
          <button onClick={() => navigate("/profile")}>
            View hospital profile <ArrowRight size={15} />
          </button>
        </div>
        <div className="banner-art">
          <div className="banner-ring ring-a" />
          <div className="banner-ring ring-b" />
          <div className="banner-cross">
            <span />
            <i />
          </div>
          <div className="banner-floating">
            <ShieldCheck size={17} />
            <span>
              <strong>Verified</strong>
              <small>Facility status</small>
            </span>
          </div>
        </div>
      </div>
      <section className="stats-grid">
        <Stat icon={<Users />} label="Total patients" value="2,840" delta="12.8%" trend="up" note="vs last month" tint="blue" />
        <Stat icon={<CalendarDays />} label="Appointments today" value="128" delta="8.2%" trend="up" note="vs last week" tint="cyan" />
        <Stat icon={<FileText />} label="Shared records" value="64" delta="2.4%" trend="down" note="vs last month" tint="violet" />
        <Stat icon={<Activity />} label="Referral workspace" value="Open" delta="View live referrals" trend="up" note="incoming and outgoing" tint="orange" />
      </section>
      <div className="dashboard-grid">
        <section className="card activity-card">
          <div className="card-heading">
            <div>
              <h3>Patient activity</h3>
              <p>Patient visits and referrals over time</p>
            </div>
            <button className="select-button">
              This month <ChevronDown size={14} />
            </button>
          </div>
          <div className="chart-legend">
            <span>
              <i className="legend-blue" /> Patient visits
            </span>
            <span>
              <i className="legend-cyan" /> Referrals
            </span>
            <strong>
              1,284 <small>visits this month</small>
            </strong>
          </div>
          <div className="chart-area">
            <div className="chart-y">
              <span>400</span>
              <span>300</span>
              <span>200</span>
              <span>100</span>
              <span>0</span>
            </div>
            <div className="chart-main">
              <div className="gridlines">
                <i />
                <i />
                <i />
                <i />
                <i />
              </div>
              <div className="chart-bars">
                {[
                  [42, 25],
                  [57, 36],
                  [48, 30],
                  [72, 45],
                  [62, 34],
                  [84, 48],
                  [70, 42],
                  [91, 55],
                  [76, 46],
                  [62, 36],
                  [81, 51],
                  [95, 63],
                ].map(([a, b], i) => (
                  <div className="bar-pair" key={i}>
                    <span style={{ height: `${a}%` }} />
                    <i style={{ height: `${b}%` }} />
                  </div>
                ))}
              </div>
              <div className="chart-x">
                <span>Jan</span>
                <span>Feb</span>
                <span>Mar</span>
                <span>Apr</span>
                <span>May</span>
                <span>Jun</span>
                <span>Jul</span>
                <span>Aug</span>
                <span>Sep</span>
                <span>Oct</span>
                <span>Nov</span>
                <span>Dec</span>
              </div>
            </div>
          </div>
        </section>
        <section className="card referral-summary">
          <div className="card-heading">
            <div>
              <h3>Referral workspace</h3>
              <p>Live referral management</p>
            </div>
            <Activity size={20} />
          </div>
          <div className="referral-dashboard-callout">
            <span className="stat-icon cyan">
              <Activity size={20} />
            </span>
            <strong>Manage incoming and outgoing referrals</strong>
            <p>Review current status, referral details and the complete status timeline.</p>
          </div>
          <Link to="/referrals" className="card-link">
            Open referrals <ArrowRight size={15} />
          </Link>
        </section>
      </div>
      <div className="dashboard-grid lower-grid">
        <section className="card referral-dashboard-card">
          <div className="card-heading">
            <div>
              <h3>Referrals</h3>
              <p>Open the live referral workspace</p>
            </div>
            <Link className="text-link" to="/referrals">
              View all <ArrowRight size={15} />
            </Link>
          </div>
          <p>
            Incoming and outgoing referrals are loaded from the hospital API, with status history and actions scoped to
            your hospital.
          </p>
          <Link className="button primary" to="/referrals">
            <Activity size={16} /> Manage referrals
          </Link>
        </section>
        <section className="card quick-actions">
          <div className="card-heading">
            <div>
              <h3>Quick actions</h3>
              <p>Common tasks at a glance</p>
            </div>
          </div>
          <div className="action-list">
            {session.user.role === "HOSPITAL_ADMIN" && (
              <QuickAction
                icon={<Stethoscope />}
                title="Manage doctors and schedules"
                detail="Review doctors and OPD availability"
                onClick={() => navigate("/doctors")}
              />
            )}
            {session.user.role === "HOSPITAL_ADMIN" && (
              <QuickAction
                icon={<Users />}
                title="Manage staff"
                detail="Add or update team members"
                onClick={() => navigate("/staff")}
              />
            )}
            <QuickAction
              icon={<FileText />}
              title="Review patient records"
              detail="Check consent and shared records"
              onClick={() => navigate("/records")}
            />
            <QuickAction
              icon={<Activity />}
              title="View referrals"
              detail="Track care coordination"
              onClick={() => navigate("/referrals")}
            />
          </div>
        </section>
      </div>
    </>
  );
}

function Stat({
  icon,
  label,
  value,
  delta,
  trend,
  note,
  tint,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  delta: string;
  trend: string;
  note: string;
  tint: string;
}) {
  return (
    <article className="stat-card">
      <div className="stat-top">
        <span className={`stat-icon ${tint}`}>{icon}</span>
        <button className="icon-button tiny">
          <MoreHorizontal size={18} />
        </button>
      </div>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
      <div className={`stat-change ${trend}`}>
        <span>
          {trend === "down" ? <ArrowDownRight size={14} /> : trend === "alert" ? <Clock3 size={14} /> : <ArrowUpRight size={14} />}{" "}
          {delta}
        </span>
        <small>{note}</small>
      </div>
    </article>
  );
}

function QuickAction({
  icon,
  title,
  detail,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  detail: string;
  onClick: () => void;
}) {
  return (
    <button className="quick-action" onClick={onClick}>
      <span className="quick-action-icon">{icon}</span>
      <span>
        <strong>{title}</strong>
        <small>{detail}</small>
      </span>
      <ChevronRight size={17} />
    </button>
  );
}

const pageMeta = {
  doctors: {
    title: "Doctors",
    eyebrow: "CLINICAL TEAM",
    desc: "Manage doctor profiles, specialties and outpatient schedules.",
    add: "Add doctor",
    icon: Stethoscope,
    columns: ["DOCTOR", "SPECIALTY & QUALIFICATION", "AVAILABILITY", "SCHEDULE"],
  },
  records: {
    title: "Patient Records",
    eyebrow: "CARE COORDINATION",
    desc: "Review record sharing activity and patient access permissions.",
    add: "Upload record",
    icon: FileText,
    columns: ["RECORD / PATIENT", "DOCUMENT TYPE", "ACCESS STATUS", "UPDATED"],
  },
  referrals: {
    title: "Referrals",
    eyebrow: "CARE COORDINATION",
    desc: "Track incoming and outgoing patient referrals across facilities.",
    add: "Create referral",
    icon: Activity,
    columns: ["REFERRAL / PATIENT", "CARE ROUTE", "STATUS", "CREATED"],
  },
} as const;

function ManagementPage({ type, initial }: { type: keyof typeof pageMeta; initial: Entry[] }) {
  const meta = pageMeta[type];
  const [items, setItems] = useState(initial);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All statuses");
  const [modal, setModal] = useState(false);
  const [newName, setNewName] = useState("");
  const filtered = useMemo(
    () =>
      items.filter(
        x =>
          `${x.name} ${x.detail} ${x.status}`.toLowerCase().includes(query.toLowerCase()) &&
          (filter === "All statuses" || x.status.toLowerCase() === filter.toLowerCase()),
      ),
    [items, query, filter],
  );
  const addItem = (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setItems([
      { name: newName.trim(), detail: "New entry · Add more details", status: "Pending", date: "Just now" },
      ...items,
    ]);
    setNewName("");
    setModal(false);
  };
  return (
    <>
      <PageHeading
        eyebrow={meta.eyebrow}
        title={meta.title}
        description={meta.desc}
        action={
          <button className="button primary" onClick={() => setModal(true)}>
            <Plus size={17} />
            {meta.add}
          </button>
        }
      />
      <div className="management-stats">
        <div>
          <span className="stat-icon blue">
            <meta.icon size={19} />
          </span>
          <span>
            <strong>{items.length + (type === "records" ? 126 : type === "referrals" ? 20 : 0)}</strong>
            <small>
              {type === "doctors"
                ? "Listed doctors"
                : type === "records"
                  ? "Total records"
                  : type === "referrals"
                    ? "Total referrals"
                    : "Departments"}
            </small>
          </span>
        </div>
        <div>
          <span className="stat-icon cyan">
            <Check size={18} />
          </span>
          <span>
            <strong>
              {items.filter(i => ["Active", "Available", "Shared", "Accepted"].includes(i.status)).length + 2}
            </strong>
            <small>
              {type === "records" ? "Shared with consent" : type === "referrals" ? "Accepted this month" : "Active"}
            </small>
          </span>
        </div>
        <div>
          <span className="stat-icon orange">
            <Clock3 size={18} />
          </span>
          <span>
            <strong>
              {items.filter(i => ["Pending", "Review", "Consent needed", "Under review"].includes(i.status)).length}
            </strong>
            <small>Needs attention</small>
          </span>
        </div>
        <div className="management-note">
          <ShieldCheck size={17} />
          <span>Sample data shown for portal preview</span>
        </div>
      </div>
      <section className="card management-card">
        <div className="management-toolbar">
          <div className="table-search">
            <Search size={17} />
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder={`Search ${type}...`} />
          </div>
          <div className="toolbar-right">
            <select aria-label="Filter status" value={filter} onChange={e => setFilter(e.target.value)}>
              <option>All statuses</option>
              {[...new Set(items.map(i => i.status))].map(s => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <button className="button outline export-button">
              <MoreHorizontal size={17} /> More
            </button>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {meta.columns.map(c => (
                  <th key={c}>{c}</th>
                ))}
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((entry, i) => (
                <tr key={`${entry.name}-${i}`}>
                  <td>
                    <span className="entry-cell">
                      <span className={`entry-avatar entry-${i % 4}`}>
                        {entry.name
                          .split(/[\s-]+/)
                          .slice(0, 2)
                          .map(x => x[0])
                          .join("")
                          .slice(0, 2)
                          .toUpperCase()}
                      </span>
                      <span>
                        <strong>{entry.name}</strong>
                        <small>
                          {type === "records"
                            ? "Patient record"
                            : type === "referrals"
                              ? "Referral request"
                              : `SL-${String(4092 + i).padStart(5, "0")}`}
                        </small>
                      </span>
                    </span>
                  </td>
                  <td>{entry.detail.split(" · ").slice(1).join(" · ") || entry.detail}</td>
                  <td>
                    <Status value={entry.status} />
                  </td>
                  <td>{entry.date}</td>
                  <td>
                    <button className="icon-button tiny" aria-label={`More options for ${entry.name}`}>
                      <MoreHorizontal size={18} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && (
            <div className="empty-state">
              <Search size={22} />
              <strong>No matching entries</strong>
              <span>Try another search or status filter.</span>
            </div>
          )}
        </div>
        <div className="table-footer">
          <span>
            Showing <strong>{filtered.length}</strong> of <strong>{items.length}</strong> entries
          </span>
          <div>
            <button disabled>Previous</button>
            <button className="current-page">1</button>
            <button disabled>Next</button>
          </div>
        </div>
      </section>
      {type === "records" && (
        <div className="records-consent-note">
          <ShieldCheck size={18} />
          <span>
            <strong>Consent-aware access</strong>
            <small>
              Sample access statuses are for display. Record access must be authorized by the existing backend consent
              workflow.
            </small>
          </span>
          <button>
            Learn more <ArrowRight size={14} />
          </button>
        </div>
      )}
      {modal && (
        <div className="modal-backdrop" onClick={() => setModal(false)}>
          <form className="modal" onSubmit={addItem} onClick={e => e.stopPropagation()}>
            <div className="modal-heading">
              <div>
                <span className="eyebrow">{meta.eyebrow}</span>
                <h2>{meta.add}</h2>
              </div>
              <button type="button" className="icon-button" onClick={() => setModal(false)} aria-label="Close">
                <X size={20} />
              </button>
            </div>
            <p>This entry will be added to the local preview only.</p>
            <label className="field">
              Name
              <input
                autoFocus
                required
                value={newName}
                onChange={e => setNewName(e.target.value)}
                placeholder={type === "doctors" ? "Doctor name" : "Record or referral title"}
              />
            </label>
            <div className="modal-actions">
              <button type="button" className="button outline" onClick={() => setModal(false)}>
                Cancel
              </button>
              <button className="button primary">
                <Plus size={16} /> Add to preview
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}

function Status({ value }: { value: string }) {
  const cls = value.toLowerCase().replaceAll(" ", "-");
  return (
    <span className={`status-pill status-${cls}`}>
      <i />
      {value}
    </span>
  );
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
