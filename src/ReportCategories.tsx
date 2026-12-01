import './report-categories.css';

export default function ReportCategories({ names, showLabel = true }: { names: string[]; showLabel?: boolean }) {
  const unique = [...new Set(names.filter(Boolean))];
  return <div className="report-category-summary">{showLabel && <span className="report-category-label">Categories worked on</span>}{unique.length ? <ul className="report-category-tags" aria-label="Categories worked on">{unique.map(name => <li key={name}>{name}</li>)}</ul> : <span className="report-category-empty">No activity categories recorded yet.</span>}</div>;
}
