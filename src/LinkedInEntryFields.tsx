import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import ConfiguredInput from './ConfiguredInput';
import type { Row } from './api';
import { readLinkedInEntry, type LinkedInEntry } from '../shared/linkedin-entry';
import './linkedin-entry.css';

export default function LinkedInEntryFields({ value, onChange, category = { name: 'LinkedIn' } }: { value: unknown; onChange: (value: string) => void; category?: Row }) {
  const entry = readLinkedInEntry(value);
  const [section, setSection] = useState<'jobs'|'leads'|'services'>('jobs');
  const commit = (next: LinkedInEntry) => onChange(JSON.stringify(next));
  const updateJob = (id: string, patch: Partial<LinkedInEntry['jobs'][number]>) => commit({ ...entry, jobs: entry.jobs.map(row => row.id === id ? { ...row, ...patch } : row) });
  const updateLead = (id: string, patch: Partial<LinkedInEntry['leads'][number]>) => commit({ ...entry, leads: entry.leads.map(row => row.id === id ? { ...row, ...patch } : row) });
  const updateService = (id: string, patch: Partial<LinkedInEntry['services'][number]>) => commit({ ...entry, services: entry.services.map(row => row.id === id ? { ...row, ...patch } : row) });
  const addJob = () => commit({ ...entry, jobs: [...entry.jobs, { id: crypto.randomUUID(), date: '', jobLink: '', company: '' }] });
  const addLead = () => commit({ ...entry, leads: [...entry.leads, { id: crypto.randomUUID(), clientName: '', profileLink: '', postLink: '', connections: [{ id: crypto.randomUUID(), name: '', link: '' }] }] });
  const addService = () => commit({ ...entry, services: [...entry.services, { id: crypto.randomUUID(), name: '', profileLink: '', status: '' }] });
  return <div className="linkedin-entry" aria-label="LinkedIn report details">
    <nav className="linkedin-entry-tabs" aria-label="LinkedIn activity sections">
      <button type="button" aria-pressed={section==='jobs'} className={section==='jobs'?'selected':''} onClick={()=>setSection('jobs')}>LinkedIn Jobs <span>{entry.jobs.length}</span></button>
      <button type="button" aria-pressed={section==='leads'} className={section==='leads'?'selected':''} onClick={()=>setSection('leads')}>Lead Tracker <span>{entry.leads.length}</span></button>
      <button type="button" aria-pressed={section==='services'} className={section==='services'?'selected':''} onClick={()=>setSection('services')}>Service Requests <span>{entry.services.length}</span></button>
    </nav>
    {section==='jobs'&&<section className="linkedin-entry-section">
      <div className="linkedin-entry-heading"><div><h3>LinkedIn Job</h3><p className="muted small">Add each LinkedIn job application for this report.</p></div><button type="button" className="secondary" disabled={entry.jobs.length >= 20} onClick={addJob}><Plus size={15}/>Add job</button></div>
      {entry.jobs.map((row, index) => <div className="linkedin-entry-row linkedin-job-row" key={row.id}>
        <ConfiguredInput category={category} label={`Date · ${index + 1}`}><input type="date" value={row.date} onChange={e => updateJob(row.id, { date: e.target.value })}/></ConfiguredInput>
        <ConfiguredInput category={category} label="LinkedIn Job Link"><input type="url" maxLength={2000} placeholder="https://www.linkedin.com/jobs/view/…" value={row.jobLink} onChange={e => updateJob(row.id, { jobLink: e.target.value })}/></ConfiguredInput>
        <ConfiguredInput category={category} label="Company Name"><input maxLength={200} value={row.company} onChange={e => updateJob(row.id, { company: e.target.value })}/></ConfiguredInput>
        <button type="button" className="icon-button" aria-label={`Remove LinkedIn job ${index + 1}`} disabled={entry.jobs.length === 1} onClick={() => commit({ ...entry, jobs: entry.jobs.filter(item => item.id !== row.id) })}><Trash2 size={16}/></button>
      </div>)}
    </section>}
    {section==='leads'&&<section className="linkedin-entry-section">
      <div className="linkedin-entry-heading"><div><h3>Lead Tracker</h3><p className="muted small">Track each client and the connections sent to them.</p></div><button type="button" className="secondary" disabled={entry.leads.length >= 20} onClick={addLead}><Plus size={15}/>Add lead</button></div>
      {entry.leads.map((lead, index) => <article className="linkedin-lead-card" key={lead.id}>
        <div className="linkedin-entry-row"><ConfiguredInput category={category} label="Client Name"><input maxLength={200} value={lead.clientName} onChange={e => updateLead(lead.id, { clientName: e.target.value })}/></ConfiguredInput><ConfiguredInput category={category} label="Profile Link"><input type="url" maxLength={2000} placeholder="https://www.linkedin.com/in/…" value={lead.profileLink} onChange={e => updateLead(lead.id, { profileLink: e.target.value })}/></ConfiguredInput><ConfiguredInput category={category} label="Post Link"><input type="url" maxLength={2000} placeholder="https://www.linkedin.com/posts/…" value={lead.postLink} onChange={e => updateLead(lead.id, { postLink: e.target.value })}/></ConfiguredInput><button type="button" className="icon-button" aria-label={`Remove lead ${index + 1}`} disabled={entry.leads.length === 1} onClick={() => commit({ ...entry, leads: entry.leads.filter(item => item.id !== lead.id) })}><Trash2 size={16}/></button></div>
        <div className="linkedin-connections"><div className="linkedin-subheading"><strong>Connections sent</strong><button type="button" className="text-button" disabled={lead.connections.length >= 20} onClick={() => updateLead(lead.id, { connections: [...lead.connections, { id: crypto.randomUUID(), name: '', link: '' }] })}><Plus size={14}/>Add connection</button></div>
          {lead.connections.map((connection, connectionIndex) => <div className="linkedin-entry-row linkedin-connection-row" key={connection.id}><ConfiguredInput category={category} label={`Connection name · ${connectionIndex + 1}`}><input maxLength={200} value={connection.name} onChange={e => updateLead(lead.id, { connections: lead.connections.map(item => item.id === connection.id ? { ...item, name: e.target.value } : item) })}/></ConfiguredInput><ConfiguredInput category={category} label="Connection Link"><input type="url" maxLength={2000} placeholder="https://www.linkedin.com/in/…" value={connection.link} onChange={e => updateLead(lead.id, { connections: lead.connections.map(item => item.id === connection.id ? { ...item, link: e.target.value } : item) })}/></ConfiguredInput><button type="button" className="icon-button" aria-label={`Remove connection ${connectionIndex + 1}`} disabled={lead.connections.length === 1} onClick={() => updateLead(lead.id, { connections: lead.connections.filter(item => item.id !== connection.id) })}><Trash2 size={16}/></button></div>)}
        </div>
      </article>)}
    </section>}
    {section==='services'&&<section className="linkedin-entry-section">
      <div className="linkedin-entry-heading"><div><h3>Request Service Page</h3><p className="muted small">Record profile visits or service requests.</p></div><button type="button" className="secondary" disabled={entry.services.length >= 20} onClick={addService}><Plus size={15}/>Add request</button></div>
      {entry.services.map((row, index) => <div className="linkedin-entry-row linkedin-service-row" key={row.id}><ConfiguredInput category={category} label={`Name · ${index + 1}`}><input maxLength={200} value={row.name} onChange={e => updateService(row.id, { name: e.target.value })}/></ConfiguredInput><ConfiguredInput category={category} label="Profile Link"><input type="url" maxLength={2000} placeholder="https://www.linkedin.com/in/…" value={row.profileLink} onChange={e => updateService(row.id, { profileLink: e.target.value })}/></ConfiguredInput><ConfiguredInput category={category} label="Status"><input maxLength={200} placeholder="e.g. Proposal sent" value={row.status} onChange={e => updateService(row.id, { status: e.target.value })}/></ConfiguredInput><button type="button" className="icon-button" aria-label={`Remove service request ${index + 1}`} disabled={entry.services.length === 1} onClick={() => commit({ ...entry, services: entry.services.filter(item => item.id !== row.id) })}><Trash2 size={16}/></button></div>)}
    </section>}
    {entry.legacyDescription && <p className="notice" role="note">Previous LinkedIn activity notes are preserved: {entry.legacyDescription}</p>}
  </div>;
}
