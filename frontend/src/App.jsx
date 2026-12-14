import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowDownToLine, ArrowLeft, ArrowRight, ArrowUpRight, BookOpenCheck, CalendarDays,
  Check, CheckCircle2, ChevronDown, CircleHelp, Clock3, GraduationCap, LayoutDashboard,
  LockKeyhole, LogIn, LogOut, MessageCircle, MessageSquareText, Search, Send, ShieldCheck,
  Sparkles, UsersRound, X,
} from 'lucide-react';
import { api, jsonBody } from './api.js';

const categories = ['Scholarship', 'Concert', 'Admission', 'General Query'];
const userTypes = ['Parent', 'Student', 'School'];
const statuses = ['New', 'In Progress', 'Resolved'];

function Brand({ inverse = false }) {
  return <Link to="/" className={`brand ${inverse ? 'brand-inverse' : ''}`} aria-label="Inquiry Desk home">
    <span className="brand-mark"><GraduationCap size={20} strokeWidth={2.1} /></span>
    <span>inquiry<span className="brand-light">desk</span></span>
  </Link>;
}

function PublicHeader({ action = true }) {
  return <header className="public-header"><div className="header-inner"><Brand />
    {action && <Link className="staff-link" to="/login"><LockKeyhole size={15} /> Staff sign in <ArrowUpRight size={14} /></Link>}
  </div></header>;
}

function PublicLayout({ children }) {
  return <div className="public-page"><PublicHeader />{children}<footer className="site-footer"><span>Inquiry Desk</span><span>Helping every question find its next step.</span></footer></div>;
}

const topicCards = [
  { icon: BookOpenCheck, title: 'Scholarships', detail: 'Eligibility, applications and deadlines.' },
  { icon: Sparkles, title: 'Concerts', detail: 'Performances, tickets and participation.' },
  { icon: GraduationCap, title: 'Admissions', detail: 'Joining, transfers and required documents.' },
  { icon: CircleHelp, title: 'Something else', detail: 'Any other question for our team.' },
];

function InquiryPage() {
  const [form, setForm] = useState({ userType: '', category: '', name: '', email: '', phone: '', message: '' });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});

  const update = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
    setErrors((current) => ({ ...current, [event.target.name]: '' }));
    setError('');
  };

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setErrors({});
    try {
      await api('/inquiries', { method: 'POST', body: jsonBody(form) });
      setResult('Thanks — your inquiry is with our team. We’ll follow up using the contact details you provided.');
      setForm({ userType: '', category: '', name: '', email: '', phone: '', message: '' });
    } catch (reason) {
      setError(reason.message);
      setErrors(Object.fromEntries((reason.details ?? []).map((item) => [item.field, item.message])));
    } finally {
      setBusy(false);
    }
  };

  return <PublicLayout><main id="main" className="inquiry-main">
    <section className="intro-panel">
      <div className="eyebrow"><span className="eyebrow-dot" /> A school team that listens</div>
      <h1>Every question<br /><em>has a next step.</em></h1>
      <p className="intro-copy">Tell us what you need. The right person on our team will get back to you.</p>
      <div className="topic-list" aria-label="Topics we can help with">
        {topicCards.map(({ icon: Icon, title, detail }, index) => <div className="topic-row" key={title}>
          <span className={`topic-icon tone-${index}`}><Icon size={18} strokeWidth={1.9} /></span>
          <span><strong>{title}</strong><small>{detail}</small></span>
          <ArrowRight className="topic-arrow" size={15} />
        </div>)}
      </div>
      <p className="privacy-note"><ShieldCheck size={15} /> Your contact details are only used to respond to your inquiry.</p>
    </section>

    <section className="form-card" aria-labelledby="form-heading">
      <div className="form-heading"><div><span className="section-kicker">GET IN TOUCH</span><h2 id="form-heading">Send an inquiry</h2></div><span className="form-step">01 <i>/ 01</i></span></div>
      {result && <div className="notice notice-success" role="status"><CheckCircle2 size={19} /><span>{result}</span><button className="notice-close" aria-label="Dismiss confirmation" onClick={() => setResult(null)}><X size={16} /></button></div>}
      {error && <div className="notice notice-error" role="alert"><CircleHelp size={18} /><span>{error}</span></div>}
      <form onSubmit={submit} noValidate>
        <div className="field-grid two-col">
          <Field label="I am a" error={errors.userType}><select name="userType" value={form.userType} onChange={update} required><option value="">Choose one</option>{userTypes.map((item) => <option key={item}>{item}</option>)}</select></Field>
          <Field label="I’m asking about" error={errors.category}><select name="category" value={form.category} onChange={update} required><option value="">Choose a topic</option>{categories.map((item) => <option key={item}>{item}</option>)}</select></Field>
        </div>
        <Field label="Your name" error={errors.name}><input name="name" autoComplete="name" value={form.name} onChange={update} maxLength={100} placeholder="How should we address you?" required /></Field>
        <div className="field-grid two-col">
          <Field label="Email address" error={errors.email}><input name="email" type="email" autoComplete="email" value={form.email} onChange={update} placeholder="you@example.com" required /></Field>
          <Field label="Phone number" error={errors.phone}><input name="phone" type="tel" autoComplete="tel" value={form.phone} onChange={update} placeholder="+1 555 010 0123" required /></Field>
        </div>
        <Field label="How can we help?" error={errors.message} hint={`${form.message.length} / 2000`}><textarea name="message" value={form.message} onChange={update} maxLength={2000} rows={5} placeholder="Share a few details so we can point you in the right direction…" required /></Field>
        <div className="form-submit-row"><span className="required-note">All fields are required</span><button className="button button-primary" type="submit" disabled={busy}>{busy ? <span className="spinner" /> : <Send size={16} />}{busy ? 'Sending…' : 'Send inquiry'}</button></div>
      </form>
    </section>
  </main></PublicLayout>;
}

function Field({ label, children, error, hint }) {
  return <label className={`field ${error ? 'field-invalid' : ''}`}><span className="field-top"><span>{label}<b aria-hidden="true"> *</b></span>{hint && <small>{hint}</small>}</span>{children}{error && <small className="field-error">{error}</small>}</label>;
}

function LoginPage() {
  const [email, setEmail] = useState('');
  const [passwordValue, setPasswordValue] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/auth/login', { method: 'POST', body: jsonBody({ email, password: passwordValue }) });
      navigate('/dashboard', { replace: true });
    } catch (reason) {
      setError(reason.message);
    } finally {
      setBusy(false);
    }
  };
  return <div className="login-page"><PublicHeader action={false} /><main className="login-main" id="main">
    <Link to="/" className="back-link"><ArrowLeft size={15} /> Back to inquiry form</Link>
    <section className="login-card"><div className="login-emblem"><LockKeyhole size={22} /></div><span className="section-kicker">TEAM ACCESS</span><h1>Welcome back.</h1><p>Sign in to keep inquiries moving.</p>
      {error && <div role="alert" className="notice notice-error"><CircleHelp size={18} />{error}</div>}
      <form onSubmit={submit}>
        <Field label="Work email"><input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@school.org" required /></Field>
        <Field label="Password"><input type="password" autoComplete="current-password" value={passwordValue} onChange={(event) => setPasswordValue(event.target.value)} placeholder="Enter your password" required /></Field>
        <button className="button button-primary login-submit" disabled={busy}>{busy ? <span className="spinner" /> : <LogIn size={16} />}{busy ? 'Signing in…' : 'Sign in to workspace'}</button>
      </form><div className="login-footnote"><ShieldCheck size={15} /> Protected staff workspace</div>
    </section>
  </main><footer className="site-footer login-footer"><span>Inquiry Desk</span><span>Staff access only</span></footer></div>;
}

function ProtectedRoute() {
  const [state, setState] = useState('checking');
  const [admin, setAdmin] = useState(null);
  const navigate = useNavigate();
  useEffect(() => {
    api('/auth/me').then((result) => { setAdmin(result.data); setState('ready'); }).catch(() => setState('signed-out'));
  }, []);
  useEffect(() => {
    const expire = () => { setState('signed-out'); navigate('/login', { replace: true }); };
    window.addEventListener('inquiry-session-expired', expire);
    return () => window.removeEventListener('inquiry-session-expired', expire);
  }, [navigate]);
  if (state === 'checking') return <div className="page-loading"><span className="spinner spinner-dark" /> Checking your session…</div>;
  if (state !== 'ready') return <Navigate to="/login" replace />;
  return <Dashboard admin={admin} />;
}

export function Dashboard({ admin }) {
  const [params, setParams] = useSearchParams();
  const [rows, setRows] = useState([]);
  const [stats, setStats] = useState({ total: 0, new: 0, in_progress: 0, resolved: 0 });
  const [admins, setAdmins] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pageSize: 20, total: 0, totalPages: 0 });
  const [query, setQuery] = useState(params.get('search') ?? '');
  const [selected, setSelected] = useState(null);
  const drawerVersion = useRef(0);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const navigate = useNavigate();
  const queryString = params.toString();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const search = new URLSearchParams(queryString);
      const [list, totals, adminList] = await Promise.all([
        api(`/inquiries?${search.toString()}`), api('/inquiries/stats'), api('/inquiries/assignable-admins'),
      ]);
      setRows(list.data);
      setMeta(list.meta);
      setStats(totals.data);
      setAdmins(adminList.data);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }, [queryString]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { setQuery(params.get('search') ?? ''); }, [params]);

  const setFilter = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    next.delete('page');
    setParams(next);
  };
  const submitSearch = (event) => {
    event.preventDefault();
    setFilter('search', query.trim());
  };

  const openDetails = async (id) => {
    const version = ++drawerVersion.current;
    try {
      const result = await api(`/inquiries/${id}`);
      if (drawerVersion.current === version) setSelected(result.data);
    }
    catch (error) { setMessage(error.message); }
  };

  const updateWorkflow = async (id, values) => {
    const version = drawerVersion.current;
    const result = await api(`/inquiries/${id}`, { method: 'PATCH', body: jsonBody(values) });
    const details = await api(`/inquiries/${id}`);
    if (drawerVersion.current === version) setSelected((current) => current?.id === id ? details.data : current);
    await load();
    return result.data;
  };

  const addNote = async (id, body) => {
    const version = drawerVersion.current;
    await api(`/inquiries/${id}/notes`, { method: 'POST', body: jsonBody({ body }) });
    const details = await api(`/inquiries/${id}`);
    if (drawerVersion.current === version) setSelected((current) => current?.id === id ? details.data : current);
    await load();
  };

  const logout = async () => {
    try { await api('/auth/logout', { method: 'POST' }); } finally { navigate('/login', { replace: true }); }
  };

  const exportCsv = async () => {
    try {
      const response = await api('/inquiries/export');
      const url = URL.createObjectURL(response);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'school-inquiries.csv';
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) { setMessage(error.message); }
  };

  const activeFilters = useMemo(() => ['category', 'userType', 'status'].filter((key) => params.get(key)), [params]);

  return <div className="dashboard-page"><a className="skip-link" href="#dashboard-content">Skip to inquiries</a>
    <header className="dash-header"><Brand /><nav className="dash-nav"><NavLink to="/dashboard" className="nav-item"><LayoutDashboard size={16} /> Workspace</NavLink></nav><div className="account-area"><span className="avatar">{admin.email.slice(0, 1).toUpperCase()}</span><span className="account-email">{admin.email}</span><button className="icon-button" title="Sign out" aria-label="Sign out" onClick={logout}><LogOut size={17} /></button></div></header>
    <main className="dashboard-main" id="dashboard-content">
      <div className="dashboard-title-row"><div><div className="eyebrow"><span className="eyebrow-dot" /> YOUR SCHOOL, IN ONE VIEW</div><h1>Inquiry workspace</h1><p>Keep every conversation moving forward.</p></div><button className="button button-secondary export-button" onClick={exportCsv}><ArrowDownToLine size={16} /> Export list</button></div>
      {message && <div role="status" className="notice notice-error dashboard-notice">{message}<button className="notice-close" aria-label="Dismiss message" onClick={() => setMessage('')}><X size={15} /></button></div>}
      <section className="stats-grid" aria-label="Inquiry totals">
        <StatCard label="All inquiries" value={stats.total} icon={MessageCircle} tone="ink" active={!params.get('status')} onClick={() => setFilter('status', '')} />
        <StatCard label="Need a first reply" value={stats.new} icon={Sparkles} tone="amber" active={params.get('status') === 'New'} onClick={() => setFilter('status', 'New')} />
        <StatCard label="In progress" value={stats.in_progress} icon={Clock3} tone="blue" active={params.get('status') === 'In Progress'} onClick={() => setFilter('status', 'In Progress')} />
        <StatCard label="Resolved" value={stats.resolved} icon={CheckCircle2} tone="green" active={params.get('status') === 'Resolved'} onClick={() => setFilter('status', 'Resolved')} />
      </section>
      <section className="inbox-card">
        <div className="inbox-heading"><div><h2>All conversations <span className="count-pill">{meta.total}</span></h2><p>Review new questions and follow up with families.</p></div><div className="inbox-caption"><UsersRound size={15} /> Staff workspace</div></div>
        <div className="toolbar"><form className="search-box" role="search" onSubmit={submitSearch}><Search size={16} /><input aria-label="Search by name or phone" placeholder="Search name or phone" value={query} onChange={(event) => setQuery(event.target.value)} /><button type="submit">Search</button></form>
          <div className="filter-controls"><FilterSelect label="Topic" value={params.get('category') ?? ''} options={categories} onChange={(value) => setFilter('category', value)} /><FilterSelect label="From" value={params.get('userType') ?? ''} options={userTypes} onChange={(value) => setFilter('userType', value)} /><FilterSelect label="Status" value={params.get('status') ?? ''} options={statuses} onChange={(value) => setFilter('status', value)} /></div>
        </div>
        {activeFilters.length > 0 && <div className="active-filter-row"><span>Filters:</span>{activeFilters.map((key) => <button key={key} className="filter-chip" onClick={() => setFilter(key, '')}>{params.get(key)} <X size={13} /></button>)}<button className="clear-filters" onClick={() => setParams(new URLSearchParams())}>Clear all</button></div>}
        <div className="table-wrap" aria-busy={loading}>
          <table><thead><tr><th>Inquiry</th><th>Contact</th><th>Topic</th><th>Received</th><th>Status</th><th><span className="sr-only">Open details</span></th></tr></thead>
            <tbody>{loading ? <tr><td colSpan="6"><div className="table-loading"><span className="spinner spinner-dark" /> Loading inquiries…</div></td></tr> : rows.length === 0 ? <tr><td colSpan="6"><div className="empty-state"><span className="empty-icon"><MessageSquareText size={22} /></span><strong>No inquiries found</strong><span>Try another search or clear your filters.</span></div></td></tr> : rows.map((item) => <tr key={item.id} onClick={() => openDetails(item.id)} className="inquiry-row" tabIndex={0} onKeyDown={(event) => { if (event.key === 'Enter') openDetails(item.id); }}>
              <td><div className="person-cell"><span className="person-avatar">{item.name.split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase()}</span><span><strong>{item.name}</strong><small>{item.userType}</small></span></div></td>
              <td><span className="contact-email">{item.email}</span><small className="contact-phone">{item.phone}</small></td>
              <td><span className="category-pill">{item.category}</span></td>
              <td><span className="date-cell">{formatDate(item.createdAt)}</span></td>
              <td><StatusBadge status={item.status} /></td>
              <td><button className="row-open" aria-label={`Open ${item.name} inquiry`} onClick={(event) => { event.stopPropagation(); openDetails(item.id); }}><ArrowUpRight size={16} /></button></td>
            </tr>)}</tbody>
          </table>
        </div>
        <div className="pagination"><span>Showing {rows.length ? (meta.page - 1) * meta.pageSize + 1 : 0}–{Math.min(meta.page * meta.pageSize, meta.total)} of {meta.total}</span><div><button className="page-button" disabled={meta.page <= 1 || loading} aria-label="Previous page" onClick={() => setFilter('page', String(meta.page - 1))}><ArrowLeft size={15} /></button><span className="page-number">{meta.page} <i>of</i> {Math.max(1, meta.totalPages)}</span><button className="page-button" disabled={meta.page >= meta.totalPages || loading} aria-label="Next page" onClick={() => setFilter('page', String(meta.page + 1))}><ArrowRight size={15} /></button></div></div>
      </section>
      <div className="dashboard-foot"><span><Check size={14} /> Changes save as you go</span><span>Inquiry Desk <i>·</i> {new Date().getFullYear()}</span></div>
    </main>
    {selected && <InquiryDrawer inquiry={selected} admins={admins} onClose={() => { drawerVersion.current += 1; setSelected(null); }} onUpdate={updateWorkflow} onAddNote={addNote} />}
  </div>;
}

function StatCard({ label, value, icon: Icon, tone, active, onClick }) {
  return <button className={`stat-card stat-${tone} ${active ? 'stat-active' : ''}`} onClick={onClick}><span className="stat-icon"><Icon size={18} /></span><span className="stat-copy"><small>{label}</small><strong>{value}</strong></span><ArrowUpRight className="stat-arrow" size={16} /></button>;
}

function FilterSelect({ label, value, options, onChange }) {
  return <label className="filter-select"><span className="sr-only">Filter by {label}</span><select value={value} onChange={(event) => onChange(event.target.value)}><option value="">{label}</option>{options.map((option) => <option key={option}>{option}</option>)}</select><ChevronDown size={14} /></label>;
}

function StatusBadge({ status }) {
  return <span className={`status-badge status-${status.toLowerCase().replace(' ', '-')}`}><span />{status}</span>;
}

function InquiryDrawer({ inquiry, admins, onClose, onUpdate, onAddNote }) {
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const saveNote = async (event) => {
    event.preventDefault();
    if (!note.trim()) return;
    setSaving(true);
    try { await onAddNote(inquiry.id, note.trim()); setNote(''); setError(''); }
    catch (reason) { setError(reason.message); }
    finally { setSaving(false); }
  };
  const patch = async (value) => {
    setSaving(true);
    try { await onUpdate(inquiry.id, value); setError(''); }
    catch (reason) { setError(reason.message); }
    finally { setSaving(false); }
  };
  useEffect(() => {
    const onKey = (event) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return <div className="drawer-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <aside className="details-drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
      <header className="drawer-header"><div><span className="section-kicker">INQUIRY DETAILS</span><h2 id="drawer-title">Conversation</h2></div><button className="icon-button" aria-label="Close inquiry details" onClick={onClose}><X size={19} /></button></header>
      <div className="drawer-scroll">
        {error && <div className="notice notice-error" role="alert">{error}</div>}
        <div className="drawer-person"><span className="person-avatar person-avatar-large">{inquiry.name.split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase()}</span><div><h3>{inquiry.name}</h3><span>{inquiry.userType} <i>·</i> {formatDate(inquiry.createdAt)}</span></div></div>
        <div className="drawer-message"><span className="section-kicker">MESSAGE</span><p>{inquiry.message}</p><div className="message-contact"><a href={`mailto:${inquiry.email}`}>{inquiry.email}</a><a href={`tel:${inquiry.phone}`}>{inquiry.phone}</a></div></div>
        <div className="workflow-box"><span className="section-kicker">WORKFLOW</span>
          <Field label="Status"><select value={inquiry.status} disabled={saving} onChange={(event) => patch({ status: event.target.value })}>{statuses.map((status) => <option key={status}>{status}</option>)}</select></Field>
          <Field label="Assigned to"><select value={inquiry.assignedAdminId ?? ''} disabled={saving} onChange={(event) => patch({ assignedAdminId: event.target.value || null })}><option value="">Unassigned</option>{admins.map((person) => <option value={person.id} key={person.id}>{person.email}</option>)}</select></Field>
          <Field label="Follow-up date"><input type="date" value={inquiry.followUpDate?.slice(0, 10) ?? ''} disabled={saving} onChange={(event) => patch({ followUpDate: event.target.value || null })} /></Field>
          <Field label="Follow-up outcome"><textarea rows={3} defaultValue={inquiry.followUpOutcome ?? ''} disabled={saving} onBlur={(event) => { if (event.target.value !== (inquiry.followUpOutcome ?? '')) patch({ followUpOutcome: event.target.value || null }); }} placeholder="Add a short update after you follow up…" /></Field>
        </div>
        <section className="drawer-section"><div className="drawer-section-title"><h3>Private notes</h3><span>{inquiry.notes.length}</span></div><form className="note-form" onSubmit={saveNote}><label className="sr-only" htmlFor="note-input">Add a private note</label><textarea id="note-input" rows={3} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Add context for your team…" maxLength={2000} /><button className="button button-secondary" disabled={saving || !note.trim()}><MessageSquareText size={15} /> Add note</button></form>
          {inquiry.notes.length ? <div className="note-list">{inquiry.notes.map((item) => <article className="note-item" key={item.id}><p>{item.body}</p><small>{item.adminEmail} <i>·</i> {formatDate(item.createdAt)}</small></article>)}</div> : <p className="quiet-empty">No notes yet. Only staff can see these.</p>}
        </section>
        <section className="drawer-section"><div className="drawer-section-title"><h3>Activity</h3><span>{inquiry.activities.length}</span></div><ol className="activity-list">{inquiry.activities.map((item) => <li key={item.id}><span className="activity-pin"><Clock3 size={13} /></span><div><strong>{item.summary}</strong><small>{item.adminEmail ? `${item.adminEmail} · ` : ''}{formatDate(item.createdAt)}</small></div></li>)}</ol></section>
      </div>
      <footer className="drawer-footer"><span><CalendarDays size={15} /> Updated {formatDate(inquiry.updatedAt)}</span><button className="button button-primary" onClick={onClose}>Done</button></footer>
    </aside>
  </div>;
}

function formatDate(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value));
}

export default function App() {
  return <><a className="skip-link" href="#main">Skip to main content</a><Routes>
    <Route path="/" element={<InquiryPage />} />
    <Route path="/login" element={<LoginPage />} />
    <Route path="/dashboard" element={<ProtectedRoute />} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></>;
}
