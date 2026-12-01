import { z } from 'zod/v4';

const httpLink = z.union([z.literal(''), z.url().max(2000).refine(v => /^https?:\/\//i.test(v), 'Use an HTTP(S) link')]);
const rowId = z.string().min(1).max(80);
export const linkedinEntrySchema = z.object({
  format: z.literal('aibit-linkedin-v1'),
  jobs: z.array(z.object({ id: rowId, date: z.string().max(10), jobLink: httpLink, company: z.string().max(200) }).strict()).max(20),
  leads: z.array(z.object({ id: rowId, clientName: z.string().max(200), profileLink: httpLink, postLink: httpLink, connections: z.array(z.object({ id: rowId, name: z.string().max(200), link: httpLink }).strict()).max(20) }).strict()).max(20),
  services: z.array(z.object({ id: rowId, name: z.string().max(200), profileLink: httpLink, status: z.string().max(200) }).strict()).max(20),
  legacyDescription: z.string().max(5000)
}).strict();
export const isLinkedIn = (category: string) => /\blinkedin\b/i.test(category);
export type LinkedInEntry = z.infer<typeof linkedinEntrySchema>;
export const emptyLinkedInEntry = (): LinkedInEntry => ({
  format: 'aibit-linkedin-v1',
  jobs: [{ id: 'new-job', date: '', jobLink: '', company: '' }],
  leads: [{ id: 'new-lead', clientName: '', profileLink: '', postLink: '', connections: [{ id: 'new-connection', name: '', link: '' }] }],
  services: [{ id: 'new-service', name: '', profileLink: '', status: '' }],
  legacyDescription: ''
});
export function readLinkedInEntry(value: unknown): LinkedInEntry {
  const empty = emptyLinkedInEntry();
  if (typeof value !== 'string' || !value) return empty;
  try {
    const parsed = JSON.parse(value);
    const valid = linkedinEntrySchema.safeParse(parsed);
    if (!valid.success) return { ...empty, legacyDescription: value.slice(0, 5000) };
    return {
      ...valid.data,
      jobs: valid.data.jobs.length ? valid.data.jobs : empty.jobs,
      leads: valid.data.leads.length ? valid.data.leads : empty.leads,
      services: valid.data.services.length ? valid.data.services : empty.services
    };
  } catch { return { ...empty, legacyDescription: value.slice(0, 5000) }; }
}
export function countLinkedInEntries(value: unknown) {
  const entry = typeof value === 'string' ? readLinkedInEntry(value) : linkedinEntrySchema.parse(value);
  const filled = (values: string[]) => values.some(v => v.trim());
  return entry.jobs.filter(r => filled([r.date, r.jobLink, r.company])).length
    + entry.leads.filter(r => filled([r.clientName, r.profileLink, r.postLink]) || r.connections.some(c => filled([c.name, c.link]))).length
    + entry.services.filter(r => filled([r.name, r.profileLink, r.status])).length
    + (entry.legacyDescription.trim() ? 1 : 0);
}
export function linkedinEntrySummary(value: unknown) {
  const parsed = linkedinEntrySchema.safeParse(typeof value === 'string' ? (() => { try { return JSON.parse(value); } catch { return null; } })() : value);
  if (!parsed.success) return typeof value === 'string' ? value : '';
  const e = parsed.data, lines: string[] = [];
  for (const j of e.jobs) if (j.date || j.jobLink || j.company) lines.push(`Job: ${j.date}; ${j.company}; ${j.jobLink}`);
  for (const l of e.leads) if (l.clientName || l.profileLink || l.postLink || l.connections.some(c => c.name || c.link)) {
    lines.push(`Lead: ${l.clientName}; profile ${l.profileLink}; post ${l.postLink}`);
    for (const c of l.connections) if (c.name || c.link) lines.push(`Connection: ${c.name}; ${c.link}`);
  }
  for (const s of e.services) if (s.name || s.profileLink || s.status) lines.push(`Service request: ${s.name}; ${s.profileLink}; ${s.status}`);
  if (e.legacyDescription) lines.push(`Previous description: ${e.legacyDescription}`);
  return lines.join('\n');
}
