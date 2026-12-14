# EdTech CRM · Inquiry Desk

Families and schools submit questions at / and staff sign in at /login to manage them at /dashboard. Staff can search by name or phone, filter inquiries, assign an owner, schedule a follow-up and add private notes.

[The live demo](https://edtech-crm-hazel.vercel.app/) runs from the [earlier repository](https://github.com/Niladri13072004/EdTech-CRM). This repository contains a separate implementation. Its routes, database and setup differ from the demo.

## Local setup

Install Node.js 24 and PostgreSQL 15 or later. Use an empty development database and a role that can create tables. Run these commands from the project root.

```sh
npm ci
npm ci --prefix backend
npm ci --prefix frontend
node -e "require('fs').copyFileSync('backend/.env.example','backend/.env',1)"
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

In backend/.env, set JWT_SECRET to the generated value and DATABASE_URL to your PostgreSQL connection URI. For local PostgreSQL without TLS, set DATABASE_SSL_MODE=disable and remove DATABASE_SSL_CA_PATH. For hosted PostgreSQL use verify-full and supply the trusted CA file relative to backend/ or use DATABASE_SSL_CA. Set FRONTEND_URL to the exact browser origin. Keep secrets out of Git.

```sh
npm run db:migrate --prefix backend
npm run admin:create --prefix backend
npm run dev
```

The migration reads [backend/schema.sql](backend/schema.sql). The admin prompt accepts an email and a hidden password of 12–72 bytes with at least five distinct characters. Repeat it with a different email to add another staff member. Open [the form](http://localhost:5173/) or [staff login](http://localhost:5173/login). Vite forwards /api to Express on port 4000.

## Data model

| Table | Purpose |
| --- | --- |
| crm_admins | Staff email addresses and bcrypt password hashes |
| crm_sessions | JWT identifiers, admin references and expiration times |
| crm_inquiries | Contact details, message, status, optional owner, follow-up date and outcome |
| crm_notes | Private notes linked to an inquiry and their author |
| crm_activities | Timeline entries for each inquiry |

See [architecture](docs/ARCHITECTURE.md) for session handling and relationships.

## Verify the application

Run `npm run lint` and `npm run build`. With both servers running, check /api/health and /api/health/db. Submit a unique inquiry with a message of at least ten characters. Sign in and find it by name. Assign an admin, change status, set a follow-up date and outcome, and save a note. Reload and check the details and timeline.

Stop and restart npm run dev with the same database and JWT_SECRET. The record and unexpired session should survive. Sign out and reopen /dashboard to confirm the login redirect. Restart again and confirm access still requires login. To check expiry, set JWT_EXPIRES_IN=30s before starting the API, sign in and reload after 31 seconds. Restore the default 1h afterwards.
