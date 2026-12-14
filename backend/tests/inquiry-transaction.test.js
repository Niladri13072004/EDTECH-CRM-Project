import fs from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import request from 'supertest';

let db, socket, pool, app;
beforeAll(async () => {
  db = await PGlite.create({ extensions: { pgcrypto } });
  await db.exec(await fs.readFile(new URL('../schema.sql', import.meta.url), 'utf8'));
  socket = new PGLiteSocketServer({ db, port: 0, maxConnections: 4 });
  await socket.start();
  process.env.DATABASE_URL = `postgresql://postgres:postgres@${socket.getServerConn()}/postgres`;
  process.env.DATABASE_SSL_MODE = 'disable';
  process.env.JWT_SECRET = 'test-secret-with-at-least-32-characters';
  ({ pool } = await import('../src/db.js'));
  ({ app } = await import('../src/app.js'));
}, 180000);
afterAll(async () => { await pool?.end(); await socket?.stop(); await db?.close(); });

describe('public inquiry transaction', () => {
  it('commits the inquiry and received activity together', async () => {
    const response = await request(app).post('/api/inquiries').set('Origin', 'http://localhost:5173').send({
      name: 'First Parent', email: 'first@example.test', phone: '2025550100', userType: 'Parent', category: 'Admission', message: 'Please provide admission information.',
    });
    expect(response.status).toBe(201);
    const records = await db.query('SELECT inquiry_id, summary FROM crm_activities');
    expect(records.rows).toEqual([{ inquiry_id: response.body.data.id, summary: 'Inquiry received' }]);
    await db.exec('DELETE FROM crm_inquiries');
  }, 30000);
  it('rolls back the inquiry if the activity insert fails', async () => {
    await db.exec("ALTER TABLE crm_activities ADD CONSTRAINT reject_received CHECK (summary <> 'Inquiry received')");
    const response = await request(app).post('/api/inquiries').set('Origin', 'http://localhost:5173').send({
      name: 'Test Parent', email: 'parent@example.test', phone: '2025550100', userType: 'Parent', category: 'Admission', message: 'Please provide admission information.',
    });
    expect(response.status).toBe(400);
    expect((await db.query('SELECT * FROM crm_inquiries')).rows).toHaveLength(0);
    expect((await db.query('SELECT * FROM crm_activities')).rows).toHaveLength(0);
  }, 30000);
});
