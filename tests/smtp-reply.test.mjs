import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseSmtpReply } from '../workers/mailbox/smtp-reply.mjs';

test('accepts Exim multiline greetings only after the complete final line', () => {
  const continued = '220-premium315.web-hosting.com ESMTP Exim\r\n220-We do not authorize unsolicited mail\r\n';
  assert.equal(parseSmtpReply('220-premium315.web'), null);
  assert.equal(parseSmtpReply(continued), null);
  assert.equal(parseSmtpReply(continued + '220 ready'), null);
  const complete = continued + '220 ready\r\n';
  assert.deepEqual(parseSmtpReply(complete), { code: 220, length: complete.length });
  assert.deepEqual(parseSmtpReply(complete + '250 next reply\r\n'), { code: 220, length: complete.length });
});

test('waits for complete multiline EHLO and recognizes rejection codes immediately', () => {
  assert.equal(parseSmtpReply('250-host\r\n250-AUTH LOGIN PLAIN\r\n'), null);
  const ehlo = '250-host\r\n250-AUTH LOGIN PLAIN\r\n250 HELP\r\n';
  assert.equal(parseSmtpReply(ehlo).code, 250);
  assert.equal(parseSmtpReply('535 Incorrect authentication data\r\n').code, 535);
  assert.equal(parseSmtpReply('421 Service unavailable\r\n').code, 421);
  assert.throws(() => parseSmtpReply('Not an SMTP greeting\r\n'), /Invalid SMTP/);
});
