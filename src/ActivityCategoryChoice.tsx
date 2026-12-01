import type { Row } from './api';

export default function ActivityCategoryChoice({ categories, value, onChange, disabled }: { categories: Row[]; value: number; onChange: (id: number) => void; disabled?: boolean }) {
  return <div className="activity-category-picker">
    <span className="activity-category-label">Category</span>
    <div className="activity-category-options" role="group" aria-label="Activity category">{categories.map(category => <button key={category.id} type="button" disabled={disabled} aria-pressed={value === Number(category.id)} className={value === Number(category.id) ? 'selected' : ''} onClick={() => onChange(Number(category.id))}>{category.name}</button>)}</div>
  </div>;
}
