import { useState } from 'react';
import { Field } from '../components';
import { CHANNELS, crmFields, type CrmFields, type CrmRecord, type Mutate } from './model';

export default function RecordForm({ record, kind, mutate, onDone, onDirty }: { record?: CrmRecord; kind: 'lead' | 'prospect'; mutate: Mutate; onDone: (id?: string) => void; onDirty: (v: boolean) => void }) {
  const [fields, setFields] = useState<CrmFields>(record || { ...crmFields.parse({ name: 'New contact' }), name: '' });
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const change = (key: keyof CrmFields, value: unknown) => { setFields(f => ({ ...f, [key]: value })); onDirty(true); };
  const input = (key: keyof CrmFields, label: string, type = 'text') => <Field key={key} label={label}><input type={type} required={key === 'name'} maxLength={key === 'name' ? 120 : key === 'headline' ? 500 : 200} value={String(fields[key])} onChange={e => change(key, e.target.value)} /></Field>;
  return <form className="panel crm-form" aria-label={record ? 'Edit CRM details' : 'Add CRM record'} onSubmit={async e => {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      const parsed = crmFields.parse(fields);
      const saved = await mutate(record ? `/crm/records/${record.id}` : '/crm/records', record ? { fields: parsed, version: record.version } : { fields: parsed, kind, id: crypto.randomUUID() }, record ? 'PUT' : 'POST');
      onDirty(false); onDone(saved.id);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }}><h2>{record ? 'Edit details' : `Add a ${kind}`}</h2>{error && <p className="error" role="alert">{error}</p>}<fieldset disabled={busy} className="crm-fieldset"><div className="form-grid three">
    {input('name', 'Full name')}{input('email','Email','email')}{input('phone','Mobile with country code')}
    {input('company','Company')}{input('title','Job title')}{input('headline','Profile headline')}
    {input('linkedin','LinkedIn profile','url')}{input('website','Website','url')}{input('industry','Industry')}
    {input('city','City')}{input('country','Country')}{input('timezone','Time zone (optional, e.g. Asia/Dubai)')}
    <Field label="Channel"><select value={fields.channel} onChange={e => change('channel',e.target.value)}>{CHANNELS.map(c => <option key={c}>{c}</option>)}</select></Field>{input('source','Source within channel')}
    <Field label="Connection"><select value={fields.degree} onChange={e => change('degree',e.target.value)}>{['','1st','2nd','3rd'].map(v => <option key={v} value={v}>{v || 'Unknown'}</option>)}</select></Field>
    <Field label="Interest level"><select value={fields.heat} onChange={e => change('heat',e.target.value)}>{['Hot','Warm','Cold'].map(v => <option key={v}>{v}</option>)}</select></Field>
    <Field label="Deal value (USD)"><input type="number" min="0" max="1000000000000" step="0.01" value={fields.value} onChange={e => change('value', Number(e.target.value))} /></Field>
    {input('project','Project or service needed')}
  </div><Field label="Other links (one HTTP(S) URL per line)"><textarea rows={2} value={fields.links.join('\n')} onChange={e => change('links',e.target.value.split('\n').map(v => v.trim()).filter(Boolean))} /></Field><Field label="Team notes"><textarea maxLength={10000} rows={3} value={fields.notes} onChange={e => change('notes',e.target.value)} /></Field><label className="crm-check"><input type="checkbox" checked={fields.whatsapp} onChange={e => change('whatsapp',e.target.checked)} />This person has agreed to WhatsApp contact</label><div className="inline"><button className="primary">{busy ? 'Saving…' : 'Save details'}</button><button type="button" onClick={() => { onDone(); }}>Cancel</button></div></fieldset></form>;
}
