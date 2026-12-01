import express from 'express';
import { resolve } from 'node:path';
import { unlink } from 'node:fs/promises';
import { all, exec } from '../server/db.js';
import { fixture, assign } from './helpers.js';
import { createApp } from '../server/app.js';
export default async function setup() {
  process.env.APP_ORIGIN = 'http://127.0.0.1:3111';
  const seed = async () => {
    const database = await fixture();
    for (const name of ['Upwork', 'Fiverr']) exec(database, 'INSERT INTO user_categories(user_id,category_id) SELECT 2,id FROM categories WHERE name=?', name);
    assign(database);
    return database;
  };
  let db = await seed();
  let workspace = createApp(db);
  const clean = async () => {
    for (const file of all(db, 'SELECT storage_name FROM report_files')) await unlink(resolve('data/uploads', file.storage_name)).catch(() => {});
    db.close();
  };
  const app = express();
  // This endpoint exists only in the loopback fixture server, never in createApp.
  app.post('/__test/reset', async (_req, res) => {
    await clean();
    db = await seed();
    workspace = createApp(db);
    res.sendStatus(204);
  });
  app.use((req, res, next) => workspace(req, res, next));
  app.use(express.static(resolve('dist')));
  app.get('/{*path}', (_req, res) => res.sendFile(resolve('dist/index.html')));
  const server = app.listen(3111, '127.0.0.1');
  await new Promise<void>(r => server.once('listening', r));
  return async () => {
    server.closeAllConnections();
    await new Promise<void>(r => server.close(() => r()));
    await clean();
  };
}
