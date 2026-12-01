import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { readFileSync, readdirSync } from 'node:fs';
import { openDb, migrate, exec, one, all } from '../server/db.js';
import { createApp } from '../server/app.js';
import { fixture, reportBody, TEST_PASSWORD } from './helpers.js';
import { localToday } from '../server/domain.js';
import { activityStatusOptions } from '../shared/activity-status.js';
import { readUpworkEntry, UPWORK_FIELDS } from '../shared/upwork-entry.js';
import { followupValues } from '../shared/job-applications.js';

test('status migration retains existing activities, evidence links and KPI uniqueness',()=>{
  const db=openDb(':memory:');
  try{
    for(const name of readdirSync(new URL('../server/migrations/',import.meta.url)).filter(n=>n.endsWith('.sql')&&Number(n.split('_')[0])<9).sort()){
      db.exec(readFileSync(new URL('../server/migrations/'+name,import.meta.url),'utf8'));
      exec(db,'INSERT INTO schema_migrations VALUES(?,?)',Number(name.split('_')[0]),'2026-10-01T00:00:00Z');
    }
    exec(db,"INSERT INTO settings VALUES(1,'{}')");
    exec(db,"INSERT INTO roles(id,name) VALUES(1,'Fixture')");exec(db,"INSERT INTO categories(id,name) VALUES(1,'Upwork')");
    exec(db,"INSERT INTO users(id,email,password_hash,name,employee_code,access,role_id,joining_date,created_at) VALUES(1,'fixture@example.test','fixture','Fixture','fixture','employee',1,'2026-01-01','2026-01-01')");
    exec(db,"INSERT INTO reports(id,user_id,date,status,created_at,updated_at) VALUES(1,1,'2026-10-01','draft','2026-10-01','2026-10-01')");
    exec(db,"INSERT INTO activities(id,report_id,category_id,title,description,actual,unit,outcome,status) VALUES(42,1,1,'Legacy proposal','Existing description',2,'proposals','Existing outcome','completed')");
    exec(db,"INSERT INTO activity_links(id,activity_id,url,created_at) VALUES(77,42,'https://example.test/legacy-evidence','2026-10-01')");
    migrate(db);
    assert.equal(one(db,'SELECT status FROM activities WHERE id=42')?.status,'completed');
    assert.equal(one(db,'SELECT status_message FROM activities WHERE id=42')?.status_message,'');
    assert.equal(one(db,'SELECT url FROM activity_links WHERE id=77 AND activity_id=42')?.url,'https://example.test/legacy-evidence');
    assert.equal(all(db,'PRAGMA foreign_key_check').length,0);
    assert.ok(all(db,'PRAGMA index_list(activities)').some(r=>r.name==='one_kpi_per_report'&&r.unique===1));
    exec(db,"UPDATE activities SET status='custom',status_message='Waiting for a client response' WHERE id=42");
    assert.throws(()=>exec(db,"UPDATE activities SET status_message='' WHERE id=42"));
    exec(db,'DELETE FROM activities WHERE id=42');assert.equal(all(db,'SELECT * FROM activity_links').length,0);
  }finally{db.close();}
});

test('platform and custom statuses persist through daily report edits, history, admin reads and exports',async()=>{
  const db=await fixture();exec(db,"UPDATE users SET workdays='[1,2,3,4,5,6,7]' WHERE id=2");
  for(const name of ['Upwork','Fiverr'])exec(db,'INSERT INTO user_categories(user_id,category_id) SELECT 2,id FROM categories WHERE name=?',name);
  const server=createApp(db).listen(0,'127.0.0.1');await new Promise<void>(r=>server.once('listening',r));
  const base='http://127.0.0.1:'+(server.address() as AddressInfo).port+'/api';
  type Client={cookie:string;csrf:string};
  const login=async(email:string)=>{const response=await fetch(base+'/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password:TEST_PASSWORD})});const value=await response.json();return {cookie:response.headers.get('set-cookie')!.split(';')[0],csrf:value.csrf};};
  const request=async(path:string,client:Client,body?:unknown)=>{const response=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{cookie:client.cookie,'x-csrf-token':client.csrf,...(body===undefined?{}:{'content-type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:response.status,data:await response.json()};};
  try{
    const employee=await login('outreach@example.test'),admin=await login('admin@example.test');
    const upwork=one(db,"SELECT id FROM categories WHERE name='Upwork'")!.id,fiverr=one(db,"SELECT id FROM categories WHERE name='Fiverr'")!.id;
    const body:any=reportBody(localToday());body.activities[0].category_id=upwork;
    for(const key of ['achievements','blockers','missed_reason','lessons','suggestions','next_plan','assistance'])delete body[key];
    assert.equal((await request('/reports',employee,{...body,activities:[],submit:true})).status,400);
    const details = { job_post_link: 'https://www.upwork.com/jobs/test', job_post_title: 'Reporting dashboard', payment_model: 'fixed', rate: 35.5, profile: 'Agency', boost: 8, connects: 16, country: 'Canada', cover_letter: '=Here is my proposal', view: 'yes', view_date: '2026-10-14', lead: 'yes', meeting_date: '2026-10-20', comments: 'Discuss requirements' };
    body.activities[0].upwork_details=details;
    let saved:any;
    for(const option of activityStatusOptions('Upwork').filter(o=>o.value!=='custom')){
      body.version=saved?.version||0;body.activities[0].status=option.value;
      const result=await request('/reports',employee,body);assert.equal(result.status,200);saved=result.data;
      assert.equal(saved.activities[0].status,option.value);
      assert.deepEqual(readUpworkEntry(saved.activities[0].upwork_details),details);
    }
    assert.equal(saved.achievements,'');assert.equal(saved.next_plan,'');
    exec(db,"UPDATE reports SET achievements='Historical manager context',next_plan='Historical plan' WHERE id=?",saved.id);
    const retiredReference='11111111-1111-4111-8111-111111111111';
    exec(db,'UPDATE activities SET upwork_account_id=? WHERE report_id=?',retiredReference,saved.id);
    assert.equal((await fetch(base+'/upwork/accounts',{headers:{cookie:employee.cookie}})).status,404);
    body.version=saved.version;body.activities[0].status='custom';body.activities[0].status_message='=Client asked for a follow-up next Tuesday';
    const custom=await request('/reports',employee,body);assert.equal(custom.status,200);saved=custom.data;
    assert.equal(saved.activities[0].upwork_account_id,retiredReference,'Retiring account connections must preserve existing report references.');
    assert.equal(saved.achievements,'Historical manager context');assert.equal(saved.next_plan,'Historical plan');
    assert.equal((await request('/admin/job-applications',employee)).status,403);
    const jobRows=(await request(`/admin/job-applications?start=${body.date}&end=${body.date}`,admin)).data.rows;
    assert.equal(jobRows.length,1);assert.equal(jobRows[0].job_post_title,details.job_post_title);
    assert.equal(jobRows[0].payment_model,'fixed');assert.equal(jobRows[0].report_status,'draft');
    assert.equal(jobRows[0].employee,'Fixture Outreach');assert.equal(jobRows[0].applied_on,body.date);
    assert.equal((await request('/reports/'+saved.id,admin)).data.activities[0].status_message,body.activities[0].status_message);
    assert.ok((await request('/reports/'+saved.id,employee)).data.revisions.some((r:any)=>r.snapshot.includes('follow-up next Tuesday')));
    const validVersion=saved.version;
    for (const invalid of [{payment_model:'weekly'}, {rate:-1}, {boost:1.5}, {connects:-1}, {job_post_link:'javascript:alert(1)'}, {view_date:'2026-02-30'}, {view:'maybe'}, {cover_letter:'x'.repeat(5001)}]) {
      const bad=await request('/reports',employee,{...body,version:validVersion,activities:[{...body.activities[0],upwork_details:{...details,...invalid}}]});assert.equal(bad.status,400);
    }
    for(const message of ['', '   ', 'x'.repeat(501)]){
      const bad=await request('/reports',employee,{...body,version:validVersion,activities:[{...body.activities[0],status_message:message}]});assert.equal(bad.status,400);
    }
    const wrongPlatform=await request('/reports',employee,{...body,version:validVersion,activities:[{...body.activities[0],category_id:fiverr,status:'viewed',status_message:''}]});assert.equal(wrongPlatform.status,400);
    assert.equal((await request('/reports/'+saved.id,employee)).data.version,validVersion);
    body.version=validVersion;body.activities.push({...body.activities[0],category_id:fiverr,title:'Fiverr conversation',status:'chat_open',status_message:''});body.submit=true;
    const submitted=await request('/reports',employee,body);assert.equal(submitted.status,200);
    const submittedJobs=(await request(`/admin/job-applications?start=${body.date}&end=${body.date}`,admin)).data.rows;
    assert.equal(submittedJobs.length,2);assert.equal(submittedJobs[1].platform,'Fiverr');
    assert.equal(submittedJobs[1].job_post_title,'Fiverr conversation');assert.equal(submittedJobs[1].rate,null);
    assert.ok(submittedJobs.every((job:any)=>job.report_status==='submitted'));
    const csv=await fetch(base+`/export/csv?dataset=activities&start=${body.date}&end=${body.date}`,{headers:{cookie:admin.cookie}});const text=await csv.text();
    assert.match(text,/Activity status/);assert.match(text,/'=Client asked for a follow-up next Tuesday/);assert.match(text,/Chat open/);
    for (const [,label] of UPWORK_FIELDS) assert.ok(text.includes(label));
    assert.match(text,/Reporting dashboard/);assert.match(text,/'=Here is my proposal/);assert.match(text,/35.5/);
    assert.match(text,/Fixed payment/);
    assert.equal((await request('/reports/'+saved.id,admin)).data.activities[1].status,'chat_open');
    const personal=(await request(`/job-applications?start=${body.date}&end=${body.date}`,employee)).data.rows;
    assert.equal(personal.length,2);assert.ok(personal.every((j:any)=>j.user_id===2));
    const job=personal[0],values={...followupValues(job),view:'yes',view_date:body.date,lead:'yes',meeting_date:'2026-10-25',status:'viewed',status_message:'',boost_refund:'refunded'};
    const update=await request('/job-applications/'+job.key,employee,{version:0,values});assert.equal(update.status,200);
    const tracked=(await request(`/job-applications?start=${body.date}&end=${body.date}`,admin)).data.rows[0];
    assert.equal(tracked.view,'yes');assert.equal(tracked.status,'viewed');assert.equal(tracked.boost_refund,'refunded');
    assert.equal((await request('/job-applications/'+job.key,employee,{version:0,values})).status,409);
    assert.equal((await request('/job-applications/'+job.key,employee,{version:1,values:{...values,rate:1}})).status,400);
    assert.equal((await request('/job-applications/'+job.key,admin,{version:1,values:{...values,status:'closed'}})).status,403);
    assert.equal((await request('/job-applications/'+job.key,admin,{version:1,values:{...values,boost_refund:'not_refunded'}})).status,200);
    const colleague=await login('developer@example.test');assert.equal((await request('/job-applications',colleague)).status,403);
    assert.equal((await request('/job-applications/'+job.key,colleague,{version:2,values})).status,403);
    const unchanged=(await request('/reports/'+saved.id,admin)).data;
    assert.equal(unchanged.version,submitted.data.version);assert.equal(unchanged.status,'submitted');assert.equal(unchanged.activities[0].status,'custom');
  }finally{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));db.close();}
});
