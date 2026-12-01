import { Field } from './components';
import { readUpworkEntry, UPWORK_FIELDS, type UpworkEntry } from '../shared/upwork-entry';
import './upwork-entry.css';
import { Plus } from 'lucide-react';
import { inputPresentation } from '../shared/category-fields';
import type { Row } from './api';
import { FilterSelect } from './FilterSelect';

export default function UpworkEntryFields({ value, onChange, onAddJob, category = { name: 'Upwork' } }: { value: unknown; onChange: (value: string) => void; onAddJob?: () => void; category?: Row }) {
  const entry = readUpworkEntry(value);
  const update = (key: keyof UpworkEntry, next: string | number | null) => onChange(JSON.stringify({ ...entry, [key]: next }));
  return <section className="upwork-entry" aria-label="Upwork details">
    <h3>Upwork details</h3>
    <div className="form-grid three">{UPWORK_FIELDS.map(([key, originalLabel]) => {
      const { visible, label } = inputPresentation(category, originalLabel);
      if (!visible) return null;
      if (key === 'payment_model') return <FilterSelect key={key} label={label} horizontal={false} multiple={false} value={[entry[key]]} options={[{ value: '', label: 'Not set' }, { value: 'fixed', label: 'Fixed payment' }, { value: 'hourly', label: 'Hourly payment' }]} onChange={values => update(key, values[0])} />;
      if (key === 'view' || key === 'lead') return <FilterSelect key={key} label={label} horizontal={false} multiple={false} value={[entry[key]]} options={[{ value: '', label: 'Not set' }, { value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }]} onChange={values => update(key, values[0])} />;
      if (key === 'cover_letter' || key === 'comments') return <Field key={key} label={label}><textarea rows={3} maxLength={5000} value={entry[key]} onChange={e => update(key, e.target.value)} /></Field>;
      if (key === 'rate' || key === 'boost' || key === 'connects') return <Field key={key} label={label}><input type="number" min="0" max={key === 'rate' ? '1000000000000' : '1000000'} step={key === 'rate' ? '0.01' : '1'} value={entry[key] ?? ''} onChange={e => update(key, e.target.value === '' ? null : Number(e.target.value))} /></Field>;
      return <Field key={key} label={label}><input type={key === 'job_post_link' ? 'url' : key.endsWith('_date') ? 'date' : 'text'} maxLength={key === 'job_post_link' ? 2000 : 300} value={entry[key]} onChange={e => update(key, e.target.value)} /></Field>;
    })}</div>
    {onAddJob && <button type="button" className="secondary" onClick={onAddJob}><Plus size={16} />Add another Upwork job</button>}
  </section>;
}
