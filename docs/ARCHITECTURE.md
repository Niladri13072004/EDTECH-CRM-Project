# Inquiry Desk architecture

React uses frontend/src/api.js to send requests with cookies. Vite proxies /api to Express during development. Express validates input and uses parameterized PostgreSQL queries through pg. Only the server receives database credentials.

The public POST /api/inquiries creates a crm_inquiries row. Staff authenticate through POST /api/auth/login. The API compares the bcrypt hash in crm_admins and issues an HttpOnly cookie. Protected requests require a verified JWT and a matching unexpired crm_sessions row. Logout removes the session. Restarting Express clears in-memory rate limits but leaves database sessions intact.

GET /api/inquiries/assignable-admins returns staff IDs and emails. PATCH /api/inquiries/:id updates status, assignedAdminId, followUpDate or followUpOutcome. POST /api/inquiries/:id/notes accepts a body string in a JSON object. GET /api/inquiries/:id returns the inquiry with notes and activities. Workflow and note writes record activity in the same transaction.

Deleting an admin removes their sessions and clears ownership and author references. Notes and activities retain email snapshots. Deleting an inquiry cascades to its notes and activities. The timeline is editable by the database owner. All five tables use row level security with no public policies. Run the API as the schema owner or configure appropriate database access.

The migration uses [backend/schema.sql](../backend/schema.sql). The older live demo has a separate schema.
