import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LayoutDashboard, FileText, Users, Download, Bell, Settings2, LogOut, Menu, Plus, ChevronRight, ArrowRight, Leaf, CalendarDays, FileSpreadsheet, KeyRound, X, Mail } from 'lucide-react';
import { api, localDate, type Row } from './api';
import { Field } from './components';
import './styles.css';
import './brand.css';
import './compact-layout.css';
import './filter-select.css';
import { workspaceAccountName } from '../shared/account-visibility';
import useMailboxNotifications from './useMailboxNotifications';
import MailArrival from './MailArrival';
import PwaControls, { usePwa } from './PwaControls';
// Load page styles in a fixed order so lazy navigation cannot change the cascade.
import './category-input-fields.css';
import './linkedin-entry.css';
import './mailbox.css';
import './mail-search.css';
import './job-applications.css';
import './overview-reports.css';
import './compact-report.css';
import './report-categories.css';
import './upwork-entry.css';
import './whatsapp-reminder.css';
import './responsive.css';
import './workspace-polish.css';
import CommandMenu from './CommandMenu';
import ReportFilters from './ReportFilters';

const Dashboard = lazy(() => import('./Dashboard'));
const UploadedInsights = lazy(() => import('./UploadedInsights'));
const ReportEditor = lazy(() => import('./ReportEditor'));
const Reports = lazy(() => import('./Reports'));
const Team = lazy(() => import('./Management').then(module => ({ default: module.Team })));
const Settings = lazy(() => import('./Workspace').then(module => ({ default: module.Settings })));
const Exports = lazy(() => import('./Workspace').then(module => ({ default: module.Exports })));
const Notifications = lazy(() => import('./Workspace').then(module => ({ default: module.Notifications })));
const Passwords = lazy(() => import('./Passwords'));
const JobApplications = lazy(() => import('./JobApplications'));
const Mailbox = lazy(() => import('./Mailbox'));
const Outcomes = lazy(() => import('./Outcomes'));
const ActiveTeamMembers = lazy(() => import('./OverviewDetails').then(module => ({ default: module.ActiveTeamMembers })));
const OverdueReports = lazy(() => import('./OverviewDetails').then(module => ({ default: module.OverdueReports })));
const routeFromLocation = () => {
  const parts = window.location.pathname.split('/').filter(Boolean);
  if (parts[0] === 'audit' || parts[0] === 'crm') {
    window.history.replaceState({}, '', '/overview');
    return { page: 'dashboard', reportId: null as number | null };
  }
  if (parts[0] === 'reports' && parts[1] === 'new') return { page: 'editor', reportId: null as number | null };
  if (parts[0] === 'reports' && /^\d+$/.test(parts[1] || '')) return { page: 'editor', reportId: Number(parts[1]) };
  const aliases: Record<string,string> = { overview: 'dashboard' };
  const raw = aliases[parts[0] || 'overview'] || parts[0] || 'dashboard';
  const pages = ['dashboard','outcomes','reports','submitted-reports','active-team-members','overdue-reports','jobs','team','uploads','summaries','exports','mail','passwords','notifications','settings'];
  return { page: pages.includes(raw) ? raw : 'dashboard', reportId: null as number | null };
};
function Login({
  onLogin
}: {
  onLogin: () => Promise<void>;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  return <div className="login"><section className="login-story"><a className="brand" href="/"><img className="brand-logo" src="/aibit-logo.png" alt="" /><span className="brand-wordmark">Aibit BD Reporting</span></a><span className="eyebrow">BUSINESS DEVELOPMENT WORKSPACE</span><h1>Great teams find<br />their rhythm.</h1><p>A shared place for daily progress, thoughtful feedback, and meaningful growth.</p><div className="login-art" aria-hidden="true"><div /><div /><div /><div /><div /><div /><span>Small steps.<br /><b>Visible progress.</b></span></div><footer>Clarity for your team. Context for every result.</footer></section><section className="login-form"><div><a className="brand login-mobile-brand" href="/"><img className="brand-logo" src="/aibit-logo.png" alt="" /><span className="brand-wordmark">Aibit BD Reporting</span></a><span className="eyebrow">WELCOME TO AIBIT BD REPORTING</span><h2>Good work starts here.</h2><p>Sign in to your team workspace.</p><form onSubmit={async e => {
          e.preventDefault();
          setBusy(true);
          setError('');
          try {
            await api('/auth/login', {
              email,
              password
            });
            setPassword('');
            await onLogin();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}>{error && <p className="error" role="alert">{error}</p>}<Field label="Work email"><input required autoComplete="username" type="email" placeholder="you@company.com" value={email} onChange={e => setEmail(e.target.value)} /></Field><div className="field"><label htmlFor="login-password">Password</label><div className="password-input"><input id="login-password" required autoComplete="current-password" type={showPassword ? "text" : "password"} value={password} onChange={e => setPassword(e.target.value)} /><button type="button" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)}>{showPassword ? "Hide" : "Show"}</button></div></div><button disabled={busy} className="primary">{busy ? 'Signing in…' : 'Sign in to workspace'}<ArrowRight size={17} /></button></form><p className="login-help">Need an account or password reset? Contact your workspace administrator.</p></div></section></div>;
}
function App() {
  const [data, setData] = useState<Row | null>(null);
  const mailNotifications = useMailboxNotifications(data?.user.id);
  const pwa = usePwa();
  const [ready, setReady] = useState(false);
  const [route, setRoute] = useState(routeFromLocation);
  const { page, reportId } = route;
  const [dirty, setDirty] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [narrow, setNarrow] = useState(() => window.matchMedia('(max-width: 1100px)').matches);
  const [message, setMessage] = useState('');
  const [globalError, setGlobalError] = useState('');
  const sidebar = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>();
  const [preset, setPreset] = useState('month');
  const today = localDate();
  const [filters, setFilters] = useState<Row>({
    start: today.slice(0, 7) + '-01',
    end: today,
    user: [] as string[],
    role: [] as string[],
    category: [] as string[],
    status: [] as string[]
  });
  const toast = (m: string) => {
    clearTimeout(toastTimer.current);
    setMessage(m);
    toastTimer.current = setTimeout(() => setMessage(''), 7000);
  };
  useEffect(() => () => clearTimeout(toastTimer.current), []);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 1100px)');
    const update = () => { setNarrow(media.matches); if (!media.matches) setMobile(false); };
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    if (!mobile) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    sidebar.current?.querySelector<HTMLButtonElement>('.mobile-nav-close')?.focus();
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setMobile(false); return; }
      if (event.key !== 'Tab') return;
      const controls = Array.from(sidebar.current?.querySelectorAll<HTMLElement>('a[href], button:not(:disabled)') || []).filter(element => element.getClientRects().length > 0);
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    window.addEventListener('keydown', keyboard);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', keyboard);
      menuButton.current?.focus();
    };
  }, [mobile]);
  const refresh = async () => {
    const result = await api('/bootstrap');
    setGlobalError('');
    setData(result);
  };
  useEffect(() => {
    api('/auth/me').then(refresh).catch(e => {
      if (e.message !== 'Please sign in.') setGlobalError(e.message);
    }).finally(() => setReady(true));
  }, []);
  useEffect(() => {
    const sync = () => { setRoute(routeFromLocation()); setDirty(false); };
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);
  const navigate = (next: string, id: number | null = null) => {
    if (dirty && !confirm('Leave this page with unsaved changes? Save your work first to keep your edits.')) return;
    if (next === 'editor') void refresh().catch(e => toast((e as Error).message));
    setDirty(false);
    const path = next === 'editor' ? (id ? `/reports/${id}` : '/reports/new') : `/${next === 'dashboard' ? 'overview' : next}`;
    if (window.location.pathname !== path) window.history.pushState({}, '', path);
    setRoute({ page: next, reportId: id });
    setMobile(false);
    window.scrollTo(0, 0);
    requestAnimationFrame(() => document.getElementById('main')?.focus({ preventScroll: true }));
  };
  const selectPeriod = (value: string) => {
    setPreset(value);
    if (value === 'custom') return;
    const end = localDate(data?.settings.timezone);
    const d = new Date(end + 'T12:00:00Z');
    let start = end;
    if (value === 'week') {
      d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
      start = d.toISOString().slice(0, 10);
    }
    if (value === 'month') start = end.slice(0, 7) + '-01';
    if (value === 'previous') {
      d.setUTCDate(0);
      start = d.toISOString().slice(0, 7) + '-01';
      setFilters(f => ({
        ...f,
        start,
        end: d.toISOString().slice(0, 10)
      }));
      return;
    }
    setFilters(f => ({
      ...f,
      start,
      end
    }));
  };
  if (!ready) return <div className="boot" role="status"><Leaf />Opening your workspace…</div>;
  if (!data) return <>{globalError && <div className="error">{globalError}</div>}<Login onLogin={refresh} /></>;
  const admin = data.user.access === 'admin';
  const canSeeJobs = admin || data.categories.some((c: Row) => /\b(upwork|fiverr?)\b/i.test(c.name));
  const navigation = [{
    id: 'dashboard',
    label: admin ? 'Team overview' : 'My overview',
    icon: LayoutDashboard
  }, {
    id: 'reports',
    label: 'Daily reports',
    icon: FileText
  }, {
    id: 'mail',
    label: 'Mailbox',
    icon: Mail
  }, ...(canSeeJobs ? [{
    id: 'jobs',
    label: admin ? 'Job applications' : 'My bids',
    icon: FileSpreadsheet
  }] : []), ...(admin ? [{
    id: 'team',
    label: 'Team members',
    icon: Users
  }, {
    id: 'uploads',
    label: 'Uploaded files',
    icon: FileSpreadsheet
  }] : []), {
    id: 'summaries',
    label: 'Weekly & monthly',
    icon: CalendarDays
  }, {
    id: 'exports',
    label: 'Reports & exports',
    icon: Download
  }];
  const utility = [{
    id: 'passwords',
    label: 'Passwords',
    icon: KeyRound
  }, {
    id: 'notifications',
    label: 'Notifications',
    icon: Bell
  }, {
    id: 'settings',
    label: 'Settings',
    icon: Settings2
  }];
  const label = [...navigation, ...utility].find(n => n.id === page)?.label || ({ 'active-team-members': 'Active team members', 'submitted-reports': 'Submitted reports', 'overdue-reports': 'Overdue reports', outcomes: 'Outcomes that matter' } as Record<string,string>)[page] || 'Daily report';
  const showFilters = ['dashboard', 'outcomes', 'summaries', 'reports', 'submitted-reports', 'active-team-members', 'overdue-reports', 'exports'].includes(page);
  return <div className="app-shell"><a className="skip-link" href="#main">Skip to content</a>{mobile && <button className="sidebar-backdrop" aria-label="Close navigation" onClick={() => setMobile(false)} />}<aside {...(narrow && !mobile ? { inert: "" } : {})} ref={sidebar} id="workspace-navigation" role={mobile ? "dialog" : undefined} aria-modal={mobile || undefined} aria-label={mobile ? "Workspace navigation" : undefined} className={'sidebar ' + (mobile ? 'open' : '')}><a className="brand" href="#" onClick={e => {
        e.preventDefault();
        navigate('dashboard');
      }}><img className="brand-logo" src="/aibit-logo.png" alt="" /><span className="brand-wordmark">Aibit BD Reporting</span></a><div className="workspace-label"><span>BD</span><div><strong>BD Team Workspace</strong><small>Reporting & performance</small></div></div><button type="button" className="icon-button mobile-nav-close" aria-label="Close navigation" onClick={() => setMobile(false)}><X size={20} /></button><span className="nav-label">WORKSPACE</span><nav aria-label="Workspace">{navigation.map(({
          id,
          label,
          icon: Icon
          }) => <button key={id} className={page === id ? 'active' : ''} aria-current={page === id ? 'page' : undefined} onClick={() => navigate(id)}><Icon size={18} />{label}{id === 'mail' && mailNotifications.unread > 0 && <span className="count">{mailNotifications.unread}</span>}{page === id && <span className="nav-active-dot" />}</button>)}</nav><div className="sidebar-bottom"><nav aria-label="Account">{utility.map(({
            id,
            label,
            icon: Icon
          }) => <button key={id} className={page === id ? 'active' : ''} aria-current={page === id ? 'page' : undefined} onClick={() => navigate(id)}><Icon size={18} />{label}{id === 'notifications' && data.unread > 0 && <span className="count">{data.unread}</span>}</button>)}<PwaControls state={pwa} /></nav><div className="account"><span className="avatar">{workspaceAccountName(data.user).slice(0, 1)}</span><div><strong>{workspaceAccountName(data.user)}</strong><small>{admin ? 'Administrator' : data.user.role_name}</small></div><button aria-label="Sign out" className="icon-button" onClick={async () => {
            if (dirty && !confirm('Sign out with unsaved report changes?')) return;
            try {
              await api('/auth/logout', {});
              setData(null);
              setDirty(false);
            } catch (e) {
              toast((e as Error).message);
            }
          }}><LogOut size={16} /></button></div></div></aside><div className="workspace" {...(mobile ? { inert: "" } : {})}><header className="topbar"><button ref={menuButton} className="mobile-menu icon-button" aria-label="Open navigation" aria-expanded={mobile} aria-controls="workspace-navigation" onClick={() => setMobile(true)}><Menu size={22} /></button><div className="breadcrumb">Workspace<ChevronRight size={14} /><strong>{label}</strong></div><div className="topbar-right"><CommandMenu commands={[...navigation, ...utility, ...(!admin ? [{ id: "editor", label: "New daily report", icon: Plus, keywords: "create write submit" }] : [])]} onNavigate={navigate} /><button type="button" className="icon-button mail-header-button" aria-label={`Open mailbox${mailNotifications.unread ? `, ${mailNotifications.unread} unread` : ''}`} onClick={() => navigate('mail')}><Mail size={19} />{mailNotifications.unread > 0 && <span className="mail-unread-badge">{mailNotifications.unread > 99 ? '99+' : mailNotifications.unread}</span>}</button><button className="text-button password-shortcut" onClick={() => navigate('passwords')}><KeyRound size={17} />Password</button><span className="timezone">{data.settings.timezone}</span><button className="icon-button notification-button" aria-label="Open notifications" onClick={() => navigate('notifications')}><Bell size={19} />{data.unread > 0 && <i />}</button><button type="button" className="avatar small-avatar profile-shortcut" aria-label="Open profile settings" title="Profile settings" onClick={() => navigate('settings')}>{workspaceAccountName(data.user)[0]}</button></div></header><main id="main" tabIndex={-1}><div className="page-topline"><span>{new Intl.DateTimeFormat('en-GB', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
              timeZone: data.settings.timezone
            }).format(new Date())}</span>{!admin && <button className="text-button" onClick={() => navigate('editor')}><Plus size={15} />New daily report</button>}</div>{showFilters && <ReportFilters data={data} filters={filters} setFilters={setFilters} preset={preset} selectPeriod={selectPeriod} setPreset={setPreset} />}
 <Suspense fallback={<div className="skeleton" role="status" aria-label="Loading workspace page"><div /><div /><div /></div>}>{page === 'active-team-members' && admin && <ActiveTeamMembers data={data} filters={filters} onBack={() => navigate('dashboard')} onViewReports={id => { setFilters({ ...filters, user: [String(id)] }); navigate('reports'); }} onOpenReport={id => navigate('editor', id)} />}{page === 'overdue-reports' && admin && <OverdueReports data={data} filters={filters} onBack={() => navigate('dashboard')} onViewReports={id => { setFilters({ ...filters, user: [String(id)] }); navigate('reports'); }} onOpenReport={id => navigate('editor', id)} />}{page === 'outcomes' && <Outcomes filters={filters} onBack={() => navigate('dashboard')} />}{page === 'mail' && <Mailbox notifications={mailNotifications} onDirty={setDirty} />}{page === 'jobs' && canSeeJobs && <JobApplications data={data} onOpen={id => navigate('editor', id)} />}{(page === 'dashboard' || page === 'summaries') && <Dashboard onCreate={() => navigate("editor")} key={page} onViewOutcomes={() => navigate('outcomes')} onMetric={kind => { if (kind === 'team') { void refresh().catch(e => toast((e as Error).message)); navigate('active-team-members'); } else navigate(kind === 'submitted' ? 'submitted-reports' : 'overdue-reports'); }} onOpenReport={id => navigate('editor', id)} showDailyReports={page === 'dashboard'} data={data} filters={filters} onSelect={id => setFilters({
          ...filters,
              user: [String(id)]
        })} toast={toast} />}{(page === 'reports' || page === 'submitted-reports') && <Reports key={page} submittedOnly={page === 'submitted-reports'} filters={filters} onOpen={id => navigate('editor', id)} onCreate={() => navigate('editor')} canCreate={!admin && page === 'reports'} />}{page === 'editor' && <ReportEditor key={reportId || 'new'} data={data} reportId={reportId} onBack={() => navigate('reports')} onDirty={setDirty} toast={toast} />}{page === 'team' && admin && <Team data={data} refresh={refresh} toast={toast} />}{page === 'uploads' && admin && <UploadedInsights data={data} filters={filters} />}{page === 'passwords' && <Passwords data={data} />}{page === 'settings' && <Settings data={data} refresh={refresh} toast={toast} />}{page === 'exports' && <Exports filters={filters} />}{page === 'notifications' && <Notifications data={data} refresh={refresh} toast={toast} />}</Suspense><footer className="page-footer"><span>Aibit BD Reporting</span><span>Every metric has context. Every person has a role.</span></footer></main></div><MailArrival notifications={mailNotifications} onOpen={() => navigate('mail')} />{message && <div className="toast" role="status">{message}<button aria-label="Dismiss notification" onClick={() => setMessage('')}><X size={16} /></button></div>}</div>;
}
class ErrorBoundary extends React.Component<{
  children: React.ReactNode;
}, {
  error: boolean;
}> {
  state = {
    error: false
  };
  static getDerivedStateFromError() {
    return {
      error: true
    };
  }
  render() {
    return this.state.error ? <div className="boot" role="alert"><h1>Unable to display this page.</h1><p>Reload to reconnect to your workspace.</p><button onClick={() => window.location.reload()}>Reload</button></div> : this.props.children;
  }
}
createRoot(document.getElementById('root')!).render(<ErrorBoundary><App /></ErrorBoundary>);
