import { useState } from 'react';
import { Field } from '../components';
import { canAssign, ownerName, type CrmData, type CrmRecord, type CrmTask, type Mutate } from './model';

export function TaskRow({ task, record, data, mutate, onOpen }: { task: CrmTask; record: CrmRecord; data: CrmData; mutate: Mutate; onOpen?: (id: string) => void }) {
  const [edit, setEdit] = useState(false), [title, setTitle] = useState(task.title), [due, setDue] = useState(task.due), [confirm, setConfirm] = useState(false), [busy,setBusy] = useState(false), [error,setError] = useState(''), [pendingDone,setPendingDone] = useState<boolean|null>(null);
  const can = data.actor.role !== 'viewer' && (canAssign(data.actor) || task.owner === data.actor.id || task.creator === data.actor.id) && !record.archived;
  const act = async (body: unknown) => { setBusy(true); setError(''); try { await mutate(`/crm/records/${record.id}/tasks`, { ...(body as object), id: task.id, version: record.version }); setEdit(false); setConfirm(false); } catch(e) { setError((e as Error).message); } finally { setBusy(false); setPendingDone(null); } };
  return <li className={'crm-task ' + (task.done ? 'crm-done' : '')}>
    <div className="crm-task-main"><label className="crm-check"><input type="checkbox" aria-label={`Complete ${task.title}`} checked={pendingDone ?? task.done} disabled={!can || busy} onChange={e => { setPendingDone(e.target.checked); void act({ action: 'toggle', done: e.target.checked }); }} /><strong>{task.title}</strong></label><small>{task.due} · {ownerName(data.people,task.owner)}{onOpen && <> · <button className="text-button" onClick={() => onOpen(record.id)}>{record.name}</button></>}</small></div>
    {can && <div className="inline"><button disabled={busy} onClick={() => {setEdit(!edit); setTitle(task.title); setDue(task.due);}}>Edit</button><button disabled={busy} className="text-button danger" onClick={() => setConfirm(!confirm)}>Delete</button></div>}
    {edit && <form className="crm-task-edit" onSubmit={e => {e.preventDefault(); void act({action:'edit',title,due});}}><Field label="Task title"><input required maxLength={200} value={title} onChange={e => setTitle(e.target.value)} /></Field><Field label="Due date"><input type="date" required value={due} onChange={e => setDue(e.target.value)} /></Field><button disabled={busy} className="primary">Save task</button><button type="button" onClick={() => setEdit(false)}>Cancel</button></form>}
    {confirm && <div className="notice"><p>Delete “{task.title}”?</p><div className="inline"><button disabled={busy} className="danger" onClick={() => void act({action:'delete'})}>Confirm delete</button><button onClick={() => setConfirm(false)}>Keep task</button></div></div>}{error && <p className="error" role="alert">{error}</p>}
  </li>;
}
export function RecordTasks({ record, data, mutate, today }: { record: CrmRecord; data: CrmData; mutate: Mutate; today: string }) {
  const [title,setTitle] = useState(''), [due,setDue] = useState(today), [busy,setBusy] = useState(false), [error,setError] = useState('');
  return <section className="panel"><h2>Follow-up tasks</h2><ul className="crm-task-list">{record.tasks.map(t => <TaskRow key={t.id} task={t} record={record} data={data} mutate={mutate} />)}</ul>{!record.tasks.length && <p className="muted">Add the next step and a date.</p>}{data.actor.role !== 'viewer' && !record.archived && <form className="crm-task-edit" onSubmit={async e => {
    e.preventDefault(); setError(''); setBusy(true); try { await mutate(`/crm/records/${record.id}/tasks`, { action:'add', id:crypto.randomUUID(), version:record.version,title,due }); setTitle(''); } catch(e) {setError((e as Error).message);} finally {setBusy(false);}
  }}><Field label="Next step"><input required maxLength={200} value={title} onChange={e => setTitle(e.target.value)} /></Field><Field label="Due date"><input required type="date" value={due} onChange={e => setDue(e.target.value)} /></Field><button disabled={busy} className="primary">Add task</button></form>}{error && <p role="alert" className="error">{error}</p>}</section>;
}
export default function Tasks({ data, today, mutate, onOpen }: { data: CrmData; today: string; mutate: Mutate; onOpen: (id:string) => void }) {
  const [who,setWho] = useState('mine');
  const items = data.records.filter(r => !r.archived).flatMap(r => r.tasks.filter(t => who === 'all' || t.owner === data.actor.id).map(t => ({r,t})));
  const groups = [{name:'Late',items:items.filter(x => !x.t.done && x.t.due < today)}, {name:'Today',items:items.filter(x => !x.t.done && x.t.due === today)}, {name:'Coming up',items:items.filter(x => !x.t.done && x.t.due > today)}, {name:'Done',items:items.filter(x => x.t.done)}];
  return <><div className="inline crm-toolbar"><button aria-pressed={who === 'mine'} onClick={() => setWho('mine')}>My tasks</button>{data.actor.role !== 'sales' && <button aria-pressed={who === 'all'} onClick={() => setWho('all')}>Everyone</button>}</div>{groups.map(g => <section className="panel" key={g.name}><h2>{g.name} <span className="badge">{g.items.length}</span></h2>{g.items.length ? <ul className="crm-task-list">{g.items.sort((a,b) => a.t.due.localeCompare(b.t.due)).map(({r,t}) => <TaskRow key={t.id} record={r} task={t} data={data} mutate={mutate} onOpen={onOpen} />)}</ul> : <p className="muted">No tasks here.</p>}</section>)}</>;
}
