import { z } from 'zod/v4';

export const LEAD_STAGES = ['New', 'Contacted', 'Proposal sent', 'Won', 'Lost'] as const;
export const PROSPECT_STAGES = ['New', 'Request sent', 'Connected', 'Messaged', 'Replied', 'Meeting booked', 'Closed'] as const;
export const CHANNELS = ['LinkedIn', 'Facebook', 'Instagram', 'Search', 'Website', 'WhatsApp', 'Email', 'Referral', 'Event', 'Other'] as const;
export const CRM_ROLES = ['manager', 'sales', 'viewer'] as const;
export type CrmRole = 'admin' | typeof CRM_ROLES[number];
export type CrmActor = { id: number; uid: string; name: string; role: CrmRole };
export type CrmPerson = { id: number; uid: string; name: string; active: boolean; role: CrmRole };
const line = (max = 200) => z.string().trim().max(max);
const link = z.union([z.literal(''), z.url().refine(s => /^https?:\/\//i.test(s), 'Use an HTTP(S) link')]);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s => !isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s, 'Invalid date');
export const crmFields = z.object({
  name: line(120).min(1), email: z.union([z.literal(''), z.email().max(200)]).default(''),
  phone: line(50).default(''), company: line().default(''), title: line().default(''), headline: line(500).default(''),
  website: link.default(''), linkedin: link.default(''), links: z.array(link).max(10).default([]),
  city: line(100).default(''), country: line(100).default(''), timezone: line(80).default('').refine(s => { try { if (s) new Intl.DateTimeFormat('en', { timeZone: s }); return true; } catch { return false; } }, 'Invalid time zone'),
  industry: line(120).default(''), degree: z.enum(['', '1st', '2nd', '3rd']).default(''),
  channel: z.enum(CHANNELS).default('Other'), source: line(160).default('Added by team'),
  followed: line(50).default(''), visited: z.union([z.literal(''), day]).default(''),
  project: line(500).default(''), value: z.number().finite().min(0).max(1e12).default(0),
  heat: z.enum(['Hot', 'Warm', 'Cold']).default('Warm'), notes: line(10000).default(''),
  whatsapp: z.boolean().default(false)
});
export type CrmFields = z.infer<typeof crmFields>;
export type CrmTask = { id: string; title: string; due: string; owner: number | null; creator: number; done: boolean; created: string; completed: string | null };
export type CrmRecord = CrmFields & {
  id: string; kind: 'lead' | 'prospect'; origin: string; stage: string; owner: number | null;
  version: number; created: string; updated: string; stageAt: string; lastContact: string | null; contacts: number;
  closeReason: string; archived: boolean; score: number; tier: string; segment: string; fit: string;
  seniority: string; market: string; why: string[]; nextStep: string; tasks: CrmTask[];
};
export type CrmEvent = { id: string; recordId: string; at: string; actor: number; actorUid: string; actorName: string; kind: string; text: string };
export type CrmConfig = { version: number; note: string; updated: string; alerts: { hotHours: number; newHours: number; unassignedHours: number; proposalDays: number; quietDays: number; replyDays: number; connectDays: number; followupDays: number; requestDays: number }; templates: { id: string; name: string; scope: 'lead' | 'prospect'; stage: string; segment: string; subject: string; text: string }[] };
export type CrmState = { records: CrmRecord[]; events: CrmEvent[]; people: CrmPerson[]; config: CrmConfig; versions: CrmConfig[] };
export class CrmError extends Error { constructor(public status: number, message: string) { super(message); } }
const fail = (status: number, message: string): never => { throw new CrmError(status, message); };
export const isManager = (a: CrmActor) => a.role === 'admin' || a.role === 'manager';
export const canRead = (a: CrmActor, r: CrmRecord) => a.role !== 'sales' || r.owner === null || r.owner === a.id;
export const canWork = (a: CrmActor, r: CrmRecord) => a.role !== 'viewer' && canRead(a, r) && !r.archived;
export function defaultCrmConfig(): CrmConfig {
  return { version: 0, note: 'Built-in defaults', updated: '', alerts: { hotHours: 2, newHours: 24, unassignedHours: 4, proposalDays: 3, quietDays: 7, replyDays: 1, connectDays: 2, followupDays: 5, requestDays: 10 }, templates: [
    { id: 'lead-intro', name: 'First contact', scope: 'lead', stage: 'New', segment: '', subject: 'Your project with AiBit Sol', text: 'Hi {first}, thanks for your interest in AiBit Sol. I would love to learn more about {project}. Would you have time for a short call?\n{agent}' },
    { id: 'lead-follow', name: 'Follow-up', scope: 'lead', stage: 'Contacted', segment: '', subject: 'Following up', text: 'Hi {first}, following up on our conversation about {project}. What would be a useful next step for you?\n{agent}' },
    { id: 'proposal-follow', name: 'Proposal follow-up', scope: 'lead', stage: 'Proposal sent', segment: '', subject: 'Any questions about the proposal?', text: 'Hi {first}, have you had a chance to review our proposal? Happy to walk through any questions.\n{agent}' },
    { id: 'connect', name: 'Connection note', scope: 'prospect', stage: 'New', segment: '', subject: '', text: 'Hi {first}, I came across your work at {company}. I would be glad to connect and learn more. {agent_first}, AiBit Sol' },
    { id: 'first-message', name: 'First message', scope: 'prospect', stage: 'Connected', segment: '', subject: 'Nice to connect', text: 'Hi {first}, thanks for connecting. At AiBit Sol we help teams with software, websites and automation. Is there anything your team at {company} is looking to improve?\n{agent_first}' },
    { id: 'prospect-follow', name: 'Follow-up', scope: 'prospect', stage: 'Messaged', segment: '', subject: 'Checking in', text: 'Hi {first}, just checking in on my last message. Happy to reconnect whenever the timing is right.\n{agent_first}' }
  ] };
}
export function emptyCrm(): CrmState { return { records: [], events: [], people: [], config: defaultCrmConfig(), versions: [] }; }
export function classify(r: Pick<CrmFields, 'title' | 'headline' | 'country' | 'source' | 'followed' | 'visited' | 'degree' | 'channel'>, at = new Date()) {
  const t = `${r.title} ${r.headline}`.toLowerCase();
  const student = /student|undergraduate|seeking internship/.test(t);
  const owner = /\b(founder|co-founder|owner|ceo|cto|cio|coo|president|chief)\b/.test(t);
  const director = /\b(director|head|vp|vice president)\b/.test(t);
  const manager = /\b(manager|lead)\b/.test(t);
  const seniority = student ? 'Student' : owner ? 'Owner or C-level' : director ? 'Director or head' : manager ? 'Manager' : t.trim() ? 'Individual' : 'Unknown';
  const segment = student ? 'Student' : /recruit|human resources|\bhr\b/.test(t) ? 'HR or recruiter' : /agency|white.label|consultan/.test(t) ? 'Partner' : /professor|teacher|education|university/.test(t) ? 'Education' : owner ? (/\b(cto|cio)\b|technology|engineering/.test(t) ? 'Tech buyer' : 'Potential client') : director || manager ? 'Tech buyer' : /developer|engineer|designer|freelance|open to work/.test(t) ? 'Talent' : /investor|advisor|community/.test(t) ? 'Connector' : 'Other';
  const target = /^(united states|usa|us|united kingdom|uk|canada|australia|new zealand|united arab emirates|uae|saudi arabia|qatar|kuwait|bahrain|oman|south africa|ireland|germany|netherlands|france|spain|italy|sweden|norway|denmark|finland|switzerland|belgium|austria|portugal|poland|singapore)$/i.test(r.country);
  const market = target ? 'Target market' : r.country ? 'Other country' : 'Unknown';
  const base: Record<string, number> = { 'Potential client': 40, 'Tech buyer': 40, Partner: 32, Connector: 22, 'HR or recruiter': 18, Education: 18, Other: 8, Talent: 4, Student: 0 };
  const why = [`${segment}: ${base[segment]}`, `${seniority}: ${owner ? 20 : director ? 14 : manager ? 7 : 0}`, `${market}: ${target ? 20 : r.country ? 8 : 4}`];
  let score = base[segment] + (owner ? 20 : director ? 14 : manager ? 7 : 0) + (target ? 20 : r.country ? 8 : 4);
  if (r.followed && r.visited) { score += 10; why.push('Follower and page visitor: 10'); }
  else if (r.visited) { score += 6; why.push('Page visitor: 6'); }
  if (r.visited) { const days = (at.getTime() - Date.parse(r.visited)) / 86400000; const points = days >= 0 && days <= 14 ? 10 : days >= 0 && days <= 45 ? 6 : days >= 0 && days <= 90 ? 3 : 0; score += points; if (points) why.push(`Recent visit: ${points}`); }
  if (r.degree === '1st' || r.degree === '2nd') { const p = r.degree === '1st' ? 8 : 3; score += p; why.push(`${r.degree} connection: ${p}`); }
  if (/hiring/.test(t)) { score += 6; why.push('Hiring signal: 6'); }
  if (/ad lead form/i.test(r.source)) { score += 25; why.push('Ad form submitted: 25'); }
  if (segment === 'Talent' || segment === 'Student') { score = Math.min(25, score); why.push('Talent/student cap: 25'); }
  score = Math.min(100, score);
  const fit = segment === 'Partner' ? 'White-label partnership' : segment === 'Connector' ? 'Referral partnership' : segment === 'Education' ? 'Education software' : ['Talent', 'Student'].includes(segment) ? 'Hiring pool' : /ai|automation/.test(t) ? 'AI and automation' : 'Custom software or web app';
  return { score, tier: score >= 70 ? 'A' : score >= 50 ? 'B' : score >= 30 ? 'C' : 'D', segment, fit, seniority, market, why, nextStep: /ad lead form/i.test(r.source) ? 'Call or WhatsApp today (with consent)' : score < 30 ? 'Review profile; avoid a sales pitch' : r.degree === '1st' ? 'Send a relevant first message' : 'Review profile and send a connection request' };
}
export function crmAlerts(r: CrmRecord, config: CrmConfig, today: string, at = new Date()): string[] {
  if (r.archived) return [];
  const a = config.alerts, out: string[] = [];
  if (r.tasks.some(t => !t.done && t.due && t.due < today)) out.push('Task overdue');
  const hours = (s: string) => (at.getTime() - Date.parse(s)) / 36e5;
  if (['Won', 'Lost', 'Closed'].includes(r.stage)) return out;
  if (r.kind === 'lead') {
    if (!r.lastContact && r.stage === 'New' && hours(r.created) >= (r.heat === 'Hot' ? a.hotHours : a.newHours)) out.push(r.heat === 'Hot' ? 'Hot lead needs first contact' : 'No contact yet');
    if (!r.owner && hours(r.created) >= a.unassignedHours) out.push('No owner yet');
    if (r.stage === 'Proposal sent' && hours(r.lastContact || r.stageAt) >= a.proposalDays * 24) out.push('Proposal follow-up due');
    if (r.stage === 'Contacted' && hours(r.lastContact || r.stageAt) >= a.quietDays * 24) out.push('Conversation has gone quiet');
  } else {
    if (r.stage === 'Replied' && (!r.lastContact || r.lastContact < r.stageAt) && hours(r.stageAt) >= a.replyDays * 24) out.push('They replied; respond');
    if (r.stage === 'Connected' && (!r.lastContact || r.lastContact < r.stageAt) && hours(r.stageAt) >= a.connectDays * 24) out.push('Send the first message');
    if (r.stage === 'Messaged' && hours(r.lastContact || r.stageAt) >= a.followupDays * 24) out.push('Follow-up due');
    if (r.stage === 'Request sent' && hours(r.stageAt) >= a.requestDays * 24) out.push('Connection request pending');
  }
  return out;
}
export function fillCrmTemplate(text: string, r: CrmRecord, actor: CrmActor) {
  const values: Record<string, string> = { first: r.name.split(/\s+/)[0], name: r.name, company: r.company || 'your business', project: r.project || 'your project', agent: actor.name, agent_first: actor.name.split(/\s+/)[0], email: r.email };
  return text.replace(/\{(\w+)\}/g, (m, k: string) => values[k] ?? m);
}
const ident = z.string().regex(/^[A-Za-z0-9_-]{1,80}$/);
const stamp = z.number().int().nonnegative();
export function recordIdentity(r: Pick<CrmFields, 'email' | 'linkedin' | 'channel' | 'name' | 'company'>) {
  return r.linkedin ? `li:${r.linkedin.toLowerCase().replace(/\?.*|\/$/g, '').replace(/^http:/, 'https:')}` : r.email ? `email:${r.email.toLowerCase()}` : `name:${r.channel}:${r.name.toLowerCase().replace(/\s+/g, ' ')}:${r.company.toLowerCase()}`;
}
export function importRecordId(identity: string) {
  let a = 2166136261, b = 5381;
  for (const c of identity) { a = Math.imul(a ^ c.charCodeAt(0), 16777619); b = Math.imul(b, 33) ^ c.charCodeAt(0); }
  return `I_${(a >>> 0).toString(16)}_${(b >>> 0).toString(16)}`;
}
export function mergeCrmImport(a: CrmFields | undefined, b: CrmFields): CrmFields {
  if (!a) return b;
  const fields = { ...a, ...Object.fromEntries(Object.entries(b).filter(([,v]) => v !== '' && (!Array.isArray(v) || v.length))) } as CrmFields;
  if (a.channel === 'LinkedIn' && /follower|both/i.test(a.source + ' ' + b.source) && /visitor|both/i.test(a.source + ' ' + b.source)) fields.source = 'Both';
  return fields;
}
export function normalizeCrmImport(row: Record<string, unknown>, channel: string, source: string): CrmFields | null {
  const map = Object.fromEntries(Object.entries(row).map(([k, v]) => [k.toLowerCase().replace(/[^a-z0-9]/g, ''), String(v ?? '').trim()]));
  const get = (...keys: string[]) => keys.map(k => map[k]).find(Boolean) || '';
  const name = get('name', 'fullname') || [get('firstname'), get('lastname')].filter(Boolean).join(' ');
  if (!name) return null;
  const url = (s: string) => s && !/^https?:\/\//i.test(s) ? 'https://' + s : s;
  const visited = get('visited', 'visitdate', 'seen');
  return crmFields.parse({ name, email: get('email', 'emailaddress'), phone: get('phone', 'phonenumber', 'mobile'), company: get('company', 'companyname'), title: get('title', 'jobtitle', 'position'), headline: get('headline'), linkedin: url(get('linkedin', 'linkedinurl', 'linkedinprofile', 'linkedinprofileurl', 'profileurl', 'url')), website: url(get('website')), city: get('city'), country: get('country'), industry: get('industry'), degree: get('degree', 'connection'), channel, source: source || get('source') || 'Imported', followed: get('followed', 'followmonth'), visited: /^\d{4}-\d{2}-\d{2}$/.test(visited) ? visited : '', whatsapp: false });
}

// The same command handler runs behind Express and authenticated Firestore transport.
// Every write requires the visible record/config version to prevent lost updates.
export function handleCrm(state: CrmState, actor: CrmActor, path: string, method: string, raw?: unknown, at = new Date()): unknown {
  const u = new URL(path, 'https://cadence.local'), route = u.pathname, time = at.toISOString();
  const body = raw as Record<string, any> || {};
  const find = (id: string) => {
    const r = state.records.find(x => x.id === ident.parse(id));
    if (!r || !canRead(actor, r)) return fail(404, 'CRM record not found.');
    return r;
  };
  const ownerValid = (owner: number | null) => { if (owner !== null && !state.people.some(p => p.id === owner && p.active && p.role !== 'viewer')) fail(400, 'Choose an active sales owner.'); };
  const event = (r: CrmRecord, kind: string, text: string) => state.events.push({ id: `${r.id}_${r.version}`, recordId: r.id, at: time, actor: actor.id, actorUid: actor.uid, actorName: actor.name, kind, text: text.slice(0,2000) });
  const edit = (r: CrmRecord, version: unknown, archived = false) => {
    if (actor.role === 'viewer' || !canRead(actor, r) || r.archived && !archived) fail(403, 'You cannot change this CRM record.');
    if (stamp.parse(version) !== r.version) fail(409, 'This record changed in another session. Refresh before saving.');
    if (actor.role === 'sales' && r.owner === null) { r.owner = actor.id; r.tasks.forEach(t => { if (!t.done) t.owner = actor.id; }); }
    r.version++; r.updated = time;
  };
  const make = (fields: CrmFields, kind: 'lead' | 'prospect', id: string, owner: number | null): CrmRecord => ({ ...fields, ...classify(fields, at), id, kind, origin: kind, owner, stage: 'New', version: 1, created: time, updated: time, stageAt: time, lastContact: null, contacts: 0, closeReason: '', archived: false, tasks: [] });
  if (route === '/crm' && method === 'GET') return { actor, people: state.people, config: state.config, records: state.records.filter(r => canRead(actor, r)), versions: isManager(actor) ? state.versions : [] };
  if (route === '/crm/settings' && method === 'PUT') {
    if (actor.role !== 'admin') fail(403, 'Only administrators can change CRM settings.');
    if (stamp.parse(body.version) !== state.config.version) fail(409, 'Settings changed. Refresh before saving.');
    const alerts = z.object({ hotHours: z.number().min(0).max(8760), newHours: z.number().min(0).max(8760), unassignedHours: z.number().min(0).max(8760), proposalDays: z.number().min(0).max(365), quietDays: z.number().min(0).max(365), replyDays: z.number().min(0).max(365), connectDays: z.number().min(0).max(365), followupDays: z.number().min(0).max(365), requestDays: z.number().min(0).max(365) }).parse(body.alerts);
    const templates = z.array(z.object({ id: ident, name: line(80).min(1), scope: z.enum(['lead','prospect']), stage: line(80), segment: line(80), subject: line(160), text: line(3000).min(1) })).min(1).max(40).parse(body.templates);
    if (new Set(templates.map(t => t.id)).size !== templates.length) fail(400, 'Template IDs must be unique.');
    state.config = { version: state.config.version + 1, note: line(200).min(1).parse(body.note), updated: time, alerts, templates };
    state.versions.unshift(structuredClone(state.config)); return state.config;
  }
  if (route === '/crm/access' && method === 'PUT') {
    if (actor.role !== 'admin') fail(403, 'Only administrators can change CRM permissions.');
    const target = state.people.find(p => p.uid === body.uid);
    if (!target || target.role === 'admin') fail(400, 'Select an employee account.');
    target!.role = z.enum(CRM_ROLES).parse(body.role); return { ok: true };
  }
  if (route === '/crm/records' && method === 'POST') {
    if (actor.role === 'viewer') fail(403, 'Viewer access is read-only.');
    const fields = crmFields.parse(body.fields), kind = z.enum(['lead','prospect']).parse(body.kind);
    if (state.records.some(r => recordIdentity(r) === recordIdentity(fields))) fail(409, 'This person is already in the CRM, including archived records.');
    const id = ident.parse(body.id); if (state.records.some(r => r.id === id)) fail(409, 'Record already exists.');
    const owner = isManager(actor) ? z.number().int().positive().nullable().parse(body.owner ?? null) : actor.id; ownerValid(owner);
    const r = make(fields, kind, id, owner); state.records.push(r); event(r, 'created', `Added ${kind}`); return r;
  }
  if (route === '/crm/import' && method === 'POST') {
    if (actor.role === 'viewer') fail(403, 'Viewer access is read-only.');
    const rows = z.array(crmFields).min(1).max(50).parse(body.rows);
    let added = 0, updated = 0, skipped = 0;
    const touched = new Set<string>();
    for (const fields of rows) {
      const key = recordIdentity(fields), existing = state.records.find(r => canRead(actor, r) && (recordIdentity(r) === key || fields.email && r.email.toLowerCase() === fields.email.toLowerCase() || fields.linkedin && r.linkedin.toLowerCase().replace(/\/$/, '') === fields.linkedin.toLowerCase().replace(/\/$/, '')));
      if (existing) {
        if (touched.has(existing.id)) { skipped++; continue; }
        touched.add(existing.id);
        if (existing.archived || existing.kind === 'lead') { skipped++; continue; }
        const merged = Object.fromEntries(Object.entries(fields).filter(([k, v]) => v !== '' && !['notes', 'whatsapp', 'heat', 'value', 'links', 'source', 'channel', 'project'].includes(k)));
        if (existing.channel === 'LinkedIn' && /follower|both/i.test(existing.source + ' ' + fields.source) && /visitor|both/i.test(existing.source + ' ' + fields.source)) existing.source = 'Both';
        Object.assign(existing, merged); Object.assign(existing, classify(existing, at));
        if (actor.role === 'sales' && existing.owner === null) existing.owner = actor.id;
        existing.version++; existing.updated = time; event(existing, 'import', 'Refreshed imported profile; ownership, stage, notes and tasks retained'); updated++;
      } else {
        const id = importRecordId(key); if (state.records.some(r => r.id === id || recordIdentity(r) === key || fields.email && r.email.toLowerCase() === fields.email.toLowerCase() || fields.linkedin && r.linkedin.toLowerCase().replace(/\/$/, '') === fields.linkedin.toLowerCase().replace(/\/$/, ''))) { skipped++; continue; }
        const r = make(fields, 'prospect', id, isManager(actor) ? null : actor.id); state.records.push(r); touched.add(id); event(r, 'import', 'Imported prospect'); added++;
      }
    }
    return { added, updated, skipped };
  }
  if (route === '/crm/bulk' && method === 'POST') {
    const entries = z.array(z.object({ id: ident, version: stamp })).min(1).max(50).parse(body.records);
    if (new Set(entries.map(e => e.id)).size !== entries.length) fail(400, 'Duplicate selection.');
    const action = z.enum(['assign', 'stage', 'archive', 'restore']).parse(body.action);
    for (const entry of entries) {
      const r = find(entry.id); edit(r, entry.version, action === 'restore');
      if (action === 'assign') {
        const owner = z.number().int().positive().nullable().parse(body.owner); ownerValid(owner);
        if (!isManager(actor) && !(actor.role === 'sales' && owner === actor.id && r.owner === actor.id)) fail(403, 'Only a manager can assign owners.');
        r.owner = owner; r.tasks.forEach(t => { if (!t.done) t.owner = owner; });
        event(r, 'assign', owner === null ? 'Owner removed' : `Assigned to ${state.people.find(p => p.id === owner)?.name}`);
      } else if (action === 'stage') {
        const stages: readonly string[] = r.kind === 'lead' ? LEAD_STAGES : PROSPECT_STAGES;
        if (!stages.includes(body.stage)) fail(400, 'Invalid stage for this record.');
        r.stage = body.stage; r.stageAt = time; r.closeReason = ['Lost','Closed'].includes(body.stage) ? line(200).min(1).parse(body.reason || 'No reply') : '';
        event(r, 'stage', `Stage: ${r.stage}${r.closeReason ? ' — ' + r.closeReason : ''}`);
      } else {
        if (actor.role !== 'admin') fail(403, 'Only administrators can archive or restore records.');
        r.archived = action === 'archive'; event(r, action, action === 'archive' ? 'Archived record' : 'Restored record');
      }
    }
    return { updated: entries.length };
  }
  const match = /^\/crm\/records\/([A-Za-z0-9_-]+)(?:\/(events|convert|contact|tasks))?$/.exec(route);
  if (match) {
    const r = find(match[1]), action = match[2];
    if (method === 'GET') return action === 'events' ? state.events.filter(e => e.recordId === r.id).sort((a,b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id)) : r;
    edit(r, body.version);
    if (!action && method === 'PUT') {
      const fields = crmFields.parse(body.fields);
      if (state.records.some(x => x.id !== r.id && recordIdentity(x) === recordIdentity(fields))) fail(409, 'Another CRM record already uses these details.');
      Object.assign(r, fields, classify(fields, at)); event(r, 'details', 'Updated contact and project details');
    } else if (action === 'convert' && method === 'POST') {
      if (r.kind !== 'prospect') fail(409, 'This person is already a lead.');
      r.kind = 'lead'; r.stage = 'New'; r.stageAt = time; r.closeReason = ''; event(r, 'converted', 'Moved prospect to lead board; history and tasks retained');
    } else if (action === 'contact' && method === 'POST') {
      const kind = z.enum(['call','meeting','whatsapp','email','request','message','followup','note']).parse(body.kind), text = line(2000).min(1).parse(body.text);
      if (kind === 'whatsapp' && !r.whatsapp) fail(400, 'WhatsApp consent is required.');
      if (kind !== 'note') {
        r.lastContact = time; r.contacts++;
        const stage = r.kind === 'lead' ? (r.stage === 'New' ? 'Contacted' : r.stage) : kind === 'request' ? 'Request sent' : kind === 'meeting' ? 'Meeting booked' : ['message','followup','whatsapp','email'].includes(kind) ? 'Messaged' : r.stage;
        if (stage !== r.stage && !['Won','Lost','Closed'].includes(r.stage)) { r.stage = stage; r.stageAt = time; }
      }
      event(r, kind, text);
    } else if (action === 'tasks' && method === 'POST') {
      const taskAction = z.enum(['add','edit','toggle','delete']).parse(body.action);
      const taskText = body.title || r.tasks.find(t => t.id === body.id)?.title || 'task';
      if (taskAction === 'add') {
        if (r.tasks.length >= 100) fail(400, 'A record can hold up to 100 tasks.');
        const taskId = ident.parse(body.id); if (r.tasks.some(t => t.id === taskId)) fail(409, 'Task already exists.');
        r.tasks.push({ id: taskId, title: line(200).min(1).parse(body.title), due: day.parse(body.due), creator: actor.id, owner: r.owner, done: false, created: time, completed: null });
      } else {
        const t = r.tasks.find(t => t.id === body.id); if (!t) fail(404, 'Task not found.');
        if (!isManager(actor) && t!.owner !== actor.id && t!.creator !== actor.id) fail(403, 'Only the owner, creator or a manager can change this task.');
        if (taskAction === 'delete') r.tasks = r.tasks.filter(x => x.id !== t!.id);
        if (taskAction === 'toggle') { t!.done = z.boolean().parse(body.done); t!.completed = t!.done ? time : null; }
        if (taskAction === 'edit') { t!.title = line(200).min(1).parse(body.title); t!.due = day.parse(body.due); }
      }
      event(r, 'task', `${taskAction}: ${taskText}`);
    } else fail(404, 'CRM action not found.');
    return r;
  }
  return fail(404, 'CRM action not found.');
}
