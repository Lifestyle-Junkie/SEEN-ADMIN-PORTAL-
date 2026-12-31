import React, { useCallback, useEffect, useState } from "react";
import { Activity, ArrowUpRight, Bot, ShieldCheck, Users, Wallet, Settings, Search, LockKeyhole, Menu, RefreshCw, LogOut, MessageSquare, Flag, X } from "lucide-react";
import Reports from "./Reports.jsx";

const API_BASE = (import.meta.env.VITE_SEEN_API_URL || "https://seen-api-production-58aa46fe.up.railway.app").replace(/\/$/, "");
const emptyOverview = { total_users: "—", active_users: "—", disabled_users: "—", new_users_7d: "—", total_reviews: "—", total_matches: "—", active_memberships: "—", total_points_in_wallets: "—" };

async function api(path, token, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(options.headers || {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return data;
}

export default function App() {
  // Persist the admin session on this device/browser, matching SEEN app behavior.
  // The token is scoped to this browser profile; other devices/users must sign in separately.
  const [token, setToken] = useState(() => localStorage.getItem("seen_admin_portal_token") || "");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [admin, setAdmin] = useState(null);
  const [overview, setOverview] = useState(emptyOverview);
  const [users, setUsers] = useState([]);
  const [logs, setLogs] = useState([]);
  const [selectedProfile, setSelectedProfile] = useState(null);
  const [historyMember, setHistoryMember] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [selectedConversation, setSelectedConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [search, setSearch] = useState("");
  const [accountType, setAccountType] = useState("all");
  const [section, setSection] = useState("Overview");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("Sign in using your separate Admin Portal credentials.");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openReports, setOpenReports] = useState(0);

  const loadData = useCallback(async (activeToken) => {
    setBusy(true); setError("");
    try {
      const identity = await api("/api/admin-portal/me", activeToken);
      // The API rotates the session on restore. Save the refreshed token without
      // changing React state, which would otherwise trigger another restore cycle.
      if (identity.sessionToken) {
        try { localStorage.setItem("seen_admin_portal_token", identity.sessionToken); } catch {}
      }
      setAdmin(identity.admin);
      const [stats, memberData, auditData] = await Promise.all([
        api("/api/admin-portal/overview", activeToken),
        api("/api/admin-portal/users?page=1&limit=100", activeToken),
        api("/api/admin-portal/audit-logs?limit=25", activeToken)
      ]);
      setOverview(stats.overview || emptyOverview);
      let allMembers = memberData.users || [];
      for (let page = 2; page <= (memberData.pagination?.pages || 1); page++) {
        const nextPage = await api(`/api/admin-portal/users?page=${page}&limit=100`, activeToken);
        allMembers = allMembers.concat(nextPage.users || []);
      }
      setUsers(allMembers); setLogs(auditData.logs || []);
      setNotice("Authenticated with separate Admin Portal access.");
    } catch (e) {
      setError(e.message);
      // Only an explicit authentication failure should end the saved session.
      // Network errors, rate limits, and temporary API failures must not sign out the admin.
      if (e.status === 401 || e.status === 403) {
        localStorage.removeItem("seen_admin_portal_token");
        setToken("");
        setAdmin(null);
      }
    } finally { setBusy(false); }
  }, []);

  useEffect(() => { if (token) loadData(token); }, [token, loadData]);

  // Keep the number on the Reports tab current while another section is open.
  // The Reports section refreshes itself.
  const signedIn = Boolean(admin);
  useEffect(() => {
    if (!token || !signedIn || section === "Reports") return;
    const check = () => { if (!document.hidden) api("/api/admin-portal/reports", token).then(result => setOpenReports(result.openCount)).catch(() => {}); };
    check();
    const intervalId = window.setInterval(check, 60000);
    return () => window.clearInterval(intervalId);
  }, [token, signedIn, section]);

  // While the phone menu is open, Escape closes it and the page behind stays still.
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = event => { if (event.key === "Escape") setMobileMenuOpen(false); };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = ""; window.removeEventListener("keydown", onKey); };
  }, [mobileMenuOpen]);

  // Refresh the selected conversation while its history modal is open so new messages
  // and demo-bot replies appear without manually closing and reopening the history.
  // Keep the member's conversation list current while the history modal is open.
  useEffect(() => {
    if (!token || !historyMember || selectedConversation) return;
    let stopped = false;
    const refreshConversations = async () => {
      try {
        const result = await api("/api/admin-portal/users/" + encodeURIComponent(historyMember.id) + "/message-history?live=1", token);
        if (!stopped) setConversations(result.conversations || []);
      } catch (e) {
        if (!stopped) setError(e.message);
      }
    };
    refreshConversations();
    const intervalId = window.setInterval(refreshConversations, 5000);
    return () => { stopped = true; window.clearInterval(intervalId); };
  }, [token, historyMember, selectedConversation]);

  useEffect(() => {
    if (!token || !historyMember || !selectedConversation) return;
    let stopped = false;
    let requestInFlight = false;
    const conversationId = selectedConversation.id;
    const refreshMessages = async () => {
      if (stopped || requestInFlight) return;
      requestInFlight = true;
      try {
        const result = await api("/api/admin-portal/conversations/" + encodeURIComponent(conversationId) + "/messages?live=1", token);
        if (!stopped && Array.isArray(result.messages)) setMessages(result.messages);
      } catch (e) {
        if (!stopped) setError(e.message);
      } finally {
        requestInFlight = false;
      }
    };
    // Load once after the selected thread is committed, then poll serially. This
    // prevents an older polling response from overwriting the first history load.
    void refreshMessages();
    const intervalId = window.setInterval(refreshMessages, 2500);
    return () => { stopped = true; window.clearInterval(intervalId); };
  }, [token, historyMember, selectedConversation?.id]);

  useEffect(() => { if ("serviceWorker" in navigator) navigator.serviceWorker.register("/SEEN-ADMIN-PORTAL-/sw.js").catch(() => {}); }, []);

  async function signIn(event) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const result = await api("/api/admin-portal/login", "", { method: "POST", body: JSON.stringify({ username, password }) });
      localStorage.setItem("seen_admin_portal_token", result.token); setToken(result.token); setPassword(""); setNotice("Signed in. Loading admin data…");
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }


  async function viewProfile(user) {
    setBusy(true); setError("");
    try {
      const result = await api("/api/admin-portal/users/" + encodeURIComponent(user.id) + "/profile", token);
      setSelectedProfile(result.memberProfile || null);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }


  async function viewMessageHistory(user) {
    setBusy(true); setError(""); setHistoryMember(user); setSelectedConversation(null); setMessages([]);
    try {
      const result = await api("/api/admin-portal/users/" + encodeURIComponent(user.id) + "/message-history", token);
      setConversations(result.conversations || []);
    } catch (e) { setError(e.message); setHistoryMember(null); }
    finally { setBusy(false); }
  }

  function openConversation(conversation) {
    // The selected-thread effect owns both the first history load and its
    // subsequent polling, keeping all requests for this conversation serial.
    setError("");
    setMessages([]);
    setSelectedConversation(conversation);
  }

  async function grantPoints(user) {
    const rawAmount = window.prompt("How many points should be granted to " + (user.display_name || user.username || user.email) + "?");
    if (rawAmount === null) return;
    const amount = Number(rawAmount.trim());
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > 1000000) {
      setError("Enter a whole number between 1 and 1,000,000."); return;
    }
    const reason = window.prompt("Reason for this points grant (required):");
    if (reason === null) return;
    if (reason.trim().length < 3) { setError("Please enter a reason of at least 3 characters."); return; }
    if (!window.confirm("Grant " + amount.toLocaleString() + " points to " + user.email + "? This updates their live SEEN wallet.")) return;
    setBusy(true); setError("");
    try {
      const result = await api("/api/admin-portal/users/" + encodeURIComponent(user.id) + "/points", token, {
        method: "POST", body: JSON.stringify({ amount, reason: reason.trim() })
      });
      if (!result.transaction || Number(result.transaction.amount) !== amount) throw new Error("The API did not confirm a saved wallet transaction. Please check the member wallet before retrying.");
      setNotice("DEPOSIT CONFIRMED — " + result.amount.toLocaleString() + " points added to " + result.member.email + ". Wallet balance: " + result.balance.toLocaleString() + ". Transaction: " + result.transaction.id);
      const [stats, memberData, auditData] = await Promise.all([
        api("/api/admin-portal/overview", token),
        api("/api/admin-portal/users?page=1&limit=25&search=" + encodeURIComponent(search), token),
        api("/api/admin-portal/audit-logs?limit=25", token)
      ]);
      setOverview(stats.overview || emptyOverview); setUsers(memberData.users || []); setLogs(auditData.logs || []);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }


  async function revokePoints(user) {
    const label = user.display_name || user.username || user.email;
    const rawAmount = window.prompt("How many points should be removed from " + label + "'s wallet?");
    if (rawAmount === null) return;
    const amount = Number(rawAmount.trim());
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > 1000000) {
      setError("Enter a whole number between 1 and 1,000,000."); return;
    }
    const reason = window.prompt("Reason for this points removal (required):", "Admin points adjustment");
    if (reason === null) return;
    if (reason.trim().length < 3) { setError("Please enter a reason of at least 3 characters."); return; }
    if (!window.confirm("Remove " + amount.toLocaleString() + " points from " + user.email + "'s live wallet? This cannot make the balance negative.")) return;

    setBusy(true); setError("");
    try {
      const result = await api("/api/admin-portal/users/" + encodeURIComponent(user.id) + "/points/revoke", token, {
        method: "POST",
        body: JSON.stringify({ amount, reason: reason.trim(), requestId: crypto.randomUUID() })
      });
      if (!result.transaction || Number(result.transaction.amount) !== -amount) {
        throw new Error("The API did not confirm a saved points-revocation transaction. Check the member wallet before retrying.");
      }
      setNotice("POINTS REMOVED — " + amount.toLocaleString() + " points removed from " + result.member.email + ". New wallet balance: " + result.balance.toLocaleString() + ". Transaction: " + result.transaction.id);
      const [stats, memberData, auditData] = await Promise.all([
        api("/api/admin-portal/overview", token),
        api("/api/admin-portal/users?page=1&limit=25&search=" + encodeURIComponent(search), token),
        api("/api/admin-portal/audit-logs?limit=25", token)
      ]);
      setOverview(stats.overview || emptyOverview); setUsers(memberData.users || []); setLogs(auditData.logs || []);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function manageMembership(user) {
    const label = user.display_name || user.username || user.email;
    const plan = window.prompt("Grant or change membership for " + label + ": enter plus or ultra.", user.membership_plan === "ultra" ? "ultra" : "plus");
    if (plan === null) return;
    const normalizedPlan = plan.trim().toLowerCase();
    if (!["plus", "ultra"].includes(normalizedPlan)) { setError("Choose Plus or Ultra. Use Revoke to remove paid access."); return; }

    const rawDuration = window.prompt("How long should " + normalizedPlan.toUpperCase() + " access last? Enter 7, 30, 90, 180, or 365 days. Enter 0 for no expiry.", "30");
    if (rawDuration === null) return;
    const durationDays = Number(rawDuration.trim());
    if (!Number.isSafeInteger(durationDays) || ![0, 7, 30, 90, 180, 365].includes(durationDays)) {
      setError("Choose 7, 30, 90, 180, or 365 days, or 0 for no expiry."); return;
    }
    const durationLabel = durationDays === 0 ? "no expiry" : durationDays + " days";
    const reason = window.prompt("Reason for this membership grant (required):", "Admin membership grant");
    if (reason === null) return;
    if (reason.trim().length < 3) { setError("Please enter a reason of at least 3 characters."); return; }
    if (!window.confirm("Grant " + normalizedPlan.toUpperCase() + " access to " + label + " for " + durationLabel + "?")) return;

    setBusy(true); setError("");
    try {
      const result = await api("/api/admin-portal/users/" + encodeURIComponent(user.id) + "/membership", token, {
        method: "PATCH",
        body: JSON.stringify({ plan: normalizedPlan, status: "active", durationDays: durationDays === 0 ? null : durationDays, reason: reason.trim() })
      });
      const expiry = result.membership.current_period_end
        ? " It expires " + new Date(result.membership.current_period_end).toLocaleString() + "."
        : " It has no scheduled expiry.";
      setNotice(normalizedPlan.toUpperCase() + " access granted to " + result.member.email + "." + expiry);
      const [stats, memberData, auditData] = await Promise.all([
        api("/api/admin-portal/overview", token),
        api("/api/admin-portal/users?page=1&limit=100&search=" + encodeURIComponent(search), token),
        api("/api/admin-portal/audit-logs?limit=25", token)
      ]);
      setOverview(stats.overview || emptyOverview); setUsers(memberData.users || []); setLogs(auditData.logs || []);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function revokeMembership(user) {
    const label = user.display_name || user.username || user.email;
    const reason = window.prompt("Reason for revoking " + label + "'s paid membership (required):", "Admin membership revoked");
    if (reason === null) return;
    if (reason.trim().length < 3) { setError("Please enter a reason of at least 3 characters."); return; }
    if (!window.confirm("Revoke paid membership for " + label + " immediately? They will return to the free access level.")) return;

    setBusy(true); setError("");
    try {
      const result = await api("/api/admin-portal/users/" + encodeURIComponent(user.id) + "/membership/revoke", token, {
        method: "POST",
        body: JSON.stringify({ reason: reason.trim() })
      });
      setNotice("Paid membership revoked for " + result.member.email + ". The member is now on free access.");
      const [stats, memberData, auditData] = await Promise.all([
        api("/api/admin-portal/overview", token),
        api("/api/admin-portal/users?page=1&limit=100&search=" + encodeURIComponent(search), token),
        api("/api/admin-portal/audit-logs?limit=25", token)
      ]);
      setOverview(stats.overview || emptyOverview); setUsers(memberData.users || []); setLogs(auditData.logs || []);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function deleteUser(user) {
    const label = user.display_name || user.username || user.email;
    const typed = window.prompt("Permanent deletion: type DELETE to remove " + label + " (" + user.email + "). This cannot be undone.");
    if (typed !== "DELETE") return;
    setBusy(true); setError("");
    try {
      const result = await api("/api/admin-portal/users/" + encodeURIComponent(user.id), token, { method: "DELETE" });
      setNotice("Deleted account " + result.user.email + ". The action was recorded in Security Logs.");
      const [stats, memberData, auditData] = await Promise.all([
        api("/api/admin-portal/overview", token),
        api("/api/admin-portal/users?page=1&limit=25&search=" + encodeURIComponent(search), token),
        api("/api/admin-portal/audit-logs?limit=25", token)
      ]);
      setOverview(stats.overview || emptyOverview); setUsers(memberData.users || []); setLogs(auditData.logs || []);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function searchUsers(event) {
    event.preventDefault(); setBusy(true); setError("");
    try { const result = await api(`/api/admin-portal/users?page=1&limit=25&search=${encodeURIComponent(search)}&accountType=${encodeURIComponent(accountType)}`, token); setUsers(result.users || []); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  function signOut() {
    localStorage.removeItem("seen_admin_portal_token"); setToken(""); setAdmin(null); setUsers([]); setLogs([]); setMobileMenuOpen(false);
  }

  const nav = [["Overview", Activity], ["Members", Users], ["Reports", Flag], ["Points & Plans", Wallet], ["AI Monitor", Bot], ["Security Logs", ShieldCheck], ["Settings", Settings]];
  const mobileNav = [["Overview", Activity, "Home"], ["Members", Users, "Members"], ["Reports", Flag, "Reports"], ["Messages", MessageSquare, "Messages"], ["Security Logs", ShieldCheck, "Audit"], ["Settings", Settings, "Settings"]];
  const statCards = [["Total members", overview.total_users, Users], ["Active members", overview.active_users, Activity], ["Points in wallets", overview.total_points_in_wallets, Wallet], ["New members (7d)", overview.new_users_7d, Bot]];

  if (!admin && token) return <div className="login-shell">
    <div className="login-card">
      <div className="brand"><div className="brand-mark">S</div><div><strong>SEEN</strong><span>ADMIN PORTAL</span></div></div>
      <div className="eyebrow">RESTORING PRIVATE SESSION</div>
      <h1>Reconnecting to Admin Portal</h1>
      <p>Your saved session is still on this device. A connection problem will not sign you out.</p>
      {error && <div className="error-message">{error}</div>}
      <button type="button" className="primary-button" disabled={busy} onClick={() => loadData(token)}>{busy ? "Reconnecting…" : "Retry connection"} <RefreshCw size={16}/></button>
      <button type="button" className="period-button" onClick={signOut}>Sign out</button>
    </div>
  </div>;

  if (!admin) return <div className="login-shell">
    <form className="login-card" onSubmit={signIn}>
      <div className="brand"><div className="brand-mark">S</div><div><strong>SEEN</strong><span>ADMIN PORTAL</span></div></div>
      <div className="eyebrow">PRIVATE ADMIN ACCESS</div><h1>Admin sign in</h1>
      <p>This is a dedicated Admin Portal login, separate from SEEN app accounts and Guest Mode.</p>
      <label>Username<input type="text" autoComplete="username" required value={username} onChange={e=>setUsername(e.target.value)} /></label>
      <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} /></label>
      {error && <div className="error-message">{error}</div>}
      <button className="primary-button" disabled={busy}>{busy ? "Signing in…" : "Sign in securely"} <LockKeyhole size={16}/></button>
      <div className="login-foot"><ShieldCheck size={16}/> Admin credentials stored server-side in Railway</div>
    </form>
  </div>;

  return <div className="app-shell">
    <aside className="sidebar"><div className="brand"><div className="brand-mark">S</div><div><strong>SEEN</strong><span>ADMIN PORTAL</span></div></div>
      <div className="workspace-label">WORKSPACE</div>
      {nav.map(([label, Icon])=><button key={label} className={`nav-item ${section===label?"active":""}`} onClick={()=>setSection(label)}><Icon size={18}/> {label}{label==="Reports" && openReports>0 && <span className="nav-badge">{openReports}</span>}</button>)}
      <nav className="mobile-tabbar" aria-label="Admin app navigation">{mobileNav.map(([label, Icon, shortLabel])=><button key={label} className={(section===label || (label==="Messages" && section==="Messages"))?"active":""} onClick={()=>{setSection(label);setMobileMenuOpen(false);}}><Icon size={19}/><span>{shortLabel}</span>{label==="Reports" && openReports>0 && <b className="nav-badge">{openReports}</b>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="secure-icon"><LockKeyhole size={16}/></div><div className="sidebar-account"><strong>{admin.role}</strong><span>{admin.username}</span><button type="button" className="sidebar-signout" onClick={signOut}><LogOut size={14}/> Sign out</button></div></div>
    </aside>
    <main className="main-area"><header className="topbar"><button className="mobile-menu" aria-label="Open menu" aria-expanded={mobileMenuOpen} onClick={()=>setMobileMenuOpen(v=>!v)}><Menu size={20}/></button><div className="breadcrumb">SEEN <span>/</span> {section}</div><div className="top-actions"><button className="icon-button" onClick={()=>loadData(token)} title="Refresh"><RefreshCw size={18}/></button><button className="icon-button" onClick={signOut} title="Sign out"><LogOut size={18}/></button><div className="avatar">{admin.username[0].toUpperCase()}</div></div></header>
      {mobileMenuOpen && <div className="menu-backdrop" onClick={()=>setMobileMenuOpen(false)}>
        <nav className="menu-drawer" role="dialog" aria-modal="true" aria-label="Admin menu" onClick={e=>e.stopPropagation()}>
          <div className="brand"><div className="brand-mark">S</div><div><strong>SEEN</strong><span>ADMIN PORTAL</span></div><button type="button" className="menu-close" aria-label="Close menu" autoFocus onClick={()=>setMobileMenuOpen(false)}><X size={20}/></button></div>
          <div className="workspace-label">WORKSPACE</div>
          {nav.map(([label, Icon])=><button type="button" key={label} className={`nav-item ${section===label?"active":""}`} aria-current={section===label?"page":undefined} onClick={()=>{setSection(label);setMobileMenuOpen(false);}}><Icon size={18}/> {label}{label==="Reports" && openReports>0 && <span className="nav-badge">{openReports}</span>}</button>)}
          <div className="sidebar-bottom"><div className="secure-icon"><LockKeyhole size={16}/></div><div className="sidebar-account"><strong>{admin.role}</strong><span>{admin.username}</span><button type="button" className="sidebar-signout" onClick={signOut}><LogOut size={14}/> Sign out</button></div></div>
        </nav>
      </div>}
      <section className="content"><div className="welcome-row"><div><div className="eyebrow">CONTROL CENTER</div><h1>{section==="Overview"?"Admin overview":section}</h1><p>Live data from the SEEN Railway backend.</p></div><div className="status-pill"><span className="status-dot online-dot"/> API connected <span className="status-divider"/> Admin</div></div>
        {error && <div className="error-message">{error}</div>}
        <div className="notice"><ShieldCheck size={20}/><div><strong>{notice}</strong><p>Separate Admin Portal authentication. Points grants are enabled and recorded in the admin audit log.</p></div></div>
        {section==="Overview" && <><div className="section-heading"><div><h2>Platform snapshot</h2><p>Current counts returned by protected admin endpoint.</p></div><button className="period-button" onClick={()=>loadData(token)}>{busy?"Loading…":"Refresh"} <ArrowUpRight size={15}/></button></div>
          <div className="stats-grid">{statCards.map(([label,value,Icon])=><button type="button" className="stat-card stat-card-clickable dashboard-stat-action" key={label} onClick={()=>{setSection("Members");setSearch("");}} title="Click to open the Member Directory" aria-label={label + ": open Member Directory"}><div className="stat-top"><span>{label}</span><div className="stat-icon"><Icon size={18}/></div></div><div className="stat-value">{value}</div><div className="stat-note">Live Railway data</div></button>)}</div>
          <div className="section-heading modules-heading"><div><h2>Additional metrics</h2><p>Membership, engagement, and review counts.</p></div></div>
          <div className="stats-grid">{[["Active subscriptions",overview.active_memberships],["Reviews",overview.total_reviews],["Matches",overview.total_matches],["Disabled accounts",overview.disabled_users]].map(([label,value])=><article className="stat-card" key={label}><div className="stat-top">{label}</div><div className="stat-value">{value}</div><div className="stat-note">Live Railway data</div></article>)}</div></>}
        {(section==="Members" || section==="Messages") && <><div className="section-heading"><div><h2>{section==="Messages"?"Member message history":"Member directory"}</h2><p>{section==="Messages"?"Choose a member to inspect their stored conversations.":"Search members and grant points directly to their SEEN wallets."}</p></div></div><form className="search-form" onSubmit={searchUsers}><input placeholder="Search display name, @username, or email…" value={search} onChange={e=>setSearch(e.target.value)}/><select aria-label="Filter account type" value={accountType} onChange={e=>setAccountType(e.target.value)}><option value="all">All account types</option><option value="guest">Guest demo accounts</option><option value="registered">Registered accounts</option><option value="bot">Bot accounts</option></select><button className="primary-button"><Search size={16}/> Search</button></form><div className="table-wrap"><table><thead><tr><th>Member</th><th>Email</th><th>Role</th><th>Account type</th><th>Status</th><th>Joined</th><th>Points</th><th>Membership</th><th>Profile card</th><th>Messages</th><th>Account</th></tr></thead><tbody>{users.map(u=><tr key={u.id}><td className="member-profile-cell"><button type="button" className="member-name-button" onClick={(event)=>{event.stopPropagation();viewProfile(u);}} disabled={busy} title="Tap to open this member’s SEEN profile card"><span className="member-name-label">{u.display_name||u.username||"Unnamed member"}</span><span className="member-username">{u.username ? "@" + u.username : "No username yet"}</span><span className="member-open-hint">TAP TO OPEN PROFILE CARD ↗</span></button></td><td>{u.email}</td><td>{u.role}</td><td><span className={`account-type-pill ${u.account_type === "bot" ? "is-bot" : "is-user"}`}>{u.account_type === "bot" ? "Bot account" : "User account"}</span></td><td>{u.is_active?"Active":"Disabled"}</td><td>{new Date(u.created_at).toLocaleDateString()}</td><td><div className="points-actions"><button className="period-button" disabled={busy} onClick={()=>grantPoints(u)}>Grant <Wallet size={14}/></button><button className="period-button revoke-points-button" disabled={busy} onClick={()=>revokePoints(u)}>Revoke <LogOut size={13}/></button></div></td><td><div className="membership-cell"><div className="membership-current"><strong>{(u.membership_plan || "free").toUpperCase()}</strong><span className={u.membership_active ? "membership-status active" : "membership-status"}>{u.membership_active ? "Active" : u.membership_status === "active" ? "Expired" : "Free access"}</span><small>{u.membership_active ? (u.current_period_end ? "Ends " + new Date(u.current_period_end).toLocaleDateString() : "No expiry") : (u.current_period_end && u.membership_status === "active" ? "Ended " + new Date(u.current_period_end).toLocaleDateString() : "No paid access")}</small></div><div className="membership-actions"><button className="period-button" disabled={busy} onClick={()=>manageMembership(u)}>Grant / change <ShieldCheck size={14}/></button>{u.membership_status === "active" && u.membership_plan ? <button className="period-button revoke-membership-button" disabled={busy} onClick={()=>revokeMembership(u)}>Revoke <LogOut size={13}/></button> : null}</div></div></td><td><button className="period-button" disabled={busy} onClick={()=>viewProfile(u)}>View card <ArrowUpRight size={14}/></button></td><td><button className="period-button" disabled={busy} onClick={()=>viewMessageHistory(u)}>History <MessageSquare size={14}/></button></td><td><button className="period-button" disabled={busy} onClick={()=>deleteUser(u)}>Delete <ShieldCheck size={14}/></button></td></tr>)}</tbody></table></div></>}
        {section==="Reports" && <Reports api={api} token={token} onProfile={viewProfile} onCount={setOpenReports}/>}
        {section==="Security Logs" && <><div className="section-heading"><div><h2>Admin audit log</h2><p>Recent admin audit log data.</p></div></div><div className="table-wrap"><table><thead><tr><th>Action</th><th>Actor</th><th>IP</th><th>Time</th></tr></thead><tbody>{logs.map(l=><tr key={l.id}><td>{l.action}</td><td>{l.actor_user_id}</td><td>{l.ip_address||"—"}</td><td>{new Date(l.created_at).toLocaleString()}</td></tr>)}</tbody></table></div></>}
        {section==="Points & Plans" && <div className="notice"><Wallet size={20}/><div><strong>Points and membership controls are available in the Member Directory.</strong><p>Search for a member, then use Grant points or Manage access. Every change is applied to the live SEEN account and recorded in Security Logs.</p><button className="primary-button" onClick={()=>setSection("Members")}>Open Member Directory <Users size={16}/></button></div></div>}
        {["AI Monitor","Settings"].includes(section) && <div className="notice"><Bot size={20}/><div><strong>This section is next in development</strong><p>Backend read endpoints and UI will be added before any privileged actions are enabled.</p></div></div>}

        {historyMember && <div className="profile-modal-backdrop" onClick={()=>{setHistoryMember(null);setSelectedConversation(null);}}>
          <section className="profile-modal chat-history-modal" role="dialog" aria-modal="true" aria-label="Member message history" onClick={e=>e.stopPropagation()}>
            <button className="profile-modal-close" onClick={()=>{setHistoryMember(null);setSelectedConversation(null);}}>Close ✕</button>
            <div className="eyebrow">PRIVATE ADMIN MESSAGE HISTORY</div>
            <h2>{historyMember.display_name || historyMember.username || historyMember.email}</h2>
            <p className="profile-modal-note">@{historyMember.username || "no username"} · Message records stored in Firebase Firestore. Admin access is audit logged.</p>
            <p className="profile-modal-note history-diagnostics">Database member ID: <code>{historyMember.id}</code> · API member ID: <code>{historyMember.id}</code> · Conversations returned: <strong>{conversations.length}</strong> · Refreshes every 5 seconds while open.</p>
            {!selectedConversation ? <div className="conversation-list">
              {conversations.length===0 ? <div className="profile-preview-placeholder history-empty">No stored conversations found for this member.</div> : conversations.map(conversation=><button key={conversation.id} className="conversation-item" onClick={()=>openConversation(conversation)}>
                <div><strong>{conversation.other_display_name || conversation.other_username || "Member"}</strong><span>@{conversation.other_username || "unknown"} · {conversation.message_count} messages</span></div>
                <p>{conversation.latest_message || "No messages yet"}</p><small>{conversation.latest_message_at ? new Date(conversation.latest_message_at).toLocaleString() : "—"}</small>
              </button>)}
            </div> : <div className="messages-view"><button className="period-button" onClick={()=>setSelectedConversation(null)}>← Back to conversations</button><div className="messages-scroll">
              {messages.map(message=><article key={message.id} className={`history-message ${message.sender_id===historyMember.id?"from-member":"from-other"}`}><div className="history-sender">{message.sender_display_name || message.sender_username || "Member"} {message.sender_id===historyMember.id?"(searched account)":""}</div><div className="history-body">{message.body}</div><time>{new Date(message.created_at).toLocaleString()}</time></article>)}
              {messages.length===0 && <p className="profile-modal-note">No messages in this conversation yet.</p>}
            </div></div>}
          </section>
        </div>}

        {selectedProfile && <div className="profile-modal-backdrop" onClick={()=>setSelectedProfile(null)}>
          <section className="profile-modal" role="dialog" aria-modal="true" aria-label="SEEN member profile card" onClick={e=>e.stopPropagation()}>
            <button className="profile-modal-close" onClick={()=>setSelectedProfile(null)}>Close ✕</button>
            <div className="profile-preview">
              {selectedProfile.avatar_url ? <img className="profile-preview-photo" src={selectedProfile.avatar_url} alt={selectedProfile.display_name || "Member profile photo"} /> : <div className="profile-preview-placeholder">No profile photo uploaded</div>}
              <div className="profile-preview-info"><div className="eyebrow">SEEN PROFILE CARD</div><h2>{selectedProfile.display_name || "Unnamed member"}{selectedProfile.age ? ", " + selectedProfile.age : ""}</h2><div className="member-username">@{selectedProfile.username || "username not set"}</div><p>{selectedProfile.bio || "No bio added yet."}</p><div className="profile-preview-meta">{selectedProfile.location || "Location not set"} · {selectedProfile.is_active ? "Active account" : "Disabled account"}</div></div>
            </div>
            <div className="profile-modal-actions"><button className="primary-button" onClick={()=>{setSelectedProfile(null);viewMessageHistory(users.find(u=>u.id===selectedProfile.id)||selectedProfile);}}>Open chat history <MessageSquare size={16}/></button></div><div className="profile-detail-grid"><div><span>Email</span><strong>{selectedProfile.email}</strong></div><div><span>Points balance</span><strong>{Number(selectedProfile.points_balance || 0).toLocaleString()}</strong></div><div><span>Lifetime points</span><strong>{Number(selectedProfile.lifetime_points || 0).toLocaleString()}</strong></div><div><span>Account ID</span><strong>{selectedProfile.id}</strong></div><div><span>Profile updated</span><strong>{selectedProfile.updated_at ? new Date(selectedProfile.updated_at).toLocaleString() : "—"}</strong></div><div><span>Front and Center</span><strong>{selectedProfile.front_and_center ? "Enabled" : "Off"}</strong></div></div>
            <p className="profile-modal-note">This preview shows the current profile data saved in SEEN. Additional gallery photos aren't included in this version unless stored in the profile record.</p>
          </section>
        </div>}
        <footer>SEEN ADMIN <span>•</span> Protected Admin Portal session <span>•</span> Read-only first release</footer>
      </section>
    </main>
  </div>;
}
