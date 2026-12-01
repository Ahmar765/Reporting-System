import { ChevronDown, Check, X } from 'lucide-react';
import { useId } from 'react';

export type FilterOption = { value: string; label: string };

/** Pill-style, accessible multi-select used for data filters. */
export function FilterSelect({ label, value, options, onChange, allLabel, multiple = true, horizontal = true, forcePills = false }: {
  label: string;
  value: string[];
  options: FilterOption[];
  onChange: (value: string[]) => void;
  allLabel?: string;
  multiple?: boolean;
  horizontal?: boolean;
  forcePills?: boolean;
}) {
  const id = useId();
  const selectedLabels = options.filter(option => value.includes(option.value)).map(option => option.label);
  const toggle = (item: string) => onChange(multiple ? value.includes(item) ? value.filter(v => v !== item) : [...value, item] : [item]);
  const inline = forcePills || options.length <= 6;
  const className = 'field filter-select' + (horizontal ? ' horizontal-filter' : '');
  if (inline) return <div className={className}>
    <span id={id} className="filter-select-label">{label}</span>
    <div className="filter-pill-group" role="group" aria-labelledby={id}>
      {multiple && <button type="button" className="filter-pill" aria-pressed={!value.length} onClick={() => onChange([])}>{allLabel || `All ${label.toLowerCase()}`}</button>}
      {options.map(option => <button type="button" key={option.value} className="filter-pill" aria-pressed={value.includes(option.value)} onClick={() => toggle(option.value)}>{option.label}</button>)}
    </div>
  </div>;
  return <div className={className}>
    <span id={id} className="filter-select-label">{label}</span>
    <details className="filter-select-details">
      <summary aria-labelledby={id}>
        <span>{!value.length ? multiple ? allLabel || `All ${label.toLowerCase()}` : options[0]?.label : multiple ? selectedLabels.length === 1 ? selectedLabels[0] : `${selectedLabels.length} selected` : selectedLabels[0]}</span>
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <div className="filter-select-menu" role="group" aria-label={label}>
        {options.map(option => <button type="button" key={option.value} className="filter-select-option" aria-pressed={value.includes(option.value)} onClick={() => toggle(option.value)}>
          {multiple && <span className="filter-select-check">{value.includes(option.value) && <Check size={14} />}</span>}{option.label}
        </button>)}
        {multiple && value.length > 0 && <button type="button" className="filter-select-clear" onClick={() => onChange([])}><X size={14} />Clear selection</button>}
      </div>
    </details>
  </div>;
}
