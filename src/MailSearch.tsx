import { useEffect, useRef, useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import './mail-search.css';

export type MailFilters = { query: string; from: string; to: string; subject: string; words: string; excludes: string; size: string; comparison: string; unit: string; date: string; within: string; scope: string; attachments: boolean };
const defaults: MailFilters = { query: '', from: '', to: '', subject: '', words: '', excludes: '', size: '', comparison: 'greater', unit: 'MB', date: '', within: '1', scope: 'all', attachments: false };

export default function MailSearch({ busy, active, onSearch, onClear }: { busy: boolean; active: boolean; onSearch: (filters: MailFilters) => void; onClear: () => void }) {
  const [filters, setFilters] = useState(defaults), [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null), first = useRef<HTMLInputElement>(null), toggle = useRef<HTMLButtonElement>(null);
  const close = () => { setOpen(false); toggle.current?.focus(); };
  useEffect(() => {
    if (!open) return;
    first.current?.focus();
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.stopPropagation(); setOpen(false); toggle.current?.focus(); } };
    document.addEventListener('pointerdown', outside); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);
  const change = (key: keyof MailFilters, value: string | boolean) => setFilters(current => ({ ...current, [key]: value }));
  const submit = (event: React.FormEvent) => { event.preventDefault(); if (busy) return; onSearch(filters); if (open) close(); };
  const clear = () => { setFilters(defaults); onClear(); };
  return <div className="mail-search" ref={root}>
    <form className="mail-search-bar" role="search" onSubmit={submit}>
      <button type="submit" className="icon-button" aria-label="Search mailbox" disabled={busy}><Search size={21} /></button>
      <input type="search" aria-label="Search mail" placeholder="Search mail" maxLength={500} value={filters.query} onChange={event => change('query', event.target.value)} disabled={busy} />
      {active && <button type="button" className="icon-button" aria-label="Clear mail search" disabled={busy} onClick={clear}><X size={18} /></button>}
      <button ref={toggle} type="button" className={'icon-button' + (active ? ' is-active' : '')} aria-label="Advanced mail search" aria-expanded={open} aria-controls="mail-search-filters" onClick={() => setOpen(value => !value)} disabled={busy}><SlidersHorizontal size={21} /></button>
    </form>
    {open && <div className="mail-search-popup" id="mail-search-filters" role="dialog" aria-label="Advanced mail search">
      <div className="mail-search-heading"><h2>Search options</h2><button type="button" className="icon-button" aria-label="Close search options" onClick={close}><X size={19} /></button></div>
      <form onSubmit={submit}>
        {([['from', 'From'], ['to', 'To'], ['subject', 'Subject'], ['words', 'Has the words'], ['excludes', "Doesn't have"]] as const).map(([key, label], index) => <label className="mail-search-field" key={key}><span>{label}</span><input ref={index === 0 ? first : undefined} type="text" maxLength={500} value={filters[key]} onChange={event => change(key, event.target.value)} /></label>)}
        <div className="mail-search-field"><span>Size</span><div className="mail-search-size"><select aria-label="Size comparison" value={filters.comparison} onChange={event => change('comparison', event.target.value)}><option value="greater">Greater than</option><option value="less">Less than</option></select><input type="number" aria-label="Email size" min="0.001" step="any" value={filters.size} onChange={event => change('size', event.target.value)} /><select aria-label="Size unit" value={filters.unit} onChange={event => change('unit', event.target.value)}>{['MB', 'KB', 'B'].map(unit => <option key={unit}>{unit}</option>)}</select></div></div>
        <div className="mail-search-field"><span>Date within</span><div className="mail-search-date"><select aria-label="Date within" value={filters.within} onChange={event => change('within', event.target.value)}>{[1, 3, 7, 14, 30, 90, 365].map(days => <option key={days} value={days}>{days} {days === 1 ? 'day' : 'days'}</option>)}</select><input aria-label="Search date" type="date" value={filters.date} onChange={event => change('date', event.target.value)} /></div></div>
        <label className="mail-search-field"><span>Search</span><select value={filters.scope} onChange={event => change('scope', event.target.value)}><option value="all">All mail (Inbox & Sent)</option><option value="inbox">Inbox</option><option value="sent">Sent</option></select></label>
        <div className="mail-search-checks"><label><input type="checkbox" checked={filters.attachments} onChange={event => change('attachments', event.target.checked)} />Has attachment</label><label title="This mailbox contains email only; chats are never included."><input type="checkbox" checked disabled />Don't include chats</label></div>
        <div className="mail-search-footer"><button type="button" className="text-button" onClick={clear}>Reset filters</button><button type="submit" className="primary" disabled={busy}>Search</button></div>
      </form>
    </div>}
  </div>;
}
