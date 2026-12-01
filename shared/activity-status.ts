export const ACTIVITY_STATUSES = ['completed', 'in_progress', 'blocked', 'submitted', 'viewed', 'chat_open', 'closed', 'custom'] as const;
export type ActivityStatus = typeof ACTIVITY_STATUSES[number];
export const CUSTOM_STATUS_LIMIT = 500;
const labels: Record<ActivityStatus, string> = {
  completed: 'Completed', in_progress: 'In progress', blocked: 'Blocked',
  submitted: 'Submitted', viewed: 'Viewed', chat_open: 'Chat open', closed: 'Closed', custom: 'Custom message'
};

export function activityStatusOptions(category: string): { value: ActivityStatus; label: string }[] {
  const statuses: ActivityStatus[] = /\bupwork\b/i.test(category) ? ['submitted', 'viewed', 'chat_open', 'closed']
    : /\bfiverr?\b/i.test(category) ? ['chat_open', 'closed'] : ['completed', 'in_progress', 'blocked'];
  return [...statuses, 'custom' as const].map(value => ({ value, label: labels[value] }));
}

export function activityStatusLabel(status: unknown, message?: unknown): string {
  if (status === 'custom') return String(message || 'Custom message');
  return labels[status as ActivityStatus] || String(status || '').replaceAll('_', ' ');
}

export function allowedActivityStatus(category: string, status: string): boolean {
  // Older reports used these three values for every category. They remain valid
  // when a saved report is reopened; new entries use the platform-specific menu.
  return ['completed', 'in_progress', 'blocked'].includes(status)
    || activityStatusOptions(category).some(option => option.value === status);
}
