import { UPWORK_FIELDS, isUpwork } from './upwork-entry.js';
import { isLinkedIn } from './linkedin-entry.js';

export type InputDefinition = { id: string; label: string; type: string; builtin?: boolean; visible?: boolean };
export function parseFieldJson<T>(value: unknown, fallback: T): T {
  try { return (typeof value === 'string' ? JSON.parse(value) : value) ?? fallback; } catch { return fallback; }
}
export function builtinInputs(name: string): InputDefinition[] {
  const field = (id: string, label: string, type = 'text'): InputDefinition => ({ id, label, type, builtin: true, visible: true });
  if (isUpwork(name)) return [field('activity.status', 'Status', 'select'), ...UPWORK_FIELDS.map(([key, label]) => field('upwork.' + key, label, ['rate','boost','connects'].includes(key) ? 'number' : key.endsWith('_date') ? 'date' : key === 'job_post_link' ? 'link' : ['cover_letter','comments'].includes(key) ? 'textarea' : ['payment_model','view','lead'].includes(key) ? 'select' : 'text'))];
  if (isLinkedIn(name)) return [field('linkedin.date', 'Date', 'date'), field('linkedin.jobLink', 'LinkedIn Job Link', 'link'), field('linkedin.company', 'Company Name'), field('linkedin.clientName', 'Client Name'), field('linkedin.profileLink', 'Profile Link', 'link'), field('linkedin.postLink', 'Post Link', 'link'), field('linkedin.connectionName', 'Connection name'), field('linkedin.connectionLink', 'Connection Link', 'link'), field('linkedin.name', 'Name'), field('linkedin.status', 'Status')];
  return [field('activity.title', 'Activity name'), field('activity.status', 'Status', 'select'), field('activity.actual', 'Actual quantity', 'number'), field('activity.unit', 'Measurement unit'), field('activity.minutes', 'Time spent (minutes)', 'number'), field('activity.description', 'Description', 'textarea'), field('activity.outcome', 'Outcome', 'textarea'), field('activity.notes', 'Notes', 'textarea'), field('activity.links', 'Evidence and task links', 'link')];
}
export function configuredBuiltinInputs(category: { name?: string; field_overrides?: unknown }): InputDefinition[] {
  const overrides = parseFieldJson<Record<string, { label?: string; visible?: boolean }>>(category.field_overrides, {});
  return builtinInputs(category.name || '').map(field => ({ ...field, ...overrides[field.id] }));
}
export function inputPresentation(category: { name?: string; field_overrides?: unknown }, label: string) {
  const base = label.replace(/\s*·\s*\d+$/, '');
  const definitions = builtinInputs(category.name || '');
  const original = definitions.find(field => field.label === base);
  const configured = original && configuredBuiltinInputs(category).find(field => field.id === original.id);
  return { visible: configured?.visible !== false, label: configured ? label.replace(base, configured.label) : label };
}
