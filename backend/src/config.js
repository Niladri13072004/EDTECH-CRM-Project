import 'dotenv/config';
import fs from 'node:fs';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.string().min(1),
  DATABASE_SSL_MODE: z.enum(['verify-full', 'require', 'disable']).default('verify-full'),
  DATABASE_SSL_CA_PATH: z.string().optional(),
  DATABASE_SSL_CA: z.string().optional(),
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z.string().default('1h'),
  FRONTEND_URL: z.string().min(1).default('http://localhost:5173'),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const issues = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
  throw new Error(`Invalid environment configuration:\n${issues.join('\n')}`);
}

const env = parsed.data;
if (env.JWT_SECRET.toLowerCase().startsWith('replace-with-')) {
  throw new Error('Replace the JWT_SECRET placeholder with a random secret before starting the API.');
}
if (env.NODE_ENV === 'production' && env.DATABASE_SSL_MODE === 'disable') {
  throw new Error('DATABASE_SSL_MODE=disable is not allowed in production.');
}

const ca = env.DATABASE_SSL_CA ?? (env.DATABASE_SSL_CA_PATH ? fs.readFileSync(env.DATABASE_SSL_CA_PATH, 'utf8') : undefined);
if (env.DATABASE_SSL_MODE === 'verify-full' && env.NODE_ENV === 'production' && !ca) {
  throw new Error('Provide DATABASE_SSL_CA or DATABASE_SSL_CA_PATH for verified database TLS.');
}

export const config = {
  ...env,
  frontendOrigins: env.FRONTEND_URL.split(',').map((origin) => origin.trim()).filter(Boolean),
  databaseSsl: env.DATABASE_SSL_MODE === 'disable'
    ? false
    : env.DATABASE_SSL_MODE === 'require'
      ? { rejectUnauthorized: false }
      : { rejectUnauthorized: true, ...(ca ? { ca } : {}) },
  secureCookie: env.NODE_ENV === 'production',
};
