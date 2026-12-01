import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchCriteria, hasAttachment } from '../workers/mailbox/search.mjs';

test('mail search combines server-side criteria and inclusive date window', () => {
  const query=searchCriteria({scope:'all',query:'proposal',from:' client@test.com ',to:'staff@test.com',subject:'Quote',words:'budget',excludes:'spam',size:'1.5',comparison:'greater',unit:'MB',date:'2026-10-21',within:'1'});
  assert.deepEqual(query,{text:'proposal',from:'client@test.com',to:'staff@test.com',subject:'Quote',body:'budget',not:{body:'spam'},larger:1572864,since:new Date('2026-10-20T00:00:00Z'),before:new Date('2026-10-23T00:00:00Z')});
  assert.deepEqual(searchCriteria({scope:'inbox'}),{all:true});
  assert.deepEqual(searchCriteria({scope:'sent',size:'10',unit:'KB',comparison:'less'}),{smaller:10240});
  for(const body of [{scope:'trash'},{scope:'all',from:'bad\r\ntext'},{scope:'all',size:'-1',unit:'MB',comparison:'less'},{scope:'all',date:'2026-02-30',within:'1'}]) assert.throws(()=>searchCriteria(body));
});
test('attachment filter examines nested MIME parts without downloading content', () => {
  assert.equal(hasAttachment({childNodes:[{type:'text/plain'},{dispositionParameters:{filename:'brief.pdf'}}]}),true);
  assert.equal(hasAttachment({childNodes:[{parameters:{name:'file.txt'}}]}),true);
  assert.equal(hasAttachment({type:'multipart/alternative',childNodes:[{type:'text/html'},{type:'text/plain'}]}),false);
});
