import type { Row } from './query.js';

// Presentation policy only. Authentication, authorization and stored audit records
// continue to use the original administrator profile.
export function isRecoveryAdministrator(user: Row) {
  return user.access === 'admin' && String(user.email).toLowerCase() === 'admin1@gmail.com';
}

export function workspaceAccountName(user: Row) {
  return isRecoveryAdministrator(user) ? 'Administrator' : user.name;
}

export function displayAuditDetails(value: string) {
  return value.replace(/secret admin/gi, 'Recovery administrator').replace(/admin1@gmail\.com/gi, '[recovery account]');
}
