import { useEffect, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { api, localDate, timestamp, type Row } from './api';
import { Badge, Empty } from './components';
import './overview-reports.css';
import ReportCategories from './ReportCategories';

export default function OverviewReports({ data, filters, onOpen }: { data: Row; filters: Row; onOpen: (id: number) => void }) {
  const timezone = data.settings.timezone || data.user.timezone;
  const [today, setToday] = useState(() => localDate(timezone));
  useEffect(() => {
    const update = () => setToday(localDate(timezone));
    update();
    const timer = window.setInterval(update, 60000);
    window.addEventListener('focus', update);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', update); };
  }, [timezone]);
  const yesterday = new Date(Date.parse(today + 'T12:00:00Z') - 86400000).toISOString().slice(0, 10);
  const employeeIds = data.users.filter((user: Row) => user.access === 'employee').map((user: Row) => String(user.id));
  const hasEmployees = employeeIds.length > 0;
  const query = new URLSearchParams(Object.entries({ ...filters, start: yesterday, end: today, user: filters.user?.length ? filters.user : employeeIds }).map(([key, value]) => [key, String(value)]).filter(([, value]) => value !== '')).toString();
  const [pagination, setPagination] = useState({ query: '', page: 1 });
  const page = pagination.query === query ? pagination.page : 1;
  const [result, setResult] = useState<Row | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setResult(null); setError('');
    if (!hasEmployees) { setResult({ rows: [], total: 0 }); return; }
    void api('/reports?' + query + '&page=' + page).then(value => { if (active) setResult(value); }).catch(e => { if (active) setError((e as Error).message); });
    return () => { active = false; };
  }, [query, page, retry, hasEmployees]);
  const dates: Record<string, Row[]> = {};
  for (const report of result?.rows || []) (dates[report.date] ||= []).push(report);
  return <section className="panel overview-reports" aria-labelledby="overview-reports-heading"><div className="panel-heading"><div><h2 id="overview-reports-heading">Employee daily reports</h2><p>Today and yesterday. Open a report to review the daily work.</p></div>{result && <span className="muted">{result.total} {result.total === 1 ? 'report' : 'reports'}</span>}</div>
    {error ? <div className="error" role="alert">{error}<button type="button" onClick={() => setRetry(value => value + 1)}>Retry</button></div> : !result ? <div className="skeleton" aria-busy="true" aria-label="Loading employee reports"><div /></div> : result.rows.length ? <><div className="overview-report-days">{Object.entries(dates).map(([date, reports]) => <div className="overview-report-day" key={date}><h3>{date === today ? 'Today' : 'Yesterday'} · {date}</h3><div className="overview-report-cards">{reports.map(report => <a key={report.id} className="overview-report-card" href={'/reports/' + report.id} aria-label={`Open report ${report.date} by ${report.name}`} onClick={event => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault(); onOpen(report.id);
    }}><div className="overview-report-card-heading"><strong>{report.name}</strong><ArrowUpRight size={18} aria-hidden="true" /></div><Badge status={report.status} /><ReportCategories names={(report.categories || []).map((category: Row) => category.name)} /><small>{report.submitted_at ? 'Submitted ' + timestamp(report.submitted_at, data.user.timezone) : 'Not submitted yet'}</small></a>)}</div></div>)}</div>{result.total > 20 && <div className="pagination"><span>Page {page} of {Math.ceil(result.total / 20)}</span><button type="button" disabled={page === 1} onClick={() => setPagination({ query, page: page - 1 })}>Previous</button><button type="button" disabled={page * 20 >= result.total} onClick={() => setPagination({ query, page: page + 1 })}>Next</button></div>}</> : <Empty title="No employee reports for today or yesterday" text="Reports for these two days will appear here as employees save them." />}
  </section>;
}
