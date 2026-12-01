import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildEmail, parseEmail, validateOutgoing } from '../workers/mailbox/email-message.mjs';

test('reply and attachments round-trip through MIME with safe threading and Unicode names', async () => {
  const message = buildEmail('staff@aibitsoft.com', { to: 'client@example.test,other@example.test', subject: 'Re: Project proposal — تحديث', text: 'Thank you.\nHere is the document.', attachments: [{ filename: 'proposal résumé.txt', mimeType: 'text/plain', content: btoa('attachment bytes') }] }, { messageId: '<original@example.test>', references: '<earlier@example.test>' });
  const parsed = await parseEmail(new TextEncoder().encode(message.raw));
  assert.deepEqual(message.recipients, ['client@example.test', 'other@example.test']);
  assert.equal(parsed.subject, 'Re: Project proposal — تحديث');
  assert.match(parsed.text, /Here is the document/);
  assert.match(message.raw, /In-Reply-To: <original@example.test>/);
  assert.match(parsed.references, /<earlier@example.test> <original@example.test>/);
  assert.equal(parsed.attachments[0].filename, 'proposal résumé.txt');
  assert.equal(new TextDecoder().decode(parsed.attachments[0].content), 'attachment bytes');
});

test('plain messages and received reply-to addresses parse correctly', async () => {
  const plain = buildEmail('staff@aibitsoft.com', { to: 'client@example.test', subject: 'Hello', text: 'Plain body' });
  assert.equal((await parseEmail(new TextEncoder().encode(plain.raw))).text.trim(), 'Plain body');
  const received = await parseEmail('From: Sender <sender@example.test>\r\nReply-To: replies@example.test\r\nSubject: Update\r\nMessage-ID: <received@example.test>\r\n\r\nHello');
  assert.equal(received.replyTo, 'replies@example.test');
  assert.equal(received.messageId, '<received@example.test>');
});

test('rejects header injection, invalid attachments and oversized totals', () => {
  const body = { to: 'client@example.test', subject: 'Hello', text: 'Body' };
  assert.throws(() => validateOutgoing({ ...body, subject: 'Subject\r\nBcc: attacker@example.test' }));
  assert.throws(() => validateOutgoing({ ...body, to: 'client@example.test\r\nMAIL FROM: attacker' }));
  assert.throws(() => validateOutgoing({ ...body, attachments: [{ filename: 'unsafe\r\nfile', content: 'YQ==' }] }));
  assert.throws(() => validateOutgoing({ ...body, attachments: [{ filename: 'file', content: '*notbase64*' }] }));
  assert.throws(() => validateOutgoing({ ...body, attachments: [{ filename: 'large', content: 'YQ=='.repeat(2 * 1024 * 1024) }] }));
});
