import { useCallback, useEffect, useState } from "react";
import { Activity, ArrowUpRight, Bot, ShieldCheck, Users, Wallet, Settings, Search, Bell, LockKeyhole, Menu, RefreshCw, LogOut } from "lucide-react";

const API_BASE = (import.meta.env.VITE_SEEN_API_URL || "https://seen-api-production-58aa46fe.up.railway.app").replace(/\/$/, "");
const emptyOverview = { total_users: "—", active_users: "—", disabled_users: "—", new_users_7d: "—", total_reviews: "—", total_matches: "—", active_memberships: "—", total_points_in_wallets: "—" };

async function api(path, token, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(options.headers || {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

export default function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem("seen_admin_token") || "");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [admin, setAdmin] = useState(null);
  const [overview, setOverview] = useState(emptyOverview);
  const [users, setUsers] = useState([]);
  const [logs, setLogs] = useState([]);
  const [search, setSearch] = useState("");
  const [section, setSection] = useState("Overview");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("Sign in with your SEEN account. The API checks your admin role.");
  
  const loadData = useCallback(async (activeToken) => {
    setBusy(true); setError("");
    try {
      const identity = await api("/api/admin/me", activeToken);
      setAdmin(identity.admin);
      const [stats, memberData, auditData] = await Promise.all([
        api("/api/admin/overview", activeToken),
        api("/api/admin/users?page=1&limit=25", activeToken),
        api("/api/admin/audit-logs?limit=25", activeToken)
      ]);
      setOverview(stats.overview || emptyOverview);
      setUsers(memberData.users || []);
      setLogs(auditData.logs || []);
      setNotice("Connected securely to the SEEN admin API.");
    } catch (e) {
      setError(e.message);
      if (/session|sign in|admin access/i.test(e.message)) {
        sessionStorage.removeItem("seen_admin_token"); setToken(""); setAdmin(null);
      }
    } finally { setBusy(false); }
  }, []);

  useEffect(() => { if (token) loadData(token); }, [token, loadData]);

  async function signIn(event) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const result = await api("/api/auth/login", "", { method: "POST", body: JSON.stringify({ email, password }) });
      sessionStorage.setItem("seen_admin_token", result.token);
      setToken(result.token); setPassword("");
      setNotice("Signed in. Checking admin privileges…");
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function searchUsers(event) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const result = await api(`/api/admin/users?page=1&limit=25&search=${encodeURIComponent(search)}`, token);
      setUsers(result.users || []);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function signOut() {
    try { if (token) await api("/api/auth/logout", token, { method: "POST" }); } catch {}
    sessionStorage.removeItem("seen_admin_token"); setToken(""); setAdmin(null); setUsers([]); setLogs([]);
  }

  const nav = [
    ["Overview", Activity], ["Members", Users], ["Points & Plans", Wallet],
    ["AI Monitor", Bot], ["Security Logs", ShieldCheck], ["Settings", Settings]
  ];
  const statCards = [
    ["Total members", overview.total_users, Users],
    ["Active members", overview.active_users, Activity],
    ["Points in wallets", overview.total_points_in_wallets, Wallet],
    ["New members (7d)", overview.new_users_7d, Bot]
  ];

  if (!admin) return <div className="login-shell">
    <form className="login-card" onSubmit={signIn}>
      <div className="brand"><div className="brand-mark">S</div><div><strong>SEEN</strong><span>ADMIN PORTAL</span></div></div>
      <div className="eyebrow">SECURE ADMIN ACCESS</div><h1>Sign in</h1>
      <p>Use your SEEN account credentials. Admin access is granted only by the backend role.</p>
      <label>Email<input type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)} /></label>
      <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} /></label>
      {error && <div className="error-message">{error}</div>}
      <button className="primary-button" disabled={busy}>{busy ? "Signing in…" : "Sign in securely"} <LockKeyhole size={16}/></button>
      <div className="login-foot"><ShieldCheck size={16}/> Railway API protected • No admin secrets in frontend</div>
    </form>
  </div>;

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">S</div><div><strong>SEEN</strong><span>ADMIN PORTAL</span></div></div>
      <div className="workspace-label">WORKSPACE</div>
      {nav.map(([label, Icon])=><button key={label} className={`nav-item ${section===label?"active":""}`} onClick={()=>setSection(label)}><Icon size={18}/> {label}</button>)}
      <div className="sidebar-bottom"><div className="secure-icon"><LockKeyhole size={16}/></div><div><strong>{admin.role}</strong><span>{admin.email}</span></div></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><button className="mobile-menu" aria-label="Menu"><Menu size={20}/></button><div className="breadcrumb">SEEN <span>/</span> {section}</div><div className="top-actions"><button className="icon-button" onClick={()=>loadData(token)} title="Refresh"><RefreshCw size={18}/></button><button className="icon-button" onClick={signOut} title="Sign out"><LogOut size={18}/></button><div className="avatar">{admin.email[0].toUpperCase()}</div></div></header>
      <section className="content">
        <div className="welcome-row"><div><div className="eyebrow">CONTROL CENTER</div><h1>{section==="Overview"?"Admin overview":section}</h1><p>Live data from the SEEN Railway backend.</p></div><div className="status-pill"><span className="status-dot online-dot"/> API connected <span className="status-divider"/> {admin.role}</div></div>
        {error && <div className="error-message">{error}</div>}
        <div className="notice"><ShieldCheck size={20}/><div><strong>{notice}</strong><p>Admin access is verified server-side. Current portal features are read-only; no moderation or points changes are enabled yet.</p></div></div>
        {section==="Overview" && <>
          <div className="section-heading"><div><h2>Platform snapshot</h2><p>Current counts returned by protected admin endpoint.</p></div><button className="period-button" onClick={()=>loadData(token)}>{busy?"Loading…":"Refresh"} <ArrowUpRight size={15}/></button></div>
          <div className="stats-grid">{statCards.map(([label,value,Icon])=><article className="stat-card" key={label}><div className="stat-top"><span>{label}</span><div className="stat-icon"><Icon size={18}/></div></div><div className="stat-value">{value}</div><div className="stat-note">Live Railway data</div></article>)}</div>
          <div className="section-heading modules-heading"><div><h2>Additional metrics</h2><p>Membership, engagement, and review counts.</p></div></div>
          <div className="stats-grid">{[["Active subscriptions",overview.active_memberships],["Reviews",overview.total_reviews],["Matches",overview.total_matches],["Disabled accounts",overview.disabled_users]].map(([label,value])=><article className="stat-card" key={label}><div className="stat-top">{label}</div><div className="stat-value">{value}</div><div className="stat-note">Live Railway data</div></article>)}</div>
        </>}
        {section==="Members" && <><div className="section-heading"><div><h2>Member directory</h2><p>Search and review user account basics. No changes available yet.</p></div></div><form className="search-form" onSubmit={searchUsers}><input placeholder="Search email, name, or username…" value={search} onChange={e=>setSearch(e.target.value)}/><button className="primary-button"><Search size={16}/> Search</button></form><div className="table-wrap"><table><thead><tr><th>Member</th><th>Email</th><th>Role</th><th>Status</th><th>Joined</th></tr></thead><tbody>{users.map(u=><tr key={u.id}><td>{u.display_name||u.username||"—"}</td><td>{u.email}</td><td>{u.role}</td><td>{u.is_active?"Active":"Disabled"}</td><td>{new Date(u.created_at).toLocaleDateString()}</td></tr>)}</tbody></table></div></>}
        {section==="Security Logs" && <><div className="section-heading"><div><h2>Admin audit log</h2><p>Recent admin API activity.</p></div></div><div className="table-wrap"><table><thead><tr><th>Action</th><th>Actor</th><th>IP</th><th>Time</th></tr></thead><tbody>{logs.map(l=><tr key={l.id}><td>{l.action}</td><td>{l.actor_user_id}</td><td>{l.ip_address||"—"}</td><td>{new Date(l.created_at).toLocaleString()}</td></tr>)}</tbody></table></div></>}
        {["Points & Plans","AI Monitor","Settings"].includes(section) && <div className="notice"><Bot size={20}/><div><strong>This section is next in development</strong><p>Backend read endpoints and UI will be added before any privileged actions are enabled.</p></div></div>}
        <footer>SEEN ADMIN <span>•</span> Protected API session <span>•</span> Read-only first release</footer>
      </section>
    </main>
  </div>;
}
