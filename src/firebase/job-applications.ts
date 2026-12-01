import {collection,doc,getDocsFromServer,query,where,runTransaction,serverTimestamp} from 'firebase/firestore';
import {auth,firestore} from './config';
import {loadWorkspace} from './store';
import {insertRows,one} from './database';
import {ClientRouter} from './router';
import {registerReportingRoutes} from './routes';
import {visibleJobs} from '../../shared/job-applications';

export async function firebaseJobApplications(path:string,body:unknown,method:string) {
  const loaded=await loadWorkspace();
  try {
    const admin=loaded.user.access==='admin';
    const snapshots=await getDocsFromServer(admin?collection(firestore,'cadenceJobFollowups'):query(collection(firestore,'cadenceJobFollowups'),where('owner','==',loaded.user.id)));
    insertRows(loaded.db,'job_followups',snapshots.docs.map(d=>({id:d.id,owner:d.get('owner'),version:d.get('version'),values_json:JSON.stringify(d.get('values')),updated_at:d.get('changedAt')?.toDate?.().toISOString()||''})));
    const key=decodeURIComponent(path.split('/')[2]||'');
    const job=method==='POST'?visibleJobs(loaded.db,loaded.user,'0001-01-01','9999-12-31').find(j=>j.key===key):undefined;
    const router=new ClientRouter();registerReportingRoutes(router,loaded.db);
    const result=await router.invoke(path,method,loaded.user,body);
    if(method==='POST'&&job) {
      const updated=one(loaded.db,'SELECT * FROM job_followups WHERE id=?',key)!;
      const ref=doc(firestore,'cadenceJobFollowups',key);
      await runTransaction(firestore,async tx=>{
        const current=await tx.get(ref);
        if((current.exists()?current.get('version'):0)!==job.tracking_version)throw Error('This bid changed. Refresh before saving.');
        const nextValues=JSON.parse(updated.values_json),values=admin?{...(current.exists()?current.get('values'):{}),boost_refund:nextValues.boost_refund}:nextValues,owner=job.user_id,actorUid=auth.currentUser!.uid;
        tx.set(ref,{owner,reportKey:`${owner}_${job.applied_on}`,jobKey:job.job_key,index:job.activity_index,categoryIndex:loaded.config.tables.categories.findIndex(c=>c.id===job.category_id),version:updated.version,values,actorUid,changedAt:serverTimestamp()});
        tx.set(doc(ref,'history',String(updated.version)),{owner,version:updated.version,values,actorUid,createdAt:serverTimestamp()});
      });
    }
    return result;
  }finally{loaded.db.close();}
}
