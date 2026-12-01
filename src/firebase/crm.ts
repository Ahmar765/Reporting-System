import { collection, doc, getDocFromServer, getDocsFromServer, query, where, runTransaction, serverTimestamp, writeBatch } from 'firebase/firestore';
import { auth, firestore } from './config';
import { emptyCrm, handleCrm, isManager, type CrmState, type CrmRecord, type CrmConfig, type CrmPerson, type CrmActor, type CrmEvent } from '../../server/crm-domain';
import { isRecoveryAdministrator } from '../../shared/account-visibility';

const recordsRef = () => collection(firestore, 'cadenceCrmRecords');
const wire = <T>(data: Record<string, any>): T => { const { actorUid: _actor, changedAt: _changed, ...value } = data; return value as T; };
export async function firebaseCrm(path: string, body: any, method: string) {
  await auth.authStateReady();
  const uid = auth.currentUser?.uid;
  if (!uid) throw Error('Please sign in.');
  const profile = await getDocFromServer(doc(firestore, 'cadenceProfiles', uid));
  const user = profile.data()?.row;
  if (!user || user.active !== 1 || user.deleted_at) throw Error('Your account is inactive.');
  const isAdmin = user.access === 'admin';
  // Share a minimal sales roster; employee reporting profiles remain private.
  if (isAdmin && path === '/crm' && method === 'GET') {
    const [profiles, roster] = await Promise.all([getDocsFromServer(collection(firestore, 'cadenceProfiles')), getDocsFromServer(collection(firestore, 'cadenceCrmPeople'))]);
    const known = new Map(roster.docs.map(d => [d.id, d.data()]));
    let batch = writeBatch(firestore); let changes = 0;
    for (const p of profiles.docs) {
      const row = p.data().row;
      if (isRecoveryAdministrator(row)) continue;
      const old = known.get(p.id);
      const person: CrmPerson = { id: row.id, uid: p.id, name: row.name, active: row.active === 1 && !row.deleted_at, role: row.access === 'admin' ? 'admin' : old?.role === 'admin' ? 'sales' : old?.role || 'sales' };
      if (!old || Object.entries(person).some(([key,value]) => old[key] !== value)) { batch.set(doc(firestore, 'cadenceCrmPeople', p.id), person); changes++; }
      if (changes === 8) { await batch.commit(); batch = writeBatch(firestore); changes = 0; }
    }
    if (changes) await batch.commit();
  }
  const [roster, configDoc] = await Promise.all([getDocsFromServer(collection(firestore, 'cadenceCrmPeople')), getDocFromServer(doc(firestore, 'cadenceCrmSettings', 'main'))]);
  const people = roster.docs.map(d => d.data() as CrmPerson);
  const storedRole = people.find(p => p.uid === uid)?.role;
  const actor: CrmActor = { id: user.id, uid, name: user.name, role: isAdmin ? 'admin' : storedRole === 'admin' ? 'sales' : storedRole || 'sales' };
  if (!people.some(p => p.uid === uid) && !isRecoveryAdministrator(user)) people.push({ ...actor, active: true });
  const recordPages = actor.role === 'sales' ? await Promise.all([
    getDocsFromServer(query(recordsRef(), where('owner', '==', actor.id))),
    getDocsFromServer(query(recordsRef(), where('owner', '==', null)))
  ]) : [await getDocsFromServer(recordsRef())];
  const state: CrmState = { ...emptyCrm(), people, records: recordPages.flatMap(page => page.docs.map(d => wire<CrmRecord>(d.data()))), config: configDoc.exists() ? wire<CrmConfig>(configDoc.data()) : emptyCrm().config };
  if (path === '/crm' && isManager(actor)) {
    const history = await getDocsFromServer(collection(firestore, 'cadenceCrmSettings', 'main', 'history'));
    state.versions = history.docs.map(d => wire<CrmConfig>(d.data())).sort((a,b) => b.version - a.version);
  }
  const historyMatch = /^\/crm\/records\/([A-Za-z0-9_-]+)\/events$/.exec(path);
  if (historyMatch && method === 'GET') {
    const history = await getDocsFromServer(collection(firestore, 'cadenceCrmRecords', historyMatch[1], 'events'));
    state.events = history.docs.map(d => { const { changedAt: _changed, ...event } = d.data(); return event as CrmEvent; });
  }
  const before = structuredClone(state);
  const result = handleCrm(state, actor, path, method, body);
  if (method === 'GET') return result;
  const changed = state.records.filter(r => JSON.stringify(r) !== JSON.stringify(before.records.find(x => x.id === r.id)));
  if (changed.length > 8) throw Error('Select at most 8 records per operation. Import batches are split automatically.');
  const peopleChanged = state.people.filter(p => JSON.stringify(p) !== JSON.stringify(before.people.find(x => x.uid === p.uid)));
  const configChanged = state.config.version !== before.config.version;
  await runTransaction(firestore, async tx => {
    // Read every changed record, including absent deterministic import IDs, before writing.
    const snapshots = await Promise.all(changed.map(r => tx.get(doc(firestore, 'cadenceCrmRecords', r.id))));
    const currentConfig = configChanged ? await tx.get(doc(firestore, 'cadenceCrmSettings', 'main')) : null;
    for (let i = 0; i < changed.length; i++) {
      const old = before.records.find(r => r.id === changed[i].id), current = snapshots[i];
      if (old ? !current.exists() || current.data().version !== old.version : current.exists()) throw Error('A CRM record changed in another session. Refresh and retry.');
    }
    if (configChanged && (currentConfig?.data()?.version || 0) !== before.config.version) throw Error('CRM settings changed. Refresh and retry.');
    for (const r of changed) tx.set(doc(firestore, 'cadenceCrmRecords', r.id), { ...r, actorUid: uid, changedAt: serverTimestamp() });
    for (const event of state.events.filter(e => !before.events.some(x => x.id === e.id))) tx.set(doc(firestore, 'cadenceCrmRecords', event.recordId, 'events', String(event.id.split('_').at(-1))), { ...event, changedAt: serverTimestamp() });
    for (const p of peopleChanged) tx.set(doc(firestore, 'cadenceCrmPeople', p.uid), p);
    if (configChanged) {
      const data = { ...state.config, actorUid: uid, changedAt: serverTimestamp() };
      tx.set(doc(firestore, 'cadenceCrmSettings', 'main'), data);
      tx.set(doc(firestore, 'cadenceCrmSettings', 'main', 'history', String(state.config.version)), data);
    }
  });
  return result;
}
