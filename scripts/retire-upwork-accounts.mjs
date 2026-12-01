import {spawnSync} from 'node:child_process';
const gateway='https://cadence-upwork-accounts.bd-reporting-system.workers.dev';
const result=spawnSync(process.execPath,['.tools/cloudflare-cli/node_modules/wrangler/bin/wrangler.js','deploy','--config','workers/upwork-accounts/wrangler.jsonc'],{encoding:'utf8',env:{...process.env,WRANGLER_SEND_METRICS:'false'},maxBuffer:4*1024*1024});
if(result.status!==0){console.error('Could not retire the Upwork gateway. Check Cloudflare authentication and permissions.');process.exitCode=1;}
else{
 const response=await fetch(gateway+'/health',{signal:AbortSignal.timeout(15000)});
 const body=await response.json();
 if(response.status!==410||body.enabled!==false)throw Error('The Upwork gateway is not yet retired.');
 console.log(JSON.stringify({gateway,status:response.status,enabled:false}));
}
