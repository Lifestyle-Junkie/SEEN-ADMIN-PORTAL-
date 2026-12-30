import React, { useCallback, useEffect, useState } from "react";
import { Ban, Check, MessageSquare, RotateCcw, Send, X } from "lucide-react";

const REASONS = {
  harassment: "Harassment or bullying", threat: "Threats or feeling unsafe", sexual: "Unwanted sexual messages",
  spam: "Spam or scam", fake: "Fake profile", underage: "Seems under 18", other: "Something else"
};
const WARNING = "We reviewed a report about your behavior on SEEN. Please follow our Community & Safety Guidelines. Breaking them again can lead to your account being suspended.";
const THANKS = "Thanks for your report. Our team has reviewed it. You can block anyone from the menu in your chat with them.";
const when = value => new Date(value).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
const nameOf = member => member?.display_name || member?.username || member?.email || "Deleted member";

function Person({ member, reported, busy, onMessage, onStatus, onProfile }) {
  if (!member) return <div className="report-person"><div className="report-face"/><div><strong>Deleted member</strong><span>This account no longer exists.</span></div></div>;
  return <div className="report-person">
    {member.avatar_url ? <img className="report-face" src={member.avatar_url} alt=""/> : <div className="report-face">{nameOf(member)[0].toUpperCase()}</div>}
    <div>
      <button type="button" className="report-name" onClick={() => onProfile(member)}>{nameOf(member)}{member.age ? `, ${member.age}` : ""}</button>
      <span>{member.email}</span>
      <div className="report-tags">
        <em className={reported ? "tag-red" : ""}>{reported ? "Reported" : "Sent the report"}</em>
        {member.reported_by > 1 && <em className="tag-red">Reported by {member.reported_by} people</em>}
        {!member.is_active && <em className="tag-red">Suspended</em>}
      </div>
      {member.notices[0] && <span className="report-sent" title={member.notices[0].body}>Last message sent {when(member.notices[0].created_at)} by {member.notices[0].sent_by} · {member.notices[0].read_at ? "read" : "not read yet"}</span>}
      <div className="report-buttons">
        <button type="button" className="period-button" disabled={busy} onClick={() => onMessage(member, reported)}><Send size={13}/> {reported ? "Warn" : "Reply"}</button>
        {member.role === "user" && <button type="button" className={`period-button ${member.is_active ? "revoke-points-button" : ""}`} disabled={busy} onClick={() => onStatus(member)}>
          {member.is_active ? <><Ban size={13}/> Suspend</> : <><RotateCcw size={13}/> Restore</>}</button>}
      </div>
    </div>
  </div>;
}

export default function Reports({ api, token, onProfile, onCount }) {
  const [data, setData] = useState(null);
  const [showClosed, setShowClosed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [chat, setChat] = useState(null);
  const [compose, setCompose] = useState(null);

  const load = useCallback(async () => {
    try {
      const result = await api("/api/admin-portal/reports", token);
      setData(result); onCount(result.openCount);
    } catch (e) { setError(e.message); }
  }, [api, token, onCount]);

  useEffect(() => {
    load();
    const timer = window.setInterval(() => { if (!document.hidden) load(); }, 20000);
    return () => window.clearInterval(timer);
  }, [load]);

  async function run(path, options, message) {
    setBusy(true); setError(""); setDone("");
    try { await api(path, token, options); setDone(message); await load(); return true; }
    catch (e) { setError(e.message); return false; }
    finally { setBusy(false); }
  }

  function close(item, status) {
    const reports = item.reports.filter(report => status === "open" ? report.status !== "open" : report.status === "open");
    let note = "";
    if (status !== "open") {
      note = window.prompt(status === "resolved" ? "What did you do about it? (optional, only admins see this)" : "Why is no action needed? (optional, only admins see this)", "");
      if (note === null) return;
    }
    // Reopening brings back the newest report. The older ones stay closed as history.
    const ids = status === "open" ? [reports[0].id] : reports.map(report => report.id);
    void run("/api/admin-portal/reports", { method: "PATCH", body: JSON.stringify({ reportIds: ids, status, note: note.trim().slice(0, 1000) }) },
      { open: "Report reopened.", resolved: "Report marked as handled.", dismissed: "Report dismissed." }[status]);
  }

  function changeStatus(member) {
    const active = !member.is_active;
    if (!window.confirm(active ? `Restore ${nameOf(member)}'s account? They can sign in again.` : `Suspend ${nameOf(member)}? They will be signed out and can't use SEEN until you restore them. Nothing is deleted.`)) return;
    void run(`/api/admin-portal/users/${member.id}/status`, { method: "PATCH", body: JSON.stringify({ active, reason: "Report review" }) },
      active ? `${nameOf(member)} can use SEEN again.` : `${nameOf(member)} is suspended.`);
  }

  async function sendMessage(event) {
    event.preventDefault();
    if (await run(`/api/admin-portal/users/${compose.member.id}/notices`, { method: "POST", body: JSON.stringify({ body: compose.body.trim() }) }, `Message sent to ${nameOf(compose.member)}.`)) setCompose(null);
  }

  async function openChat(report) {
    setChat({ report, messages: null }); setError("");
    try {
      const result = await api(`/api/admin-portal/reports/${report.id}/messages`, token);
      setChat(current => current?.report.id === report.id ? { report, messages: result.messages } : current);
    } catch (e) { setChat(null); setError(e.message); }
  }

  const members = data?.members || {};
  const cases = (data?.cases || []).filter(item => item.open !== showClosed);
  const openCases = (data?.cases || []).filter(item => item.open).length;

  return <>
    <div className="section-heading"><div><h2>Member reports</h2><p>Reports between the same two people are kept together. New ones show up by themselves.</p></div></div>
    <div className="report-tabs" role="group" aria-label="Which reports to show">
      <button type="button" aria-pressed={!showClosed} onClick={() => setShowClosed(false)}>Open{openCases ? ` (${openCases})` : ""}</button>
      <button type="button" aria-pressed={showClosed} onClick={() => setShowClosed(true)}>Closed</button>
    </div>
    {error && <div className="error-message" role="alert">{error}</div>}
    {done && <div className="report-done" role="status">{done}</div>}
    {!data && !error && <p className="report-empty">Loading reports…</p>}
    {data && !cases.length && <p className="report-empty">{showClosed ? "No closed reports yet." : "No open reports. You're all caught up."}</p>}
    <div className="report-list">{cases.map(item => {
      const people = [...new Set(item.reports.flatMap(report => [report.reported_id, report.reporter_id]))];
      const reported = new Set(item.reports.map(report => report.reported_id));
      const chats = [...new Map(item.reports.map(report => [report.conversation_id, report])).values()];
      return <article className="report-card" key={item.key}>
        {item.mutual && <div className="report-mutual">Both people reported each other</div>}
        <div className="report-people">{people.map((id, index) => <Person key={id || index} member={members[id]} reported={reported.has(id)} busy={busy} onProfile={onProfile} onStatus={changeStatus}
          onMessage={(member, isReported) => setCompose({ member, body: isReported ? WARNING : THANKS })}/>)}</div>
        <ul className="report-reasons">{item.reports.map(report => <li key={report.id}>
          <div><strong>{REASONS[report.reason] || report.reason}</strong><time>{when(report.created_at)}</time></div>
          <span>{nameOf(members[report.reporter_id])} reported {nameOf(members[report.reported_id])}{report.source === "blind" ? " in Blind Chat" : ""}</span>
          {report.details && <p>{report.details}</p>}
          {report.status !== "open" && <small>{report.status === "resolved" ? "Handled" : "Dismissed"} by {report.handled_by} on {when(report.handled_at)}{report.admin_note ? `: ${report.admin_note}` : ""}</small>}
        </li>)}</ul>
        <div className="report-actions">
          {chats.map(report => <button type="button" className="period-button" key={report.conversation_id} onClick={() => openChat(report)}><MessageSquare size={14}/> {report.source === "blind" ? "Read Blind Chat" : "Read chat"}</button>)}
          {item.open ? <>
            <button type="button" className="period-button" disabled={busy} onClick={() => close(item, "dismissed")}><X size={14}/> Dismiss</button>
            <button type="button" className="primary-button" disabled={busy} onClick={() => close(item, "resolved")}><Check size={14}/> Mark handled</button>
          </> : <button type="button" className="period-button" disabled={busy} onClick={() => close(item, "open")}><RotateCcw size={14}/> Reopen</button>}
        </div>
      </article>;
    })}</div>

    {compose && <div className="profile-modal-backdrop" onClick={() => setCompose(null)}>
      <form className="profile-modal report-compose" role="dialog" aria-modal="true" aria-label={`Message ${nameOf(compose.member)}`} onClick={e => e.stopPropagation()} onSubmit={sendMessage}>
        <h2>Message {nameOf(compose.member)}</h2>
        <p>They see this as "Message from SEEN" the next time they are in the app. They can't reply.</p>
        <textarea autoFocus aria-label="Message" rows={6} maxLength={1000} required value={compose.body} onChange={e => setCompose({ ...compose, body: e.target.value })}/>
        {error && <div className="error-message" role="alert">{error}</div>}
        <div className="report-actions"><button type="button" className="period-button" onClick={() => setCompose(null)}>Cancel</button><button className="primary-button" disabled={busy || !compose.body.trim()}><Send size={14}/> Send message</button></div>
      </form>
    </div>}

    {chat && <div className="profile-modal-backdrop" onClick={() => setChat(null)}>
      <section className="profile-modal chat-history-modal" role="dialog" aria-modal="true" aria-label="Reported chat" onClick={e => e.stopPropagation()}>
        <button type="button" className="profile-modal-close" onClick={() => setChat(null)}>Close ✕</button>
        <h2>{nameOf(members[chat.report.reporter_id])} and {nameOf(members[chat.report.reported_id])}</h2>
        <p className="profile-modal-note">Opening a private chat is recorded in Security Logs.</p>
        <div className="messages-scroll" ref={node => { if (node && chat.messages) node.scrollTop = node.scrollHeight; }}>
          {!chat.messages && <p className="profile-modal-note">Loading messages…</p>}
          {chat.messages?.length === 0 && <p className="profile-modal-note">There are no messages in this chat.</p>}
          {chat.messages?.map(message => <article key={message.id} className={`history-message ${message.sender_id === chat.report.reported_id ? "from-reported" : "from-member"}`}>
            <div className="history-sender">{nameOf(members[message.sender_id])}</div>
            {message.media?.url && (message.media.type === "photo" ? <img className="report-photo" src={message.media.url} alt="Photo sent in chat"/> : <audio controls preload="none" src={message.media.url}/>)}
            {message.media && !message.media.url && <div className="history-body">This {message.media.type} can't be loaded.</div>}
            {message.body && <div className="history-body">{message.body}</div>}
            <time>{when(message.created_at)}</time>
          </article>)}
        </div>
      </section>
    </div>}
  </>;
}
