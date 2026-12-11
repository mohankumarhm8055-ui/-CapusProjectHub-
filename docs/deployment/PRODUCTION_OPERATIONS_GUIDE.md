# CampusProjectHub — Production Operations Guide

## 1. Architecture Overview
- **Frontend:** Netlify static SPA (`cumpusprojecthub`, `https://cumpusprojecthub.netlify.app`), built via `npm run build` -> `dist/` with SPA rewrite `/* -> /index.html 200` (`netlify.toml`).
- **Backend:** Render Node.js Web Service (`rootDir: backend`, `render.yaml`), built via `npm ci --include=dev && npm run build`, started via `npm start` (`node dist/server.js`).
- **Database:** MongoDB Atlas (`M0` free tier or dedicated cluster) connected via Mongoose `8.9.5` with `10000ms` production selection/connect timeouts (`backend/src/config/db.ts`).

---

## 2. Health Checks & Monitoring
- **Endpoint:** `GET /health` (unauthenticated, `backend/src/app.ts`)
  - **HTTP `200`:** `{ status: "ok", database: { connected: true, mode: "mongodb", persistent: true } }`
  - **HTTP `503`:** `{ status: "unavailable", database: { connected: false, mode: "unavailable", persistent: false } }`
- **Production Startup Invariants (`validateSecurityConfig` + `connectDatabase`):**
  - Aborts startup if `JWT_SECRET` is default or `< 32` characters.
  - Aborts startup if `ALLOW_INMEMORY_FALLBACK=true` in production.
  - Aborts startup if MongoDB is unreachable.

---

## 3. Logs & Troubleshooting
- **503 `DATABASE_UNAVAILABLE`:** Verify `MONGODB_URI` in Render Environment Dashboard, MongoDB Atlas Network Access allowlist, and Atlas DB user permissions.
- **CORS Blocked in Browser:** Verify `CLIENT_URL` on Render matches the exact Netlify origin (`https://cumpusprojecthub.netlify.app`) with no typos.
- **401 Unauthorized on Valid Login:** Verify `JWT_SECRET` was not rotated mid-session without re-login, and check `/health` to confirm `AuthSession` persistence.
- **Render Cold Starts:** Free-tier services sleep after 15 minutes of inactivity; first request after idle takes ~30–60s.
- **Uploaded File Loss on Free Tier:** Render Free tier uses ephemeral disk; attach a Render Persistent Disk (`EVIDENCE_STORAGE_DIR`) or S3/R2 storage before relying on persistent file uploads.

---

## 4. Backup, Recovery, Restart & Rollback
- **Backup:** `mongodump --uri="$MONGODB_URI" --archive=cph-backup-$(date +%F).gz --gzip`
- **Restore:** `mongorestore --uri="$MONGODB_URI" --archive=cph-backup-YYYY-MM-DD.gz --gzip --drop`
- **Graceful Shutdown:** Render sends `SIGTERM`; `backend/src/server.ts` stops `reminderEngineService`, closes the HTTP server, and calls `disconnectDatabase()`.
- **Rollback:**
  - **Frontend (Netlify):** Restore previous ready deploy in Netlify Deploys tab.
  - **Backend (Render):** Redeploy previous commit/deploy in Render Dashboard; restore matching MongoDB backup if needed.
