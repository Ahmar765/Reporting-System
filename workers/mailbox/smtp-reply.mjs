// SMTP multiline replies end with the same three-digit code followed by a space.
// Hyphenated lines continue the reply, including Exim's initial 220 greeting.
export function parseSmtpReply(text) {
  const firstEnd = text.indexOf('\r\n');
  if (firstEnd < 0) return null;
  const first = /^(\d{3})([- ])/.exec(text);
  if (!first) throw new Error('Invalid SMTP server response.');
  const final = new RegExp(`(?:^|\\r\\n)${first[1]} [^\\r\\n]*\\r\\n`).exec(text);
  if (!final) return null;
  const length = final.index + final[0].length;
  return { code: Number(first[1]), length };
}
