# CampusProjectHub — Phase 10 Final Teacher Evaluation Packet

**Workspace:** `D:\miniproject2.0`  
**Git Branch / HEAD:** `main` @ `2de2109` (no commits, pushes, cloud deployments, or application code changes performed in Phase 10)  
**Verified Baseline:** `34/34` backend suites (`304/304` tests passing), Playwright Chromium multi-viewport E2E passing, all frontend & backend builds passing  
**Evaluation Status:** **`PENDING_TEACHER_EVALUATION`** *(No academic approval has been granted yet; feedback fields below await live evaluation.)*

---

## 1. Presentation Outline (16-Slide Evaluation Deck)

| Slide | Section Title | Key Presentation Talking Points (Backed by Codebase) | Suggested Visual / Evidence Cue |
| :-: | :--- | :--- | :--- |
| **1** | **Introduction** | **CampusProjectHub** bridges academic project management and cross-batch institutional memory across four roles: Students, Faculty/Guides, Administrators, and Public Repository Visitors. Built on React `19.3`, Express `4.21`, TypeScript, and MongoDB/Mongoose (`44` schemas across `16` backend modules). | Title banner + landing hero screenshot & role matrix diagram |
| **2** | **Problem Statement** | Engineering capstones fail after graduation due to: (1) undocumented setups and missing environment identifiers, (2) "works on author's laptop" illusion, (3) single binary pass/fail grading hiding whether baseline setup or a new feature broke, and (4) self-evaluation bias without independent reproducibility verification. | 4-pillar problem diagram |
| **3** | **Existing System** | Conventional workflows rely on three fragmented patterns: institutional PDF/form portals (no build verification), standalone GitHub + generic issue trackers (unlinked from college guide rules or student objectives), and static searchable catalogs of past abstracts. | Comparison summary table |
| **4** | **Research Gap** | Existing systems stop at **project submission & archival**. None connect early approved objectives to implementation evidence, guard setup handovers against leaked credentials, require an authorized disjoint fresh student team to verify clean-room buildability under conflict-free faculty supervision, or separate baseline reproduction from modification results. | Gap diagram connecting Delivery -> Continuity -> Reproduction |
| **5** | **Proposed System** | Extends an end-to-end academic project lifecycle workspace (`Projects & Teams`, `Registrations`, `Schedules`, `Activity Tracker`, `Weekly Reports`, `Final Completion`) with two embedded engines: **Project Intelligence & Evidence Verification (`backend/src/modules/intelligence/`)** and **Project Continuity & Reproduction Engine (`backend/src/modules/continuity/`)**. | Ecosystem overview flowchart |
| **6** | **System Architecture** | Decoupled 3-tier architecture: (1) **React + Vite SPA** (`src/App.tsx`, lazy routes, `ProtectedRoute`, `AppShell`), (2) **Express REST API** (`app.ts`: strict CORS, security headers, rate limiters, Bearer JWT + persisted `AuthSession`, RBAC), and (3) **MongoDB** (`server.ts`, `ensureContinuityIndexes()`, fail-closed `ALLOW_INMEMORY_FALLBACK=false`, `AuditLog`). | Architecture flowchart showing Client <-> Express Middleware/Modules <-> MongoDB |
| **7** | **Technology Stack** | **Frontend:** React `^19.3.1`, React Router `^7.18.5`, Tailwind CSS `^4.3.5`, Framer Motion `^14.10.1`, Vite `^8.3.6`, TypeScript `~7.0.2`, Oxlint `^1.90.0`. **Backend:** Node.js `>=20`, Express `^4.21.2`, Mongoose `^8.9.5`, Zod `^3.24.1`, `jsonwebtoken` `^9.0.2`, `multer` `^2.1.1`, `express-rate-limit` `^7.5.0`, `pdfkit` `^0.20.2`, `docx` `^9.15.3`. **Target Hosting:** Netlify SPA + Render Free + MongoDB Atlas. | Stack table (`package.json` & `backend/package.json`) |
| **8** | **Major Modules** | `16` backend modules spanning Auth, Teams (`<= 4` members + partial unique index), Registrations & Proposals, Schedules, Activity Submissions, Weekly Reports, Workspace (`10` tabs), Intelligence, Continuity, Faculty Review, Final Lifecycle, Repository Search/Audit, Connections, Notifications, and AI Mentor. | Backend 16-module grid + `AppShell` sidebar screenshot |
| **9** | **Evidence Verification Engine** | Connects workspace deliverables, objectives, GitHub/deployment URLs, and uploaded artifacts (`evidence.storage.ts`: 10MB/5-file limit, magic-byte MIME validation, SHA-256 digests). Executes SSRF-safe HTTP/DNS checks (`ssrfSafeVerifier.ts`: blocks loopback, RFC1918, metadata IPs, restricted IPv6) and produces deterministic consistency findings (`ProjectIntelligencePanel`). | Screenshot of `Intelligence & Evidence` Cross-Stage Consistency Matrix |
| **10** | **Fresh-Team Reproduction Challenge** | 8-step workflow (`/reproductions`) where an independent published-project challenger team (`assertChallengerTeamDisjointFromTargetProject`) follows Team A's sanitized `ProjectKnowledgePassport` across Setup, Config, Startup, Testing, Step 6 Scope Proposal, Step 7 Implementation (including honest `FAIL` tracking), and Step 8 Review Report. | Sequence flow: Team A Publishes -> Team B Claims -> Steps 1–5 -> Mod Gate -> Step 7 |
| **11** | **Independent Faculty Evaluation** | Prevents conflict of interest: original project guide (`originalProjectGuideId`) is restricted to read-only context notes (`Original Project Guide Mode`) and receives `403 ORIGINAL_GUIDE_APPROVAL_FORBIDDEN` on approvals; Admin assigns an unconflicted supervisor (`409 CONFLICTING_ORIGINAL_GUIDE_ASSIGNMENT` guard); independent faculty records Baseline `reproductionOutcome` separately from `modificationOutcome`. | Screenshot comparing Original Guide UI vs Independent Supervisor Step 8 form |
| **12** | **Testing and Results** | Executed cleanly after the last code edit (Phase 7): **Oxlint** (`0` errors, `91` warnings on `271` files), **TypeScript** (`0` errors across frontend `app`, `node`, & backend), **Vite build** (`2581` modules in `1.33s`), **`34/34` sequential backend test suites (`304/304` passing, `0` failed, `0` skipped, `0` unexecuted)**, and **Playwright Chromium** across Desktop/Tablet/Mobile & `11` routes (`0` page/console/5xx errors). | Test execution scorecard + Chromium 3-viewport summary |
| **13** | **Innovation and Contributions** | Five verified platform contributions: (1) Disjoint Fresh-Team Reproduction Challenge, (2) Conflict-of-Interest Faculty Supervision Isolation, (3) Independent Baseline vs. Modification Outcome Accounting, (4) Secret-Safe Knowledge Passport Key Validator (`validateEnvVariableKeys`), and (5) Privacy-Scrubbed Public Continuity Dossier (`PublicContinuityDossierSection`). | Summary callout of 5 original architectural contributions |
| **14** | **Limitations** | Documented transparently: (1) Untrusted student repositories are never auto-executed inside backend containers (guided clean-room manual steps + SSRF/file checks instead), (2) AI Mentor defaults to `mock` provider unless external API keys are set (`Simulated Mock AI (Not Live LLM)` badge), (3) Render Free local uploads require `EVIDENCE_STORAGE_DIR` persistent storage across restarts, (4) SMTP email optional, and (5) Windows shared-DB backend tests require sequential execution. | Honest Engineering Scope & Constraints table |
| **15** | **Future Scope** | (1) Ephemeral sandboxed CI/container runner outside API web process for optional automated smoke runs, (2) Signed external object storage (S3/R2) for `evidence.storage.ts`, (3) Managed live Gemini/OpenAI quotas, (4) Institutional SSO/OIDC domain login, and (5) Longitudinal department reproduction analytics. | 5-point roadmap |
| **16** | **Conclusion** | CampusProjectHub transforms semester project portals from passive form archives into an accountable, privacy-preserving engineering handover platform verified by `304/304` automated tests and full end-to-end Playwright verification. | Live demo launch cue & Q&A invitation |

---

## 2. Live Demonstration Readiness (Mapped to `TEACHER_DEMO_SCRIPT.md`)

Full timing scripts (`5`-minute & `10`-minute), account provisioning details, recovery playbook, and `10`-screenshot checklist remain preserved intact in [TEACHER_DEMO_SCRIPT.md](file:///d:/miniproject2.0/docs/milestones/TEACHER_DEMO_SCRIPT.md).

### Pre-Demo System Verification State
- **Compiled Backend (`backend/dist/server.js`):** Present and verified (`npm run build` exit `0`).
- **Compiled Frontend (`dist/index.html`):** Present and verified (`2581` modules, exit `0`).
- **Local MongoDB (`127.0.0.1:27017`):** Verified reachable (`MONGO_27017_OPEN=True`).
- **Account Safety:** Zero hardcoded demo passwords in source. Use disposable local accounts provisioned via `/signup`, `POST /api/auth/bootstrap-admin`, and `/admin` (`POST /api/auth/admin/users`) as documented in [TEACHER_DEMO_SCRIPT.md](file:///d:/miniproject2.0/docs/milestones/TEACHER_DEMO_SCRIPT.md).

### Required 8 Evaluation Workflows — Verified Execution Mapping

| # | Evaluation Workflow | Frontend Route & UI Path | Backend API & Safeguards | Persistent Storage & Audit Evidence |
| :-: | :--- | :--- | :--- | :--- |
| **1** | **Student Registration** | `/signup` (role `student`), `/signin`, `/project-registration` (`Projects & Teams`) | `POST /api/auth/register` (`scryptSync` + per-user random salt + `AuthSession` JWT), `POST /api/teams` (`<= 4` cap, `uniq_active_project_team` partial unique index) | `User`, `AuthSession`, `ProjectTeam`, `AuditLog` (`TEAM_CREATED`) |
| **2** | **Project Submission** | `/project-registration` -> Draft & Submit; `/workspace/:id` -> `/final-completion` (`Final Submission`) | `POST /api/registrations`, `POST /api/registrations/:projectId/submit`, `POST /api/final-lifecycle/...` | `Project`, `AcademicProposal`, `FinalProjectLifecycle`, `AuditLog` (`SUBMITTED_TO_FACULTY`) |
| **3** | **Faculty Verification** | `/faculty-review`, `/workspace/:id?tab=continuity` (`A. Traceability`, `B. Decisions`, `C. Knowledge Passport`, `D. Module Understanding`), `/faculty-final-review` | `requireRole('faculty', 'admin')` + assigned guide check; `POST /api/continuity/projects/:projectId/traceability/:key/review`, `.../decisions/:id/review`, `.../passport/review`, `.../understanding/:id/review` | `RequirementTraceability`, `EngineeringDecision`, `ProjectKnowledgePassport`, `ModuleUnderstandingRecord`, `AuditLog` (`DECISION_REVIEWED`, etc.) |
| **4** | **Evidence Collection** | `/workspace/:id` -> `Resources & Dev` & `Intelligence & Evidence` (`ProjectIntelligencePanel`) | `POST /api/intelligence/projects/:projectId/evidence`, `POST .../verify` (`ssrfSafeVerifier.ts` DNS + private-IP check), `multer.memoryStorage()` magic-byte + SHA-256 (`evidence.storage.ts`) | `ProjectEvidenceRecord`, `EvidenceVerificationAttempt`, `EvidenceFileRecord`, `AuditLog` (`EVIDENCE_SUBMITTED`, `EVIDENCE_VERIFIED`) |
| **5** | **Fresh-Team Reproduction** | `/explore-projects/:id` -> `Attempt Reproduction` -> `/reproductions` (`Start Challenge`, Tabs `1. Understand` to `5. Testing`) | `POST /api/continuity/reproductions` (`PROJECT_NOT_PUBLISHED_FOR_CONTINUITY`, `assertChallengerTeamDisjointFromTargetProject`), `POST /api/continuity/reproductions/:challengeId/steps` | `ReproductionChallenge`, `AuditLog` (`REPRODUCTION_STARTED`, `REPRODUCTION_STEP_RECORDED`) |
| **6** | **Modification Failure Detection** | `/reproductions/:id` -> `6. Mod Proposal` -> Independent Supervisor `Approve Modification Scope` -> `7. Mod Impl` (`FAIL` + blocker evidence) -> `8. Submit & Review` | `POST .../modification-proposal`, `POST .../modification-review`, Step 7 PASS lock unless `approvalStatus === 'APPROVED'`, `buildHonestReproductionReport()` | Updates `ReproductionChallenge` keeping `reproductionOutcome: 'REPRODUCED'` and `modificationOutcome: 'FAILED'` |
| **7** | **Independent Faculty Assessment** | Original Guide `/reproductions/:id` (`Original Project Guide Mode`) vs Admin (`/reproductions` -> `Assign Independent Supervisor`) vs Independent Supervisor (`Step 8` final form) | `403 ORIGINAL_GUIDE_APPROVAL_FORBIDDEN`, `409 CONFLICTING_ORIGINAL_GUIDE_ASSIGNMENT`, `POST .../assign-supervisor` (`admin`), `POST .../review`, `scrubChallengeForViewer()` | Updates `ReproductionChallenge`, preserves scrubbed `internalSupervisorNotes`, logs `REPRODUCTION_SUPERVISOR_ASSIGNED` & `REPRODUCTION_REVIEWED` |
| **8** | **Public Continuity Dossier** | Signed-out `/explore-projects` & `/explore-projects/:projectId` (`PublicContinuityDossierSection`) | Unauthenticated `GET /api/continuity/public/projects/:projectId` + `sanitizeContinuityForPublicDossier()` | Publishes only verified `Project` / Passport / `isPublicEligible` ADRs / anonymized reproduction outcomes; strips emails, USNs, drafts & internal notes |

---

## 3. 30 Teacher Viva Questions & Honest Technical Answers

### Core Problem, Innovation & Continuity Concepts (Q1–Q10)

**Q1. Why did you select this project?**  
*Answer:* Engineering college projects regularly disappear once final semester marks are entered: source links break, environment setups go undocumented, and junior cohorts repeat topics blindly. We extended CampusProjectHub so completed projects produce verifiable setup Passports, decision memory, and an independent **Fresh-Team Reproduction Challenge** proving another team can actually run and build upon the work.

**Q2. What is the exact research gap this project addresses?**  
*Answer:* Conventional academic portals stop at proposal forms, faculty sign-off, and archival file uploads, whereas GitHub repositories host unvalidated code and informal READMEs. The gap is **verified cross-cohort continuity**—connecting approved proposal objectives deterministically to evidence, validating handover runbooks against leaked secrets, and measuring clean-room reproducibility and follow-on extensibility under conflict-free faculty supervision.

**Q3. How is CampusProjectHub different from GitHub?**  
*Answer:* GitHub manages source code version control and pull requests, without modeling college team limits (`<= 4`), guide allocations, semester milestones, proposal objectives, or independent academic grading isolation. CampusProjectHub integrates with GitHub repository URLs (checking accessibility via SSRF-safe probes) while adding objective traceability, secret-free Knowledge Passports, private individual student module understanding checks, and conflict-free Fresh-Team Reproduction grading.

**Q4. What is Continuity Intelligence in your system?**  
*Answer:* Continuity Intelligence is the combination of our `intelligence` and `continuity` backend engines. It tracks five linked layers across a project's lifecycle: (1) deterministic consistency checks across objectives, tasks, deployments, and SHA-256 artifacts; (2) Requirement Traceability Matrix; (3) Architectural Decision Records (`EngineeringDecision`); (4) secret-checked `ProjectKnowledgePassport`; and (5) `ModuleUnderstandingRecord` plus empirical `ReproductionChallenge` reports aggregated honestly without invented scores.

**Q5. How does the Evidence Verification Engine work?**  
*Answer:* When students submit GitHub, frontend, backend URLs, or deliverable files (`ProjectEvidenceRecord`), URLs pass through `ssrfSafeVerifier.ts` (validating syntax and DNS-resolved public IPs before probing HTTP availability/health) and uploaded files pass through `evidence.storage.ts` (`multer.memoryStorage()`, extension/MIME/magic-byte check for PDF/DOCX/PNG/JPEG/WEBP up to 10MB, and SHA-256 checksum). Faculty then review and finalize verification, recording every step in `AuditLog`.

**Q6. How do you prevent self-evaluation and guide bias during reproduction verification?**  
*Answer:* First, `assertChallengerTeamDisjointFromTargetProject` in `continuity.guards.ts` rejects any challenger team whose owner, members, or guide overlap with the target project's team or guide. Second, `originalProjectGuideId` cannot approve Step 6 modifications or Step 8 final verdicts (`403 ORIGINAL_GUIDE_APPROVAL_FORBIDDEN`), cannot be assigned by an Admin (`409 CONFLICTING_ORIGINAL_GUIDE_ASSIGNMENT`), and sees only read-only `"Original Project Guide Mode"` controls in UI to post context notes.

**Q7. How do you protect sensitive information (credentials, PII, and internal remarks)?**  
*Answer:* Across three boundaries: (1) `validateEnvVariableKeys` in `continuity.validators.ts` allows only uppercase env variable names (`MONGODB_URI`, `PORT`) and rejects `=`, URLs, whitespace, JWT headers (`eyJ`), PEM headers, or API token prefixes (`SECRET_OR_VALUE_IN_ENV_KEY`); (2) `sanitizeContinuityForPublicDossier` and public repository controllers strip student emails, USNs, owner IDs, unpublished drafts, and `ModuleUnderstandingRecord`s; and (3) `scrubDecisionForActor`, `scrubPassportForActor`, and `scrubChallengeForViewer` strip `internalFacultyNotes`, `internalFacultyRemarks`, and `internalSupervisorNotes` from unauthorized viewers.

**Q8. How is the complete system tested?**  
*Answer:* Every post-edit verification runs five static/build gates (`oxlint --quiet`, `tsc` app, `tsc` node, Vite client bundle, and backend `tsc`), **all `34/34` backend `node:test` integration/unit suites sequentially (`304/304` tests passing against real local MongoDB)**, and isolated **Playwright Chromium E2E** verification across Desktop (`1440x900`), Tablet (`768x1024`), and Mobile (`390x844`) covering `11` routes (`0` console/page/5xx errors).

**Q9. What are the honest limitations of the current implementation?**  
*Answer:* (1) Untrusted student repositories are intentionally **not** auto-executed inside Render containers; setup and test steps are documented clean-room manual workflows checked by challenger teams and independent faculty. (2) AI Mentor defaults to `mock` mode (`AI_PROVIDER=mock`) unless external Gemini/OpenAI credentials are configured, disclosed transparently in the UI. (3) Local filesystem evidence uploads require a persistent `EVIDENCE_STORAGE_DIR` mount across Render Free restarts. (4) Email delivery via SMTP is optional (in-app notifications always work).

**Q10. What is your genuine architectural and engineering contribution beyond a CRUD template?**  
*Answer:* Beyond CRUD forms, the primary contributions are: cross-stage Project Intelligence consistency diagnostics with SSRF-safe HTTP probing, the decoupled `reproductionOutcome` vs. `modificationOutcome` state machine in `ReproductionChallenge`, DB-backed conflict-of-interest & disjoint-team guards, secret-pattern blocking on Knowledge Passports, and privacy-scrubbed public handover dossiers backed by immutable audit logs.

---

### React & Frontend Engineering (Q11–Q14)

**Q11. How does your React architecture handle bundle performance and route loading?**  
*Answer:* In `src/App.tsx`, page modules (`DashboardPage`, `ProjectWorkspacePage`, `ReproductionChallengesPage`, `AdminPortalPage`, `AIMentorPage`, `ExploreProjectsPage`, etc.) are split via `React.lazy(...)` wrapped in `<Suspense>`, keeping landing render lightweight while Vite `8.3` produces chunked production bundles (`vite build` chunks vendor React, Router, Motion, and Lucide separately).

**Q12. How does `ProtectedRoute` work in React, and why isn't frontend route hiding relied on for security?**  
*Answer:* `src/components/auth/ProtectedRoute.tsx` checks cached Bearer tokens against `GET /api/auth/me` via `authService.verifySession()` (with a `60_000ms` cache TTL) and redirects unauthenticated callers to `/signin`. However, client checks are strictly UX navigation guards—every protected backend route runs Express `authenticate`, `requireRole(...)`, and resource-ownership guards independently on the server.

**Q13. How does the frontend handle missing network/CDN assets cleanly without visual breakage?**  
*Answer:* `AppShell.tsx` manages responsive sidebar collapse/mobile drawers cleanly across `1440px`, `768px`, and `390px`, while `ExploreProjectsPage.tsx` and cards use deterministic SVG visual fallback helpers (`getProjectCoverFallback`, `getAvatarFallback` in `src/utils/`) so offline Google Fonts or external image blocks never trigger broken image icons or layout overflow.

**Q14. Why does `ProjectWorkspacePage` organize `Tasks`, `Intelligence`, and `Continuity` inside one shared workspace?**  
*Answer:* Combining `OVERVIEW`, Kanban `TASKS`, `MILESTONES`, `DISCUSSIONS`, `RESOURCES & DEV`, `INTELLIGENCE`, and `CONTINUITY (A–E)` over one unified `WorkspaceBundle` keeps requirement traceability (`RequirementTraceability`), development URLs, evidence records, and ADRs anchored to the same authoritative `projectId` rather than duplicating separate mini-apps.

---

### Node.js, Express & REST API Design (Q15–Q18)

**Q15. How is the Express backend modularized?**  
*Answer:* `backend/src/app.ts` mounts `16` domain feature routers (`/api/auth`, `/api/ai`, `/api/repository`, `/api/proposals`, `/api/connections`, `/api/schedules`, `/api/teams`, `/api/registrations`, `/api/workspace`, `/api/intelligence`, `/api/continuity`, `/api/activity-submissions`, `/api/weekly-reports`, `/api/notifications`, `/api/faculty-review`, `/api/final-lifecycle`), alongside an unauthenticated `/health` endpoint reporting database connectivity (`200` persistent / `503` unavailable) and a centralized `errorHandler`.

**Q16. Why is `/api/ai/voice/transcribe` mounted before the global JSON body parser in `app.ts`?**  
*Answer:* General API endpoints enforce a tight `2mb` `express.json({ limit: '2mb' })` payload cap to limit abuse/memory pressure, whereas base64 audio payloads require up to `10mb`. In `app.ts:72`, `/api/ai/voice/transcribe` executes `authenticate` **before** `express.json({ limit: '10mb' })`, ensuring unauthenticated attackers receive HTTP `401` before any 10MB body is parsed or buffered.

**Q17. What Express HTTP security headers, CORS rules, and rate limits are implemented?**  
*Answer:* `app.ts` disables `x-powered-by`, sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy: camera=(), geolocation=()`, and `Cross-Origin-Resource-Policy: same-site`, sets `trust proxy` to `1` in production, normalizes `CLIENT_URL` origins dynamically for `cors({ credentials: true })`, and applies `express-rate-limit` (`authRateLimiter`, `aiRateLimiter`, `broadcastRateLimiter`, `verificationRateLimiter` in `rateLimit.ts`).

**Q18. How does `server.ts` ensure clean startup ordering and graceful shutdown?**  
*Answer:* `backend/src/server.ts` first runs `validateSecurityConfig()` (aborting immediately in `production` if `JWT_SECRET` is weak/default `<32` chars or `ALLOW_INMEMORY_FALLBACK === 'true'`), connects MongoDB, runs `await ensureContinuityIndexes()`, seeds catalogs/templates, starts the reminder scheduler, binds `0.0.0.0:${PORT}`, and handles `SIGTERM`/`SIGINT` by stopping reminders, closing the HTTP server, and disconnecting MongoDB.

---

### MongoDB & Mongoose Architecture (Q19–Q22)

**Q19. Why are `44` Mongoose models used, and why did you preserve string identifiers alongside MongoDB ObjectIds?**  
*Answer:* The existing repository stored user and project foreign references (e.g., `projectId`, `uploadedBy`, `teamId`, `facultyGuide.facultyId`) as trimmed string IDs across older modules. Preserving string identifiers avoided destructive migrations across seeded historical project records while enabling clean relational integrity through service checks and `44` domain-focused schemas.

**Q20. How do partial unique indexes prevent race conditions in teams and reproduction challenges?**  
*Answer:* In `team.model.ts`, `ProjectTeamSchema` defines partial unique index `uniq_active_project_team` on `{ projectId: 1 }` filtered by `{ status: { $in: ['ACTIVE', 'LOCKED'] } }`—allowing a project to recreate a team only if the previous team is `DISBANDED`, while mapping MongoDB `11000` duplicate errors directly to HTTP `409 TEAM_ALREADY_EXISTS`. Similarly, `ReproductionChallengeSchema` uses a partial unique index to block concurrent duplicate active challenges on `{ targetProjectId, challengerTeamId }`.

**Q21. How does `ensureContinuityIndexes()` behave when custom database indexes already exist?**  
*Answer:* During startup, `ensureContinuityIndexes()` reconciles indexes across all 5 continuity collections without dropping non-continuity user indexes (explicitly verified in `continuity.phase2.integration.test.ts` test #7 using a custom `custom_non_continuity_idx` index that remains preserved).

**Q22. What happens on partial failure during faculty guide reassignment, or if MongoDB goes down in production?**  
*Answer:* `registration.service.ts` tracks linked state across Project, Proposal, Team, and Schedule records and rolls back prior updates if a downstream write (such as `ProjectScheduleRepository.update`) throws an error (verified in `milestone2.lifecycle.test.ts` test #6). In production (`NODE_ENV=production`), `ALLOW_INMEMORY_FALLBACK` is forced `false`; database loss rejects protected persistence operations and flips `/health` to HTTP `503`.

---

### Authentication, Security & Integrity Controls (Q23–Q27)

**Q23. How does user authentication work, and how are stolen tokens invalidated on logout?**  
*Answer:* Passwords are hashed using Node's `crypto.scryptSync` (`64`-byte derived key) with a random `16`-byte salt per user and verified via `crypto.timingSafeEqual`. Sign-in creates a persisted `AuthSession` document containing a unique `jti` stored inside the JWT (`auth.service.ts`). Every authenticated request verifies both the JWT signature **and** checks `SessionRepository.findActiveByJti(decoded.jti)` plus `user.isActive`, so `/logout` immediately revokes the session token server-side (`SESSION_REVOKED`).

**Q24. How do you prevent students from registering themselves as Faculty or Admin?**  
*Answer:* In `auth.service.ts`, requesting `role: 'admin'` on `/api/auth/register` unconditionally throws `403 ADMIN_SELF_REGISTRATION_FORBIDDEN`. Requesting `role: 'faculty'` requires a constant-time match against `FACULTY_INVITE_CODE` (returning `403 FACULTY_REGISTRATION_CONTROLLED` or `INVALID_FACULTY_INVITE_CODE` if missing/wrong). Admins bootstrap once via `ADMIN_PROVISION_SECRET` on `/api/auth/bootstrap-admin` or provision accounts authenticated via `/api/auth/admin/users`.

**Q25. How do you stop SSRF attacks when probing student-submitted GitHub or deployment URLs?**  
*Answer:* `ssrfSafeVerifier.ts` restricts protocols strictly to `http:`/`https:`, allows only standard web ports (`80`, `443`, `8080`, `8443`), rejects embedded credentials and localhost/cloud metadata hostnames (`169.254.169.254`, `metadata.google.internal`), resolves DNS records first, and blocks every RFC1918, loopback, CGNAT, link-local, or private IPv6 (`fc00::/7`, `fe80::/10`, `::1`) address before making an outbound request, under `verificationRateLimiter` (`30` probes per 10 min).

**Q26. How are uploaded project documents secured against malicious file spoofing?**  
*Answer:* `evidence.storage.ts` uses in-memory buffering (`multer.memoryStorage()`, 10MB/5 files), validates extensions strictly (`.pdf`, `.docx`, `.png`, `.jpg`, `.jpeg`, `.webp`), checks binary **magic bytes** (`%PDF-`, PNG/JPEG/WEBP signatures, DOCX PK header), saves outside public web roots under `getPrivateEvidenceStorageRoot()` (`EVIDENCE_STORAGE_DIR`), hashes contents with SHA-256, and serves downloads strictly via authenticated authorization checks.

**Q27. What recent security discrepancies were discovered and patched in Phase 7?**  
*Answer:* Phase 7 closed three verified edge cases: (1) `getAuditTrail` in `repository.controller.ts` now returns `404` for non-admin queries on non-existent/orphaned `projectId`s instead of bypassing ownership checks; (2) `listReproductionChallenges` in `continuity.service.ts` now batch-loads live `targetProject` records so post-creation guide reassignments consistently scrub `internalSupervisorNotes` in listings; and (3) `ProjectTeamSchema` gained the partial unique index `uniq_active_project_team` mapped to HTTP `409`.

---

### AI Mentor, Testing & Deployment Architecture (Q28–Q30)

**Q28. How does the AI Project Mentor work without paid API keys, and is it honest about mock mode?**  
*Answer:* `backend/src/config/env.ts` supports `AI_PROVIDER=mock | gemini | openai`, defaulting to `mock`. In mock mode, AI endpoints generate structured contextual guidance grounded in the `23`-file knowledge base (`docs/ai-mentor/knowledge/`) and project context without external API charges, while `/ai-mentor` visibly renders a **`Simulated Mock AI (Not Live LLM)`** disclosure banner (`AIMentorPage` / verified in Playwright E2E).

**Q29. Why do backend tests run sequentially on Windows rather than using a parallel wildcard command?**  
*Answer:* The `34` suites under `backend/src/tests/*.test.ts` use `node:test` integration tests that connect to local MongoDB, execute `dropDatabase()`, initialize indexes, and spin up HTTP test servers. Launching all files simultaneously via wildcard (`src/tests/*.test.ts`) causes cross-process database drop/index contention and hangs on Windows; executing all `34` files sequentially via `.\node_modules\.bin\tsx.cmd --test --test-reporter=tap` eliminates contention and reliably passes `304/304` tests.

**Q30. How is the application deployed across Netlify, Render, and MongoDB Atlas, and what free-tier trade-offs exist?**  
*Answer:* `netlify.toml` builds the React/Vite static bundle (`dist/`) with SPA `200` fallback routing, pointing `VITE_API_BASE_URL` to Render (`https://campusprojecthub-backend.onrender.com`). `render.yaml` deploys the `backend/` root directory on Render Free (`npm ci --include=dev && npm run build`, `npm start`, `healthCheckPath: /health`) connected to MongoDB Atlas (`MONGODB_URI`, `sync: false`). Key free-tier trade-offs are Render cold-start spin-down delays and ephemeral container local disk storage unless `EVIDENCE_STORAGE_DIR` points to a persistent disk or external object store.

---

## 4. Phase 10 Evaluation Tracking & Teacher Feedback Record

### A. Pre-Evaluation Readiness Matrix

| Track | Verification Basis | Current Status | Notes |
| :--- | :--- | :---: | :--- |
| **Presentation Readiness** | Complete 16-slide outline above mapped to verified architecture & metrics | **READY** | Covers all required headings (`1–16`) transparently |
| **Live Demo Readiness** | [TEACHER_DEMO_SCRIPT.md](file:///d:/miniproject2.0/docs/milestones/TEACHER_DEMO_SCRIPT.md), compiled `backend/dist/server.js` + `dist/`, MongoDB `:27017` open | **READY** | Pre-seed Project A & Team B before session for smooth `5`/`10`-min flow |
| **Viva Preparation** | `30` grounded academic & full-stack technical Q&As above | **READY** | Zero unverified claims; honest disclosure of mock AI & manual repo execution |
| **Repository & Code Stability** | Phase 7 builds (`0` errors), `34/34` suites (`304/304` pass), Playwright Chromium passed | **READY** | Zero application edits introduced in Phase 8 or Phase 10 |

---

### B. Academic Evaluation & Acceptance Record *(To Be Completed Live)*

> **Acceptance Status:** **`PENDING TEACHER EVALUATION`** *(Not yet reviewed or accepted by faculty evaluator.)*

| Field | Recorded Value |
| :--- | :--- |
| **Evaluator Name & Designation** | `_Pending live evaluation_` |
| **Evaluation Date** | `_Pending live evaluation_` |
| **Demonstration Format Used** | `[ ] 5-Min Executive Script` / `[ ] 10-Min Detailed Script` / `[ ] Live Q&A Only` |
| **Final Evaluation Verdict** | `[ ] Approved` / `[ ] Approved with Minor Corrections` / `[ ] Re-Demonstration Required` (**Currently Pending**) |

#### Teacher Rubric Checklist (Live Session)
- `[ ]` **1. Student Registration & Team Formation:** Team limits (`<= 4`), role auth, and project creation demonstrated cleanly.
- `[ ]` **2. Project Submission & Faculty Review:** Proposal/lifecycle state flow and guide review verified.
- `[ ]` **3. Evidence Collection Engine:** External link SSRF probe / consistency matrix / file digest checks verified.
- `[ ]` **4. Continuity Workspace (A–E):** Traceability, ADRs, secret-free Knowledge Passport, and Verification Report demonstrated.
- `[ ]` **5. Fresh-Team Reproduction Challenge:** Clean-room Steps `1–5` recorded by disjoint challenger Team B.
- `[ ]` **6. Honest Modification Failure Detection:** Step `6` approval gate + Step `7` `FAIL` preserved separately from passing baseline reproduction.
- `[ ]` **7. Independent Faculty Assessment:** Original guide blocked cleanly (`403` / read-only UI); independent faculty evaluates both outcomes.
- `[ ]` **8. Sanitized Public Continuity Dossier:** Public view renders Passport, public ADRs, and reproduction summary with zero leaked PII or private remarks.

#### Evaluator Feedback Notes
- **Observed Strengths:** `_To be recorded during evaluation_`
- **Concerns / Viva Observations:** `_To be recorded during evaluation_`

---

### C. Required Corrections Tracker

#### 1. Pre-Identified Non-Blocking Advisories (Already Disclosed Before Evaluation)
- **Hygiene Advisory (Rule-Preserved Pending Approval):** Untracked [debug.log](file:///d:/miniproject2.0/debug.log) (`32,496` bytes Chromium GPU/DNS log) and `64` modified + `28` untracked workspace entries await user-approved Git cleanup/commit.
- **Doc Sync Advisory (Rule-Preserved Pending Approval):** Root [README.md](file:///d:/miniproject2.0/README.md) reflects Milestone 0 early status and should be refreshed cleanly alongside final Git synchronization when approved.
- **Lint Warnings (Non-Blocking):** `oxlint --quiet` reports `91` non-fatal warnings (`0` errors) across `271` files.

#### 2. Teacher-Requested Corrections *(Populated Only After Live Evaluation)*

| # | Requested Change / Issue Raised by Evaluator | Priority | Owner | Target Resolution Status |
| :-: | :--- | :-: | :--- | :---: |
| `1` | `_None recorded yet — awaiting live teacher evaluation._` | `—` | `—` | `PENDING_EVALUATION` |
