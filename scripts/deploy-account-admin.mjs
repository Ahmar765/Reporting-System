import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';
const cli = '.tools/cloudflare-cli/node_modules/wrangler/bin/wrangler.js';
const config = ['--config', 'workers/account-admin/wrangler.jsonc'];
const keyFile = resolve('.tools/account-admin/service-account.json');
const metadataFile = resolve('.tools/account-admin/key-metadata.json');
let stage = 'Cloudflare account check';
let gateway = '';
function run(args, input) {
  const result = spawnSync(process.execPath, args, { encoding: 'utf8', input, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' }, maxBuffer: 2 * 1024 * 1024 });
  if (result.status !== 0) throw Error('Deployment step failed. Inspect the provider sign-in and permissions before retrying.');
  return result.stdout;
}
try {
  // Establish the Cloudflare account before creating a new Google credential.
  // Wrangler exits nonzero when there is no authenticated account. Its JSON
  // output shape has changed between releases, so do not depend on a field name.
  const identity = JSON.parse(run([cli, 'whoami', '--json']));
  if (!Array.isArray(identity.accounts) || identity.accounts.length === 0) throw Error('Sign in to Cloudflare with wrangler login first.');
  stage = 'Firebase credential provisioning';
  let credential = existsSync(keyFile) ? JSON.parse(readFileSync(keyFile, 'utf8')) : null;
  const repairSecret = process.argv.includes('--repair-secret');
  // After initial setup, preserve the encrypted Cloudflare secret during code
  // deploys. Create a replacement Firebase key only when explicitly repairing it.
  if (!credential && (!existsSync(metadataFile) || repairSecret)) {
    run(['scripts/prepare-account-admin.mjs', '--account', 'ahmar400174@gmail.com', '--apply']);
    credential = JSON.parse(readFileSync(keyFile, 'utf8'));
  }
  if (credential && (credential.project_id !== 'cadence-53781' || !credential.private_key)) throw Error('Unexpected private credential.');
  stage = 'Worker deployment';
  const output = run([cli, 'deploy', ...config]);
  gateway = output.match(/https:\/\/cadence-account-admin\.[a-z0-9-]+\.workers\.dev/i)?.[0] || '';
  if (!gateway) throw Error('The deployment did not return its gateway URL.');
  writeFileSync('.tools/account-admin/gateway-url.txt', gateway + '\n');
  // Pass the secret over stdin; never place it in a command argument or print it.
  if (credential) {
    stage = 'Cloudflare encrypted-secret upload';
    run([cli, 'secret', 'put', 'FIREBASE_AUTH_SERVICE_ACCOUNT', ...config], JSON.stringify(credential));
  }
  stage = 'Worker health check';
  let response;
  try { response = await fetch(gateway + '/health', { signal: AbortSignal.timeout(10000) }); }
  catch (error) { throw Error(`The Worker and secret are deployed, but its health URL could not be reached (${error.cause?.code || error.name}). Gateway: ${gateway}`); }
  const health = await response.json();
  if (!health.ok || !health.configured) throw Error('The gateway is not ready.');
  writeFileSync('src/firebase/account-admin-config.ts', '// Public gateway URL. Credentials remain in the Worker secret.\nexport const accountAdminUrl = ' + JSON.stringify(gateway) + ';\n');
  const priorMetadata = credential ? {} : JSON.parse(readFileSync(metadataFile, 'utf8'));
  writeFileSync(metadataFile, JSON.stringify({ ...priorMetadata, ...(credential ? { serviceAccount: credential.client_email, keyId: credential.private_key_id } : {}), gateway }) + '\n');
  if (credential) unlinkSync(keyFile);
  console.log(JSON.stringify({ gateway, configured: true, secret: credential ? 'uploaded' : 'preserved', localPrivateKeyRemoved: credential ? true : !existsSync(keyFile), next: 'npm run build:firebase, then deploy Firebase Hosting' }));
} catch (error) {
  console.error(`${stage}: ${error.message || 'Password gateway deployment failed.'}`);
  process.exitCode = 1;
}
