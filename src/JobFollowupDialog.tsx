import {useEffect,useRef,useState} from 'react';
import {api} from './api';
import {Field} from './components';
import ActivityStatusField from './ActivityStatusField';
import {followupValues,type JobApplication} from '../shared/job-applications';

export default function JobFollowupDialog({job,refundOnly,onClose,onSaved}:{job:JobApplication;refundOnly:boolean;onClose:()=>void;onSaved:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const [values,setValues]=useState(followupValues(job)),[busy,setBusy]=useState(false),[error,setError]=useState('');
  useEffect(()=>{const node=dialog.current;node?.showModal();return()=>node?.close();},[]);
  return <dialog className="job-dialog" ref={dialog} aria-labelledby="job-dialog-title" onCancel={e=>{e.preventDefault();if(!busy)onClose();}}>
    <form onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');try{await api('/job-applications/'+encodeURIComponent(job.key),{version:job.tracking_version,values});onSaved();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}>
      <h2 id="job-dialog-title">{refundOnly?'Boost refund':'Update bid follow-up'}</h2><p>{job.job_post_title}</p>{error&&<p className="error" role="alert">{error}</p>}
      <fieldset disabled={busy} className="report-form-fields">
        {refundOnly?<><p>Boost used: {job.boost} connects</p><Field label="Boost refund state"><select required value={values.boost_refund} onChange={e=>setValues(v=>({...v,boost_refund:e.target.value}))}><option value="">Select refund state</option><option value="refunded">Refunded</option><option value="not_refunded">Not refunded</option></select></Field></>:<div className="form-grid">
          <Field label="View"><select value={values.view} onChange={e=>setValues(v=>({...v,view:e.target.value as JobApplication['view']}))}><option value="">Not recorded</option><option value="yes">Yes</option><option value="no">No</option></select></Field>
          <Field label="View Date"><input type="date" value={values.view_date} onChange={e=>setValues(v=>({...v,view_date:e.target.value}))}/></Field>
          <Field label="Lead"><select value={values.lead} onChange={e=>setValues(v=>({...v,lead:e.target.value as JobApplication['lead']}))}><option value="">Not recorded</option><option value="yes">Yes</option><option value="no">No</option></select></Field>
          <Field label="Meeting Date"><input type="date" value={values.meeting_date} onChange={e=>setValues(v=>({...v,meeting_date:e.target.value}))}/></Field>
          <ActivityStatusField category={job.platform} status={values.status} message={values.status_message} onChange={patch=>setValues(v=>({...v,...patch}))}/>
        </div>}
        <div className="inline"><button className="primary" disabled={busy}>{busy?'Saving…':'Save update'}</button><button type="button" disabled={busy} onClick={onClose}>Cancel</button></div>
      </fieldset>
    </form>
  </dialog>;
}
