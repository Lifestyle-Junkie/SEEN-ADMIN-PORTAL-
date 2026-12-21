import { Activity, ArrowUpRight, Bot, ShieldCheck, Users, Wallet, Settings, Search, Bell, LockKeyhole, Menu } from "lucide-react";

const stats = [
  { label: "Total members", value: "—", note: "Awaiting protected API connection", icon: Users },
  { label: "Points in circulation", value: "—", note: "Backend data not connected", icon: Wallet },
  { label: "AI requests", value: "—", note: "Usage metrics not connected", icon: Bot },
  { label: "API status", value: "Not connected", note: "Admin health endpoint required", icon: Activity },
];

const modules = [
  { title: "Member management", detail: "Review accounts, roles, and moderation actions.", icon: Users },
  { title: "Points & subscriptions", detail: "Manage balances, plans, purchases, and refunds.", icon: Wallet },
  { title: "SEEN AI health", detail: "Monitor request volume, failures, and model status.", icon: Bot },
  { title: "Security & audit log", detail: "Review privileged actions and security events.", icon: ShieldCheck },
];

export default function App() {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark">S</div><div><strong>SEEN</strong><span>ADMIN PORTAL</span></div></div>
        <div className="workspace-label">WORKSPACE</div>
        <a className="nav-item active"><Activity size={18}/> Overview</a>
        <a className="nav-item"><Users size={18}/> Members</a>
        <a className="nav-item"><Wallet size={18}/> Points & Plans</a>
        <a className="nav-item"><Bot size={18}/> AI Monitor</a>
        <a className="nav-item"><ShieldCheck size={18}/> Security Logs</a>
        <a className="nav-item"><Settings size={18}/> Settings</a>
        <div className="sidebar-bottom"><div className="secure-icon"><LockKeyhole size={16}/></div><div><strong>Security-first</strong><span>Privileged actions must be API-authorized.</span></div></div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="mobile-menu" aria-label="Menu"><Menu size={20}/></button>
          <div className="breadcrumb">SEEN <span>/</span> Overview</div>
          <div className="top-actions"><button className="icon-button" aria-label="Search"><Search size={18}/></button><button className="icon-button" aria-label="Notifications"><Bell size={18}/></button><div className="avatar">A</div></div>
        </header>

        <section className="content">
          <div className="welcome-row"><div><div className="eyebrow">CONTROL CENTER</div><h1>Admin overview</h1><p>Manage and monitor the SEEN platform from one secure workspace.</p></div><div className="status-pill"><span className="status-dot"/> UI preview <span className="status-divider"/> API not connected</div></div>

          <div className="notice"><ShieldCheck size={20}/><div><strong>Backend security comes first</strong><p>This is the initial UI shell. It does not authenticate admins or grant privileged access yet. We'll connect it only after the Railway API verifies admin roles server-side.</p></div></div>

          <div className="section-heading"><div><h2>Platform snapshot</h2><p>Live values will appear after secure API integration.</p></div><button className="period-button">Overview <ArrowUpRight size={15}/></button></div>
          <div className="stats-grid">{stats.map(({label,value,note,icon:Icon})=><article className="stat-card" key={label}><div className="stat-top"><span>{label}</span><div className="stat-icon"><Icon size={18}/></div></div><div className="stat-value">{value}</div><div className="stat-note">{note}</div></article>)}</div>

          <div className="section-heading modules-heading"><div><h2>Admin modules</h2><p>Portal sections planned for the next development phase.</p></div></div>
          <div className="modules-grid">{modules.map(({title,detail,icon:Icon})=><article className="module-card" key={title}><div className="module-icon"><Icon size={20}/></div><h3>{title}</h3><p>{detail}</p><div className="module-footer">Planned <ArrowUpRight size={15}/></div></article>)}</div>
          <footer>SEEN ADMIN <span>•</span> Private workspace <span>•</span> Initial build</footer>
        </section>
      </main>
    </div>
  );
}
