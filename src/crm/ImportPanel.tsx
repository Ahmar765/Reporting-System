import { useState } from 'react';
import { Field } from '../components';
import { CHANNELS, normalizeCrmImport, recordIdentity, mergeCrmImport, type CrmFields, type Mutate } from './model';

export default function ImportPanel({ mutate, onClose }: { mutate: Mutate; onClose:()=>void }) {
  const [channel,setChannel]=useState('LinkedIn'), [source,setSource]=useState(''), [rows,setRows]=useState<CrmFields[]>([]), [error,setError]=useState(''), [busy,setBusy]=useState(false), [status,setStatus]=useState(''), [fileName,setFileName]=useState(''), [invalid,setInvalid]=useState<string[]>([]);
  const read = async(file:File) => {
    setBusy(true);setError('');setStatus('');setRows([]);setInvalid([]);setFileName(file.name);
    try {
      if(file.size>5*1024*1024)throw Error('Choose a file no larger than 5 MB.');
      const XLSX=await import('xlsx');
      const workbook=XLSX.read(await file.arrayBuffer(),{type:'array',cellDates:true,sheetRows:5002});
      let data:Record<string,unknown>[]=[];
      for(const name of workbook.SheetNames){
        const grid=XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[name],{header:1,defval:'',raw:false});
        const header=grid.findIndex((row,i)=>i<60&&row.some(v=>/^(name|full.?name|first.?name)$/i.test(String(v).trim())));
        if(header<0)continue;
        const keys=grid[header].map(v=>String(v).trim());
        const candidate=grid.slice(header+1).filter(row=>row.some(v=>String(v).trim())).map(row=>Object.fromEntries(keys.map((key,i)=>[key,row[i]??''])));
        if(candidate.length>data.length)data=candidate;
      }
      if(!data.length)throw Error('No people found. Include a Name or full_name column.');
      if(data.length>5000)throw Error('Split this list into files of at most 5,000 people.');
      const issues:string[]=[], unique=new Map<string,CrmFields>();
      data.forEach((row,i)=>{try{const r=normalizeCrmImport(row,channel,source);if(!r)throw Error('Missing name');const key=recordIdentity(r);unique.set(key,mergeCrmImport(unique.get(key),r));}catch(e){issues.push(`Data row ${i+1}: ${(e as Error).message}`);}});
      setRows([...unique.values()]);setInvalid(issues);setStatus(`${data.length} rows read; ${unique.size} unique valid people; ${issues.length} invalid rows. ${data.length-unique.size-issues.length} duplicate rows combined.`);
    }catch(e){setError((e as Error).message);}finally{setBusy(false);}
  };
  const run = async()=>{
    setBusy(true);setError('');let added=0,updated=0,skipped=0,completed=0;
    try{
      for(let i=0;i<rows.length;i+=8){const result=await mutate('/crm/import',{rows:rows.slice(i,i+8)});added+=result.added;updated+=result.updated;skipped+=result.skipped;completed=Math.min(i+8,rows.length);setStatus(`Imported ${completed} of ${rows.length}…`);}
      setStatus(`Finished: ${added} added, ${updated} refreshed, ${skipped} skipped. Owners, stages, notes, consent and tasks were kept.`);setRows([]);
    }catch(e){setError(`${completed} rows completed. ${(e as Error).message} Retry safely; existing people will be refreshed.`);}finally{setBusy(false);}
  };
  return <section className="panel"><div className="panel-heading"><h2>Upload prospects from CSV / Excel</h2><button disabled={busy} onClick={onClose}>Close upload</button></div><p className="muted">Choose a CSV or Excel workbook (.xlsx or .xls). A name is required; email, mobile, company, title, country and LinkedIn URL improve matching and qualification. Existing leads and archived records are kept unchanged.</p><fieldset className="crm-fieldset" disabled={busy}><div className="form-grid"><Field label="Channel"><select value={channel} onChange={e=>{setChannel(e.target.value);setRows([]);setFileName('');setStatus('');}}>{CHANNELS.map(c=><option key={c}>{c}</option>)}</select></Field><Field label="Source (blank uses file source)"><input maxLength={160} value={source} placeholder="Follower, Page visitor, Ad lead form…" onChange={e=>{setSource(e.target.value);setRows([]);setFileName('');setStatus('');}}/></Field></div><Field label="Prospect file (.csv, .xlsx, .xls)"><input key={channel+source} type="file" accept=".csv,.xlsx,.xls" onChange={e=>{const f=e.target.files?.[0];if(f)void read(f);}}/></Field></fieldset>{fileName&&<p className="muted small">{fileName}</p>}{status&&<p className="notice" role="status">{status}</p>}{error&&<p className="error" role="alert">{error}</p>}{invalid.length>0&&<details><summary>{invalid.length} rows excluded — review before importing</summary><ul>{invalid.slice(0,30).map((s,i)=><li key={i}>{s}</li>)}</ul>{invalid.length>30&&<p>Only the first 30 errors are shown.</p>}</details>}{rows.length>0&&<><div className="table-scroll"><table><thead><tr><th>Name</th><th>Company</th><th>Title</th><th>Email</th></tr></thead><tbody>{rows.slice(0,5).map((r,i)=><tr key={i}><td>{r.name}</td><td>{r.company}</td><td>{r.title}</td><td>{r.email}</td></tr>)}</tbody></table></div><button className="primary" disabled={busy} onClick={()=>void run()}>{busy?'Importing…':`Import ${rows.length} people`}</button></>}</section>;
}
