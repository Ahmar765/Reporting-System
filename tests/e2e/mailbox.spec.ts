import { test, expect } from './fixtures';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
let script = '', css = '';
test.beforeAll(async () => {
  const result = await build({ stdin: { contents: `import React,{useState} from 'react';import{createRoot}from'react-dom/client';import Mailbox from './src/Mailbox';import './src/responsive.css';import useMail from './src/useMailboxNotifications';import Arrival from './src/MailArrival';function App(){const[uid,setUid]=useState(2);const n=useMail(uid);const[show,setShow]=useState(!window.__mailStartHidden);return <><button onClick={()=>setUid(3)}>Switch employee</button><button onClick={()=>setShow(!show)}>Other page</button><span data-testid="unread">{n.unread}</span><Arrival notifications={n} onOpen={()=>setShow(true)}/>{show?<Mailbox notifications={n}/>:<h1>Another page</h1>}</>}createRoot(document.getElementById('root')).render(<App/>);`, resolveDir: process.cwd(), loader: 'tsx' }, bundle: true, write: false, outfile: 'build/mailbox-harness.js', format: 'iife', jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ VITE_MAIL_API_URL: 'https://mail.test' }) }, plugins: [{ name: 'fixture-auth', setup(builder) { builder.onResolve({ filter: /firebase\/config$/ }, () => ({ path: 'fixture-auth', namespace: 'fixture' })); builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: `export const auth={currentUser:{email:'staff@aibitsoft.com',getIdToken:async()=>'fixture-token'}};`, loader: 'js' })); } }] });
  script = result.outputFiles!.find(file => file.path.endsWith('.js'))!.text;
  css = readFileSync('src/styles.css', 'utf8') + result.outputFiles!.find(file => file.path.endsWith('.css'))!.text;
});

test('reply with files saves to Sent; arrivals notify and sound across pages', async ({ page }) => {
  await page.clock.install();
  let incoming = 1;
  const sent: Record<string, any>[] = [];
  await page.route('https://mail.test/**', async route => {
    const url = new URL(route.request().url());
    const json = (body: unknown) => route.fulfill({ json: body, headers: { 'Access-Control-Allow-Origin': '*' } });
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization,Content-Type', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' } });
    if (url.pathname === '/settings') return json({ address: 'staff@aibitsoft.com' });
    if (url.pathname === '/messages') {
      const messages = url.searchParams.get('folder') === 'sent' ? sent.map((body, i) => ({ uid: String(i + 1), from: body.to, subject: body.subject, date: '', preview: '' })).reverse() : Array.from({ length: incoming }, (_, i) => ({ uid: String(i + 1), from: 'Client <client@example.test>', subject: i ? 'New request' : 'Client question', date: '', preview: '', unread: true })).reverse();
      return json({ address: 'staff@aibitsoft.com', messages, uidValidity: '7', unreadCount: incoming });
    }
    if (url.pathname === '/message') return json({ text: 'Please review the brief.', replyTo: 'reply@example.test', attachments: [{ id: 0, filename: 'brief.txt', size: 13 }] });
    if (url.pathname === '/attachment') return route.fulfill({ body: 'Brief content', headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/octet-stream' } });
    if (url.pathname === '/send') { sent.push(route.request().postDataJSON()); return json({ sent: true }); }
    return route.fulfill({ status: 404 });
  });
  await page.goto('/');
  await page.setContent(`<style>${css}</style><div id="root"></div>`);
  await page.evaluate(() => {
    (window as any).notes = 0;
    (window as any).AudioContext = class { state = 'running'; currentTime = 0; destination = {}; async resume() {} async close() {} createOscillator() { return { frequency: { value: 0 }, connect() {}, start() { (window as any).notes++; }, stop() {} }; } createGain() { return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; } };
  });
  await page.addScriptTag({ content: script });
  await page.getByRole('button', { name: 'Client question', exact: false }).click();
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download brief.txt', exact: true }).click();
  expect((await downloadEvent).suggestedFilename()).toBe('brief.txt');
  await page.getByRole('button', { name: 'Reply', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'To', exact: true })).toHaveValue('reply@example.test');
  await expect(page.getByRole('textbox', { name: 'Subject', exact: true })).toHaveValue('Re: Client question');
  await page.getByRole('textbox', { name: 'Message', exact: true }).fill('Our reply.');
  await page.locator('input[type=file]').setInputFiles({ name: 'answer.txt', mimeType: 'text/plain', buffer: Buffer.from('Answer') });
  await page.getByRole('button', { name: 'Send email', exact: true }).click();
  await expect(page.getByRole('button', { name: /Re: Client question/ })).toBeVisible();
  expect(sent[0].replyUid).toBe('1');
  expect(sent[0].attachments[0].filename).toBe('answer.txt');
  expect(Buffer.from(sent[0].attachments[0].content, 'base64').toString()).toBe('Answer');
  await page.getByRole('button', { name: 'Enable sound', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sound on', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Other page', exact: true }).click();
  incoming = 2;
  await page.clock.runFor(30001);
  await expect(page.getByText('New email', { exact: true })).toBeVisible();
  await expect(page.getByText('New request', { exact: true })).toBeVisible();
  await expect(page.getByTestId('unread')).toHaveText('2');
  expect(await page.evaluate(() => (window as any).notes)).toBe(4);
  await page.clock.runFor(30001);
  expect(await page.evaluate(() => (window as any).notes)).toBe(4);
  await page.screenshot({ path: 'test-results/new-mail-notification.png' });
});

test('mail header search applies advanced filters and opens the correct result folder', async ({ page }) => {
  await page.clock.install();
  let criteria: any, openedFolder = '';
  await page.route('https://mail.test/**', async route => {
    const url = new URL(route.request().url());
    const json = (body: unknown) => route.fulfill({ json: body, headers: { 'Access-Control-Allow-Origin': '*' } });
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization,Content-Type', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' } });
    if (url.pathname === '/settings') return json({ address: 'staff@aibitsoft.com' });
    if (url.pathname === '/messages') return json({ messages: [{uid:'1',from:'Current client',subject:'Recent email'}], uidValidity:'7' });
    if (url.pathname === '/search') { criteria = route.request().postDataJSON(); return json({messages:criteria.query==='none'?[]:[{uid:'51',folder:'sent',from:'Older client',subject:'Older proposal',date:'2025-01-01'},{uid:'51',folder:'inbox',from:'Older client',subject:'Older reply',date:'2025-01-01'}]}); }
    if (url.pathname === '/message') { openedFolder = url.searchParams.get('folder') || ''; return json({text:'The older email',replyTo:'client@example.test',attachments:[]}); }
    return route.fulfill({status:404});
  });
  await page.goto('/');
  await page.setContent(`<style>${css}</style><div id="root"></div>`);
  await page.addScriptTag({content:script});
  await expect(page.getByRole('button',{name:/Recent email/})).toBeVisible();
  await page.getByRole('searchbox',{name:'Search mail',exact:true}).fill('proposal');
  await page.getByRole('button',{name:'Advanced mail search',exact:true}).click();
  const popup=page.getByRole('dialog',{name:'Advanced mail search',exact:true});
  await expect(popup.getByLabel('From',{exact:true})).toBeFocused();
  await popup.getByLabel('From',{exact:true}).fill('client@example.test');
  await popup.getByLabel('To',{exact:true}).fill('staff@example.test');
  await popup.getByLabel('Subject',{exact:true}).fill('Quote');
  await popup.getByLabel('Has the words',{exact:true}).fill('budget');
  await popup.getByLabel("Doesn't have",{exact:true}).fill('spam');
  await popup.getByLabel('Email size',{exact:true}).fill('1.5');
  await popup.getByLabel('Search date',{exact:true}).fill('2026-10-21');
  await popup.getByLabel('Has attachment',{exact:true}).check();
  await page.screenshot({path:'test-results/mail-search-desktop.png'});
  await popup.getByRole('button',{name:'Search',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Search results'})).toBeVisible();
  expect(criteria).toMatchObject({query:'proposal',from:'client@example.test',to:'staff@example.test',subject:'Quote',words:'budget',excludes:'spam',size:'1.5',unit:'MB',date:'2026-10-21',within:'1',scope:'all',attachments:true});
  await page.clock.runFor(30001);
  await expect(page.getByRole('button',{name:/Older proposal/})).toBeVisible();
  await page.getByRole('button',{name:/Older proposal/}).click();
  await expect(page.getByText('The older email',{exact:true})).toBeVisible();
  expect(openedFolder).toBe('sent');
  await expect(page.getByRole('button',{name:'Reply',exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'Clear mail search',exact:true}).click();
  await expect(page.getByRole('button',{name:/Recent email/})).toBeVisible();
  await page.getByRole('searchbox',{name:'Search mail',exact:true}).fill('none');
  await page.getByRole('searchbox',{name:'Search mail',exact:true}).press('Enter');
  await expect(page.getByText('No matching emails',{exact:true})).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('button',{name:'Advanced mail search',exact:true}).click();
  await page.screenshot({path:'test-results/mail-search-mobile.png'});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(popup).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Advanced mail search',exact:true})).toBeFocused();
});

test('mailbox preloads before opening, survives navigation and logs out only the mailbox', async ({page}) => {
  await page.clock.install();
  const counts={settings:0,inbox:0,sent:0,disconnect:0};
  let connected=true, failing=false;
  await page.route('https://mail.test/**',async route=>{
    const url=new URL(route.request().url());
    const json=(body:unknown,status=200)=>route.fulfill({json:body,status,headers:{'Access-Control-Allow-Origin':'*'}});
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Authorization,Content-Type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'}});
    if(url.pathname==='/settings'){counts.settings++;return json(connected?{address:'staff@aibitsoft.com'}:{connected:false});}
    if(url.pathname==='/disconnect'){counts.disconnect++;connected=false;return json({disconnected:true});}
    if(url.pathname==='/messages'){
      const folder=url.searchParams.get('folder') as 'inbox'|'sent';counts[folder]++;
      if(failing)return json({error:'Temporary mail server error'},502);
      return json({address:'staff@aibitsoft.com',uidValidity:'7',unreadCount:1,messages:[{uid:'1',from:'Client',subject:folder==='sent'?'Preloaded sent email':'Preloaded inbox email',unread:true}]});
    }
    return route.fulfill({status:404});
  });
  await page.goto('/');await page.setContent(`<style>${css}</style><div id="root"></div>`);
  await page.evaluate(()=>{(window as any).__mailStartHidden=true;});await page.addScriptTag({content:script});
  await expect(page.getByTestId('unread')).toHaveText('1');
  await expect.poll(()=>counts.sent).toBe(1);
  await page.getByRole('button',{name:'Other page',exact:true}).click();
  await expect(page.getByRole('button',{name:/Preloaded inbox email/})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Connect your work email'})).toHaveCount(0);
  await page.getByRole('button',{name:'Sent',exact:true}).click();
  await expect(page.getByRole('button',{name:/Preloaded sent email/})).toBeVisible();
  expect(counts).toMatchObject({settings:1,inbox:1,sent:1});
  await page.getByRole('button',{name:'Other page',exact:true}).click();
  failing=true;await page.clock.runFor(30001);
  await expect.poll(()=>counts.inbox).toBe(2);
  await page.getByRole('button',{name:'Other page',exact:true}).click();
  await expect(page.getByRole('button',{name:/Preloaded inbox email/})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Connect your work email'})).toHaveCount(0);
  await page.getByRole('button',{name:'Logout mailbox',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Connect your work email'})).toBeVisible();
  await expect(page.getByTestId('unread')).toHaveText('0');
  const before={...counts};await page.clock.runFor(60001);
  expect(counts.inbox).toBe(before.inbox);expect(counts.sent).toBe(before.sent);expect(counts.disconnect).toBe(1);
});

test('saved mailbox shows preparation rather than an empty connection form during startup',async({page})=>{
  let release!:()=>void;
  const gate=new Promise<void>(resolve=>{release=resolve;});
  await page.route('https://mail.test/**',async route=>{
    const url=new URL(route.request().url());
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Authorization,Content-Type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'}});
    if(url.pathname==='/settings')await gate;
    return route.fulfill({json:url.pathname==='/settings'?{address:'staff@aibitsoft.com'}:{messages:[]},headers:{'Access-Control-Allow-Origin':'*'}});
  });
  await page.goto('/');await page.setContent(`<style>${css}</style><div id="root"></div>`);await page.addScriptTag({content:script});
  await expect(page.getByRole('heading',{name:'Preparing your mailbox'})).toBeVisible();
  await expect(page.getByRole('textbox',{name:'Email password',exact:true})).toHaveCount(0);
  release();await expect(page.getByRole('heading',{name:'Inbox',exact:true})).toBeVisible();
});

test('late preload responses cannot restore a previous employee mailbox',async({page})=>{
  let settings=0, release!:()=>void;
  const gate=new Promise<void>(resolve=>{release=resolve;});
  await page.route('https://mail.test/**',async route=>{
    const url=new URL(route.request().url());
    const json=(body:unknown)=>route.fulfill({json:body,headers:{'Access-Control-Allow-Origin':'*'}});
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Authorization,Content-Type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'}});
    if(url.pathname==='/settings'){settings++;return json({address:settings===1?'first@example.test':'second@example.test'});}
    const first=settings===1;
    if(first)await gate;
    return json({address:first?'first@example.test':'second@example.test',uidValidity:'7',messages:[{uid:'1',from:'Client',subject:first?'First employee private mail':'Second employee mail'}]});
  });
  await page.goto('/');await page.setContent(`<style>${css}</style><div id="root"></div>`);await page.addScriptTag({content:script});
  await expect(page.getByText('Connected as first@example.test',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Switch employee',exact:true}).click();
  await expect(page.getByRole('button',{name:/Second employee mail/})).toBeVisible();
  release();
  await expect(page.getByText('Connected as second@example.test',{exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:/First employee private mail/})).toHaveCount(0);
});
