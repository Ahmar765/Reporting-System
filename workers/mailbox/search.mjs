export function searchCriteria(body) {
  const query = {};
  for (const [input, key] of [['query', 'text'], ['from', 'from'], ['to', 'to'], ['subject', 'subject'], ['words', 'body']]) {
    if (body[input] !== undefined && (typeof body[input] !== 'string' || body[input].length > 500 || /[\r\n\0]/.test(body[input]))) throw Error('Search fields must be text of up to 500 characters.');
    if (body[input]?.trim()) query[key] = body[input].trim();
  }
  if (body.excludes !== undefined && (typeof body.excludes !== 'string' || body.excludes.length > 500 || /[\r\n\0]/.test(body.excludes))) throw Error('Enter valid excluded words.');
  if (body.excludes?.trim()) query.not = { body: body.excludes.trim() };
  if (!['all', 'inbox', 'sent'].includes(body.scope)) throw Error('Choose All mail, Inbox or Sent.');
  if (body.size !== '' && body.size !== undefined) {
    const value = Number(body.size), factor = { B: 1, KB: 1024, MB: 1048576 }[body.unit];
    if (!Number.isFinite(value) || value <= 0 || !factor || !['greater', 'less'].includes(body.comparison) || value * factor > 2147483647) throw Error('Enter a valid email size.');
    query[body.comparison === 'greater' ? 'larger' : 'smaller'] = Math.floor(value * factor);
  }
  if (body.date) {
    const date = new Date(body.date + 'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(body.date) || !Number.isFinite(+date) || date.toISOString().slice(0, 10) !== body.date || ![1, 3, 7, 14, 30, 90, 365].includes(Number(body.within))) throw Error('Choose a valid date and date window.');
    const offset = Number(body.within) * 86400000;
    query.since = new Date(+date - offset);
    query.before = new Date(+date + offset + 86400000);
  }
  return Object.keys(query).length ? query : { all: true };
}

export function hasAttachment(node) {
  return !!node && (String(node.disposition).toLowerCase() === 'attachment' || !!node.dispositionParameters?.filename || !!node.parameters?.name || (node.childNodes || []).some(hasAttachment));
}
