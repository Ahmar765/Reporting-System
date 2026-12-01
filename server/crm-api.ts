import type express from 'express';
import { z, ZodError } from 'zod/v4';
import { all, one, exec, transaction, audit, type DB } from './db.js';
import { emptyCrm, handleCrm, CrmError, type CrmState, type CrmActor, type CrmRole } from './crm-domain.js';
import { isRecoveryAdministrator } from '../shared/account-visibility.js';

export function registerCrm(app: express.Express, db: DB) {
  // Registered after session/CSRF middleware, independently of reporting permissions.
  app.use('/api/crm', (req, res, next) => {
    try {
      if (!['GET', 'POST', 'PUT'].includes(req.method)) { res.status(405).json({ error: 'Method not allowed.' }); return; }
      const result = transaction(db, () => {
        const saved = one(db, 'SELECT * FROM crm_state WHERE id=1');
        const state: CrmState = saved ? JSON.parse(saved.data) : emptyCrm();
        const oldRoles = new Map(state.people.map(p => [p.id, p.role]));
        state.people = all(db, 'SELECT id,name,access,active,deleted_at,email FROM users').filter(p => !isRecoveryAdministrator(p)).map(p => ({ id: p.id, uid: String(p.id), name: p.name, active: !!p.active && !p.deleted_at, role: p.access === 'admin' ? 'admin' : oldRoles.get(p.id) === 'admin' ? 'sales' : oldRoles.get(p.id) || 'sales' }));
        const actor: CrmActor = { id: req.user.id, uid: String(req.user.id), name: req.user.name, role: req.user.access === 'admin' ? 'admin' : state.people.find(p => p.id === req.user.id)?.role as CrmRole || 'sales' };
        const value = handleCrm(state, actor, req.originalUrl.replace(/^\/api/, ''), req.method, req.body);
        if (req.method !== 'GET') {
          exec(db, 'INSERT INTO crm_state(id,revision,data) VALUES(1,1,?) ON CONFLICT(id) DO UPDATE SET revision=revision+1,data=excluded.data', JSON.stringify(state));
          audit(db, actor.id, 'crm.' + req.method.toLowerCase(), 'crm', req.path, null, { path: req.path });
        }
        return value;
      });
      res.json(result);
    } catch (e) {
      if (e instanceof CrmError) { res.status(e.status).json({ error: e.message }); return; }
      if (e instanceof ZodError) { res.status(400).json({ error: z.prettifyError(e) }); return; }
      next(e);
    }
  });
}
