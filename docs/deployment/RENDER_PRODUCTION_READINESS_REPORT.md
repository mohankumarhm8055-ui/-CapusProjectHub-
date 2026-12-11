# CampusProjectHub — Render + MongoDB Atlas Production Readiness Report

**Audit Date:** 2026-12-11  
**Workspace:** `D:\miniproject2.0`  
**Audit Policy Executed:** Audit-first; one tiny production-proxy fix (`app.set('trust proxy', 1)` in `backend/src/app.ts`) applied safely. **Zero deployments, zero commits pushed, zero Netlify edits, zero paid services activated, zero secret values printed.**

---

## 1. Overall Readiness Status

| Area | Classification | Summary |
|---|---|---|
| **Local Backend Code, Build & Regression Tests** | **PASS** | `npx tsc --noEmit` (`0`), `npm run build` (`0`), `oxlint` (`0` errors), and `npm test` (`275/275` across `25` suites, `/health` verified). |
| **Render Blueprint (`render.yaml`) & Startup Wiring** | **PASS** | Root `render.yaml` (`rootDir: backend`, `plan: free`, `healthCheckPath: /health`, `AI_PROVIDER: mock`) matches `backend/package.json`, `env.ts`, `app.ts`, and `server.ts`. Added `app.set('trust proxy', 1)` for Render TLS proxy rate limiting. |
| **MongoDB Connection & Fail-Closed Handling (`db.ts`)** | **PASS** | Production abort on unreachable DB, `10000ms` Atlas selection/connect timeout, unauthenticated `/health` (`200 ok` / `503 unavailable`), and `SIGTERM`/`SIGINT` disconnect verified locally. |
| **Security Architecture** | **PASS** | Per-user `scrypt` password hashes, server-tracked `AuthSession` JTI, 32+ char `JWT_SECRET` startup gate, constant-time invite/admin codes, CORS origin filtering, magic-byte file checks, and sanitized production errors. |
| **Git Repository Sync (`origin/main` vs Local Workspace)** | **BLOCKER** | `render.yaml` (`7214334`) is on `origin/main`, **but 56 local modified/untracked files** (Milestones 1–5 fixes, `teams/`, `registrations/`, `workspace/`, `db.ts`, `app.ts`, `package.json`) are uncommitted/unpushed. Render clones `origin/main` and would miss those files until committed & pushed. |
| **MongoDB Atlas & Render Environment Provisioning** | **BLOCKER** | No live `MONGODB_URI`, 32+ char `JWT_SECRET`, or Render Web Service exists yet. |
| **Evidence File Storage Durability on Render Free Tier** | **WARNING** | `evidence.storage.ts` writes uploaded PDFs/DOCX/images to local filesystem (`EVIDENCE_STORAGE_DIR`). On Render `plan: free`, local disk is **ephemeral**—uploads are wiped on sleep/restart/redeploy. |
| **Initial Admin Account Creation on Fresh DB** | **WARNING** | Startup seeders do not seed an admin user, and self-registration blocks `admin`. Without `ADMIN_PROVISION_SECRET` (>=12 chars) on Render, `/api/auth/bootstrap-admin` returns `403`. |
| **Live Atlas & Live Render Runtime Verification** | **NOT VERIFIED** | External MongoDB Atlas network handshake and live Render runtime logs cannot be tested without live credentials/deployment. |

---

## 2. Verified Project Architecture
- **Frontend (Preserved):** Netlify static SPA (`cumpusprojecthub`, `https://cumpusprojecthub.netlify.app`), `netlify.toml` (`npm run build` -> `dist/`).
- **Backend:** Express `4.21.2` + TypeScript `5.7.3` (`NodeNext`) in `backend/`, compiling `src/**/*` to `dist/` (`node dist/server.js`), binding `0.0.0.0:${PORT}` (`config.PORT`).
- **Health Check:** Unauthenticated `GET /health` (`backend/src/app.ts`) returns HTTP `200` when MongoDB is connected and HTTP `503` when persistent storage is unavailable.

---

## 3. Render Configuration Review (`render.yaml`)
- `rootDir: backend` — **PASS** (matches `backend/package.json` & `backend/tsconfig.json`).
- `runtime: node` (`engines.node >= 20.0.0`) — **PASS**.
- `plan: free` — **PASS**.
- `buildCommand: npm ci --include=dev && npm run build` — **PASS** (forces `devDependencies` like `typescript` to install even when `NODE_ENV=production`).
- `startCommand: npm start` (`node dist/server.js`) — **PASS**.
- `healthCheckPath: /health` — **PASS**.
- `sync: false` secrets: `MONGODB_URI`, `JWT_SECRET`, `FACULTY_INVITE_CODE`, `ADMIN_PROVISION_SECRET`, `EVIDENCE_STORAGE_DIR` — **WARNING**: on Render Blueprint initial sync, any optional `sync: false` key left blank or omitted is fine in code, *except* `MONGODB_URI` and `JWT_SECRET` (which are mandatory) and `ADMIN_PROVISION_SECRET` (recommended for initial admin bootstrap).

---

## 4. Complete Environment Variable Table (Names Only — No Secret Values)

| Variable Name | Status in Code (`env.ts` / modules) | Required on Render? | Default (if omitted) | Description & Validation |
|---|---|---|---|---|
| `NODE_ENV` | `env.ts` | **Required** | `development` (`render.yaml`: `production`) | Enables `validateSecurityConfig()` production gates, fail-closed DB, sanitized `500`s, and `trust proxy`. |
| `PORT` | `env.ts`, `server.ts` | **Auto (Render)** | `5000` | Injected by Render; server binds `0.0.0.0:PORT`. |
| `MONGODB_URI` | `env.ts`, `db.ts` | **Required** | Localhost URI | **Must** be set to Atlas URI with DB path (e.g. `.../campusprojecthub?retryWrites=true&w=majority`). Default fails on Render. |
| `JWT_SECRET` | `env.ts`, `auth.service.ts` | **Required** | Dev placeholder | Startup aborts in production if default or `< 32` characters. |
| `ALLOW_INMEMORY_FALLBACK` | `env.ts`, `db.ts` | **Required** | `false` | Forced `false` in production; aborts if explicitly `'true'` in production. |
| `CLIENT_URL` | `env.ts`, `app.ts` | **Required** | `http://localhost:5173` | Allowed CORS origin(s), e.g. `https://cumpusprojecthub.netlify.app`. |
| `AI_PROVIDER` | `env.ts`, `ai.provider.ts` | **Required** | `mock` | Keep `mock` initially (`gemini` / `openai` supported if keys supplied). |
| `JWT_EXPIRES_IN` | `env.ts`, `auth.service.ts` | Optional | `7d` | Bearer JWT & `AuthSession` TTL. |
| `FACULTY_INVITE_CODE` | `env.ts`, `auth.service.ts` | Optional | Empty | Required only if self-service faculty signup should be enabled (compared constant-time). If unset, admins must provision faculty. |
| `ADMIN_PROVISION_SECRET` | `env.ts`, `auth.service.ts` | **Recommended** | Empty | Must be >= 12 chars to bootstrap the first admin via `/api/auth/bootstrap-admin` on an empty DB. |
| `EVIDENCE_STORAGE_DIR` | `evidence.storage.ts` | Optional | `<cwd>/storage/private-evidence` | Override path if a Render Persistent Disk is attached. |
| `REMINDER_INTERVAL_MINUTES` | `env.ts`, `reminder.engine.ts` | Optional | `15` | Deadline reminder poll interval (`>= 1` min). |
| `GEMINI_API_KEY`, `GEMINI_MODEL`, `OPENAI_API_KEY`, `OPENAI_MODEL` | `env.ts` | Optional | `gemini-1.5-flash` / `gpt-4o-mini` | Unused while `AI_PROVIDER=mock`. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | `env.ts` | Optional | Empty / `587` | In-app notifications continue working without SMTP. |

---

## 5. MongoDB Atlas Setup Requirements (`backend/src/config/db.ts`)
- **URI & Database Selection:** Include the target database name in the connection URI path (`mongodb+srv://<user>:<password>@<cluster>.mongodb.net/campusprojecthub?retryWrites=true&w=majority`). Mongoose reads the database directly from the URI (`mongoose.connection.name`) and creates collections/indexes automatically on first write.
- **Connection & Timeout:** Uses `strictQuery: true`, `10000ms` `serverSelectionTimeoutMS` and `connectTimeoutMS` in `production` (accommodating SRV + TLS handshakes during cold starts), and event listeners for `connected`, `reconnected`, `disconnected`, `error`.
- **Failure Handling:** Aborts startup (`DatabaseUnavailableError 503`) if Atlas is unreachable on boot, and fails runtime queries with `503 DATABASE_UNAVAILABLE`.
- **Atlas Network Access for Render:**
  - **Free tier (`plan: free`):** Render uses dynamic outbound IPs unless on paid plans/static IP lists, so Atlas **Network Access** requires either adding Render's published regional outbound CIDR blocks (if fixed) or `0.0.0.0/0` **strictly paired with TLS (`mongodb+srv://`) and a strong least-privilege `readWrite@campusprojecthub` DB user**.

---

## 6. Evidence Storage Risks (`backend/src/modules/activity-submissions/evidence.storage.ts`)
- **Where Stored:** Local disk via `fs.mkdir` + `fs.writeFile` under `EVIDENCE_STORAGE_DIR` (defaults to `backend/storage/private-evidence`).
- **Production / Free-Tier Risk (**WARNING**):** Render `plan: free` Web Services use an **ephemeral filesystem**. Any activity evidence, weekly report attachment, or final deliverable uploaded via Multer will **disappear** whenever Render sleeps (after 15 min idle), restarts, or redeploys—causing `404`/`500 ENOENT` when users later download previously uploaded files (even though metadata stays in MongoDB!).
- **Smallest Appropriate Solution:**
  - Free-tier functional evaluation works for non-upload workflows (auth, registration, teams, proposals, tasks, discussions, text schedules/weekly links, AI mock mentor), OR attach an external S3-compatible free-tier object store (e.g., Cloudflare R2 free 10 GB) before accepting durable production document uploads; otherwise Render Persistent Disk requires upgrading off the Free plan to a paid Web Service + Disk add-on.

---

## 7. Security Findings
- **Password & Auth (**PASS**):** Per-user random 16-byte salted `crypto.scryptSync` (64-byte derived key, `crypto.timingSafeEqual`), server-persisted `AuthSession` JTI checked on every request (`logout` revokes immediately; user deactivation revokes all sessions).
- **HTTP, Proxy & Rate Limiting (**PASS**):** Added `if (config.NODE_ENV === 'production') app.set('trust proxy', 1)` in `backend/src/app.ts` so `express-rate-limit` (`authRateLimiter` 30/15m, `aiRateLimiter` 60/10m) tracks real client IPs behind Render's proxy instead of throwing validation warnings or throttling all users together. Security headers (`nosniff`, `DENY`, `no-referrer`, `same-site`) and strict `CLIENT_URL` CORS verified.
- **Provisioning & Validation (**PASS**):** Self-registration rejects `admin` (`403`); faculty self-signup requires constant-time `FACULTY_INVITE_CODE`; evidence uploads enforce 10 MB cap + extension + MIME + magic-byte signature verification + path traversal protection; `errorHandler` masks unhandled `500` messages in production without printing secrets.

---

## 8. Test Results (Actual Exit Codes — Post-Final-Edit)
- `Set-Location backend; npx tsc --noEmit` → **`BE_TSC_EXIT=0`** (`0` errors)
- `Set-Location backend; npm run build` → **`BE_BUILD_EXIT=0`** (`dist/server.js` compiled cleanly)
- `Set-Location backend; npm test` → **`BE_TEST_EXIT=0`** (**`275/275` passed, `0` failed, `0` skipped** across `25` suites, including unauthenticated `200`/`503` `/health` & persistence tests)
- `npm run lint` → **`LINT_EXIT=0`** (`0` errors, `82` pre-existing warnings across `234` files)

---

## 9. Blocking Issues (`BLOCKER`)
1. **Uncommitted & Unpushed Backend Changes:** Although `render.yaml` (`7214334`) is on `origin/main`, 56 modified/untracked files containing the latest Milestone 1–5 backend code (`db.ts`, `app.ts`, `package.json`, `teams/`, `registrations/`, `workspace/`) are not yet committed/pushed to GitHub `main`.
2. **Missing Cloud Provisioning & Secrets:** Atlas `MONGODB_URI`, 32+ char `JWT_SECRET`, and Render Web Service have not yet been provisioned.

---

## 10. Exact Manual Steps Remaining for the User
1. **Commit & Push Code to `origin/main`:** Authenticate Git as `mohankumarhm8055-ui` and commit + push the verified workspace changes so Render builds the complete Milestones 1–5 codebase.
2. **Provision MongoDB Atlas (`M0` Free Tier):** Create cluster, create a `readWrite@campusprojecthub` DB user, configure Atlas Network Access (`0.0.0.0/0` for dynamic free Render egress or specific CIDRs), and copy the `mongodb+srv://...` URI.
3. **Create Render Web Service from `render.yaml`:** Connect `mohankumarhm8055-ui/-CapusProjectHub-` (`main`), supply `MONGODB_URI`, a 32+ character `JWT_SECRET`, `ADMIN_PROVISION_SECRET` (>= 12 chars), and optional `FACULTY_INVITE_CODE`.
4. **Verify Render `/health` (`200 ok`) & Bootstrap Admin**, then share the Render URL so `VITE_API_BASE_URL` can be set on existing Netlify site `cumpusprojecthub`.

---

## 11. Safe-to-Proceed Decision
- **Code & Configuration Readiness:** **SAFE TO PROCEED** once Step 1 (pushing all Milestone 1–5 backend files to GitHub `main`) and Steps 2–3 (Atlas URI + Render secrets) are completed.
- **Production File-Upload Caveat:** Safe for Render Free-tier launch and full academic lifecycle usage **provided** users understand that binary evidence files stored on Render Free local disk are non-durable across restarts unless Persistent Disk (paid) or S3/R2 object storage is configured.
