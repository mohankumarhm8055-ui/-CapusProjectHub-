# CampusProjectHub — Render Backend Deployment Guide

**Preparation Status:** Verified locally. **No Render service has been created or deployed, no paid resources were provisioned, and the existing Netlify site (`cumpusprojecthub`) was not modified.**

---

## 1. Service Configuration Summary
- **Backend Root Directory:** `backend`
- **Runtime:** Node.js (`>=20.0.0`, declared in `backend/package.json` `engines.node`)
- **Build Command:** `npm ci --include=dev && npm run build`  
  *(Includes `devDependencies` because `typescript` and `@types/*` are required for `tsc` even when `NODE_ENV=production` is set.)*
- **Start Command:** `npm start` (`node dist/server.js`)
- **Health Check Path:** `/health` (unauthenticated; returns `200` when MongoDB is connected, `503` when disconnected)
- **Server Binding:** `app.listen(config.PORT, '0.0.0.0')` in `backend/src/server.ts`, using Render's injected `PORT`
- **Graceful Shutdown:** `SIGTERM` & `SIGINT` stop `reminderEngineService`, close the HTTP server, and disconnect Mongoose (`backend/src/server.ts`)
- **Blueprint File:** `render.yaml` at repository root

---

## 2. Required & Optional Environment Variable Names
Set all secrets in the Render Dashboard (**Environment** tab) — never commit values to Git:

| Variable Name | Required | Purpose / Notes |
|---|---|---|
| `NODE_ENV` | Yes | Set to `production` |
| `PORT` | Auto | Injected automatically by Render |
| `CLIENT_URL` | Yes | Allowed CORS origin(s), e.g. `https://cumpusprojecthub.netlify.app` |
| `MONGODB_URI` | Yes | Production MongoDB Atlas connection string (`mongodb+srv://...`) |
| `ALLOW_INMEMORY_FALLBACK` | Yes | Must be `false` (`validateSecurityConfig()` aborts if `true` in production) |
| `JWT_SECRET` | Yes | Unique random secret of **at least 32 characters** (`validateSecurityConfig()` enforces) |
| `JWT_EXPIRES_IN` | Optional | Default `7d` |
| `AI_PROVIDER` | Yes | Keep `mock` until an external LLM API key is configured |
| `FACULTY_INVITE_CODE` | Optional | Controlled faculty self-registration code |
| `ADMIN_PROVISION_SECRET` | Optional | Controlled admin bootstrap secret |
| `EVIDENCE_STORAGE_DIR` | Recommended | Mount path for persistent disk (if attached) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Optional | Email notifications (in-app notifications work without SMTP) |
| `REMINDER_INTERVAL_MINUTES` | Optional | Default `15` |

---

## 3. CORS & Netlify Integration
- `backend/src/app.ts` validates the `Origin` header against `config.CLIENT_URL` (comma-separated list supported, trailing slashes stripped).
- Setting `CLIENT_URL=https://cumpusprojecthub.netlify.app` enables credentialed API requests from the existing Netlify frontend.
- Once Render provides the live `https://<service>.onrender.com` URL, configure `VITE_API_BASE_URL` on Netlify and rebuild/redeploy the frontend.

---

## 4. File Storage, Free-Tier Limitations & Potential Costs
- **Ephemeral Filesystem on Render Free Tier:** Activity evidence, weekly report files, and final completion deliverables are written to `EVIDENCE_STORAGE_DIR` (default `backend/storage/private-evidence`). On Render's Free Web Service tier, local disk is **ephemeral**—any uploaded files are lost whenever the instance restarts, sleeps, or redeploys.
  - **Mitigation:** Upgrade to a paid Render Starter Web Service + **Render Persistent Disk** (paid add-on), or integrate S3-compatible object storage before relying on uploaded files in production.
- **Cold Starts & Sleep:** Render Free Web Services spin down after 15 minutes of inactivity (causing ~30–60s cold-start latency on the next request) and are subject to monthly free compute-hour caps.
- **Database:** Render does not host MongoDB natively; use **MongoDB Atlas** (Free M0 sandbox tier available with storage/connection limits, or paid dedicated cluster for production SLA).

---

## 5. Pre-Deployment Verification Checklist
- [x] `backend` compiles cleanly (`npm run build` -> `dist/server.js`)
- [x] `.env` and `backend/.env` are excluded from Git via `.gitignore` (`git ls-files "*env*"` shows only `.env.example` and `backend/src/config/env.ts`)
- [x] `AI_PROVIDER` remains `mock`
- [x] `/health` is mounted before authenticated routers and requires no token
- [x] `validateSecurityConfig()` enforces non-placeholder `JWT_SECRET` (>= 32 chars) and `ALLOW_INMEMORY_FALLBACK=false` in production
- [x] No deployment executed and no paid services created
