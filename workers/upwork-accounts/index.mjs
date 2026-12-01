// Retired: no authorization, credential access, redirects or outbound requests.
const disabled=()=>Response.json({enabled:false,error:'Upwork API account connections have been removed from Cadence.'},{status:410,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
export default {fetch(){return disabled();}};
// Keep the existing private namespace intact without exposing its stored data.
export class UpworkStore {fetch(){return disabled();}}
