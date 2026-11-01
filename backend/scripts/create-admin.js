import { input, password } from '@inquirer/prompts';
import bcrypt from 'bcrypt';
import { pool } from '../src/db.js';

try {
  const email = (await input({ message: 'Admin email' })).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new Error('Enter a valid email address.');
  }
  const secret = await password({ message: 'Password (hidden)', mask: '*' });
  if (Buffer.byteLength(secret, 'utf8') < 12 || Buffer.byteLength(secret, 'utf8') > 72 || new Set(secret).size < 5) {
    throw new Error('Use a password of 12–72 bytes with at least 5 distinct characters.');
  }
  const passwordHash = await bcrypt.hash(secret, 12);
  const result = await pool.query(
    'INSERT INTO public.crm_admins (email, password_hash) VALUES ($1, $2) RETURNING id, email',
    [email, passwordHash],
  );
  console.log(`Created admin ${result.rows[0].email}.`);
} catch (error) {
  if (error.code === '23505') console.error('An admin with that email already exists.');
  else console.error(error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
