import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from '../src/db.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const sql = await fs.readFile(path.join(here, '..', 'schema.sql'), 'utf8');

try {
  await pool.query(sql);
  console.log('Inquiry Desk database schema is ready.');
} catch (error) {
  console.error(`Schema migration failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
