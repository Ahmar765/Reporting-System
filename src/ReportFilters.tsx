import { useState } from 'react';
import { CalendarDays, ChevronDown, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { Field } from './components';
import { FilterSelect } from './FilterSelect';
import type { Row } from './api';

export default function ReportFilters({ data, filters, setFilters, preset, selectPeriod, setPreset }: {
  data: Row;
  filters: Row;
  setFilters: (filters: Row) => void;
  preset: string;
  selectPeriod: (preset: string) => void;
  setPreset: (preset: string) => void;
}) {
  const [expanded, setExpanded] = useState(() => window.matchMedia('(min-width: 701px)').matches);
  const admin = data.user.access === 'admin';
  const count = ['category', 'status', 'user', 'role'].reduce((sum, key) => sum + filters[key].length, 0);
  const format = (date: string) => date && new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(date + 'T12:00:00Z'));
  return <section className="workspace-filters" aria-label="Report filters">
    <div className="filter-toolbar">
      <button type="button" className="filter-toggle" aria-expanded={expanded} aria-controls="report-filter-controls" onClick={() => setExpanded(!expanded)}>
        <SlidersHorizontal size={17} aria-hidden="true" /><span>Filters</span>{count > 0 && <span className="filter-count">{count}</span>}<ChevronDown size={15} className={expanded ? 'rotated' : ''} aria-hidden="true" />
      </button>
      <span className="filter-period"><CalendarDays size={15} aria-hidden="true" />{format(filters.start)} – {format(filters.end)}</span>
      {count > 0 && <button type="button" className="filter-reset text-button" onClick={() => setFilters({ ...filters, category: [], status: [], user: [], role: [] })}><RotateCcw size={14} />Clear filters</button>}
    </div>
    <div id="report-filter-controls" hidden={!expanded}>
      <div className="filterbar report-filterbar">
        <FilterSelect label="Category" allLabel="All categories" value={filters.category} options={data.categories.map((c: Row) => ({ value: String(c.id), label: c.name }))} onChange={category => setFilters({ ...filters, category })} />
        <FilterSelect label="Status" allLabel="All statuses" value={filters.status} options={['draft', 'submitted', 'correction_requested', 'corrected', 'approved', 'late'].map(value => ({ value, label: value.replaceAll('_', ' ') }))} onChange={status => setFilters({ ...filters, status })} />
        {admin && <>
          <FilterSelect label="Employee" allLabel="All team members" value={filters.user} options={data.users.map((u: Row) => ({ value: String(u.id), label: u.name + (!u.active ? ' (inactive)' : '') }))} onChange={user => setFilters({ ...filters, user })} />
          <FilterSelect label="Role" allLabel="All roles" value={filters.role} options={data.roles.map((r: Row) => ({ value: String(r.id), label: r.name }))} onChange={role => setFilters({ ...filters, role })} />
        </>}
        <div className="report-date-row">
          <FilterSelect label="Reporting period" value={[preset]} multiple={false} options={[{ value: 'day', label: 'Today' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'previous', label: 'Previous month' }, { value: 'custom', label: 'Date range' }]} onChange={value => selectPeriod(value[0] || preset)} />
          <Field label="From"><input type="date" required max={filters.end || undefined} value={filters.start} onChange={event => { if (!event.target.value || event.target.value > filters.end) return; setPreset('custom'); setFilters({ ...filters, start: event.target.value }); }} /></Field>
          <Field label="To"><input type="date" required min={filters.start || undefined} value={filters.end} onChange={event => { if (!event.target.value || event.target.value < filters.start) return; setPreset('custom'); setFilters({ ...filters, end: event.target.value }); }} /></Field>
        </div>
      </div>
    </div>
  </section>;
}
