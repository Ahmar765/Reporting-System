import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api, type Row } from './api';
import { Field } from './components';
import { FilterSelect } from './FilterSelect';
import { configuredBuiltinInputs, parseFieldJson, type InputDefinition } from '../shared/category-fields';
import './category-input-fields.css';

export default function CategoryInputFields({ categories, refresh, toast }: { categories: Row[]; refresh: () => Promise<void>; toast: (message: string) => void }) {
  const source = JSON.stringify(categories.map(category => [category.id, category.custom_fields, category.field_overrides]));
  const [drafts, setDrafts] = useState<Record<string, InputDefinition[]>>({});
  const [categoryId, setCategoryId] = useState(String(categories[0]?.id || ''));
  const [label, setLabel] = useState('');
  const [type, setType] = useState('text');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showRemoved, setShowRemoved] = useState(false);
  useEffect(() => { setDrafts({}); }, [source]);
  const category = categories.find(item => String(item.id) === categoryId) || categories[0];
  const saved = category ? [...configuredBuiltinInputs(category), ...parseFieldJson<InputDefinition[]>(category.custom_fields, [])] : [];
  const fields = category ? drafts[String(category.id)] ?? saved : [];
  const edit = (id: string, patch: Partial<InputDefinition>) => setDrafts(current => ({ ...current, [category.id]: fields.map(field => field.id === id ? { ...field, ...patch } : field) }));
  const persist = async (next: InputDefinition[]) => {
    setBusy(true); setError('');
    try {
      await api(`/categories/${category.id}/fields`, {
        fields: next.filter(field => !field.builtin).map(({ id, label, type }) => ({ id, label, type })),
        builtin_fields: next.filter(field => field.builtin).map(({ id, label, visible }) => ({ id, label, visible: visible !== false }))
      }, 'PUT');
      await refresh();
      setDrafts(current => { const copy = { ...current }; delete copy[String(category.id)]; return copy; });
      toast('Input fields saved. Employees will see the updated form.');
      return true;
    } catch (e) { setError((e as Error).message); return false; }
    finally { setBusy(false); }
  };
  return <section className="panel category-input-settings"><div className="panel-heading"><div><h2>Daily report input fields</h2><p>Edit the existing form inputs, remove inputs, or add new ones below.</p></div></div>
    <FilterSelect forcePills horizontal label="Form" value={[String(category?.id || '')]} multiple={false} options={categories.map(item => ({ value: String(item.id), label: item.name }))} onChange={values => { setCategoryId(values[0] || ''); setShowRemoved(false); }} />
    {error && <div role="alert" className="error">{error}</div>}
    <fieldset disabled={busy || !category} className="input-field-controls"><form className="inline category-input-add" onSubmit={async e => {
      e.preventDefault();
      if (!label.trim()) return;
      if (fields.filter(field => !field.builtin).length >= 30) { setError('A form can have up to 30 additional input fields.'); return; }
      const next = [...fields, { id: crypto.randomUUID().replaceAll('-', ''), label: label.trim(), type }];
      if (await persist(next)) setLabel('');
    }}><Field label="New input field name"><input required maxLength={80} value={label} placeholder="e.g. Client profile link" onChange={e => setLabel(e.target.value)} /></Field><FilterSelect label="Input type" horizontal={false} multiple={false} value={[type]} options={[{ value: 'text', label: 'Text' }, { value: 'link', label: 'Link' }, { value: 'file', label: 'File upload' }]} onChange={values => setType(values[0])} /><button className="primary"><Plus size={15} />Add input field</button></form>
    <div className="table-scroll"><table><thead><tr><th>Input field</th><th>Input type</th><th>Action</th></tr></thead><tbody>{fields.filter(field => showRemoved || field.visible !== false).map(field => <tr key={field.id} className={field.visible === false ? 'removed-input' : ''}><td><input aria-label={`${field.label} field label`} maxLength={80} value={field.label} onChange={e => edit(field.id, { label: e.target.value })} /></td><td>{field.builtin ? <span className="badge">{field.type === 'select' ? 'Choices' : field.type}</span> : <div className="input-type-pills"><FilterSelect label={`${field.label} input type`} horizontal={false} multiple={false} value={[field.type]} options={[{ value: 'text', label: 'Text' }, { value: 'link', label: 'Link' }, { value: 'file', label: 'File upload' }]} onChange={values => edit(field.id, { type: values[0] })} /></div>}</td><td>{field.visible === false ? <button className="text-button" type="button" onClick={() => void persist(fields.map(item => item.id === field.id ? { ...item, visible: true } : item))}>Restore</button> : <button className="text-button danger" type="button" aria-label={'Remove input ' + field.label} onClick={() => void persist(field.builtin ? fields.map(item => item.id === field.id ? { ...item, visible: false } : item) : fields.filter(item => item.id !== field.id))}><Trash2 size={14} />Remove</button>}</td></tr>)}</tbody></table></div>
    <div className="inline input-field-actions"><button type="button" className="primary" disabled={JSON.stringify(fields) === JSON.stringify(saved)} onClick={() => void persist(fields)}>{busy ? 'Saving…' : 'Save input changes'}</button>{fields.some(field => field.visible === false) && <button type="button" className="text-button" onClick={() => setShowRemoved(value => !value)}>{showRemoved ? 'Hide removed inputs' : 'Show removed inputs'}</button>}</div></fieldset>
  </section>;
}
