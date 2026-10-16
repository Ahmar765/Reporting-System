// A narrow server-only Firebase Auth gateway. No privileged key enters the website.
const PROJECT = 'cadence-53781';
const API_KEY = 'AIzaSyAXKAm7mF6v8y4JJMyPkGYuK9_UK5oxLFg';
const ORIGINS = new Set([`https://${PROJECT}.web.app`, `https://${PROJECT}.firebaseapp.com`]);
const documents = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const identity = 'https://identitytoolkit.googleapis.com/v1';
const encoder = new TextEncoder();
const base64url = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const encoded = value => base64url(encoder.encode(JSON.stringify(value)));
const decode = value => JSON.parse(atob(value.replaceAll('-', '+').replaceAll('_', '/')));
class Failure extends Error { constructor(status, message) { super(message); this.status = status; } }
const requireThat = (condition, status, message) => { if (!condition) throw new Failure(status, message); };
const value = field => field?.stringValue ?? (field?.integerValue !== undefined ? Number(field.integerValue) : field?.nullValue !== undefined ? null : field?.booleanValue);
const rowOf = document => Object.fromEntries(Object.entries(document.fields?.row?.mapValue?.fields || {}).map(([k, v]) => [k, value(v)]));

export function createAccountAdmin({ fetchImpl = fetch, now = Date.now } = {}) {
  let access, accessUntil = 0, signingKey;
  const attempts = new Map();
  async function json(url, init, status = 502, message = 'The password service is temporarily unavailable.') {
    const response = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(15000) });
    requireThat(response.ok, status, message);
    return response.json();
  }
  async function privilegedToken(env) {
    if (access && accessUntil > now() + 60000) return access;
    requireThat(env.FIREBASE_AUTH_SERVICE_ACCOUNT, 503, 'Employee password reset is temporarily unavailable.');
    const credential = JSON.parse(env.FIREBASE_AUTH_SERVICE_ACCOUNT);
    requireThat(credential.project_id === PROJECT && typeof credential.private_key === 'string', 503, 'Employee password reset is temporarily unavailable.');
    if (!signingKey) {
      const pem = credential.private_key.replace(/-----[^-]+-----|\s/g, '');
      signingKey = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(pem), c => c.charCodeAt(0)), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
    }
    const seconds = Math.floor(now() / 1000);
    const unsigned = encoded({ alg: 'RS256', typ: 'JWT' }) + '.' + encoded({ iss: credential.client_email, scope: 'https://www.googleapis.com/auth/identitytoolkit', aud: 'https://oauth2.googleapis.com/token', iat: seconds, exp: seconds + 3600 });
    const signature = base64url(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', signingKey, encoder.encode(unsigned))));
    const token = await json('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: unsigned + '.' + signature }) });
    requireThat(typeof token.access_token === 'string', 502, 'The password service is temporarily unavailable.');
    access = token.access_token; accessUntil = now() + Math.min(Number(token.expires_in) || 3600, 3600) * 1000;
    return access;
  }
  async function audit(token, caller, target, operation, action) {
    const fields = {
      actorUid: { stringValue: caller.uid }, actor_id: { integerValue: String(caller.id) },
      action: { stringValue: action }, entity: { stringValue: 'user' }, entity_id: { stringValue: String(target.id) },
      before_json: { nullValue: null }, after_json: { stringValue: JSON.stringify({ method: 'administrator', operation }) },
      created_at: { stringValue: new Date(now()).toISOString() }
    };
    await json(documents + ':commit', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ writes: [{ update: { name: `projects/${PROJECT}/databases/(default)/documents/cadenceAudit/${operation}_${action.endsWith('_requested') ? 'requested' : 'completed'}`, fields }, currentDocument: { exists: false }, updateTransforms: [{ fieldPath: 'recordedAt', setToServerValue: 'REQUEST_TIME' }] }] }) });
  }
  return {
    async fetch(request, env) {
      const origin = request.headers.get('Origin');
      const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin' };
      if (ORIGINS.has(origin)) Object.assign(headers, { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '600' });
      const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers });
      try {
        const path = new URL(request.url).pathname;
        if (request.method === 'GET' && path === '/health') return reply({ ok: true, configured: !!env.FIREBASE_AUTH_SERVICE_ACCOUNT });
        requireThat(ORIGINS.has(origin), 403, 'This request is not permitted.');
        if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
        requireThat(path === '/employee-password' && request.method === 'POST', 404, 'Action not found.');
        requireThat(request.headers.get('Content-Type')?.split(';')[0] === 'application/json', 415, 'Send a JSON request.');
        const token = /^Bearer ([A-Za-z0-9._-]+)$/.exec(request.headers.get('Authorization') || '')?.[1];
        requireThat(token && token.length < 8192, 401, 'Please sign in again.');
        // Google verifies the actual Firebase token, including its signature. Never
        // authorize by decoding a browser-supplied JWT alone.
        const lookup = await json(identity + '/accounts:lookup?key=' + API_KEY, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: token }) }, 401, 'Please sign in again.');
        let claims; try { claims = decode(token.split('.')[1]); } catch { throw new Failure(401, 'Please sign in again.'); }
        const account = lookup.users?.[0], seconds = Math.floor(now() / 1000);
        requireThat(account && !account.disabled && account.localId === claims.sub && claims.aud === PROJECT && claims.iss === `https://securetoken.google.com/${PROJECT}` && claims.exp > seconds && claims.auth_time >= Number(account.validSince || 0), 401, 'Please sign in again.');
        requireThat(Number.isInteger(claims.auth_time) && claims.auth_time <= seconds + 30 && claims.auth_time >= seconds - 300, 401, 'Confirm your current password and try again.');
        const callerDoc = await json(documents + '/cadenceProfiles/' + encodeURIComponent(account.localId), { headers: { Authorization: 'Bearer ' + token } }, 403, 'Administrator access required.');
        const caller = { ...rowOf(callerDoc), uid: account.localId };
        requireThat(caller.access === 'admin' && caller.active === 1 && !caller.deleted_at, 403, 'Administrator access required.');
        const recent = (attempts.get(caller.uid) || []).filter(t => t > now() - 60000);
        requireThat(recent.length < 5, 429, 'Too many password changes. Please wait one minute.');
        attempts.set(caller.uid, [...recent, now()]);
        if (attempts.size > 1000) for (const [uid, times] of attempts) if (times.at(-1) <= now() - 60000) attempts.delete(uid);
        const reader = request.body?.getReader(), decoder = new TextDecoder(); let bodyText = '', length = 0;
        if (reader) try { for (;;) { const chunk = await reader.read(); if (chunk.done) break; length += chunk.value.length; requireThat(length <= 8192, 413, 'Request is too large.'); bodyText += decoder.decode(chunk.value, { stream: true }); } bodyText += decoder.decode(); } finally { await reader.cancel(); }
        let body; try { body = JSON.parse(bodyText); } catch { throw new Failure(400, 'Enter a valid password request.'); }
        requireThat(typeof body?.uid === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(body.uid) && Number.isSafeInteger(body.employeeId) && body.employeeId > 0, 400, 'Choose an employee.');
        requireThat(typeof body.password === 'string' && body.password.length >= 12 && body.password.length <= 128, 400, 'Use a password with 12 to 128 characters.');
        requireThat(body.uid !== caller.uid, 403, 'Use Change your password for your own account.');
        const target = rowOf(await json(documents + '/cadenceProfiles/' + encodeURIComponent(body.uid), { headers: { Authorization: 'Bearer ' + token } }, 404, 'Employee not found.'));
        requireThat(target.id === body.employeeId && target.access === 'employee' && !target.deleted_at, 403, 'Only existing employee passwords can be reset here.');
        const privileged = await privilegedToken(env);
        const authTarget = await json(identity + `/projects/${PROJECT}/accounts:lookup`, { method: 'POST', headers: { Authorization: 'Bearer ' + privileged, 'Content-Type': 'application/json' }, body: JSON.stringify({ localId: [body.uid] }) });
        requireThat(authTarget.users?.[0]?.localId === body.uid && authTarget.users[0].email?.toLowerCase() === target.email?.toLowerCase(), 409, 'Employee account does not match. Contact your administrator.');
        const operation = crypto.randomUUID();
        // Persist the intent before the cross-service password mutation; passwords,
        // current credentials and tokens are excluded from both audit events.
        await audit(token, caller, target, operation, 'employee.password_reset_requested');
        await json(identity + `/projects/${PROJECT}/accounts:update`, { method: 'POST', headers: { Authorization: 'Bearer ' + privileged, 'Content-Type': 'application/json' }, body: JSON.stringify({ localId: body.uid, password: body.password, validSince: String(seconds), returnSecureToken: false }) }, 502, 'The password change could not be confirmed. Check the new password before retrying.');
        let auditPending = false;
        try { await audit(token, caller, target, operation, 'employee.password_reset'); } catch { auditPending = true; }
        return reply({ ok: true, auditPending });
      } catch (error) {
        // Do not expose upstream responses or log bodies, passwords or tokens.
        return reply({ error: error instanceof Failure ? error.message : 'The password service is temporarily unavailable.' }, error instanceof Failure ? error.status : 502);
      }
    }
  };
}

export default createAccountAdmin();
