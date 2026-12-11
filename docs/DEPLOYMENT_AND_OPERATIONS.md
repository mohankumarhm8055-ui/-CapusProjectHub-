# CampusProjectHub — Production Deployment & Operations Guide

## 1. Recommended Production Architecture
- **Frontend (Static SPA):** Netlify (`netlify.toml` -> `npm run build`, publish `dist/`, SPA `/* -> /index.html 200`).
  - Set `VITE_API_BASE_URL=https://<your-backend-host>` in Netlify build environment variables.
- **Backend (Stateful Node.js + Express):** Render, Railway, Fly.io, or institutional VM/Docker host (`cd backend && npm ci && npx tsc && node dist/server.js`).
  - Attach a persistent volume or mount for `EVIDENCE_STORAGE_DIR` (private activity/weekly/final deliverables).
- **Database:** MongoDB Atlas (TLS enabled, IP allowlist configured for backend egress, least-privilege DB user).

---

## 2. Required Production Environment Variables

### Backend (`backend/.env` or Host Secrets)
- `NODE_ENV=production`
- `PORT=5000` (or platform-injected `PORT`)
- `CLIENT_URL=https://<your-netlify-site>.netlify.app`
- `MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/<db>?retryWrites=true&w=majority`
- `ALLOW_INMEMORY_FALLBACK=false` *(fail-closed enforced by `validateSecurityConfig()`)*
- `JWT_SECRET=<32+ character cryptographically random secret>` *(enforced on startup)*
- `JWT_EXPIRES_IN=7d`
- `AI_PROVIDER=gemini` *(or `openai` or `mock`)*
- `GEMINI_API_KEY=<secret>` / `OPENAI_API_KEY=<secret>`
- `EVIDENCE_STORAGE_DIR=/var/data/campusprojecthub/private-evidence`
- `ADMIN_PROVISION_SECRET=<secret>` / `FACULTY_INVITE_CODE=<secret>`
- Optional SMTP: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`

### Frontend (Netlify Build Env)
- `VITE_API_BASE_URL=https://<your-backend-host>`

---

## 3. Build, Startup, Health & Shutdown
- **Frontend Build:** `npm ci && npm run build` -> outputs `dist/`
- **Backend Build & Start:** `cd backend && npm ci && npx tsc && node dist/server.js`
- **Health Check:** `GET /health` returns HTTP `200` (`{ status: "ok", database: { persistent: true } }`) when MongoDB is connected, or HTTP `503` if persistence is unavailable.
- **Graceful Shutdown:** `SIGTERM` / `SIGINT` stops `reminderEngineService`, closes the HTTP server, and disconnects Mongoose cleanly.

---

## 4. Backup, Restore & Rollback
- **Database Backup:** `mongodump --uri="$MONGODB_URI" --archive=cph-backup-$(date +%F).gz --gzip`
- **Database Restore:** `mongorestore --uri="$MONGODB_URI" --archive=cph-backup-YYYY-MM-DD.gz --gzip --drop`
- **Application Rollback:** Redeploy the previous tagged Git commit / Netlify deploy snapshot and restore the matching MongoDB snapshot if schema-adjacent data changed.
