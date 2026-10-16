// Owner-only provisioning for the narrow password-reset service account.
// Dry-run by default. Key material goes only to an ignored private file.
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { firebaseClients } from './firebase-client.mjs';
const { projectId, client, firestore } = firebaseClients();
const role = `projects/${projectId}/roles/CadencePasswordReset`;
const email = `cadence-password-reset@${projectId}.iam.gserviceaccount.com`;
const output = resolve('.tools/account-admin/service-account.json');
try {
  if (!process.argv.includes('--apply')) {
    console.log(JSON.stringify({ mode: 'dry-run', projectId, serviceAccount: email, role, permissions: ['firebaseauth.users.get', 'firebaseauth.users.update'], privateOutput: '.tools/account-admin/service-account.json' }));
  } else {
    if (existsSync(output)) throw Error('A private key is already prepared. Reuse it instead of creating another key.');
    const request = (url, method = 'GET', data) => client.request({ url, method, ...(data ? { data } : {}) });
    const missing = async (url, create) => {
      try { return (await request(url)).data; }
      catch (error) { if (error.response?.status !== 404) throw error; return (await create()).data; }
    };
    const existingRole = await missing('https://iam.googleapis.com/v1/' + role, () => request(`https://iam.googleapis.com/v1/projects/${projectId}/roles`, 'POST', { roleId: 'CadencePasswordReset', role: { title: 'Cadence employee password reset', description: 'Read Firebase Auth account identity and update employee passwords through the authenticated gateway.', includedPermissions: ['firebaseauth.users.get', 'firebaseauth.users.update'], stage: 'GA' } }));
    if (existingRole.deleted || JSON.stringify([...existingRole.includedPermissions].sort()) !== JSON.stringify(['firebaseauth.users.get', 'firebaseauth.users.update'])) throw Error('Existing reset role has unexpected permissions. Review it before continuing.');
    const serviceAccount = await missing(`https://iam.googleapis.com/v1/projects/${projectId}/serviceAccounts/${email}`, () => request(`https://iam.googleapis.com/v1/projects/${projectId}/serviceAccounts`, 'POST', { accountId: 'cadence-password-reset', serviceAccount: { displayName: 'Cadence password gateway' } }));
    if (serviceAccount.disabled) throw Error('The password gateway service account is disabled.');
    const policyUrl = `https://cloudresourcemanager.googleapis.com/v1/projects/${projectId}`;
    const { data: policy } = await request(policyUrl + ':getIamPolicy', 'POST', { options: { requestedPolicyVersion: 3 } });
    const member = 'serviceAccount:' + email;
    policy.bindings ||= [];
    let binding = policy.bindings.find(b => b.role === role && !b.condition);
    if (!binding) { binding = { role, members: [] }; policy.bindings.push(binding); }
    if (!binding.members.includes(member)) {
      binding.members.push(member);
      await request(policyUrl + ':setIamPolicy', 'POST', { policy });
    }
    const { data: key } = await request(`https://iam.googleapis.com/v1/projects/${projectId}/serviceAccounts/${email}/keys`, 'POST', { privateKeyType: 'TYPE_GOOGLE_CREDENTIALS_FILE', keyAlgorithm: 'KEY_ALG_RSA_2048' });
    mkdirSync(resolve('.tools/account-admin'), { recursive: true });
    writeFileSync(output, Buffer.from(key.privateKeyData, 'base64'), { mode: 0o600, flag: 'wx' });
    console.log(JSON.stringify({ prepared: true, projectId, role, serviceAccount: email, privateOutput: '.tools/account-admin/service-account.json', firestoreAdminAccess: false }));
  }
} finally { await firestore.terminate(); }
