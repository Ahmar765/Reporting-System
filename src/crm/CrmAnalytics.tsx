import { useState } from 'react';
import { Field, Metric } from '../components';
import { Users, TrendingUp, CheckCircle, Phone } from 'lucide-react';
import { money, ownerName, type CrmData } from './model';

export default function CrmAnalytics({data}:{data:CrmData}){
  const [start,setStart]=useState(''),[end,setEnd]=useState('');
  const records=data.records.filter(r=>!r.archived&&(!start||r.created.slice(0,10)>=start)&&(!end||r.created.slice(0,10)<=end));
  const leads=records.filter(r=>r.kind==='lead'),won=leads.filter(r=>r.stage==='Won'),closed=leads.filter(r=>['Won','Lost'].includes(r.stage));
  const group=(key:'channel'|'owner'|'stage')=>{
    const groups=new Map<string,{name:string;count:number;value:number;won:number}>();
    for(const r of records){const name=key==='owner'?ownerName(data.people,r.owner):key==='stage'?`${r.kind}: ${r.stage}`:r.channel;const item=groups.get(name)||{name,count:0,value:0,won:0};item.count++;if(r.kind==='lead'&&!['Won','Lost'].includes(r.stage))item.value+=r.value;if(r.stage==='Won')item.won++;groups.set(name,item);}
    return [...groups.values()].sort((a,b)=>b.count-a.count);
  };
  return <><section className="filterbar"><Field label="Records created from"><input type="date" value={start} max={end||undefined} onChange={e=>setStart(e.target.value)}/></Field><Field label="Records created through"><input type="date" value={end} min={start||undefined} onChange={e=>setEnd(e.target.value)}/></Field><button onClick={()=>{setStart('');setEnd('');}}>All time</button></section>{start&&end&&start>end?<p className="error" role="alert">End date must follow start date.</p>:<><div className="metrics"><Metric label="Leads / prospects" value={`${leads.length} / ${records.length-leads.length}`} note="Currently visible records" icon={<Users size={18}/>}/><Metric label="Open pipeline" value={money(leads.filter(r=>!['Won','Lost'].includes(r.stage)).reduce((sum,r)=>sum+r.value,0))} note="Current open deal values · USD" icon={<TrendingUp size={18}/>}/><Metric label="Won deals" value={money(won.reduce((sum,r)=>sum+r.value,0))} note={`${won.length} won · ${closed.length?Math.round(won.length/closed.length*100):0}% of closed deals`} icon={<CheckCircle size={18}/>}/><Metric label="Logged contacts" value={records.reduce((sum,r)=>sum+r.contacts,0)} note="All-time contacts for these records" icon={<Phone size={18}/>}/></div><p className="notice">Dates select when records were created. Stages, values and contact totals show their current state, including activity after the selected dates. CRM totals do not automatically change employee KPI scores.</p><div className="crm-analytics-grid">{(['stage','channel','owner'] as const).map(key=><section className="panel" key={key}><h2>By {key}</h2>{group(key).length?<div className="crm-breakdown">{group(key).map(g=><div key={g.name}><strong>{g.name}</strong><span>{g.count} records · {g.won} won</span><div className="crm-bar"><i style={{width:`${100*g.count/Math.max(1,records.length)}%`}}/></div><small>{money(g.value)} open pipeline</small></div>)}</div>:<p className="muted">No CRM data in this range.</p>}</section>)}</div></>}</>;
}
