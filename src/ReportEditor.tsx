import { displayAuditDetails } from '../shared/account-visibility';
import { FileDownload } from './FileDownload';
import { useEffect, useRef, useState } from 'react';
import { Plus, Trash2, Save, Send, ArrowLeft, ExternalLink, Paperclip, X } from 'lucide-react';
import { api, apiUpload, localDate, timestamp, number, type Row } from './api';
import { Field, Badge, Empty } from './components';
import ReportUploadInsights from './ReportUploadInsights';
import { canChangeReport, canStartReportEdit, reportEditDeadline, reportEditExpired, REPORT_EDIT_TIMEZONE } from '../server/report-edit-policy';
import useReportEditClock from './useReportEditClock';
import ActivityStatusField from './ActivityStatusField';
import { activityStatusOptions } from '../shared/activity-status';
import UpworkEntryFields from './UpworkEntryFields';
import { isUpwork, readUpworkEntry } from '../shared/upwork-entry';
import LinkedInEntryFields from './LinkedInEntryFields';
import { isLinkedIn, countLinkedInEntries } from '../shared/linkedin-entry';
import './compact-report.css';
import ReportCategories from './ReportCategories';
import ActivityCategoryChoice from './ActivityCategoryChoice';
import ConfiguredInput from './ConfiguredInput';
import { inputPresentation } from '../shared/category-fields';
type CategoryInputField = { id: string; label: string; type: 'text' | 'link' | 'file' };
function CategoryCustomInputs({ fields, values, pending, files, onChange, onFile }: { fields: CategoryInputField[]; values: Record<string, string>; pending: Record<string, File>; files: Row[]; onChange: (id: string, value: string) => void; onFile: (id: string, file: File) => void }) {
  if (!fields.length) return null;
  return <div className="form-grid three category-activity-fields">{fields.map(field => <Field key={field.id} label={field.label}>{field.type === 'file' ? <div><input type="file" onChange={e => { const file = e.currentTarget.files?.[0]; if (file) onFile(field.id, file); e.currentTarget.value = ''; }} />{pending[field.id] && <small>{pending[field.id].name} · pending upload</small>}{values[field.id] && files.some(file => file.id === values[field.id]) && <FileDownload id={values[field.id]}><ExternalLink size={13} />{files.find(file => file.id === values[field.id])?.original_name || 'Download file'}</FileDownload>}</div> : <input type={field.type === 'link' ? 'url' : 'text'} placeholder={field.type === 'link' ? 'https://' : ''} value={values[field.id] || ''} onChange={e => onChange(field.id, e.target.value)} />}</Field>)}</div>;
}
export default function ReportEditor({
  data,
  reportId,
  onBack,
  onDirty,
  toast
}: {
  data: Row;
  reportId: number | null;
  onBack: () => void;
  onDirty: (v: boolean) => void;
  toast: (m: string) => void;
}) {
  const [report, setReport] = useState<Row>({
    date: localDate(data.user.timezone),
    version: 0,
    status: 'draft',
    activities: []
  });
  const [loading, setLoading] = useState(!!reportId);
  const [saving, setSaving] = useState(false);
  const [openActivity, setOpenActivity] = useState(0);
  const saveLock = useRef(false);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [pendingCustomFiles, setPendingCustomFiles] = useState<Record<string, File>>({});
  const [categories, setCategories] = useState<Row[]>(data.categories);
  useEffect(() => { setCategories(data.categories); }, [data.categories]);
  useEffect(() => {
    let active = true;
    const reload = () => { void api('/category-inputs').then(rows => { if (active) setCategories(rows); }).catch(e => { if (active) setError((e as Error).message); }); };
    reload();
    window.addEventListener('focus', reload);
    return () => { active = false; window.removeEventListener('focus', reload); };
  }, []);
  const [error, setError] = useState('');
  const [review, setReview] = useState<Row>({
    action: 'comment',
    comment: '',
    improvement_plan: '',
    quality: '',
    learning: ''
  });
  useEffect(() => {
    if (reportId) api('/reports/' + reportId).then((r: Row) => setReport({
      ...r,
      activities: r.activities.map((a: Row) => ({
        ...a,
        links: a.links?.length ? a.links : a.evidence ? [a.evidence] : ['']
      }))
    })).catch(e => setError(e.message)).finally(() => setLoading(false));
  }, [reportId]);
  const editable = report.user_id === undefined || report.user_id === data.user.id;
  const editClock = useReportEditClock();
  const editExpired = reportEditExpired(report as { status: string }, editClock);
  const deadline = reportEditDeadline(report as { status: string });
  const locked = !editable || !canChangeReport(report as { status: string }, editClock);
  const canStartEdit = editable && data.user.access === 'employee' && canStartReportEdit(report as { status: string }, editClock);
  const startEdit = async () => {
    if (saveLock.current || !confirm('Start your one edit for this report? You can save changes and update attachments until you resubmit. Resubmitting permanently locks further edits.')) return;
    saveLock.current = true;
    setSaving(true);
    setError('');
    try {
      await api('/reports/' + report.id + '/edit', { version: report.version });
      const latest = await api('/reports/' + report.id);
      setReport({ ...latest, activities: latest.activities.map((a: Row) => ({ ...a, links: a.links?.length ? a.links : a.evidence ? [a.evidence] : [''] })) });
      toast('Your one-time edit is open. Resubmit when your changes are ready.');
    } catch (e) { setError((e as Error).message); }
    finally { saveLock.current = false; setSaving(false); }
  };
  const change = (patch: Row) => {
    setReport((r: Row) => ({
      ...r,
      ...patch
    }));
    onDirty(true);
  };
  const targets = data.assignments.filter((a: Row) => a.user_id === data.user.id && a.start_date <= report.date && (!a.end_date || a.end_date >= report.date)).map((a: Row) => ({
    ...a,
    ...data.kpis.find((k: Row) => k.id === a.kpi_id),
    id: a.id,
    kpi_id: a.kpi_id
  }));
  const add = (target?: Row, categoryId?: number) => {
    setOpenActivity(report.activities.length);
    change({ activities: [...report.activities, {
      job_key:crypto.randomUUID(),
      category_id: target?.category_id || categoryId || categories[0]?.id || 0,
      assignment_id: target?.id || null,
      title: target?.name || '',
      description: '',
      actual: 0,
      unit: target?.unit || 'tasks',
      outcome: '',
      status: activityStatusOptions(categories.find((c: Row) => c.id === (target?.category_id || categoryId || categories[0]?.id))?.name || '')[0].value,
      status_message: '',
      minutes: 0,
      evidence: '',
      links: [''],
      custom_values: '{}',
      notes: ''
    }] });
  };
  const activityChange = (index: number, patch: Row) => change({
    activities: report.activities.map((a: Row, i: number) => {
      if (i !== index) return a;
      const next = { ...a, ...patch };
      if (patch.category_id !== undefined && Number(patch.category_id) !== Number(a.category_id)) {
        next.custom_values = '{}';
        const options = activityStatusOptions(categories.find((c: Row) => c.id === Number(patch.category_id))?.name || '');
        if (!options.some(option => option.value === next.status)) { next.status = options[0].value; next.status_message = ''; }
      }
      return next;
    })
  });
  const chooseFiles = (list: FileList | null) => {
    if (!list) return;
    const next = Array.from(list);
    if (next.some(file => file.size > 5 * 1024 * 1024)) {
      setError('Each file must be 5 MB or smaller.');
      return;
    }
    setPendingFiles(current => [...current, ...next].slice(0, 10));
    onDirty(true);
    void save(false, next);
  };
  const save = async (submit: boolean, filesToUpload = pendingFiles) => {
    if (saveLock.current) return;
    saveLock.current = true;
    setSaving(true);
    setError('');
    try {
      const hasCustomInput = (entry: Row) => {
        try { return Object.values(JSON.parse(entry.custom_values || '{}')).some(value => typeof value === 'string' && value.trim()) || Object.keys(pendingCustomFiles).some(key => key.startsWith(entry.job_key + ':')); }
        catch { return false; }
      };
      let cleanActivities = report.activities.map((a: Row) => ({
        ...a,
        title: isUpwork(categories.find((c: Row) => c.id === Number(a.category_id))?.name || '') ? (readUpworkEntry(a.upwork_details).job_post_title.trim() || a.title || 'Upwork activity').slice(0, 160) : isLinkedIn(categories.find((c: Row) => c.id === Number(a.category_id))?.name || '') ? 'LinkedIn activity' : a.title || categories.find((c: Row) => c.id === Number(a.category_id))?.name || 'Activity',
        category_id: Number(a.category_id),
        actual: isLinkedIn(categories.find((c: Row) => c.id === Number(a.category_id))?.name || '') ? countLinkedInEntries(a.description) : Number(a.actual),
        unit: isLinkedIn(categories.find((c: Row) => c.id === Number(a.category_id))?.name || '') && !a.assignment_id ? 'entries' : a.unit,
        minutes: Number(a.minutes),
        status_message: a.status === 'custom' ? String(a.status_message || '').trim() : '',
        upwork_details: isUpwork(categories.find((c: Row) => c.id === Number(a.category_id))?.name || '') ? a.upwork_details || '' : '',
        custom_values: typeof a.custom_values === 'string' ? a.custom_values : JSON.stringify(a.custom_values || {}),
        evidence: '',
        links: (a.links || []).map((v: string) => v.trim()).filter(Boolean)
      }));
      if (submit && cleanActivities.some((a: Row) => !a.category_id)) throw Error('Choose a category for every activity.');
      if (submit && cleanActivities.some((a: Row) => isLinkedIn(categories.find((c: Row) => c.id === a.category_id)?.name || '') && countLinkedInEntries(a.description) === 0 && !hasCustomInput(a))) throw Error('Add a LinkedIn entry or complete a configured input before submitting.');
      let result: Row;
      const customFileEntries = Object.entries(pendingCustomFiles);
      const allFiles = [...filesToUpload, ...customFileEntries.map(([, file]) => file)];
      if (allFiles.length) {
        result = await api('/reports', {
          ...report,
          activities: cleanActivities,
          submit: false
        });
        setReport({
          ...result,
          activities: cleanActivities.map((a: Row) => ({
            ...a,
            links: a.links.length ? a.links : ['']
          }))
        });
        const uploadedCustomFiles: { jobKey: string; fieldId: string; id: string }[] = [];
        for (const file of allFiles) {
          const uploaded = await apiUpload('/reports/' + result.id + '/files', file);
          const customEntry = customFileEntries.find(([, pending]) => pending === file);
          if (customEntry) uploadedCustomFiles.push({ jobKey: customEntry[0].split(':')[0], fieldId: customEntry[0].slice(customEntry[0].indexOf(':') + 1), id: uploaded.file.id });
          result = {
            ...result,
            files: [...(result.files || []), uploaded.file]
          };
          setReport({
            ...result,
            activities: cleanActivities.map((a: Row) => ({
              ...a,
              links: a.links.length ? a.links : ['']
            }))
          });
          setPendingFiles(current => current.filter(item => item !== file));
        }
        if (uploadedCustomFiles.length) {
          cleanActivities = cleanActivities.map((activity: Row) => {
            const values = JSON.parse(activity.custom_values || '{}');
            for (const uploaded of uploadedCustomFiles) if (activity.job_key === uploaded.jobKey) values[uploaded.fieldId] = uploaded.id;
            return { ...activity, custom_values: JSON.stringify(values) };
          });
          setPendingCustomFiles(current => { const next = { ...current }; for (const uploaded of uploadedCustomFiles) delete next[uploaded.jobKey + ':' + uploaded.fieldId]; return next; });
        }
        if (submit || uploadedCustomFiles.length) result = await api('/reports', {
          ...report,
          version: result.version,
          activities: cleanActivities,
          submit
        });
      } else result = await api('/reports', {
        ...report,
        activities: cleanActivities,
        submit
      });
      setReport({
        ...result,
        activities: (result.activities || cleanActivities).map((a: Row) => ({
          ...a,
          links: a.links?.length ? a.links : a.evidence ? [a.evidence] : ['']
        }))
      });
      onDirty(false);
      toast(submit ? 'Report submitted successfully.' : report.employee_edit_open === 1 ? 'Changes and attachments saved.' : 'Draft and attachments saved securely.');
    } catch (e) {
      const message = (e as Error).message;
      if (message.includes('This report changed') && !report.id) {
        try {
          const found = await api('/reports?start=' + encodeURIComponent(report.date) + '&end=' + encodeURIComponent(report.date));
          const existing = found.rows?.find((row: Row) => row.date === report.date);
          if (existing && canChangeReport(existing as { status: string })) {
            const latest = await api('/reports/' + existing.id);
            const merged = {
              ...latest,
              ...report,
              id: latest.id,
              version: latest.version,
              files: latest.files,
              activities: report.activities.length ? report.activities : latest.activities.map((a: Row) => ({
                ...a,
                links: a.links?.length ? a.links : a.evidence ? [a.evidence] : ['']
              }))
            };
            for (const key of ['achievements', 'blockers', 'missed_reason', 'lessons', 'suggestions', 'next_plan', 'assistance']) if (!report[key]) merged[key] = latest[key];
            setReport(merged);
            setError('An existing draft for this date was found and linked. Your staged file is still here; review the draft, then choose Retry upload.');
          } else setError('A report for this date already exists and is not editable. Open it from report history to continue.');
        } catch {
          setError(message);
        }
      } else setError(message);
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  };
  if (loading) return <div className="skeleton" aria-busy="true"><div /><div /></div>;
  return <><button className="text-button" onClick={onBack}><ArrowLeft size={16} />Report history</button><div className="section-intro"><div><span className="eyebrow">DAILY WORK LOG</span><h1>{locked ? 'A day of progress.' : 'Make today’s work count.'}</h1><p>Capture your activities, outcomes, and the context behind them.</p></div><Badge status={report.status} /></div>{error && <div className="error" role="alert">{error}</div>}
 {canStartEdit && <section className="panel report-edit-option"><div><h2>Edit your daily report</h2><p>You have one edit after submission. Update the report and attachments, then resubmit to lock your changes.</p></div><button type="button" className="primary" disabled={saving} onClick={() => void startEdit()}>{saving ? 'Opening edit…' : 'Edit daily report (one chance)'}</button></section>}
 {editable && editExpired && <p className="notice" role="status">The edit window has expired. This report is read-only.</p>}
 {editable && !editExpired && deadline && <p className="muted small">Edit available until {timestamp(new Date(Date.parse(deadline) - 1).toISOString(), REPORT_EDIT_TIMEZONE)} (Asia/Karachi), unless your one edit has already been used.</p>}
 {editable && !editExpired && report.employee_edit_count === 1 && <p className="notice" role="status">{report.employee_edit_open === 1 ? 'Your one edit is in progress. You can save changes until you resubmit; resubmitting locks this report permanently.' : 'Your one edit has been used. This report is locked.'}</p>}
 <form onSubmit={e => {
      e.preventDefault();
      void save(true);
    }}><fieldset className="report-form-fields" disabled={locked || saving}><section className="panel"><h2>Report information</h2><ReportCategories names={report.activities.map((activity: Row) => categories.find((category: Row) => category.id === activity.category_id)?.name || data.categories.find((category: Row) => category.id === activity.category_id)?.name || report.categories?.find((category: Row) => category.id === activity.category_id)?.name || 'Category ' + activity.category_id)} />{data.user.access === 'employee' && <p className="muted small">One report per working date. One edit is allowed through the day after first submission (Asia/Karachi). Resubmitting locks the report.</p>}<div className="form-grid three"><Field label="Employee"><input readOnly value={data.users.find((u: Row) => u.id === report.user_id)?.name || data.user.name} /></Field><Field label="Working date"><input required disabled={locked || report.version > 0} type="date" max={localDate(data.user.timezone)} value={report.date} onChange={e => change({
                date: e.target.value
              })} /></Field><Field label="Role"><input readOnly value={data.users.find((u: Row) => u.id === report.user_id)?.role_name || data.user.role_name} /></Field></div><p className="muted small">Created: {timestamp(report.created_at, data.user.timezone)} · Submitted: {timestamp(report.submitted_at, data.user.timezone)} · Version {report.version}</p></section>
 <section className="panel"><div className="panel-heading"><div><h2>Activities & measurable results</h2><p>Record each activity and its measurable outcome. Keep different metrics in separate rows.</p></div>{!locked && <button type="button" className="secondary" onClick={() => add()} disabled={!categories.length}><Plus size={16} />Custom activity</button>}</div>{!locked && targets.length > 0 && <div className="target-chips">{targets.map((t: Row) => <button type="button" key={t.id} disabled={report.activities.some((a: Row) => a.assignment_id === t.id)} onClick={() => add(t)}><Plus size={13} />{t.category} · {t.name}<span>{number(t.target)} / {t.frequency}</span></button>)}</div>}
 {!report.activities.length && <Empty title={locked ? 'No activity entries' : 'Add your first activity'} text={categories.length ? 'Record the actual quantity, including an explicit zero when measured.' : 'Ask your administrator to assign reporting categories.'} />}
 {report.activities.map((a: Row, index: number) => {
            const target = targets.find((t: Row) => t.id === a.assignment_id) || data.assignments.find((t: Row) => t.id === a.assignment_id);
            const selectedCategory = categories.find((c: Row) => c.id === Number(a.category_id));
            const categoryName = selectedCategory?.name || '';
            let categoryFields: { id: string; label: string; type: 'text' | 'link' | 'file' }[] = [];
            let categoryValues: Record<string, string> = {};
            try { categoryFields = JSON.parse(selectedCategory?.custom_fields || '[]'); } catch { /* ignore invalid legacy configuration */ }
            try { categoryValues = JSON.parse(a.custom_values || '{}'); } catch { /* ignore invalid legacy values */ }
            const upwork = isUpwork(categoryName), linkedin = isLinkedIn(categoryName);
            const detailsLabel = upwork ? readUpworkEntry(a.upwork_details).job_post_title : linkedin ? `${countLinkedInEntries(a.description)} LinkedIn entries` : a.title;
            return <details className="activity" open={openActivity === index} onToggle={e => { if (e.currentTarget.open) setOpenActivity(index); }} key={index}><summary><span>Activity {String(index + 1).padStart(2, '0')}</span><strong>{categoryName || 'Choose category'}</strong><small>{detailsLabel || 'Tap to edit'}</small>{target && <small>Target: {target.target} {a.unit} / {target.frequency}</small>}</summary><fieldset disabled={locked}><ActivityCategoryChoice categories={categories} value={Number(a.category_id)} disabled={!!a.assignment_id} onChange={category_id => activityChange(index, { category_id })}/><CategoryCustomInputs fields={categoryFields} values={categoryValues} pending={Object.fromEntries(Object.entries(pendingCustomFiles).filter(([key]) => key.startsWith(a.job_key + ':')).map(([key,file]) => [key.slice(key.indexOf(':') + 1),file]))} files={report.files || []} onChange={(fieldId, value) => activityChange(index, { custom_values: JSON.stringify({ ...categoryValues, [fieldId]: value }) })} onFile={(fieldId, file) => { if (file.size > 5 * 1024 * 1024) setError('Each file must be 5 MB or smaller.'); else { setPendingCustomFiles(current => ({ ...current, [a.job_key + ':' + fieldId]: file })); onDirty(true); } }}/><div className="form-grid three">{upwork && <ActivityStatusField category={categoryName} definition={selectedCategory} status={a.status} message={a.status_message || ''} onChange={patch => activityChange(index, patch)} />}{!upwork && !linkedin && <ConfiguredInput category={selectedCategory || { name: categoryName }} label="Activity name"><input required maxLength={160} value={a.title} onChange={e => activityChange(index, {
                    title: e.target.value
                  })} /></ConfiguredInput>}{!upwork && !linkedin && <><ActivityStatusField category={categoryName} definition={selectedCategory} status={a.status} message={a.status_message || ''} onChange={patch => activityChange(index, patch)} /><ConfiguredInput category={selectedCategory || { name: categoryName }} label="Actual quantity"><input type="number" required min="0" max="1000000000000" step="any" value={a.actual} onChange={e => activityChange(index, {
                    actual: e.target.value
                  })} /></ConfiguredInput><ConfiguredInput category={selectedCategory || { name: categoryName }} label="Measurement unit"><input required readOnly={!!a.assignment_id} value={a.unit} onChange={e => activityChange(index, {
                    unit: e.target.value
                  })} /></ConfiguredInput><ConfiguredInput category={selectedCategory || { name: categoryName }} label="Time spent (minutes)"><input type="number" min="0" max="1440" value={a.minutes} onChange={e => activityChange(index, {
                    minutes: e.target.value
                  })} /></ConfiguredInput><ConfiguredInput category={selectedCategory || { name: categoryName }} label="Description"><textarea value={a.description} onChange={e => activityChange(index, {
                    description: e.target.value
                  })} /></ConfiguredInput><ConfiguredInput category={selectedCategory || { name: categoryName }} label="Outcome"><textarea value={a.outcome} onChange={e => activityChange(index, {
                    outcome: e.target.value
                  })} /></ConfiguredInput><ConfiguredInput category={selectedCategory || { name: categoryName }} label="Notes"><textarea value={a.notes} onChange={e => activityChange(index, {
                    notes: e.target.value
                  })} /></ConfiguredInput></>}</div>{upwork && <UpworkEntryFields category={selectedCategory} onAddJob={!locked && report.activities.length < 100 ? () => add(undefined, Number(a.category_id)) : undefined} value={a.upwork_details} onChange={value => activityChange(index, { upwork_details: value })} />}{linkedin && <LinkedInEntryFields category={selectedCategory} value={a.description} onChange={value => activityChange(index, { description: value })} />}{!upwork && !linkedin && inputPresentation(selectedCategory || { name: categoryName }, 'Evidence and task links').visible && <div className="evidence-links"><div className="panel-heading"><strong>{inputPresentation(selectedCategory || { name: categoryName }, 'Evidence and task links').label}</strong>{!locked && <button type="button" className="text-button" onClick={() => activityChange(index, {
                    links: [...(a.links || []), '']
                  })}><Plus size={14} />Add link</button>}</div>{(a.links?.length ? a.links : a.evidence ? [a.evidence] : ['']).map((link: string, linkIndex: number) => <div className="inline evidence-link" key={linkIndex}><ConfiguredInput category={selectedCategory || { name: categoryName }} label={'Link ' + (linkIndex + 1)}><input type="url" placeholder="https://" value={link} disabled={locked} onChange={e => activityChange(index, {
                      links: (a.links || [a.evidence || '']).map((v: string, i: number) => i === linkIndex ? e.target.value : v)
                    })} /></ConfiguredInput>{!locked && <button type="button" className="icon-button" aria-label={'Delete evidence link ' + (linkIndex + 1)} onClick={() => activityChange(index, {
                    links: (a.links || []).filter((_: string, i: number) => i !== linkIndex)
                  })}><X size={15} /></button>}{locked && link && <a href={link} target="_blank" rel="noreferrer" aria-label={'Open link ' + (linkIndex + 1)}><ExternalLink size={14} /></a>}</div>)}</div>}{!locked && <button type="button" className="text-button danger" onClick={() => change({
                activities: report.activities.filter((_: Row, i: number) => i !== index)
              })}><Trash2 size={14} />Remove activity</button>}{locked && !upwork && a.evidence && <a href={a.evidence} target="_blank" rel="noreferrer">Open evidence <ExternalLink size={13} /></a>}</fieldset></details>;
          })}</section>
 <section className="panel upload-panel"><h2>Files and spreadsheet data</h2><p className="muted">Files upload automatically when selected. CSV/XLSX data appears in the admin dashboard after the report is submitted. Documents stay available as report attachments.</p>{!locked && <label className="upload-drop"><Paperclip size={18} /><span>Choose files · up to 5 MB each</span><input type="file" multiple accept=".csv,.xlsx,.xls,.doc,.docx,.pdf,.txt,.ppt,.pptx,.ods" onChange={e => {
              chooseFiles(e.target.files);
              e.currentTarget.value = '';
            }} /></label>}{pendingFiles.length > 0 && <button type="button" className="secondary upload-now" disabled={saving} onClick={() => void save(false)}><Paperclip size={15} />{saving ? 'Uploading files…' : 'Upload now'}</button>}{pendingFiles.map((file, i) => <div className="file-row" key={i}><span>{file.name} · {(file.size / 1024).toFixed(0)} KB · {saving ? 'uploading…' : 'waiting for upload'}</span><button type="button" className="icon-button" aria-label={'Remove ' + file.name} onClick={() => setPendingFiles(pendingFiles.filter((_, n) => n !== i))}><X size={14} /></button></div>)}{report.files?.map((file: Row) => <div className="file-row" key={file.id}><span><strong>{file.original_name}</strong><small>{file.row_count ? file.row_count + ' rows · ' + file.columns?.join(', ') : 'Attachment'}{file.sheet_name ? ' · ' + file.sheet_name : ''}</small></span><FileDownload id={file.id}><ExternalLink size={14} />Download</FileDownload>{!locked && <button type="button" className="icon-button" aria-label={'Remove ' + file.original_name} onClick={async () => {
              try {
                await api('/files/' + file.id, {}, 'DELETE');
                setReport({
                  ...report,
                  files: report.files.filter((x: Row) => x.id !== file.id)
                });
                change({
                  files: report.files.filter((x: Row) => x.id !== file.id)
                });
              } catch (err) {
                setError((err as Error).message);
              }
            }}><Trash2 size={14} /></button>}</div>)}</section>
 </fieldset>{report.id && report.files?.length > 0 && <ReportUploadInsights key={report.files.length} reportId={report.id} />}
 {!locked && <div className="form-actions sticky-actions"><span>{saving ? 'Saving…' : report.employee_edit_open === 1 ? 'Resubmitting uses your only edit and locks this report.' : 'Save your draft or submit for review.'}</span><button disabled={saving} type="button" className="secondary" onClick={() => void save(false)}><Save size={16} />{report.employee_edit_open === 1 ? 'Save changes' : 'Save draft'}</button><button disabled={saving} className="primary"><Send size={16} />{report.employee_edit_open === 1 ? 'Resubmit and lock' : 'Submit report'}</button></div>}</form>
 {report.feedback?.length > 0 && <section className="panel"><h2>Manager feedback</h2>{report.feedback.map((f: Row) => <blockquote key={f.id}><p>{f.comment}</p><p>{f.improvement_plan}</p><small>{displayAuditDetails(f.actor)} · {timestamp(f.created_at, data.user.timezone)}</small></blockquote>)}</section>}
 {data.user.access === 'admin' && report.id && report.status !== 'draft' && <form className="panel" onSubmit={async e => {
      e.preventDefault();
      try {
        await api('/reports/' + report.id + '/review', {
          ...review,
          quality: review.quality === '' ? null : Number(review.quality),
          learning: review.learning === '' ? null : Number(review.learning)
        });
        setReport(await api('/reports/' + report.id));
        toast('Review recorded in the audit log.');
      } catch (e) {
        setError((e as Error).message);
      }
    }}><h2>Review this report</h2><div className="form-grid three"><Field label="Action"><select value={review.action} onChange={e => setReview({
            ...review,
            action: e.target.value
          })}><option value="comment">Add feedback</option><option value="approve" disabled={report.status === 'correction_requested'}>Approve</option><option value="request_correction" disabled={report.employee_edit_count === 1 && report.employee_edit_open !== 1}>Request correction</option></select></Field><Field label="Quality score (optional, 0–100)"><input type="number" min="0" max="100" value={review.quality} onChange={e => setReview({
            ...review,
            quality: e.target.value
          })} /></Field><Field label="Learning score (optional, 0–100)"><input type="number" min="0" max="100" value={review.learning} onChange={e => setReview({
            ...review,
            learning: e.target.value
          })} /></Field><Field label="Review comment"><textarea required value={review.comment} onChange={e => setReview({
            ...review,
            comment: e.target.value
          })} /></Field><Field label="Improvement plan"><textarea value={review.improvement_plan} onChange={e => setReview({
            ...review,
            improvement_plan: e.target.value
          })} /></Field></div><button className="primary">Record review</button></form>}
 {report.revisions?.length > 0 && <section className="panel"><h2>Version history</h2>{report.revisions.map((v: Row) => <details key={v.id}><summary>Version {v.version} · {timestamp(v.created_at, data.user.timezone)}</summary><pre>{JSON.stringify(JSON.parse(v.snapshot), null, 2)}</pre></details>)}</section>}</>;
}
