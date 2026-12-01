import { useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { Field } from './components';
import { groupApplications, JOB_GROUPS, type JobApplication, type JobGrouping } from '../shared/job-applications';

export default function JobApplicationsChart({ rows }: { rows: JobApplication[] }) {
  const [group, setGroup] = useState<JobGrouping>('applied_on');
  const [kind, setKind] = useState('bar');
  const points = groupApplications(rows, group);
  return <section className="panel job-graph" aria-label="Job applications graph">
    <div className="panel-heading"><h2>Application counts</h2><div className="inline">
      <Field label="Group applications by"><select value={group} onChange={e=>setGroup(e.target.value as JobGrouping)}>{Object.entries(JOB_GROUPS).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></Field>
      <Field label="Chart type"><select value={kind} onChange={e=>setKind(e.target.value)}><option value="bar">Bar chart</option><option value="line">Line chart</option></select></Field>
    </div></div>
    <p className="muted">One saved job entry counts as one application. The graph uses all entries matching the filters, including entries on other table pages.</p>
    <div className="job-chart" role="img" aria-label={`${kind === 'bar' ? 'Bar' : 'Line'} chart of ${rows.length} applications by ${JOB_GROUPS[group].toLowerCase()}`}>
      <ResponsiveContainer width="100%" height="100%">{kind === 'bar' ? <BarChart data={points} accessibilityLayer><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="name"/><YAxis allowDecimals={false}/><Tooltip/><Bar dataKey="count" name="Applications" fill="var(--deep)"/></BarChart> : <LineChart data={points} accessibilityLayer><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="name"/><YAxis allowDecimals={false}/><Tooltip/><Line type="linear" dataKey="count" name="Applications" stroke="var(--deep)" strokeWidth={2}/></LineChart>}</ResponsiveContainer>
    </div>
    <details><summary>Graph data</summary><div className="table-scroll"><table aria-label="Application graph data"><thead><tr><th>{JOB_GROUPS[group]}</th><th>Applications</th></tr></thead><tbody>{points.map(p=><tr key={p.name}><th scope="row">{p.name}</th><td>{p.count}</td></tr>)}</tbody></table></div></details>
  </section>;
}
