import { useMemo, useState } from 'react';
import { callingFields, callingColumns, callingValueCounts, callingGraphs, filterCallingRows, type CallingRow, type CallingFilters, type CallingField } from '../shared/calling-data';
import { Empty } from './components';
import CallingGraph from './CallingGraph';
import { FilterSelect } from './FilterSelect';

export default function CallingDataInsights({ headers, rows }: { headers: string[]; rows: CallingRow[] }) {
  const [filters, setFilters] = useState<CallingFilters>({});
  const columns = useMemo(() => callingColumns(headers), [headers]);
  const options = useMemo(() => Object.fromEntries(callingFields.map(field => [field.id, callingValueCounts(rows, columns, field.id)])), [rows, columns]);
  const filtered = useMemo(() => filterCallingRows(rows, columns, filters), [rows, columns, filters]);
  const graphs = useMemo(() => callingGraphs(filtered, columns), [filtered, columns]);
  const activeFilters = Object.values(filters).filter(value => value !== undefined).length;
  const selectedValues = (field: CallingField): (string | null)[] => {
    const selected = filters[field];
    return selected === undefined ? [] : Array.isArray(selected) ? selected : [selected];
  };
  const change = (field: CallingField, values: string[]) => setFilters(current => {
    const next = { ...current };
    if (!values.length) delete next[field];
    else next[field] = values.map(value => value === 'blank' ? null : value.slice(6));
    return next;
  });
  return <div className="calling-data-insights">
    <div className="panel-heading"><div><h3>Calling data filters</h3><p>Filter the attributes inside the selected files. All five filters work together.</p></div>{activeFilters > 0 && <button type="button" className="text-button" onClick={() => setFilters({})}>Reset calling filters</button>}</div>
    <div className="filterbar upload-filters calling-filters calling-filterbar">{callingFields.map(field => <FilterSelect key={field.id} label={field.label} allLabel={`All ${field.label.toLowerCase()} values`} value={selectedValues(field.id).map(value => value === null ? 'blank' : 'value:' + value)} onChange={values => change(field.id, values)} options={options[field.id].map(option => ({value:option.value === null ? 'blank' : 'value:' + option.value,label:option.label}))}/>)}</div>
    <p className="muted small" role="status">Showing {filtered.length.toLocaleString()} of {rows.length.toLocaleString()} calling records. Graphs count records across all selected files.</p>
    {!filtered.length ? <Empty title={rows.length ? 'No matching calling records' : 'No calling records in these files'} text={rows.length ? 'Change a filter or reset the calling filters to see the graphs.' : 'Select a file containing calling records.'} /> : <div className="dashboard-grid upload-charts">{graphs.map(graph => <CallingGraph key={graph.id} graph={graph} />)}</div>}
  </div>;
}
