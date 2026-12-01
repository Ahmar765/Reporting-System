import { connect } from 'cloudflare:sockets';
import { ImapFlow, createSocketsTransport } from 'imapflow';
import { mailboxSettings, storedConnection } from './settings.mjs';
import { parseSmtpReply } from './smtp-reply.mjs';
import { buildEmail, parseEmail, validateOutgoing } from './email-message.mjs';
import { searchCriteria, hasAttachment } from './search.mjs';

const PROJECT = 'cadence-53781';
const API_KEY = 'AIzaSyAXKAm7mF6v8y4JJMyPkGYuK9_UK5oxLFg';
const ORIGINS = new Set([`https://${PROJECT}.web.app`, `https://${PROJECT}.firebaseapp.com`]);
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const docs = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const ensure = (ok, status, message) => { if (!ok) throw new HttpError(status, message); };
function connectionFailure(error, service, endpoint) {
  if (error instanceof HttpError) return error;
  const code = String(error?.code || error?.name || 'unknown').slice(0, 48);
  const detail = `${error?.code || ''} ${error?.message || ''}`;
  if (/auth|login|credential|authenticationfailed/i.test(detail)) return new HttpError(401, `${service} server rejected the mailbox sign-in. Confirm the mailbox email and password.`);
  if (/timed out|timeout/i.test(detail)) return new HttpError(504, `${service} server at ${endpoint} did not respond in time. Check that external ${service} access is allowed.`);
  if (/tls|cert|ssl/i.test(detail)) return new HttpError(502, `${service} TLS verification failed for ${endpoint}. Ask the mail host to verify its SSL certificate and hostname.`);
  if (/ECONNREFUSED|ECONNRESET|ENOTFOUND|EHOSTUNREACH|ENETUNREACH|EAI_AGAIN|SocketError/i.test(detail)) return new HttpError(502, `Could not reach ${service} at ${endpoint} from the reporting service (${code}). Ask the mail host to allow external connections.`);
  return new HttpError(502, `${service} check failed for ${endpoint} (${code}).`);
}
function encodeFields(value) { return Object.fromEntries(Object.entries(value).map(([k,v]) => [k, typeof v === 'string' ? {stringValue:v} : {integerValue:String(v)}])); }
function decodeFields(fields={}) { return Object.fromEntries(Object.entries(fields).map(([k,v]) => [k,v.stringValue ?? (v.integerValue !== undefined ? Number(v.integerValue) : null)])); }
async function json(url, init, status=502, message='Mailbox service is temporarily unavailable.') {
  const response=await fetch(url,{...init,signal:AbortSignal.timeout(12000)});
  ensure(response.ok,status,message); return response.json();
}
async function userFor(request) {
  const token=/^Bearer ([A-Za-z0-9._-]+)$/.exec(request.headers.get('Authorization')||'')?.[1];
  ensure(token&&token.length<8192,401,'Please sign in again.');
  const identity=await json(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${API_KEY}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:token})},401,'Please sign in again.');
  let claims; try { claims=JSON.parse(atob(token.split('.')[1].replaceAll('-','+').replaceAll('_','/'))); } catch { throw new HttpError(401,'Please sign in again.'); }
  const account=identity.users?.[0], now=Math.floor(Date.now()/1000);
  ensure(account&&!account.disabled&&claims.sub===account.localId&&claims.aud===PROJECT&&claims.iss===`https://securetoken.google.com/${PROJECT}`&&claims.exp>now,401,'Please sign in again.');
  const profile=await json(`${docs}/cadenceProfiles/${encodeURIComponent(account.localId)}`,{headers:{Authorization:`Bearer ${token}`}},403,'Active reporting account required.');
  const row=decodeFields(profile.fields?.row?.mapValue?.fields);
  ensure(row.active===1,403,'Active reporting account required.');
  return {token,uid:account.localId,email:account.email};
}
async function encrypt(password,secret) {
  ensure(secret,503,'Mailbox encryption is not configured.');
  const key=await crypto.subtle.importKey('raw',Uint8Array.from(atob(secret),c=>c.charCodeAt(0)),{name:'AES-GCM'},false,['encrypt','decrypt']);
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,encoder.encode(password));
  return {iv:btoa(String.fromCharCode(...iv)),password:btoa(String.fromCharCode(...new Uint8Array(data)))};
}
async function decrypt(data,secret) {
  const key=await crypto.subtle.importKey('raw',Uint8Array.from(atob(secret),c=>c.charCodeAt(0)),{name:'AES-GCM'},false,['decrypt']);
  const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:Uint8Array.from(atob(data.iv),c=>c.charCodeAt(0))},key,Uint8Array.from(atob(data.password),c=>c.charCodeAt(0)));
  return decoder.decode(clear);
}
async function mailboxRecord(user) {
  const result=await json(`${docs}/cadenceMailboxes/${encodeURIComponent(user.uid)}`,{headers:{Authorization:`Bearer ${user.token}`}},404,'Mailbox is not connected.');
  return decodeFields(result.fields);
}
function readSocket(host,port) {
  const socket=connect({hostname:host,port},{secureTransport:'on',allowHalfOpen:false});
  const reader=socket.readable.getReader(),writer=socket.writable.getWriter();let buffer=new Uint8Array();
  const append=(a,b)=>{const out=new Uint8Array(a.length+b.length);out.set(a);out.set(b,a.length);return out;};
  const bounded=async(promise,label)=>{let timer;try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(`${label} timed out after 15 seconds.`)),15000);})]);}finally{clearTimeout(timer);}};
  const write=async value=>bounded(writer.write(encoder.encode(value+'\r\n')),`Connection to ${host}:${port}`);
  const readReply=async()=>{while(true){const reply=parseSmtpReply(decoder.decode(buffer));if(reply){buffer=buffer.slice(reply.length);return reply;}const {value,done}=await bounded(reader.read(),`Response from ${host}:${port}`);if(done)throw new Error(`Mail server ${host}:${port} closed the connection.`);buffer=append(buffer,value);if(buffer.length>2_000_000)throw new Error('Mail server response was too large.');}};
  const close=async()=>{try{await writer.close()}catch{}try{await reader.cancel()}catch{}try{await socket.close()}catch{}};
  return {readReply,write,close};
}
async function imap(connection,folder,action) {
  const client=new ImapFlow({host:connection.imapHost,port:connection.imapPort,secure:true,auth:{user:connection.username,pass:connection.password},transport:createSocketsTransport(connect),logger:false,socketTimeout:15000});
  try {
    await client.connect();
    if(action.type==='check')return true;
    let path=folder==='sent'?'Sent':'INBOX';
    if(folder==='sent'){
      const folders=await client.list();
      path=folders.find(item=>item.specialUse==='\\Sent')?.path||folders.find(item=>/sent/i.test(item.name)||/sent/i.test(item.path))?.path||'';
      if(!path&&action.type==='append'){await client.mailboxCreate('Sent');path='Sent';}
      if(!path && action.type==='search')return {messages:[],limited:false};
      ensure(path,404,'Sent folder was not found in this mailbox.');
    }
    if(action.type==='append'){ensure(await client.append(path,action.raw,['\\Seen']),502,'Sent copy could not be saved.');return true;}
    const lock=await client.getMailboxLock(path);
    try{
      if(action.type==='search'){
        const matches=await client.search(action.query,{uid:true});
        const ids=(matches||[]).sort((a,b)=>b-a), candidates=ids.slice(0,action.attachments?500:50);
        const found=[];
        let scanned=0;
        for(let offset=0;offset<candidates.length && found.length<50;offset+=50){
          const batch=candidates.slice(offset,offset+50);
          const rows=await client.fetchAll(batch,{uid:true,envelope:true,flags:true,bodyStructure:!!action.attachments},{uid:true});
          scanned+=batch.length;
          found.push(...rows.filter(item=>!action.attachments||hasAttachment(item.bodyStructure)));
        }
        return {limited:ids.length>scanned||found.length>50,messages:found.sort((a,b)=>b.uid-a.uid).slice(0,50).map(item=>({folder,uid:String(item.uid),from:((folder==='sent'?item.envelope?.to:item.envelope?.from)||[]).map(a=>a.name?`${a.name} <${a.address||''}>`:a.address||'').join(', '),subject:item.envelope?.subject||'',date:item.envelope?.date?new Date(item.envelope.date).toISOString():'',preview:'',unread:!item.flags?.has('\\Seen')}))};
      }
      if(action.type==='list'){
        const exists=client.mailbox?.exists||0;
        const meta={unreadCount:0,uidValidity:String(client.mailbox?.uidValidity||'')};
        if(!exists)return {messages:[],...meta};
        if(folder==='inbox'){const status=await client.status(path,{unseen:true});meta.unreadCount=status?.unseen||0;}
        const start=Math.max(1,exists-29);
        const fetched=await client.fetchAll(`${start}:*`,{uid:true,envelope:true,flags:true,internalDate:true});
        return {...meta,messages:fetched.reverse().map(item=>({uid:String(item.uid),from:((folder==='sent'?item.envelope?.to:item.envelope?.from)||[]).map(a=>a.name?`${a.name} <${a.address||''}>`:a.address||'').join(', '),subject:item.envelope?.subject||'',date:item.envelope?.date?new Date(item.envelope.date).toISOString():'',preview:'',unread:!item.flags?.has('\\Seen')}))};
      }
      if(action.type==='message'){
        const item=await client.fetchOne(action.uid,{uid:true,size:true,source:{maxLength:12*1024*1024}},{uid:true});
        ensure(item&&item.source,404,'Message was not found.');
        ensure(!item.size||item.size<=12*1024*1024,413,'This email is larger than 12 MB. Open it in your existing webmail to download its attachments.');
        const parsed=await parseEmail(item.source);
        if(action.markRead!==false)await client.messageFlagsAdd(action.uid,['\\Seen'],{uid:true});
        return parsed;
      }
      return [];
    }finally{lock.release();}
  } finally { try{await client.logout();}catch{} }
}
function base64(text){const bytes=encoder.encode(text);let binary='';for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(binary);}
function smtpSession(connection) {
  const io=readSocket(connection.smtpHost,connection.smtpPort);
  const expect=async(codes,stage)=>{
    const reply=await io.readReply();
    const status=[530,534,535].includes(reply.code)?401:502;
    ensure(codes.includes(reply.code),status,`SMTP ${stage} was rejected by the mail server (code ${reply.code}).${status===401?' Check the mailbox username and password.':''}`);
  };
  const command=async(line,codes,stage)=>{await io.write(line);await expect(codes,stage);};
  const login=async()=>{
    await expect([220],'connection');
    await command('EHLO reporting.local',[250],'greeting');
    await command('AUTH LOGIN',[334],'authentication');
    await command(base64(connection.username),[334],'authentication');
    await command(base64(connection.password),[235],'authentication');
  };
  return {io,expect,command,login};
}
async function sendSmtp(email,connection,message){
  const session=smtpSession(connection);
  try {
    await session.login();
    await session.command(`MAIL FROM:<${email}>`,[250],'sender');
    for(const recipient of message.recipients)await session.command(`RCPT TO:<${recipient}>`,[250,251],'recipient');
    await session.command('DATA',[354],'message');
    await session.io.write(message.raw.replace(/(^|\r\n)\./g,'$1..')+'\r\n.');
    await session.expect([250],'message delivery');
    try { await session.command('QUIT',[221],'disconnect'); } catch {}
  } finally { await session.io.close(); }
}
async function testSmtp(connection){
  const session=smtpSession(connection);
  try { await session.login(); await session.command('QUIT',[221],'disconnect'); }
  finally { await session.io.close(); }
}

async function connectionFor(user,env) {
  const record=await mailboxRecord(user);
  return {record,connection:storedConnection(record,await decrypt(record,env.MAIL_CREDENTIAL_KEY))};
}

export default { async fetch(request,env) {
  const origin=request.headers.get('Origin');const headers={'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',Vary:'Origin'};
  if(ORIGINS.has(origin))Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Max-Age':'600'});
  const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
  try{
    if(request.method==='GET'&&new URL(request.url).pathname==='/health')return reply({ok:true,configured:!!env.MAIL_CREDENTIAL_KEY});
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
    ensure(ORIGINS.has(origin),403,'This request is not permitted.');
    const url=new URL(request.url),user=await userFor(request);
    if(url.pathname==='/disconnect'&&request.method==='POST'){
      const response=await fetch(`${docs}/cadenceMailboxes/${encodeURIComponent(user.uid)}`,{method:'DELETE',headers:{Authorization:`Bearer ${user.token}`},signal:AbortSignal.timeout(12000)});
      ensure(response.ok||response.status===404,502,'Mailbox could not be disconnected. Please try again.');
      return reply({disconnected:true});
    }
    if(url.pathname==='/connect'&&request.method==='POST'){
      const body=await request.json();
      ensure(typeof body.email==='string'&&/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(body.email)&&body.email.length<=254,400,'Enter the complete mailbox email address in name@domain.com format.');
      ensure(typeof body.password==='string'&&body.password.length>0&&body.password.length<=1024,400,'Enter the mailbox password (up to 1,024 characters).');
      let settings;try{settings=mailboxSettings(body,body.email);}catch(error){throw new HttpError(400,error.message);}
      const connection={...settings,password:body.password};
      try{await imap(connection,'inbox',{type:'check'});}catch(error){throw connectionFailure(error,'IMAP',`${settings.imapHost}:${settings.imapPort}`);}
      try{await testSmtp(connection);}catch(error){throw connectionFailure(error,'SMTP',`${settings.smtpHost}:${settings.smtpPort}`);}
      const secret=await encrypt(JSON.stringify(connection),env.MAIL_CREDENTIAL_KEY);
      await json(`${docs}/cadenceMailboxes/${encodeURIComponent(user.uid)}`,{method:'PATCH',headers:{Authorization:`Bearer ${user.token}`,'Content-Type':'application/json'},body:JSON.stringify({fields:encodeFields({email:body.email,iv:secret.iv,password:secret.password,version:2})})},403,'Mailbox connection could not be saved.');return reply({address:body.email,settings});
    }
    if(url.pathname==='/settings'&&request.method==='GET'){
      try {
        const {record,connection}=await connectionFor(user,env);
        return reply({connected:true,address:record.email,settings:mailboxSettings(connection,record.email)});
      } catch (error) {
        if(error instanceof HttpError && error.status===404)return reply({connected:false});
        throw error;
      }
    }
    if(url.pathname==='/search'&&request.method==='POST'){
      const body=await request.json();
      let query;try{query=searchCriteria(body);}catch(error){throw new HttpError(400,error.message);}
      const {connection}=await connectionFor(user,env);
      const folders=body.scope==='all'?['inbox','sent']:[body.scope];
      const messages=[];let limited=false;
      for(const folder of folders){const result=await imap(connection,folder,{type:'search',query,attachments:body.attachments===true});messages.push(...result.messages);limited ||= result.limited;}
      messages.sort((a,b)=>new Date(b.date||0)-new Date(a.date||0));
      return reply({messages,limited});
    }
    if(url.pathname==='/messages'&&request.method==='GET'){
      const folder=url.searchParams.get('folder')||'inbox';ensure(['inbox','sent'].includes(folder),400,'Choose Inbox or Sent.');const {record,connection}=await connectionFor(user,env);const listing=await imap(connection,folder,{type:'list'});return reply({address:record.email,...listing});
    }
    if(url.pathname==='/message'&&request.method==='GET'){
      const folder=url.searchParams.get('folder')||'inbox',uid=url.searchParams.get('uid')||'';ensure(['inbox','sent'].includes(folder)&&/^\d{1,20}$/.test(uid),400,'Choose a valid message.');const {connection}=await connectionFor(user,env);const email=await imap(connection,folder,{type:'message',uid});return reply({...email,attachments:email.attachments.map((file,index)=>({id:index,filename:file.filename||'attachment',mimeType:file.mimeType,size:file.content.byteLength}))});
    }
    if(url.pathname==='/attachment'&&request.method==='GET'){
      const folder=url.searchParams.get('folder')||'inbox',uid=url.searchParams.get('uid')||'',index=Number(url.searchParams.get('id'));
      ensure(['inbox','sent'].includes(folder)&&/^\d{1,20}$/.test(uid)&&Number.isInteger(index)&&index>=0,400,'Choose a valid attachment.');
      const {connection}=await connectionFor(user,env);
      const email=await imap(connection,folder,{type:'message',uid});
      const file=email.attachments[index];ensure(file,404,'Attachment was not found.');
      return new Response(file.content,{headers:{...headers,'Content-Type':'application/octet-stream','Content-Disposition':`attachment; filename*=UTF-8''${encodeURIComponent(file.filename||'attachment')}`}});
    }
    if(url.pathname==='/send'&&request.method==='POST'){
      const body=await request.json();
      try{validateOutgoing(body);}catch(error){throw new HttpError(400,error.message);}
      const {record,connection}=await connectionFor(user,env);
      let original;
      if(body.replyUid){ensure(/^\d{1,20}$/.test(String(body.replyUid)),400,'Choose a valid email to reply to.');original=await imap(connection,'inbox',{type:'message',uid:String(body.replyUid),markRead:false});}
      const message=buildEmail(record.email,body,original);
      await sendSmtp(record.email,connection,message);
      let warning='';
      try{await imap(connection,'sent',{type:'append',raw:message.raw});}catch{warning='Email sent, but the copy could not be saved in Sent. Please do not send it again.';}
      return reply({sent:true,warning});
    }
    return reply({error:'Mailbox action not found.'},404);
  }catch(error){return reply({error:error instanceof HttpError?error.message:'Could not complete the mailbox request. Check the connection and try again.'},error instanceof HttpError?error.status:502);}
} };
