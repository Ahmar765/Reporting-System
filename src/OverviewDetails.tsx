import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { api, type Row } from './api';
import { Badge, Empty } from './components';
import WhatsAppReminder from './WhatsAppReminder';

type Props = { data: Row; filters: Row; onBack: () => void; onViewReports: (userId: number) => void; onOpenReport: (id: number) => void };

export function ActiveTeamMembers({ data, filters, onBack, onViewReports }: Props) {
  const users = data.users.filter((user: Row) => user.access === 'employee' && user.active === 1 && (!filters.user.length || filters.user.includes(String(user.id))) && (!filters.role.length || filters.role.includes(String(user.role_id))));
  return <><div className="section-intro"><div><h1>Active team members</h1><p>{users.length} active employees matching the selected employee and role filters.</p></div><button type="button" className="secondary" onClick={onBack}><ArrowLeft size={16} />Back to overview</button></div><section className="panel">{users.length ? <div className="table-scroll"><table aria-label="Active team members"><thead><tr><th>Team member</th><th>Role</th><th>Email</th><th>Reports</th></tr></thead><tbody>{users.map((user: Row) => <tr key={user.id}><td><strong>{user.name}</strong><small>{user.employee_code}</small></td><td>{user.role_name}</td><td>{user.email}</td><td><button type="button" className="text-button" onClick={() => onViewReports(user.id)}>View reports</button></td></tr>)}</tbody></table></div> : <Empty title="No active team members match" text="Adjust the employee or role filters to see other team members." />}</section></>;
}

export function OverdueReports({ filters, onBack, onOpenReport }: Props) {
  const query = new URLSearchParams(Object.entries(filters).map(([key, value]) => [key, String(value)]).filter(([, value]) => value !== '')).toString();
  const [result, setResult] = useState<Row | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [pagination, setPagination] = useState({ query: '', page: 1 });
  const page = pagination.query === query ? pagination.page : 1;
  useEffect(() => {
    let active = true;
    setResult(null); setError('');
    void api('/analytics?' + query).then(value => { if (active) setResult(value); }).catch(e => { if (active) setError((e as Error).message); });
    return () => { active = false; };
  }, [query, retry]);
  const rows: Row[] = (result?.results || []).flatMap((employee: Row) => employee.missing.map((missing: Row) => ({ userId: employee.user.id, name: employee.user.name, role: employee.role_name, date: missing.date, draft: employee.reports.find((report: Row) => report.date === missing.date && report.status === 'draft') }))).sort((a: Row, b: Row) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));
  return <><div className="section-intro"><div><h1>Overdue reports</h1><p>Employee reports that were not submitted by their deadline in the selected period.</p></div><button type="button" className="secondary" onClick={onBack}><ArrowLeft size={16} />Back to overview</button></div><section className="panel"><div className="panel-heading"><h2>Reports needing attention</h2>{result && <span className="muted">{rows.length} overdue</span>}</div>{error ? <div className="error" role="alert">{error}<button type="button" onClick={() => setRetry(value => value + 1)}>Retry</button></div> : !result ? <div className="skeleton" aria-busy="true"><div /></div> : rows.length ? <><div className="table-scroll"><table aria-label="Overdue employee reports"><thead><tr><th>Team member</th><th>Reporting date</th><th>Status</th><th>Report</th><th>Notify</th></tr></thead><tbody>{rows.slice((page - 1) * 20, page * 20).map(row => <tr key={row.userId + ':' + row.date}><td><strong>{row.name}</strong><small>{row.role}</small></td><td>{row.date}</td><td><Badge status="overdue" /></td><td>{row.draft ? <button type="button" className="text-button" onClick={() => onOpenReport(row.draft.id)}>Open draft</button> : 'Not submitted'}</td><td><WhatsAppReminder name={row.name} date={row.date} /></td></tr>)}</tbody></table></div>{rows.length > 20 && <div className="pagination"><span>Page {page} of {Math.ceil(rows.length / 20)}</span><button type="button" disabled={page === 1} onClick={() => setPagination({ query, page: page - 1 })}>Previous</button><button type="button" disabled={page * 20 >= rows.length} onClick={() => setPagination({ query, page: page + 1 })}>Next</button></div>}</> : <Empty title="No overdue reports" text="There are no overdue employee reports for the selected filters." />}</section></>;
}
