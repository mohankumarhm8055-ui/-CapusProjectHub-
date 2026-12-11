# CampusProjectHub — MongoDB Production Readiness Guide

**Status:** Ready for MongoDB Atlas provisioning (no cloud cluster created or Render service deployed yet; existing Netlify site untouched).  
**Workspace:** `D:\miniproject2.0`

---

## 1. Current Database Architecture
- **ODM & Connection Manager:** Mongoose `8.9.5` in `backend/src/config/db.ts` (`connectDatabase`, `disconnectDatabase`, `isMongoConnected`, `assertPersistenceAvailable`, `getDatabaseStatus`).
- **Mongoose Models & Collections (29 models across `backend/src/modules/`):**
  - **Auth:** `User`, `AuthSession` (TTL index on `expiresAt: { expireAfterSeconds: 0 }`)
  - **Repository & Audit:** `Project` (compound indexes on `{ collegeId, department, academicYear }`, `{ reviewStatus, verificationStatus }`, plus text/publication fields), `AuditLog` (`{ projectId, timestamp }`)
  - **Lifecycle & Workspace:** `ProjectTeam` (`{ 'members.studentId', status }`, `{ projectId, status }`), `AcademicProposal`, `CollegeTemplate`, `ProjectSchedule` (`{ assignedStudentIds, status }`, `{ facultyGuideId, status, updatedAt }`), `ScheduleTemplate`, `ScheduleTemplateVersion` (unique `{ templateId, version }`), `ScheduleChangeHistory`
  - **Execution & Reviews:** `ProjectTask` (`{ projectId, status }`, `dueDate`, `assignedTo`), `ProjectDiscussion` (`{ projectId, updatedAt }`), `ActivitySubmission`, `ActivitySubmissionRevision`, `EvidenceFileRecord`, `WeeklyProgressReport` (unique `{ scheduleId, weekNumber }`), `FinalProjectLifecycle`, `FinalDeliverableConfig`
  - **Notifications & Connections:** `Notification` (unique sparse `deduplicationKey`, `{ recipientId, cleared, createdAt }`), `ReminderPolicyConfig`, `UserNotificationPreferences`, `NotificationDispatchLog`, `ReminderJobRun`, `StudentProfile`, `Connection`, `MentorshipMessage`
  - **AI Mentor:** `Conversation`, `Message`, `AIMessageFeedback`, `AIComparisonSession`, `Evaluation`, `StudentLearningProfile`, `AIEvalRun`, `VoiceSession`

---

## 2. Production Readiness Findings
- **Fail-Closed Production Invariant (`db.ts`):** When `NODE_ENV === 'production'`, `isInMemoryFallbackAllowed()` always returns `false`, and `connectDatabase()` throws `DatabaseUnavailableError (503)` to abort startup if MongoDB is unreachable.
- **Health Check Behavior (`app.ts`):** Unauthenticated `GET /health` returns HTTP `200` (`status: "ok"`, `database.persistent: true`) when connected, and HTTP `503` (`status: "unavailable"`) when disconnected.
- **Atlas Cold-Start Timeout Fix Applied (`db.ts`):** Increased `serverSelectionTimeoutMS` and `connectTimeoutMS` from `3000ms` to `10000ms` when `NODE_ENV === 'production'` (retaining `3000ms` in dev/test) so MongoDB Atlas `mongodb+srv://` DNS + TLS handshakes succeed reliably from cold-starting Render instances.
- **Idempotent Startup Seeders (`server.ts`):** `seedRepository()`, `seedMentorProfiles()`, `seedCollegeTemplates()`, and `seedScheduleTemplates()` run cleanly on empty or existing databases without depending on local dev dumps.

---

## 3. Required Environment Variables (Names Only)
- `MONGODB_URI` — MongoDB Atlas `mongodb+srv://...` connection string (configured in Render Environment Dashboard, never committed)
- `NODE_ENV` — `production`
- `ALLOW_INMEMORY_FALLBACK` — `false`
- `JWT_SECRET` — 32+ character random secret (`validateSecurityConfig()` enforces)
- `CLIENT_URL` — `https://cumpusprojecthub.netlify.app`
- `AI_PROVIDER` — `mock`

---

## 4. MongoDB Atlas Setup Instructions
1. Create a **MongoDB Atlas** cluster (Free `M0` sandbox for initial staging/demo, or dedicated tier for production SLA).
2. Under **Database Access**, create a dedicated least-privilege database user (`readWrite` on the `campusprojecthub` database only — do not use admin/root credentials).
3. Under **Network Access**, add Render's outbound IP ranges (or `0.0.0.0/0` only if dynamic free-tier IPs are used, paired with strong database credentials and TLS).
4. Copy the Node.js driver connection string (`mongodb+srv://<user>:<password>@<cluster>.mongodb.net/campusprojecthub?retryWrites=true&w=majority`) into Render's `MONGODB_URI` secret.

---

## 5. Render Configuration Compatibility
Matches `render.yaml` (`rootDir: backend`, `buildCommand: npm ci --include=dev && npm run build`, `startCommand: npm start`, `healthCheckPath: /health`, `NODE_ENV=production`, `ALLOW_INMEMORY_FALLBACK=false`, `AI_PROVIDER=mock`).

---

## 6. Security Verification
- `.gitignore` excludes `.env` and `.env.*`; `git ls-files "*env*"` confirms zero credential files are tracked.
- Passwords use per-user salted `crypto.scryptSync` hashes (`auth.service.ts`).
- `errorHandler` sanitizes `CastError` (`400`), `11000` duplicate keys (`409`), and `500` details in production.

---

## 7. Test Results (Post-Final-Edit)
Command: `Set-Location backend; npx tsc --noEmit; .\node_modules\.bin\tsx.cmd --test src\tests\task15.security.persistence.test.ts src\tests\milestone2.lifecycle.test.ts src\tests\milestone3.workspace.test.ts`
- `BE_TSC_EXIT=0`
- `DB_TESTS_EXIT=0` — **`19/19` tests passed across `3` suites (`0` failed, `0` skipped)**:
  - `milestone2.lifecycle.test.ts`: `6/6` passed (including reconnect persistence & guide-reassignment rollback)
  - `milestone3.workspace.test.ts`: `4/4` passed (including reconnect persistence)
  - `task15.security.persistence.test.ts`: `9/9` passed (including `503 DATABASE_UNAVAILABLE` fail-closed guard, reconnect recovery, and server restart persistence)

---

## 8. Remaining Blockers & Exact Next Deployment Steps
- **Blockers:** Awaiting user-provisioned MongoDB Atlas `MONGODB_URI`, 32+ char `JWT_SECRET`, and Render Web Service creation.
- **Next Steps:**
  1. Provision MongoDB Atlas `M0` cluster and database user.
  2. Create the Render Web Service from `render.yaml` with `MONGODB_URI` and `JWT_SECRET` set in Render's Environment tab.
  3. Verify `GET https://<render-service>.onrender.com/health` returns `200` (`status: "ok"`).
  4. Set `VITE_API_BASE_URL` on Netlify (`cumpusprojecthub`) and deploy + run Playwright verification against the live URLs.
