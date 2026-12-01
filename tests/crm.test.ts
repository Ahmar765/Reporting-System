import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { createApp } from '../server/app.js';
import { all, one } from '../server/db.js';
import { fixture, TEST_PASSWORD } from './helpers.js';
import { classify, crmAlerts, crmFields, defaultCrmConfig, normalizeCrmImport } from '../server/crm-domain.js';

test('CRM API preserves reporting access while enforcing sales roles, version checks and workflows', async()=>{
  const db=await fixture(), server=createApp(db).listen(0,'127.0.0.1');
  await new Promise<void>(r=>server.once('listening',r));
  const base='http://127.0.0.1:'+(server.address() as AddressInfo).port+'/api';
  type Client={cookie:string;csrf:string};
  const request=async(path:string,client?:Client,body?:unknown,method=body===undefined?'GET':'POST')=>{
    const res=await fetch(base+path,{method,headers:{...(client?{cookie:client.cookie,'x-csrf-token':client.csrf}:{}),...(body===undefined?{}:{'content-type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
    return {status:res.status,data:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]||''};
  };
  const login=async(email:string)=>{const r=await request('/auth/login',undefined,{email,password:TEST_PASSWORD});assert.equal(r.status,200);return {cookie:r.cookie,csrf:r.data.csrf};};
  try{
    const admin=await login('admin@example.test'),sales=await login('outreach@example.test'),other=await login('developer@example.test');
    assert.equal((await request('/crm')).status,401);
    const add=await request('/crm/records',admin,{id:'fixture-lead',kind:'lead',fields:{name:'Fixture Client',email:'client@example.test',value:4500,heat:'Hot'}});
    assert.equal(add.status,200);assert.equal(add.data.owner,null);
    assert.equal((await request('/crm/records', {...sales,csrf:'wrong'}, {id:'x',kind:'lead',fields:{name:'x'}})).status,403);
    let v=1;
    const task=await request('/crm/records/fixture-lead/tasks',sales,{version:v,action:'add',id:'fixture-task',title:'Call client',due:'2026-10-20'});
    assert.equal(task.status,200);v=task.data.version;assert.equal(task.data.owner,2);assert.equal(task.data.tasks[0].owner,2);
    assert.equal((await request('/crm/records/fixture-lead',other)).status,404);
    assert.equal((await request('/crm',other)).data.records.length,0);
    assert.equal((await request('/crm/records/fixture-lead/contact',sales,{version:1,kind:'call',text:'Stale contact'})).status,409);
    assert.equal((await request('/crm/records/fixture-lead/contact',sales,{version:v,kind:'whatsapp',text:'No consent'})).status,400);
    const contact=await request('/crm/records/fixture-lead/contact',sales,{version:v,kind:'call',text:'Discussed requirements'});
    assert.equal(contact.status,200);v=contact.data.version;assert.equal(contact.data.contacts,1);assert.equal(contact.data.stage,'Contacted');
    const done=await request('/crm/records/fixture-lead/tasks',sales,{version:v,action:'toggle',id:'fixture-task',done:true});
    assert.equal(done.status,200);v=done.data.version;assert.ok(done.data.tasks[0].completed);
    const forbidden=await request('/crm/bulk',sales,{action:'assign',owner:3,records:[{id:'fixture-lead',version:v}]});assert.equal(forbidden.status,403);
    assert.equal((await request('/crm/records/fixture-lead',sales)).data.version,v,'failed commands must roll back');
    const role=await request('/crm/access',admin,{uid:'3',role:'manager'},'PUT');assert.equal(role.status,200);
    assert.equal((await request('/crm',other)).data.records.length,1);
    assert.equal((await request('/reports?user=2',other)).status,403,'CRM manager must not gain reporting access');
    const moved=await request('/crm/bulk',other,{action:'stage',stage:'Won',records:[{id:'fixture-lead',version:v}]});assert.equal(moved.status,200);
    const entry=normalizeCrmImport({full_name:'Fixture Prospect',email:'prospect@example.test',title:'CEO',country:'United States'},'LinkedIn','Follower')!;
    const imported=await request('/crm/import',other,{rows:[entry]});assert.equal(imported.status,200);assert.equal(imported.data.added,1);
    let state=(await request('/crm',other)).data;const p=state.records.find((r:any)=>r.kind==='prospect');assert.equal(p.tier,'A');
    let changed=await request('/crm/records/'+p.id,other,{version:p.version,fields:{...p,notes:'Keep this note',whatsapp:true}},'PUT');assert.equal(changed.status,200);
    changed=await request('/crm/bulk',other,{action:'assign',owner:2,records:[{id:p.id,version:changed.data.version}]});assert.equal(changed.status,200);
    const refreshed=await request('/crm/import',other,{rows:[{...entry,company:'Updated Company'}]});assert.equal(refreshed.data.updated,1);
    state=(await request('/crm',other)).data;const refreshedP=state.records.find((r:any)=>r.id===p.id);assert.equal(refreshedP.owner,2);assert.equal(refreshedP.notes,'Keep this note');assert.equal(refreshedP.whatsapp,true);
    const converted=await request('/crm/records/'+p.id+'/convert',sales,{version:refreshedP.version});assert.equal(converted.status,200);assert.equal(converted.data.kind,'lead');
    const history=(await request('/crm/records/'+p.id+'/events',sales)).data;assert.ok(history.some((e:any)=>e.kind==='import'));assert.ok(history.some((e:any)=>e.kind==='converted'));
    assert.equal((await request('/crm/import',other,{rows:[entry]})).data.skipped,1,'converted lead must not be recreated');
    const c=defaultCrmConfig();
    assert.equal((await request('/crm/settings',other,{...c,note:'Manager tries settings'},'PUT')).status,403);
    const settings=await request('/crm/settings',admin,{...c,note:'Fixture settings change'},'PUT');assert.equal(settings.status,200);assert.equal(settings.data.version,1);
    assert.equal((await request('/crm/settings',admin,{...c,note:'Stale settings'},'PUT')).status,409);
    assert.equal((await request('/crm/access',admin,{uid:'3',role:'viewer'},'PUT')).status,200);
    assert.equal((await request('/crm/records',other,{id:'viewer-add',kind:'lead',fields:{name:'Not allowed'}})).status,403);
    assert.equal((await request('/crm',other)).data.records.length,2);
    const current=(await request('/crm/records/'+p.id,sales)).data;
    assert.equal((await request('/crm/bulk',admin,{action:'archive',records:[{id:p.id,version:current.version}]})).status,200);
    assert.equal((await request('/crm/records/'+p.id+'/contact',sales,{version:current.version+1,kind:'call',text:'Archived'})).status,403);
    assert.equal((await request('/crm/bulk',admin,{action:'restore',records:[{id:p.id,version:current.version+1}]})).status,200);
    assert.ok(all(db,'SELECT * FROM audit_logs').some(a=>a.action.startsWith('crm.')));
    assert.ok(one(db,'SELECT data FROM crm_state WHERE id=1')?.data.includes('Fixture Prospect'));
  }finally{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));db.close();}
});

test('qualification is capped, import inputs validate and overdue alerts ignore archived records',()=>{
  const fields=crmFields.parse({name:'Fixture',title:'Student developer',country:'United States',degree:'1st',source:'Ad lead form'});
  assert.ok(classify(fields).score<=25);
  assert.throws(()=>normalizeCrmImport({name:'Bad row',email:'bad'},'LinkedIn','Follower'));
  assert.equal(normalizeCrmImport({phone_number:'123'},'Facebook','Ad lead form'),null);
  assert.equal(normalizeCrmImport({full_name:'Valid',phone_number:'+1234'},'Facebook','Ad lead form')?.phone,'+1234');
  const r:any={...fields,...classify(fields),kind:'lead',stage:'New',created:'2026-10-01T00:00:00Z',owner:null,tasks:[],heat:'Hot',archived:false,lastContact:null};
  assert.deepEqual(crmAlerts(r,defaultCrmConfig(),'2026-10-19',new Date('2026-10-19T00:00:00Z')),['Hot lead needs first contact','No owner yet']);
  r.archived=true;assert.deepEqual(crmAlerts(r,defaultCrmConfig(),'2026-10-19'),[]);
});
