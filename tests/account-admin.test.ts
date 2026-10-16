import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
// @ts-expect-error This standards-only worker also runs directly in Node for verification.
import { createAccountAdmin } from '../workers/account-admin/index.mjs';

const PROJECT = 'cadence-53781', origin = `https://${PROJECT}.web.app`;
const seconds = Math.floor(Date.now() / 1000), clock = () => seconds * 1000;
const fixturePassword = 'Fixture-Employee-Passphrase!26';
const key = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();
const env = { FIREBASE_AUTH_SERVICE_ACCOUNT: JSON.stringify({ project_id: PROJECT, client_email: 'fixture@cadence-53781.iam.gserviceaccount.com', private_key: key }) };
const token = (claims: Record<string, any> = {}) => ['header', Buffer.from(JSON.stringify({ sub: 'caller', aud: PROJECT, iss: `https://securetoken.google.com/${PROJECT}`, exp: seconds + 3600, auth_time: seconds, ...claims })).toString('base64url'), 'signature'].join('.');
const profile = (row: Record<string, any>) => ({ fields: { row: { mapValue: { fields: Object.fromEntries(Object.entries(row).map(([k, v]) => [k, typeof v === 'number' ? { integerValue: String(v) } : v === null ? { nullValue: null } : { stringValue: v }])) } } } });
function fixture(options: Record<string, any> = {}) {
  const calls: { url: string; body: any }[] = [];
  const worker = createAccountAdmin({ now: clock, fetchImpl: async (url: string, init: RequestInit) => {
    const body = init.body ? JSON.parse(String(init.body).startsWith('{') ? String(init.body) : '{}') : null;
    calls.push({ url, body });
    let data;
    if (url.includes('/accounts:lookup?key=')) {
      if (options.badToken) return Response.json({ error: 'sensitive upstream error' }, { status: 400 });
      data = { users: [{ localId: 'caller', validSince: String(options.revoked ? seconds + 1 : seconds - 100), disabled: !!options.disabled }] };
    } else if (url.includes('/cadenceProfiles/caller')) data = profile({ id: 1, access: options.access || 'admin', active: options.inactive ? 0 : 1, deleted_at: null });
    else if (url.includes('/cadenceProfiles/employee')) data = profile({ id: 2, email: 'employee@example.test', access: options.targetAdmin ? 'admin' : 'employee', deleted_at: options.deleted ? new Date().toISOString() : null });
    else if (url.includes('oauth2.googleapis.com/token')) data = { access_token: 'fixture-privileged-token', expires_in: 3600 };
    else if (url.endsWith('/accounts:lookup')) data = { users: [{ localId: 'employee', email: options.mismatch ? 'other@example.test' : 'employee@example.test' }] };
    else if (url.endsWith('documents:commit')) {
      if (options.auditFailure || options.completedAuditFailure && calls.filter(c => c.url.endsWith('documents:commit')).length === 2) return Response.json({}, { status: 403 });
      data = {};
    } else if (url.endsWith('/accounts:update')) data = { localId: 'employee' };
    else throw Error('Unexpected fixture request: ' + url);
    return Response.json(data);
  } });
  const request = (overrides: Record<string, any> = {}, headers: Record<string, string> = {}, authToken = token()) => worker.fetch(new Request('https://account-admin.example/employee-password', { method: 'POST', headers: { Origin: origin, Authorization: 'Bearer ' + authToken, 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ uid: 'employee', employeeId: 2, password: fixturePassword, ...overrides }) }), env);
  return { worker, calls, request };
}

test('password gateway verifies current admin, audits without secrets and resets only the selected employee', async () => {
  const f = fixture(); const response = await f.request();
  assert.equal(response.status, 200); assert.deepEqual(await response.json(), { ok: true, auditPending: false });
  const update = f.calls.find(c => c.url.endsWith('/accounts:update'))!;
  assert.deepEqual(update.body, { localId: 'employee', password: fixturePassword, validSince: String(seconds), returnSecureToken: false });
  const audits = f.calls.filter(c => c.url.endsWith('documents:commit'));
  assert.equal(audits.length, 2); assert.ok(f.calls.indexOf(audits[0]) < f.calls.indexOf(update));
  assert.ok(!JSON.stringify(audits).includes(fixturePassword));
  assert.ok(!JSON.stringify(audits).includes('fixture-privileged-token'));
  assert.ok(!JSON.stringify(audits).includes(token()));
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
});

test('password gateway rejects forged, revoked, disabled, expired and cross-project sessions', async () => {
  for (const options of [{ badToken: true }, { revoked: true }, { disabled: true }]) {
    const f = fixture(options); const response = await f.request(); assert.equal(response.status, 401); assert.ok(!f.calls.some(c => c.url.endsWith('/accounts:update')));
  }
  for (const claims of [{ exp: seconds - 1 }, { aud: 'other-project' }, { iss: 'https://attacker.example' }, { sub: 'other' }, { auth_time: seconds - 301 }, { auth_time: seconds + 31 }]) {
    const f = fixture(); assert.equal((await f.request({}, {}, token(claims))).status, 401); assert.ok(!f.calls.some(c => c.url.endsWith('/accounts:update')));
  }
});

test('password gateway rejects employees, inactive admins, protected administrators and deleted or mismatched employees', async () => {
  for (const options of [{ access: 'employee' }, { inactive: true }, { targetAdmin: true }, { deleted: true }, { mismatch: true }]) {
    const f = fixture(options); const response = await f.request(); assert.equal(response.status, options.mismatch ? 409 : 403); assert.ok(!f.calls.some(c => c.url.endsWith('/accounts:update')));
  }
  const self = fixture(); assert.equal((await self.request({ uid: 'caller', employeeId: 1 })).status, 403);
});

test('password gateway validates request origin, target identity and password before mutation', async () => {
  for (const body of [{ password: 'short' }, { password: 'a'.repeat(129) }, { password: null }, { employeeId: 0 }, { employeeId: 3 }, { uid: '../caller' }]) {
    const f = fixture(); const response = await f.request(body); assert.ok([400, 403].includes(response.status)); assert.ok(!f.calls.some(c => c.url.endsWith('/accounts:update')));
  }
  const f = fixture(); assert.equal((await f.request({}, { Origin: 'https://attacker.example' })).status, 403); assert.equal(f.calls.length, 0);
});

test('password gateway fails before changing credentials if its audit intent cannot be stored', async () => {
  const f = fixture({ auditFailure: true }); assert.equal((await f.request()).status, 502); assert.ok(!f.calls.some(c => c.url.endsWith('/accounts:update')));
  const completed = fixture({ completedAuditFailure: true }); const response = await completed.request();
  assert.equal(response.status, 200); assert.equal((await response.json()).auditPending, true);
});

test('password gateway limits repeated authenticated resets and handles preflight without credentials', async () => {
  const f = fixture();
  for (let i = 0; i < 5; i++) assert.equal((await f.request()).status, 200);
  assert.equal((await f.request()).status, 429);
  const response = await f.worker.fetch(new Request('https://account-admin.example/employee-password', { method: 'OPTIONS', headers: { Origin: origin } }), env);
  assert.equal(response.status, 204);
});
