import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const cli='.tools/cloudflare-cli/node_modules/wrangler/bin/wrangler.js';
const config=['--config','workers/mailbox/wrangler.jsonc'];
function run(args,input){const result=spawnSync(process.execPath,[cli,...args],{encoding:'utf8',input,env:{...process.env,WRANGLER_SEND_METRICS:'false'},maxBuffer:2*1024*1024});if(result.status!==0)throw Error('Cloudflare deployment step failed. Check Cloudflare sign-in and permissions.');return result.stdout;}
try{
  const identity=JSON.parse(run(['whoami','--json']));if(!Array.isArray(identity.accounts)||!identity.accounts.length)throw Error('Sign in to the existing Cloudflare account first.');
  const deploy=run(['deploy',...config]);
  const url=deploy.match(/https:\/\/aibit-reporting-mailbox\.[a-z0-9-]+\.workers\.dev/i)?.[0];if(!url)throw Error('Could not determine the deployed mailbox gateway URL.');
  const secrets=JSON.parse(run(['secret','list',...config]));
  if(!secrets.some(secret=>secret.name==='MAIL_CREDENTIAL_KEY')){
    const key=Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64');
    run(['secret','put','MAIL_CREDENTIAL_KEY',...config],key);
  }
  const response=await fetch(url+'/health',{signal:AbortSignal.timeout(12000)});const health=await response.json();
  if(!response.ok||!health.ok||!health.configured)throw Error('Mailbox gateway deployed, but its encryption secret is not configured.');
  writeFileSync('src/firebase/mail-api-config.ts',`// Public mailbox gateway URL; mailbox credentials are encrypted in the Worker.\nexport const mailboxApiUrl = ${JSON.stringify(url)};\n`);
  console.log(JSON.stringify({gateway:url,configured:true,credentialKey:'stored as encrypted Worker secret'}));
}catch(error){console.error(error.message||'Mailbox deployment failed.');process.exitCode=1;}
