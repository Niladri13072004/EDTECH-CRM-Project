import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { config } from './config.js';
import { inTransaction, pool } from './db.js';

const app = express();
const cookieName = config.secureCookie ? '__Host-inquiry_session' : 'inquiry_session';
const cookieOptions = {
  httpOnly: true,
  secure: config.secureCookie,
  sameSite: 'strict',
  path: '/',
};
const loginLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 5, standardHeaders: true, legacyHeaders: false });
const publicLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 10, standardHeaders: true, legacyHeaders: false });
const emailSchema = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
const inquirySchema = z.object({
  userType: z.enum(['Parent', 'Student', 'School']),
  category: z.enum(['Scholarship', 'Concert', 'Admission', 'General Query']),
  name: z.string().trim().min(2).max(100).regex(/\p{L}/u, 'Name must contain a letter.'),
  email: emailSchema,
  phone: z.string().trim().min(7).max(20).regex(/^\+?[0-9() -]+$/).refine((value) => (value.match(/[0-9]/g) ?? []).length >= 7 && (value.match(/[0-9]/g) ?? []).length <= 15, 'Enter 7 to 15 digits.'),
  message: z.string().trim().min(10).max(2000),
}).strict();
const loginSchema = z.object({ email: emailSchema, password: z.string().min(1).max(72) }).strict();
const noteSchema = z.object({ body: z.string().trim().min(1).max(2000) }).strict();
const calendarDate = (value) => {
  if (value === null) return true;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
};
const workflowSchema = z.object({
  status: z.enum(['New', 'In Progress', 'Resolved']).optional(),
  assignedAdminId: z.string().uuid().nullable().optional(),
  followUpDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(calendarDate, 'Enter a real calendar date.').nullable().optional(),
  followUpOutcome: z.string().trim().max(2000).nullable().optional(),
}).strict().refine((value) => Object.keys(value).length > 0, 'Provide at least one workflow field.');

app.disable('x-powered-by');
app.param('id', (req, _res, next, value) => {
  if (!z.string().uuid().safeParse(value).success) return next(httpError(400, 'Inquiry ID must be a UUID.'));
  return next();
});
if (config.TRUST_PROXY > 0) app.set('trust proxy', config.TRUST_PROXY);
app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } } }));
app.use(cors({
  origin(origin, callback) {
    if (!origin || config.frontendOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('Origin is not allowed to access the API.'));
  },
  credentials: true,
}));
app.use(express.json({ limit: '20kb', type: 'application/json' }));
app.use(cookieParser());

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function sendError(res, status, message, details) {
  return res.status(status).json({ success: false, message, ...(details ? { details } : {}) });
}

function parseBody(schema, body) {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const details = parsed.error.issues.map(({ path, message }) => ({ field: path.join('.'), message }));
    throw Object.assign(httpError(400, 'Please check the highlighted fields.'), { details });
  }
  return parsed.data;
}

function requireTrustedOrigin(req, _res, next) {
  const origin = req.get('origin');
  if (!origin || !config.frontendOrigins.includes(origin)) {
    return next(httpError(403, 'This origin is not allowed to make changes.'));
  }
  return next();
}

async function authenticate(req, _res, next) {
  try {
    const token = req.cookies[cookieName];
    if (!token) throw httpError(401, 'Sign in to continue.');
    const claims = jwt.verify(token, config.JWT_SECRET, {
      algorithms: ['HS256'],
      issuer: 'inquiry-desk-api',
      audience: 'inquiry-desk-admin',
    });
    const { rows } = await pool.query(
      `SELECT a.id, a.email FROM public.crm_sessions s
       JOIN public.crm_admins a ON a.id = s.admin_id
       WHERE s.jti = $1 AND s.admin_id = $2 AND s.expires_at > now()`,
      [claims.jti, claims.sub],
    );
    if (!rows[0]) throw httpError(401, 'Your session has expired. Sign in again.');
    req.admin = rows[0];
    req.sessionId = claims.jti;
    return next();
  } catch (error) {
    return next(error.status ? error : httpError(401, 'Your session is invalid. Sign in again.'));
  }
}

async function recordActivity(client, inquiryId, admin, summary) {
  await client.query(
    `INSERT INTO public.crm_activities (inquiry_id, admin_id, admin_email, summary)
     VALUES ($1, $2, $3, $4)`,
    [inquiryId, admin.id, admin.email, summary],
  );
}

app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'inquiry-desk-api' }));
app.get('/api/health/db', async (_req, res, next) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'up' });
  } catch (error) {
    next(error);
  }
});

app.post('/api/auth/login', loginLimiter, requireTrustedOrigin, async (req, res, next) => {
  try {
    const { email, password } = parseBody(loginSchema, req.body);
    const { rows } = await pool.query(
      'SELECT id, email, password_hash FROM public.crm_admins WHERE email = $1',
      [email],
    );
    const admin = rows[0];
    const dummyHash = '$2b$12$C6UzMDM.H6dfI/f/IKcEe.OUoBi0PXVFeewEvwB5fOK4PhW9zxM3e';
    const passwordMatches = await bcrypt.compare(password, admin?.password_hash ?? dummyHash);
    if (!admin || !passwordMatches) return sendError(res, 401, 'Email or password is incorrect.');

    const sessionId = crypto.randomUUID();
    const token = jwt.sign({ role: 'admin' }, config.JWT_SECRET, {
      algorithm: 'HS256',
      subject: admin.id,
      jwtid: sessionId,
      issuer: 'inquiry-desk-api',
      audience: 'inquiry-desk-admin',
      expiresIn: config.JWT_EXPIRES_IN,
    });
    const decoded = jwt.decode(token);
    await pool.query(
      'INSERT INTO public.crm_sessions (jti, admin_id, expires_at) VALUES ($1, $2, to_timestamp($3))',
      [sessionId, admin.id, decoded.exp],
    );
    return res.cookie(cookieName, token, { ...cookieOptions, maxAge: (decoded.exp - decoded.iat) * 1000 })
      .json({ success: true, data: { id: admin.id, email: admin.email } });
  } catch (error) {
    return next(error);
  }
});

app.post('/api/auth/logout', requireTrustedOrigin, async (req, res, next) => {
  try {
    const token = req.cookies[cookieName];
    if (token) {
      const claims = jwt.decode(token);
      if (claims?.jti) await pool.query('DELETE FROM public.crm_sessions WHERE jti = $1', [claims.jti]);
    }
    return res.clearCookie(cookieName, cookieOptions).json({ success: true });
  } catch (error) {
    return next(error);
  }
});

app.get('/api/auth/me', authenticate, (req, res) => {
  res.json({ success: true, data: req.admin });
});

app.post('/api/inquiries', publicLimiter, requireTrustedOrigin, async (req, res, next) => {
  try {
    const data = parseBody(inquirySchema, req.body);
    const inquiry = await inTransaction(async (client) => {
      const { rows } = await client.query(
        `INSERT INTO public.crm_inquiries (name, email, phone, user_type, category, message)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, name, email, phone, user_type AS "userType", category, status, created_at AS "createdAt"`,
        [data.name, data.email, data.phone, data.userType, data.category, data.message],
      );
      await client.query(
        'INSERT INTO public.crm_activities (inquiry_id, summary) VALUES ($1, $2)',
        [rows[0].id, 'Inquiry received'],
      );
      return rows[0];
    });
    return res.status(201).json({ success: true, data: inquiry });
  } catch (error) {
    return next(error);
  }
});

app.get('/api/inquiries', authenticate, async (req, res, next) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const pageSize = Math.min(100, Math.max(1, Number.parseInt(req.query.pageSize, 10) || 20));
    const filters = [];
    const values = [];
    const addFilter = (expression, value) => {
      values.push(value);
      filters.push(expression.replace('?', `$${values.length}`));
    };
    if (['Scholarship', 'Concert', 'Admission', 'General Query'].includes(req.query.category)) addFilter('category = ?', req.query.category);
    if (['Parent', 'Student', 'School'].includes(req.query.userType)) addFilter('user_type = ?', req.query.userType);
    if (['New', 'In Progress', 'Resolved'].includes(req.query.status)) addFilter('status = ?', req.query.status);
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      values.push(`%${req.query.search.trim().replace(/[\\%_]/g, '\\$&')}%`);
      filters.push(`(name ILIKE $${values.length} ESCAPE E'\\\\' OR phone ILIKE $${values.length} ESCAPE E'\\\\')`);
    }
    const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    const orderBy = req.query.sortBy === 'name' ? 'i.name ASC, i.created_at DESC, i.id' : 'i.created_at DESC, i.id';
    const count = await pool.query(`SELECT count(*)::int AS total FROM public.crm_inquiries ${where}`, values);
    const total = count.rows[0].total;
    const offset = (page - 1) * pageSize;
    const rows = await pool.query(
      `SELECT i.id, i.name, i.email, i.phone, i.user_type AS "userType", i.category,
              i.status, i.created_at AS "createdAt", i.follow_up_date::text AS "followUpDate",
              a.email AS "assignedAdminEmail"
       FROM public.crm_inquiries i
       LEFT JOIN public.crm_admins a ON a.id = i.assigned_admin_id
       ${where.replaceAll('category', 'i.category').replaceAll('user_type', 'i.user_type').replaceAll('status', 'i.status').replaceAll('name', 'i.name').replaceAll('phone', 'i.phone')}
       ORDER BY ${orderBy} LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, pageSize, offset],
    );
    return res.json({ success: true, data: rows.rows, meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
  } catch (error) {
    return next(error);
  }
});

app.get('/api/inquiries/stats', authenticate, async (_req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT count(*)::int AS total,
        count(*) FILTER (WHERE status = 'New')::int AS "new",
        count(*) FILTER (WHERE status = 'In Progress')::int AS in_progress,
        count(*) FILTER (WHERE status = 'Resolved')::int AS resolved
       FROM public.crm_inquiries`,
    );
    return res.json({ success: true, data: rows[0] });
  } catch (error) {
    return next(error);
  }
});

app.get('/api/inquiries/assignable-admins', authenticate, async (_req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT id, email FROM public.crm_admins ORDER BY email');
    return res.json({ success: true, data: rows });
  } catch (error) {
    return next(error);
  }
});

app.get('/api/inquiries/export', authenticate, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT name, email, phone, user_type, category, status, message, created_at
       FROM public.crm_inquiries ORDER BY created_at DESC LIMIT 5000`,
    );
    const values = [['Name', 'Email', 'Phone', 'User type', 'Category', 'Status', 'Message', 'Created at'], ...rows.map((row) => Object.values(row))];
    const csv = values.map((line) => line.map((value) => {
      const safe = String(value ?? '').replace(/^[=+\-@\t\r]/, (prefix) => `'${prefix}`);
      return `"${safe.replaceAll('"', '""')}"`;
    }).join(',')).join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="inquiries.csv"');
    return res.send(`\uFEFF${csv}`);
  } catch (error) {
    return next(error);
  }
});

app.get('/api/inquiries/:id', authenticate, async (req, res, next) => {
  try {
    const [inquiry, notes, activities] = await Promise.all([
      pool.query(
        `SELECT i.id, i.name, i.email, i.phone, i.user_type AS "userType", i.category, i.message,
                i.status, i.assigned_admin_id AS "assignedAdminId", a.email AS "assignedAdminEmail",
                i.follow_up_date::text AS "followUpDate", i.follow_up_outcome AS "followUpOutcome",
                i.created_at AS "createdAt", i.updated_at AS "updatedAt"
         FROM public.crm_inquiries i LEFT JOIN public.crm_admins a ON a.id = i.assigned_admin_id
         WHERE i.id = $1`, [req.params.id],
      ),
      pool.query('SELECT id, body, admin_email AS "adminEmail", created_at AS "createdAt" FROM public.crm_notes WHERE inquiry_id = $1 ORDER BY created_at DESC', [req.params.id]),
      pool.query('SELECT id, summary, admin_email AS "adminEmail", created_at AS "createdAt" FROM public.crm_activities WHERE inquiry_id = $1 ORDER BY created_at DESC', [req.params.id]),
    ]);
    if (!inquiry.rows[0]) return sendError(res, 404, 'Inquiry not found.');
    return res.json({ success: true, data: { ...inquiry.rows[0], notes: notes.rows, activities: activities.rows } });
  } catch (error) {
    return next(error);
  }
});

app.post('/api/inquiries/:id/notes', authenticate, requireTrustedOrigin, async (req, res, next) => {
  try {
    const { body } = parseBody(noteSchema, req.body);
    const result = await inTransaction(async (client) => {
      const inquiry = await client.query('SELECT id FROM public.crm_inquiries WHERE id = $1 FOR UPDATE', [req.params.id]);
      if (!inquiry.rows[0]) throw httpError(404, 'Inquiry not found.');
      const note = await client.query(
        `INSERT INTO public.crm_notes (inquiry_id, admin_id, admin_email, body)
         VALUES ($1, $2, $3, $4) RETURNING id, body, admin_email AS "adminEmail", created_at AS "createdAt"`,
        [req.params.id, req.admin.id, req.admin.email, body],
      );
      await recordActivity(client, req.params.id, req.admin, 'Internal note added');
      return note.rows[0];
    });
    return res.status(201).json({ success: true, data: result });
  } catch (error) {
    return next(error);
  }
});

app.patch('/api/inquiries/:id', authenticate, requireTrustedOrigin, async (req, res, next) => {
  try {
    const data = parseBody(workflowSchema, req.body);
    const outcome = await inTransaction(async (client) => {
      const selected = await client.query('SELECT *, follow_up_date::text AS previous_date FROM public.crm_inquiries WHERE id = $1 FOR UPDATE', [req.params.id]);
      const current = selected.rows[0];
      if (!current) throw httpError(404, 'Inquiry not found.');
      const set = [];
      const values = [];
      const changes = [];
      const add = (column, value, oldValue, label) => {
        values.push(value);
        set.push(`${column} = $${values.length}`);
        if (value !== oldValue) changes.push(`${label} updated`);
      };
      if (Object.hasOwn(data, 'status')) add('status', data.status, current.status, 'Status');
      if (Object.hasOwn(data, 'assignedAdminId')) add('assigned_admin_id', data.assignedAdminId, current.assigned_admin_id, 'Assignment');
      if (Object.hasOwn(data, 'followUpDate')) add('follow_up_date', data.followUpDate, current.previous_date, 'Follow-up date');
      if (Object.hasOwn(data, 'followUpOutcome')) add('follow_up_outcome', data.followUpOutcome, current.follow_up_outcome, 'Follow-up outcome');
      values.push(req.params.id);
      const updated = await client.query(
        `UPDATE public.crm_inquiries SET ${set.join(', ')} WHERE id = $${values.length}
         RETURNING id, name, email, phone, user_type AS "userType", category, message, status,
           assigned_admin_id AS "assignedAdminId", follow_up_date::text AS "followUpDate",
           follow_up_outcome AS "followUpOutcome", created_at AS "createdAt", updated_at AS "updatedAt"`,
        values,
      );
      for (const summary of changes) await recordActivity(client, req.params.id, req.admin, summary);
      return updated.rows[0];
    });
    return res.json({ success: true, data: outcome });
  } catch (error) {
    return next(error);
  }
});

app.use('/api', (_req, res) => sendError(res, 404, 'API route not found.'));
app.use((error, _req, res, _next) => {
  if (error.message?.includes('Origin is not allowed')) return sendError(res, 403, error.message);
  if (error.status) return sendError(res, error.status, error.message, error.details);
  if (error.code === '23503' || error.code === '23514') return sendError(res, 400, 'The requested update is not valid.');
  if (error.type === 'entity.parse.failed') return sendError(res, 400, 'Request body must be valid JSON.');
  console.error('API request failed:', error.message);
  return sendError(res, 500, 'The request could not be completed.');
});

export { app };
