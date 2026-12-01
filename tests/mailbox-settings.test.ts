import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { mailboxSettings, storedConnection } = createRequire(import.meta.url)('../workers/mailbox/settings.mjs');

test('each mailbox uses its email as username and the company mail endpoints', () => {
  const a = mailboxSettings({ smtpHost: 'aibitsol.com', imapHost: 'aibitsol.com' }, 'ahmar@aibitsol.com');
  const b = mailboxSettings({ smtpHost: 'server1.web-hosting.com', imapHost: 'server1.web-hosting.com', username: 'other@aibitsoft.com' }, 'staff@aibitsoft.com');
  assert.equal(a.username, 'ahmar@aibitsol.com');
  assert.equal(b.username, 'staff@aibitsoft.com');
  assert.equal(a.smtpHost, 'aibitsoft.com');
  assert.equal(b.smtpHost, 'aibitsoft.com');
  assert.equal(a.smtpPort, 465);
  assert.equal(a.imapPort, 993);
  const record = { email: 'staff@aibitsoft.com', version: 2 };
  assert.deepEqual(storedConnection(record, JSON.stringify({ ...b, password: 'test-only' })), { ...b, password: 'test-only' });
});

test('legacy encrypted mailbox records retain their original endpoint', () => {
  const result = storedConnection({ email: 'staff@aibitsoft.com', version: 1 }, 'test-only');
  assert.equal(result.smtpHost, 'aibitsoft.com');
  assert.equal(result.imapHost, 'aibitsoft.com');
  assert.equal(result.username, 'staff@aibitsoft.com');
  assert.equal(result.password, 'test-only');
});

test('user-provided server settings cannot override company defaults', () => {
  for (const smtpHost of ['localhost', '127.0.0.1', 'aibitsol.com.evil.test', 'https://aibitsol.com', 'mail.aibitsol.com:465']) {
    assert.equal(mailboxSettings({ smtpHost }, 'staff@aibitsol.com').smtpHost, 'aibitsoft.com');
  }
  const settings = mailboxSettings({ smtpPort: 25, imapPort: 143, username: 'other@aibitsol.com' }, 'staff@aibitsol.com');
  assert.equal(settings.smtpPort, 465);
  assert.equal(settings.imapPort, 993);
  assert.equal(settings.username, 'staff@aibitsol.com');
  assert.throws(() => mailboxSettings({}, 'staff@aibitsol.com\r\nAUTH LOGIN'));
});
