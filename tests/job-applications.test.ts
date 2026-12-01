import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jobApplications, groupApplications, safeJobLink } from '../shared/job-applications.js';
import { fixture, insertReport } from './helpers.js';
import { exec, one } from '../server/db.js';

test('job table uses saved activity rows once and chart counts match every grouping',async()=>{
  const db=await fixture();
  try {
    const upwork=one(db,"SELECT id FROM categories WHERE name='Upwork'")!.id;
    const report=insertReport(db,2,'2026-10-15',[{category_id:upwork,title:'Client dashboard',actual:1}]);
    const id=one(db,'SELECT id FROM activities WHERE report_id=?',report)!.id;
    exec(db,'UPDATE activities SET upwork_details=? WHERE id=?',JSON.stringify({job_post_title:'Dashboard',job_post_link:'https://www.upwork.com/jobs/test',payment_model:'hourly',rate:42,boost:4}),id);
    exec(db,"INSERT INTO activity_links(activity_id,url,created_at) VALUES(?,?,'2026-10-15')",id,'https://www.upwork.com/jobs/test');
    const rows=jobApplications(db,'2026-10-01','2026-10-31');
    assert.equal(rows.length,1);assert.equal(rows[0].links.length,1);assert.equal(rows[0].rate,42);
    for(const group of ['applied_on','employee','platform','status','boost'] as const) assert.equal(groupApplications(rows,group).reduce((sum,p)=>sum+p.count,0),rows.length);
    assert.deepEqual(groupApplications(rows,'boost'),[{name:'Boosted',count:1}]);
    assert.equal(jobApplications(db,'2026-09-01','2026-09-30').length,0);
    assert.equal(safeJobLink('javascript:alert(1)'),'');assert.equal(safeJobLink('https://example.test'),'https://example.test');
  }finally{db.close();}
});
