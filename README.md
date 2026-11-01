# Inquiry Desk

A fresh implementation of the EdTech CRM assessment: families and schools can send an inquiry, while administrators can review, filter, assign, and follow up from a private workspace. This repository has its own source files and Git history; it is separate from the earlier deployed project.

## What it does

- Public inquiry form for parents, students, and schools, with scholarship, concert, admission, and general-query topics.
- Custom administrator login using bcrypt password hashes and short-lived JWTs in HttpOnly cookies. It does not use Supabase Auth.
- Protected inquiry workspace with search by name or phone, category/user-type/status filters, paging, and CSV export.
- Inquiry details with internal staff notes, assignment, follow-up fields, and a chronological activity timeline.
- PostgreSQL schema with constraints, indexes, foreign keys, a timestamp trigger, and RLS enabled on all application tables.

## Stack

React and Vite power the browser app. Express validates requests and owns all database access. PostgreSQL is accessed through `pg`; Supabase can host the database. The browser never connects directly to PostgreSQL.

## Run locally

Use Node.js 22.12+ or 24 and npm. Clone this repository, then install each package set:

```bash
npm install
npm install --prefix backend
npm install --prefix frontend
```

Copy `backend/.env.example` to `backend/.env` and fill in `DATABASE_URL`, `DATABASE_SSL_CA_PATH`, and a randomly generated `JWT_SECRET` of at least 32 characters. For Supabase, copy the exact Session Pooler URI and download its root CA certificate to `backend/certs/supabase-ca.crt`. The API defaults to verified TLS; never put real credentials in Git.

Apply `backend/schema.sql` through the Supabase SQL Editor, or run:

```bash
npm run db:migrate --prefix backend
```

Create the first administrator. The password prompt is masked:

```bash
npm run admin:create --prefix backend
```

Start both development servers from the repository root:

```bash
npm run dev
```

Open `http://localhost:5173`. The API runs on `http://localhost:4000`, and Vite proxies `/api` requests to it. The public form is `/`, staff sign-in is `/login`, and the protected workspace is `/dashboard`.

## Environment variables

`backend/.env.example` documents the API settings. The core values are `DATABASE_URL`, `DATABASE_SSL_MODE`, `DATABASE_SSL_CA_PATH` (or inline `DATABASE_SSL_CA`), `JWT_SECRET`, `JWT_EXPIRES_IN`, `FRONTEND_URL`, `PORT`, and `TRUST_PROXY`. `frontend/.env.example` leaves the API base empty for same-origin requests; local Vite proxy settings are in `frontend/vite.config.js`.

## API overview

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | API liveness |
| `GET` | `/api/health/db` | Public | Database connectivity |
| `POST` | `/api/inquiries` | Public | Submit an inquiry |
| `POST` | `/api/auth/login` | Public | Sign in and set the session cookie |
| `POST` | `/api/auth/logout` | Session | Revoke the session and clear the cookie |
| `GET` | `/api/auth/me` | Session | Restore the current administrator |
| `GET` | `/api/inquiries` | Session | Search, filter, and page inquiries |
| `GET` | `/api/inquiries/stats` | Session | Workflow totals |
| `GET` | `/api/inquiries/export` | Session | Download inquiry CSV |
| `GET` | `/api/inquiries/assignable-admins` | Session | List assignment choices |
| `GET` | `/api/inquiries/:id` | Session | Inquiry, notes, and activity details |
| `POST` | `/api/inquiries/:id/notes` | Session | Add a private note |
| `PATCH` | `/api/inquiries/:id` | Session | Change status, assignment, or follow-up fields |

Login returns a `Secure` cookie in production with `HttpOnly` and `SameSite=Strict` attributes. Mutating requests must include an allowed `Origin`; admin endpoints independently validate the session on the server. Logout deletes the persisted session row, so a token stops working immediately.

## Data model

The independent schema uses `crm_admins`, `crm_inquiries`, `crm_notes`, `crm_activities`, and `crm_sessions`. Notes and activities cascade with their inquiry. Administrator deletion clears assignment references and retains email snapshots on notes/activity. RLS is enabled without public policies; the API connects using a trusted server-side database role.

## Build and lint

```bash
npm run lint
npm run build
```

This repository is not deployed. The existing live application remains connected to the older repository and does not run this implementation.

## Operational notes

The API uses an in-memory rate-limit store, suitable for a single instance. The activity timeline records workflow events, but database permissions do not enforce append-only behavior. Use a persistent shared rate-limit store and stricter database permissions before scaling or treating the timeline as an immutable audit log.
