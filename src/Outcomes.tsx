import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { api, number, type Row } from './api';
import { Empty } from './components';

export default function Outcomes({ filters, onBack }: { filters: Row; onBack: () => void }) {
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => String(value)).map(([key, value]) => [key, String(value)])).toString();
  const [data, setData] = useState<Row | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [pagination, setPagination] = useState({ query: '', page: 1 });
  const page = pagination.query === query ? pagination.page : 1;
  useEffect(() => {
    let active = true;
    setData(null); setError('');
    void api('/analytics?' + query).then(value => { if (active) setData(value); }).catch(error => { if (active) setError((error as Error).message); });
    return () => { active = false; };
  }, [query, retry]);
  const rows: Row[] = (data?.results || []).flatMap((result: Row) => result.outcomes.map((outcome: Row) => ({ ...outcome, employee: result.user.name, userId: result.user.id })));
  return <><div className="section-intro"><div><h1>Outcomes that matter</h1><p>All recorded outcomes for the selected reporting period and filters.</p></div><button type="button" className="secondary" onClick={onBack}><ArrowLeft size={16} />Back to overview</button></div><section className="panel">{error ? <div className="error" role="alert">{error}<button type="button" onClick={() => setRetry(value => value + 1)}>Retry</button></div> : !data ? <div className="skeleton" aria-busy="true" aria-label="Loading outcomes"><div /></div> : rows.length ? <><div className="panel-heading"><h2>All outcomes</h2><span className="muted">{rows.length} outcomes</span></div><div className="table-scroll"><table aria-label="All outcomes"><thead><tr><th>Team member</th><th>Outcome</th><th>Category</th><th>Result</th><th>Unit</th></tr></thead><tbody>{rows.slice((page - 1) * 20, page * 20).map((row, index) => <tr key={row.userId + ':' + index}><td>{row.employee}</td><td>{row.name}</td><td>{row.category}</td><td>{number(row.actual)}</td><td>{row.unit}</td></tr>)}</tbody></table></div>{rows.length > 20 && <div className="pagination"><span>Page {page} of {Math.ceil(rows.length / 20)}</span><button type="button" disabled={page === 1} onClick={() => setPagination({ query, page: page - 1 })}>Previous</button><button type="button" disabled={page * 20 >= rows.length} onClick={() => setPagination({ query, page: page + 1 })}>Next</button></div>}</> : <Empty title="No outcomes recorded" text="Try another reporting period or adjust the filters." />}</section></>;
}
