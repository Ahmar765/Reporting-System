import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { buildEmail, parseEmail } from '../workers/mailbox/email-message.mjs';

test('connection stores encrypted per-user settings and uses them for subsequent IMAP requests', async () => {
  const records = new Map(), clients = [], sockets = [];
  const sentCopies = [], received = buildEmail('client@example.test', { to: 'employee1@aibitsol.com', subject: 'Client proposal', text: 'Please review.', attachments: [{ filename: 'brief.txt', content: btoa('Brief content') }] }).raw;
  let unread = true, failAppend = false, searched = [];
  let rejectAuth = false;
  const originalFetch = globalThis.fetch;
  const fields = value => Object.fromEntries(Object.entries(value).map(([key, item]) => [key, typeof item === 'string' ? { stringValue: item } : { integerValue: String(item) }]));
  globalThis.__mailTest = {
    ImapFlow: class {
      constructor(options) { clients.push(options); this.mailbox = { exists: 1, uidValidity: 7 }; }
      async connect() {}
      async list() { return [{ path: 'INBOX.Sent', specialUse: '\\Sent' }]; }
      async getMailboxLock(path) { this.path = path; this.mailbox.exists = path === 'INBOX.Sent' ? sentCopies.length : 1; return { release() {} }; }
      async status() { return { unseen: unread ? 1 : 0 }; }
      async search(query, options) { searched.push({query,options,path:this.path}); return [1, 51]; }
      async fetchAll(range) {
        if(Array.isArray(range)) return range.map(uid=>({uid,envelope:{from:[{address:'old@example.test'}],to:[{address:'sent@example.test'}],subject:'Older matching email'},flags:new Set(),bodyStructure:uid===51?{disposition:'attachment'}:{type:'text/plain'}}));
        if (this.path === 'INBOX.Sent') return Promise.all(sentCopies.map(async (raw, index) => ({ uid: index + 1, envelope: { to: [{ address: 'client@example.test' }], subject: (await parseEmail(new TextEncoder().encode(raw))).subject }, flags: new Set(['\\Seen']) })));
        return [{ uid: 1, envelope: { from: [{ address: 'client@example.test' }], subject: 'Client proposal' }, flags: new Set(unread ? [] : ['\\Seen']) }];
      }
      async fetchOne() { return { source: Buffer.from(received), size: Buffer.byteLength(received) }; }
      async messageFlagsAdd() { unread = false; }
      async append(path, raw) { assert.equal(path, 'INBOX.Sent'); if (failAppend) throw Error('Mock append failure'); sentCopies.push(raw); return { uid: sentCopies.length }; }
      async logout() {}
    },
    createSocketsTransport: () => ({}),
    connect: options => {
      sockets.push(options);
      let stream;
      return {
        readable: new ReadableStream({ start(controller) {
          stream = controller;
          for (const part of ['220-premium315.web-hosting.com ESMTP Exim\r\n', '220-We do not authorize unsolicited mail\r\n', '220 ready\r', '\n']) controller.enqueue(new TextEncoder().encode(part));
        } }),
        writable: new WritableStream({ write(data) {
          const command = new TextDecoder().decode(data).trim();
          const response = command.startsWith('EHLO') ? '250-host\r\n250-AUTH LOGIN PLAIN\r\n250 HELP' : command.startsWith('MAIL FROM') || command.startsWith('RCPT TO') || command.startsWith('From:') ? '250 accepted' : command === 'DATA' ? '354 continue' : command === 'AUTH LOGIN' ? '334 challenge' : command === 'QUIT' ? '221 bye' : command === btoa('test-only') ? rejectAuth ? '535 Incorrect authentication data' : '235 authenticated' : '334 challenge';
          stream.enqueue(new TextEncoder().encode(response + '\r\n'));
        } }),
        async close() {}
      };
    }
  };
  globalThis.fetch = async (url, init = {}) => {
    if (url.includes('accounts:lookup')) {
      const token = JSON.parse(init.body).idToken;
      return Response.json({ users: [{ localId: JSON.parse(atob(token.split('.')[1])).sub }] });
    }
    if (url.includes('/cadenceProfiles/')) return Response.json({ fields: { row: { mapValue: { fields: fields({ active: 1 }) } } } });
    const uid = url.split('/').pop();
    if (init.method === 'DELETE') { records.delete(uid); return new Response(null, { status: 204 }); }
    if (init.method === 'PATCH') { records.set(uid, JSON.parse(init.body)); return Response.json({}); }
    return records.has(uid) ? Response.json(records.get(uid)) : Response.json({}, { status: 404 });
  };
  try {
    let source = readFileSync('workers/mailbox/index.mjs', 'utf8')
      .replace("import { connect } from 'cloudflare:sockets';", 'const {connect,ImapFlow,createSocketsTransport}=globalThis.__mailTest;')
      .replace("import { ImapFlow, createSocketsTransport } from 'imapflow';", '')
      .replace("'./settings.mjs'", JSON.stringify(pathToFileURL(process.cwd() + '/workers/mailbox/settings.mjs').href));
    source = source.replace("'./smtp-reply.mjs'", JSON.stringify(pathToFileURL(process.cwd() + '/workers/mailbox/smtp-reply.mjs').href));
    source = source.replace("'./email-message.mjs'", JSON.stringify(pathToFileURL(process.cwd() + '/workers/mailbox/email-message.mjs').href));
    source = source.replace("'./search.mjs'", JSON.stringify(pathToFileURL(process.cwd() + '/workers/mailbox/search.mjs').href));
    const { default: worker } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
    const env = { MAIL_CREDENTIAL_KEY: Buffer.alloc(32, 1).toString('base64') };
    const request = (uid, path, body) => {
      const claims = { sub: uid, aud: 'cadence-53781', iss: 'https://securetoken.google.com/cadence-53781', exp: Math.floor(Date.now() / 1000) + 1000 };
      const token = 'header.' + Buffer.from(JSON.stringify(claims)).toString('base64url') + '.signature';
      return worker.fetch(new Request('https://mail.test' + path, { method: body ? 'POST' : 'GET', headers: { Origin: 'https://cadence-53781.web.app', Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) }), env);
    };
    for (const [uid, host] of [['employee1', 'aibitsol.com'], ['employee2', 'aibitsoft.com']]) {
      const response = await request(uid, '/connect', { email: uid + '@' + host, password: 'test-only', smtpHost: host, imapHost: host });
      assert.equal(response.status, 200, await response.text());
      assert.equal(sockets.at(-1).hostname, 'aibitsoft.com');
      assert.equal(records.get(uid).fields.version.integerValue, '2');
      assert.ok(!JSON.stringify(records.get(uid)).includes('test-only'));
    }
    const settings = await (await request('employee1', '/settings')).json();
    assert.equal(settings.settings.smtpHost, 'aibitsoft.com');
    assert.ok(!JSON.stringify(settings).includes('test-only'));
    assert.ok(!('password' in settings.settings));
    const inbox = await request('employee1', '/messages?folder=inbox');
    assert.equal(inbox.status, 200);
    assert.equal((await inbox.json()).unreadCount, 1);
    assert.equal(clients.at(-1).host, 'aibitsoft.com');
    assert.equal(clients.at(-1).auth.user, 'employee1@aibitsol.com');
    const send = await request('employee1', '/send', { to: 'recipient@example.test', subject: 'Mock only', text: 'Mock email' });
    assert.equal(send.status, 200, await send.text());
    assert.equal(sentCopies.length, 1);
    const opened = await (await request('employee1', '/message?folder=inbox&uid=1')).json();
    assert.equal(opened.replyTo, 'client@example.test');
    assert.equal(opened.attachments[0].filename, 'brief.txt');
    assert.equal(unread, false);
    const downloaded = await request('employee1', '/attachment?folder=inbox&uid=1&id=0');
    assert.equal(await downloaded.text(), 'Brief content');
    const reply = await request('employee1', '/send', { to: 'client@example.test', subject: 'Re: Client proposal', text: 'Our reply.', replyUid: '1', attachments: [{ filename: 'answer.txt', content: btoa('Answer') }] });
    assert.equal(reply.status, 200);
    assert.equal(sentCopies.length, 2);
    const parsedReply = await parseEmail(new TextEncoder().encode(sentCopies[1]));
    assert.ok(parsedReply.references.includes(opened.messageId));
    assert.equal(parsedReply.attachments[0].filename, 'answer.txt');
    const sent = await (await request('employee1', '/messages?folder=sent')).json();
    assert.equal(sent.messages[0].subject, 'Re: Client proposal');
    assert.equal(sent.messages[0].from, 'client@example.test');
    const results = await (await request('employee1', '/search', {scope:'all',from:'old@example.test',subject:'Matching',attachments:true})).json();
    assert.equal(results.messages.length,2);
    assert.deepEqual(results.messages.map(item=>[item.folder,item.uid]),[['inbox','51'],['sent','51']]);
    assert.equal(results.messages[1].from,'sent@example.test');
    assert.deepEqual(searched[0].query,{from:'old@example.test',subject:'Matching'});
    assert.equal(searched[0].options.uid,true);
    assert.equal((await request('employee1','/search',{scope:'trash'})).status,400);
    failAppend = true;
    const warning = await request('employee1', '/send', { to: 'client@example.test', subject: 'Sent once', text: 'Accepted by SMTP.' });
    assert.equal(warning.status, 200);
    assert.match((await warning.json()).warning, /do not send it again/);
    rejectAuth = true;
    const saved = JSON.stringify(records.get('employee1'));
    const failed = await request('employee1', '/connect', { email: 'employee1@aibitsol.com', password: 'test-only', smtpHost: 'aibitsol.com', imapHost: 'aibitsol.com' });
    assert.equal(failed.status, 401);
    assert.match((await failed.json()).error, /code 535/);
    assert.equal(JSON.stringify(records.get('employee1')), saved);
    const unconnected = await request('employee3', '/settings');
    assert.equal(unconnected.status, 200);
    assert.deepEqual(await unconnected.json(), { connected: false });
    assert.equal((await request('employee1','/disconnect',{})).status,200);
    assert.equal(records.has('employee1'),false);
    assert.equal(records.has('employee2'),true);
    assert.deepEqual(await (await request('employee1','/settings')).json(),{connected:false});
  } finally {
    globalThis.fetch = originalFetch;
    delete globalThis.__mailTest;
  }
});
