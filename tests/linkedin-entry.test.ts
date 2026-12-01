import test from 'node:test';
import assert from 'node:assert/strict';
import { linkedinEntrySchema, readLinkedInEntry, countLinkedInEntries, linkedinEntrySummary } from '../shared/linkedin-entry.js';
import { activity } from '../server/validation.js';

test('LinkedIn activity stores repeatable jobs, leads, connections and service requests as validated report details', () => {
  const details = linkedinEntrySchema.parse({
    format: 'aibit-linkedin-v1',
    jobs: [{ id: 'job-1', date: '2026-10-20', jobLink: 'https://www.linkedin.com/jobs/view/123', company: 'Aibit' }],
    leads: [{ id: 'lead-1', clientName: 'Client One', profileLink: 'https://www.linkedin.com/in/client', postLink: 'https://www.linkedin.com/posts/client_post', connections: [
      { id: 'connection-1', name: 'Contact One', link: 'https://www.linkedin.com/in/contact-one' },
      { id: 'connection-2', name: 'Contact Two', link: 'https://www.linkedin.com/in/contact-two' }
    ] }],
    services: [{ id: 'service-1', name: 'Client Two', profileLink: 'https://www.linkedin.com/in/client-two', status: 'Proposal sent' }],
    legacyDescription: ''
  });
  const stored = JSON.stringify(details);
  const valid = activity.parse({ category_id: 1, title: 'LinkedIn activity', description: stored, actual: 3, unit: 'entries', status: 'completed', minutes: 0 });
  assert.equal(readLinkedInEntry(valid.description).leads[0].connections.length, 2);
  assert.equal(countLinkedInEntries(valid.description), 3);
  assert.match(linkedinEntrySummary(valid.description), /Contact Two/);
  assert.throws(() => activity.parse({ category_id: 1, title: 'LinkedIn activity', description: stored.replace('https://www.linkedin.com/in/contact-one', 'javascript:alert(1)'), actual: 3, unit: 'entries', status: 'completed', minutes: 0 }));
});

test('legacy LinkedIn descriptions remain readable and are carried forward', () => {
  const legacy = readLinkedInEntry('Previously contacted this profile by message.');
  assert.equal(legacy.legacyDescription, 'Previously contacted this profile by message.');
  assert.equal(countLinkedInEntries('Previously contacted this profile by message.'), 1);
  assert.match(linkedinEntrySummary('Previously contacted this profile by message.'), /Previously contacted/);
});
