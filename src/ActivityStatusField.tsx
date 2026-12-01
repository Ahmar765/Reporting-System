import { Field } from './components';
import { activityStatusLabel, activityStatusOptions, CUSTOM_STATUS_LIMIT } from '../shared/activity-status';
import { inputPresentation } from '../shared/category-fields';
import type { Row } from './api';
import { FilterSelect } from './FilterSelect';

export default function ActivityStatusField({ category, status, message, onChange, definition }: {
  category: string;
  status: string;
  message: string;
  definition?: Row;
  onChange: (patch: { status: string; status_message: string }) => void;
}) {
  const options = activityStatusOptions(category);
  const savedStatus = !options.some(option => option.value === status);
  const presentation = inputPresentation(definition || { name: category }, 'Status');
  if (!presentation.visible) return null;
  return <div className="activity-status-fields">
    <FilterSelect forcePills label={presentation.label} horizontal={false} multiple={false} value={[status]} options={savedStatus ? [{ value: status, label: activityStatusLabel(status) + ' (saved status)' }, ...options] : options} onChange={values => onChange({ status: values[0], status_message: '' })} />
    {status === 'custom' && <Field label="Custom status message" hint={`Up to ${CUSTOM_STATUS_LIMIT} characters.`}><textarea required maxLength={CUSTOM_STATUS_LIMIT} rows={2} value={message} onChange={e => onChange({ status: 'custom', status_message: e.target.value })} /></Field>}
  </div>;
}
