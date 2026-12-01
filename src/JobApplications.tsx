import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { api, localDate, type Row } from './api';
import { Field, Empty, Badge } from './components';
import { UPWORK_FIELDS, upworkExportValues } from '../shared/upwork-entry';
import type { JobApplication } from '../shared/job-applications';
import { activityStatusLabel } from '../shared/activity-status';
import JobApplicationsChart from './JobApplicationsChart';
import './job-applications.css';
import JobFollowupDialog from './JobFollowupDialog';
import { FilterSelect } from './FilterSelect';

export default function JobApplications({ data, onOpen }: {data: Row; onOpen:(id:number)=>void}) {
  const today = localDate(data.settings.timezone);
  const [start,setStart]=useState(today.slice(0,7)+'-01'),[end,setEnd]=useState(today);
  const [rows,setRows]=useState<JobApplication[]>([]),[error,setError]=useState(''),[loading,setLoading]=useState(true);
  const [reload,setReload]=useState(0),[platform,setPlatform]=useState<string[]>([]),[employee,setEmployee]=useState<string[]>([]),[search,setSearch]=useState(''),[reportState,setReportState]=useState<string[]>([]);
  const [view,setView]=useState('table'),[page,setPage]=useState(1);
  const [status,setStatus]=useState<string[]>([]);
  const admin=data.user.access==='admin';
  const [editing,setEditing]=useState<{job:JobApplication;refundOnly:boolean}|null>(null),[message,setMessage]=useState('');
  useEffect(()=>{const refresh=()=>{if(!document.hidden&&!editing)setReload(n=>n+1);};const timer=setInterval(refresh,30000);window.addEventListener('focus',refresh);return()=>{clearInterval(timer);window.removeEventListener('focus',refresh);};},[editing]);
  useEffect(()=>{
    let active=true;
    if (!start || !end || start>end) {setError('Choose a valid applied-date range.');setLoading(false);return;}
    setLoading(true);setError('');
    api('/job-applications?'+new URLSearchParams({start,end})).then(result=>{if(active)setRows(result.rows);}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[start,end,reload]);
  useEffect(()=>setPage(1),[start,end,platform.join(','),employee.join(','),search,reportState.join(','),status.join(',')]);
  const filtered=rows.filter(r=>(!platform.length||platform.includes(r.platform))&&(!employee.length||employee.includes(String(r.user_id)))&&(!reportState.length||reportState.includes(r.report_status))&&(!status.length||status.includes(r.status))&&(!search||[r.job_post_title,...r.links,r.employee,r.profile,r.country,r.comments,r.status_label].join(' ').toLowerCase().includes(search.toLowerCase().trim())));
  const pages=Math.max(1,Math.ceil(filtered.length/25)),current=Math.min(page,pages);
  const people=[...new Map(rows.map(r=>[r.user_id,{id:r.user_id,name:r.employee}])).values()].sort((a,b)=>a.name.localeCompare(b.name));
  return <div className="job-applications">{message&&<p className="notice" role="status">{message}</p>}{editing&&<JobFollowupDialog job={editing.job} refundOnly={editing.refundOnly} onClose={()=>setEditing(null)} onSaved={()=>{setEditing(null);setMessage('Bid update saved.');setReload(n=>n+1);}}/>}<div className="section-intro"><div><span className="eyebrow">PLATFORM APPLICATIONS</span><h1>{admin?'Job applications':'My bids'}</h1><p>{admin?'Review Upwork and Fiverr work across the team.':'Review your own Upwork and Fiverr bids and update their follow-ups.'}</p></div><button type="button" className="secondary" onClick={()=>setReload(n=>n+1)} disabled={loading}><RefreshCw size={16}/>Refresh jobs</button></div>
    {!admin&&<p className="notice">Use Update bid beside a job title to change View, View Date, Lead, Meeting Date or Status after applying. You can update these follow-ups after submitting your daily report.</p>}<section className="filterbar job-filterbar" aria-label="Job application filters">
      <FilterSelect label="Platform" allLabel="All platforms" value={platform} options={['Upwork','Fiverr'].map(value=>({value,label:value}))} onChange={setPlatform}/>
      {admin && <FilterSelect label="Employee" allLabel="All employees" value={employee} options={people.map(p=>({value:String(p.id),label:p.name}))} onChange={setEmployee}/>}
      <FilterSelect label="Report state" allLabel="All saved reports" value={reportState} options={['draft','submitted','reviewed','approved','correction_requested','corrected'].map(value=>({value,label:value.replaceAll('_',' ')}))} onChange={setReportState}/>
      <FilterSelect label="Application status" allLabel="All statuses" value={status} options={[...new Set(rows.map(r=>r.status))].sort().map(value=>({value,label:activityStatusLabel(value)}))} onChange={setStatus}/>
      <div className="job-date-filter-row"><Field label="Applied from"><input type="date" value={start} max={end||undefined} onChange={e=>setStart(e.target.value)}/></Field><Field label="Applied through"><input type="date" value={end} min={start||undefined} onChange={e=>setEnd(e.target.value)}/></Field><Field label="Search jobs"><input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Title, link, employee or status"/></Field></div>
    </section>
    <p className="muted small">Applied date is the daily report's working date. Drafts are labelled separately. A dash means that detail was not recorded; Fiverr entries show their saved activity details and links.</p>
    <div className="panel-heading"><strong>{loading?'Loading jobs…':`${filtered.length} job applications`}</strong><div className="inline" role="group" aria-label="Application view"><button type="button" aria-pressed={view==='table'} onClick={()=>setView('table')}>Table</button><button type="button" aria-pressed={view==='graph'} onClick={()=>setView('graph')}>Graph</button></div></div>
    {error?<div className="error" role="alert">{error}</div>:loading?<div className="skeleton" aria-busy="true"><div/><div/></div>:!filtered.length?<Empty title="No job applications" text="Saved Upwork and Fiverr activity entries will appear here. Try a different date range or filter."/>:view==='graph'?<JobApplicationsChart rows={filtered}/>:<section className="panel">
      <div className="table-scroll job-table-scroll" tabIndex={0} role="region" aria-label="Job applications table"><table><caption className="sr-only">Saved Upwork and Fiverr jobs, one row per activity</caption><thead><tr>{!admin&&<th className="job-bid-action">Update bid</th>}<th>Job title / link</th><th>Applied date</th><th>Employee</th><th>Platform</th><th>Job links</th><th>Payment model</th><th>Price ($)</th><th>Profile</th><th>Boost</th><th>Boost refund</th><th>Connects</th><th>Country</th><th>Cover Letter</th><th>Status</th><th>View</th><th>View Date</th><th>Lead</th><th>Meeting Date</th><th>Comments</th><th>Description</th><th>Outcome</th><th>Notes</th><th>Report state</th><th>Report</th></tr></thead><tbody>{filtered.slice((current-1)*25,current*25).map(r=>{
        const values=Object.fromEntries(UPWORK_FIELDS.map(([key],i)=>[key,upworkExportValues(r)[i]]));
        const text=(value:string)=><div className="job-long-text">{value?<details><summary>Read text</summary><p>{value}</p></details>:'—'}</div>;
        return <tr key={r.key}>{!admin&&<td className="job-bid-action">{!admin?<button type="button" onClick={()=>setEditing({job:r,refundOnly:false})} aria-label={`Update follow-up for ${r.job_post_title}`}>Update bid</button>:'-'}</td>}<td className="job-title">{r.job_post_link?<a href={r.job_post_link} target="_blank" rel="noreferrer">{r.job_post_title}</a>:r.job_post_title}</td><td>{r.applied_on}</td><td><strong>{r.employee}</strong><small>{r.employee_code}</small></td><td>{r.platform}</td><td className="job-links">{r.links.length?r.links.map(link=><a key={link} href={link} target="_blank" rel="noreferrer">{link}</a>):'—'}</td><td>{values.payment_model||'—'}</td><td>{r.rate===null?'—':r.rate.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}</td><td>{r.profile||'—'}</td><td>{r.boost??'-'}</td><td>{r.boost!==null&&r.boost>0?<button type="button" onClick={()=>setEditing({job:r,refundOnly:true})} aria-label={`Boost refund for ${r.job_post_title}`}>{r.boost_refund==='refunded'?'Refunded':r.boost_refund==='not_refunded'?'Not refunded':'Set refund state'}</button>:'-'}</td><td>{r.connects??'—'}</td><td>{r.country||'—'}</td><td>{text(r.cover_letter)}</td><td>{r.status_label}</td><td>{values.view||'—'}</td><td>{r.view_date||'—'}</td><td>{values.lead||'—'}</td><td>{r.meeting_date||'—'}</td><td>{text(r.comments)}</td><td>{text(r.description)}</td><td>{text(r.outcome)}</td><td>{text(r.notes)}</td><td><Badge status={r.report_status}/></td><td><button type="button" className="text-button" onClick={()=>onOpen(r.report_id)} aria-label={`Open report for ${r.job_post_title}`}>Open report</button></td></tr>;
      })}</tbody></table></div>
      <div className="pagination"><button type="button" disabled={current===1} onClick={()=>setPage(current-1)}>Previous</button><span>Page {current} of {pages}</span><button type="button" disabled={current===pages} onClick={()=>setPage(current+1)}>Next</button></div>
    </section>}
  </div>;
}
