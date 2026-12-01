import PostalMime from 'postal-mime';

export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
const addressPattern = /^[^\s<>@,;]+@[^\s<>@,;]+\.[^\s<>@,;]+$/;
const encoder = new TextEncoder();
function base64(text) { const bytes = encoder.encode(text); let binary = ''; for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(binary); }
const wrap = data => data.match(/.{1,76}/g)?.join('\r\n') || '';
const messageIds = value => (String(value || '').match(/<[^<>\s\r\n]{1,250}>/g) || []).slice(-15).join(' ');
function subjectHeader(value) {
  const words = []; let word = '';
  for (const character of value) {
    if (encoder.encode(word + character).length > 42) { words.push(word); word = ''; }
    word += character;
  }
  if (word) words.push(word);
  return words.map(part => `=?UTF-8?B?${base64(part)}?=`).join('\r\n ');
}

export function validateOutgoing(body) {
  const to = String(body.to || '').split(',').map(address => address.trim()).filter(Boolean);
  if (!to.length || to.length > 20 || to.some(address => !addressPattern.test(address))) throw new Error('Enter valid recipient email addresses, separated by commas.');
  const subject = String(body.subject || '');
  if (!subject.trim() || /[\r\n]/.test(subject) || encoder.encode(subject).length > 600) throw new Error('Enter a subject up to 600 bytes without line breaks.');
  const text = String(body.text || '');
  if (text.length > 100000) throw new Error('The message is too long.');
  const attachments = body.attachments ?? [];
  if (!Array.isArray(attachments) || attachments.length > 10) throw new Error('Choose up to 10 attachments.');
  let total = 0;
  for (const file of attachments) {
    if (!file || typeof file.filename !== 'string' || !file.filename.trim() || encoder.encode(file.filename).length > 180 || /[\r\n\x00]/.test(file.filename) || typeof file.content !== 'string' || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(file.content)) throw new Error('An attachment is invalid. Remove it and select the file again.');
    if (file.content.length > 7 * 1024 * 1024) throw new Error('Attachments must total 5 MB or less.');
    total += atob(file.content).length;
  }
  if (total > MAX_ATTACHMENT_BYTES) throw new Error('Attachments must total 5 MB or less.');
  if (!text.trim() && !attachments.length) throw new Error('Write a message or add an attachment.');
  return { to, subject, text, attachments };
}

export function buildEmail(from, body, original) {
  const { to, subject, text, attachments } = validateOutgoing(body);
  const boundary = 'aibit-' + crypto.randomUUID();
  const headers = [`From: ${from}`, `To: ${to.join(',\r\n ')}`, `Subject: ${subjectHeader(subject)}`, `Date: ${new Date().toUTCString()}`, `Message-ID: <${crypto.randomUUID()}@aibitsoft.com>`, 'MIME-Version: 1.0'];
  if (original?.messageId) {
    const inReplyTo = messageIds(original.messageId);
    if (inReplyTo) headers.push(`In-Reply-To: ${inReplyTo}`, `References: ${messageIds(original.references + ' ' + inReplyTo).split(' ').join('\r\n ')}`);
  }
  const textPart = `Content-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap(base64(text.replace(/\r?\n/g, '\r\n')))}`;
  if (!attachments.length) return { recipients: to, raw: headers.join('\r\n') + '\r\n' + textPart + '\r\n' };
  headers.push(`Content-Type: multipart/mixed; boundary="${boundary}"`);
  const parts = [textPart, ...attachments.map(file => {
    const mime = /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/i.test(file.mimeType || '') ? file.mimeType : 'application/octet-stream';
    const encodedName = encodeURIComponent(file.filename).replace(/'/g, '%27');
    return `Content-Type: ${mime}\r\nContent-Disposition: attachment; filename*=UTF-8''${encodedName}\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap(file.content)}`;
  })];
  return { recipients: to, raw: headers.join('\r\n') + '\r\n\r\n--' + boundary + '\r\n' + parts.join('\r\n--' + boundary + '\r\n') + '\r\n--' + boundary + '--\r\n' };
}

export async function parseEmail(source) {
  const parsed = await PostalMime.parse(source, { attachmentEncoding: 'arraybuffer' });
  const htmlText = String(parsed.html || '').replace(/<\s*(br|\/p|\/div)\b[^>]*>/gi, '\n').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&');
  return { text: (parsed.text || htmlText).slice(0, 100000), subject: parsed.subject || '', from: parsed.from?.address || '', replyTo: parsed.replyTo?.[0]?.address || parsed.from?.address || '', messageId: messageIds(parsed.messageId), references: messageIds(parsed.references), attachments: parsed.attachments || [] };
}
