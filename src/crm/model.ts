import type { CrmActor, CrmConfig, CrmPerson, CrmRecord, CrmState } from '../../server/crm-domain';
export type { CrmActor, CrmConfig, CrmPerson, CrmRecord, CrmState, CrmTask, CrmFields } from '../../server/crm-domain';
export { LEAD_STAGES, PROSPECT_STAGES, CHANNELS, crmAlerts, crmFields, classify, isManager, canWork, fillCrmTemplate, normalizeCrmImport, recordIdentity, mergeCrmImport } from '../../server/crm-domain';
export type CrmData = CrmState & { actor: CrmActor };
export type Mutate = (path: string, body: unknown, method?: string) => Promise<any>;
export const ownerName = (people: CrmPerson[], id: number | null) => people.find(p => p.id === id)?.name || (id === null ? 'No owner' : 'Former team member');
export const money = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n);
export const stagesFor = (r: CrmRecord) => r.kind === 'lead' ? ['New','Contacted','Proposal sent','Won','Lost'] : ['New','Request sent','Connected','Messaged','Replied','Meeting booked','Closed'];
export const canAssign = (actor: CrmActor) => ['admin','manager'].includes(actor.role);
export function downloadCrm(records: CrmRecord[], people: CrmPerson[]) {
  const columns = ['name','email','phone','company','title','kind','stage','channel','source','country','city','value','heat','score','tier','segment','owner','created','lastContact','contacts','notes'] as const;
  const cell = (v: unknown) => { let s = String(v ?? ''); if (/^[\s\u0000-\u001f]*[=+@-]/.test(s)) s = "'" + s; return '"' + s.replaceAll('"','""') + '"'; };
  const csv = '\uFEFF' + [columns.join(','), ...records.map(r => columns.map(k => cell(k === 'owner' ? ownerName(people, r.owner) : r[k])).join(','))].join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), a = document.createElement('a');
  a.href = url; a.download = 'cadence-crm.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const alertLabels: Record<keyof CrmConfig['alerts'], string> = { hotHours: 'Hot lead without contact (hours)', newHours: 'New lead without contact (hours)', unassignedHours: 'Lead without owner (hours)', proposalDays: 'Proposal follow-up (days)', quietDays: 'Quiet conversation (days)', replyDays: 'Unanswered prospect reply (days)', connectDays: 'Connected without message (days)', followupDays: 'Message follow-up (days)', requestDays: 'Pending connection request (days)' };
