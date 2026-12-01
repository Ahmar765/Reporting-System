import { all, type ReadDB } from './query.js';
import type { Row } from './query.js';
import { isUpwork, readUpworkEntry, type UpworkEntry } from './upwork-entry.js';
import { activityStatusLabel } from './activity-status.js';

export type JobApplication = UpworkEntry & {
  key: string; job_key: string; activity_index: number; category_id: number; tracking_version: number; boost_refund: string; status_message: string;
  id: number; report_id: number; user_id: number; employee: string; employee_code: string;
  applied_on: string; platform: 'Upwork' | 'Fiverr'; report_status: string;
  status: string; status_label: string; links: string[]; description: string; outcome: string; notes: string;
};
export const safeJobLink = (value: string) => /^https?:\/\//i.test(value) ? value : '';
export function jobCategories(db:ReadDB,user:Row):number[] { return all(db,'SELECT c.* FROM categories c JOIN user_categories u ON u.category_id=c.id WHERE u.user_id=?',user.id).filter(c=>isUpwork(c.name)||/\bfiverr?\b/i.test(c.name)).map(c=>c.id); }
export function canUseJobPage(db:ReadDB,user:Row) { return user.access==='admin'||jobCategories(db,user).length>0; }
export function visibleJobs(db:ReadDB,user:Row,start:string,end:string) { const categories=jobCategories(db,user);return jobApplications(db,start,end).filter(j=>user.access==='admin'||j.user_id===user.id&&categories.includes(j.category_id)); }
export function followupValues(job:JobApplication) { return {view:job.view,view_date:job.view_date,lead:job.lead,meeting_date:job.meeting_date,status:job.status,status_message:job.status==='custom'?job.status_message:'',boost_refund:job.boost_refund}; }
export function jobApplications(db: ReadDB, start: string, end: string): JobApplication[] {
  const followups = new Map(all(db,'SELECT * FROM job_followups').map(f=>[f.id,f]));
  const indexes = new Map<number, number>();
  const links = all(db, 'SELECT l.activity_id,l.url FROM activity_links l JOIN activities a ON a.id=l.activity_id JOIN reports r ON r.id=a.report_id WHERE r.date BETWEEN ? AND ? ORDER BY l.id', start, end);
  const linksByActivity = new Map<number, string[]>();
  for (const link of links) linksByActivity.set(link.activity_id, [...(linksByActivity.get(link.activity_id) || []), String(link.url)]);
  return all(db, `SELECT a.*,r.date AS applied_on,r.status AS report_status,u.id AS user_id,u.name AS employee,u.employee_code,c.name AS category
    FROM activities a JOIN reports r ON r.id=a.report_id JOIN users u ON u.id=r.user_id JOIN categories c ON c.id=a.category_id
    WHERE r.date BETWEEN ? AND ? AND u.access='employee' ORDER BY r.date DESC,r.id DESC,a.id`, start, end)
    .map((a):Row=>{const index=indexes.get(a.report_id)||0;indexes.set(a.report_id,index+1);return {...a,activity_index:index};})
    .filter(a => isUpwork(a.category) || /\bfiverr?\b/i.test(a.category))
    .map(a => {
      const upwork = isUpwork(a.category), entry = readUpworkEntry(upwork ? a.upwork_details : '');
      const urls = [...new Set([entry.job_post_link, ...(linksByActivity.get(a.id) || []), a.evidence || ''].map(safeJobLink).filter(Boolean))];
      const jobKey=a.job_key || `legacy-${a.activity_index}`,key=`${a.user_id}_${a.applied_on}_${jobKey}`,tracking=followups.get(key),updates=tracking?JSON.parse(tracking.values_json):{};
      return { ...entry, ...updates, key,job_key:jobKey,category_id:a.category_id,activity_index:a.activity_index,tracking_version:tracking?.version||0,boost_refund:updates.boost_refund||'',status_message:updates.status_message||a.status_message||'',id: a.id, report_id: a.report_id, user_id: a.user_id, employee: a.employee, employee_code: a.employee_code,
        applied_on: a.applied_on, platform: upwork ? 'Upwork' : 'Fiverr', report_status: a.report_status,
        status: updates.status||a.status, status_label: activityStatusLabel(updates.status||a.status, updates.status_message??a.status_message),
        job_post_title: entry.job_post_title || a.title, job_post_link: urls[0] || '', links: urls,
        description: a.description, outcome: a.outcome, notes: a.notes };
    });
}
export type JobGrouping = 'applied_on' | 'employee' | 'platform' | 'status' | 'boost';
export const JOB_GROUPS: Record<JobGrouping, string> = {applied_on:'Applied date',employee:'Employee',platform:'Platform',status:'Status',boost:'Boost usage'};
export function groupApplications(rows: JobApplication[], group: JobGrouping) {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const name = group === 'boost' ? row.boost === null ? 'Not recorded' : row.boost > 0 ? 'Boosted' : 'Not boosted' : group === 'status' ? activityStatusLabel(row.status) : group === 'employee' ? `${row.employee} (${row.employee_code})` : row[group];
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  return [...counts].map(([name, count]) => ({name, count})).sort((a,b) => group === 'applied_on' ? a.name.localeCompare(b.name) : b.count-a.count || a.name.localeCompare(b.name));
}
