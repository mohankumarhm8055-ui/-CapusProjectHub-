# CampusProjectHub — Milestone 0: Foundation Stabilization, Existing-System Audit & Architecture

**Audit Date:** 2026-12-10  
**Workspace:** `D:\miniproject2.0`  
**Milestone Scope:** Audit-first baseline verification, stabilization assessment, and target architecture design (no source code, database schemas, or existing user modifications altered).

---

## 1. Executive Summary

CampusProjectHub is a React + TypeScript + Vite SPA paired with a Node.js + Express + TypeScript + MongoDB (Mongoose) modular backend. Direct codebase inspection and live verification prove that the platform is significantly further developed than documented in `docs/ai-mentor/knowledge/implementation-status.md`, yet suffers from structural integration gaps between its AI/Proposal planning tools, its faculty-driven Project Management pipeline, and missing Student/Admin entry points.

### Key Metrics & Verification Outcomes
- **Overall Platform Completion:** **70.3%** (`22.5 / 32.0` weighted capabilities across Auth, Repository, Student PM, Faculty PM, Admin PM, and AI Mentor).
- **Project Repository Module:** **87.5%** — Core search, 33-field dossiers, Jaccard/n-gram similarity engine, contact masking, and faculty-controlled publication work end-to-end; community likes/comments remain local mock state and Admin CSV UI is absent.
- **Project Management System:** **67.3%** (`17.5 / 26.0` audited requirements) — Backend engines and UIs for Schedules, Activity Evidence Submissions, Weekly Progress Reports, Notifications/Reminders, Faculty Review, and Final Completion/Publication are operational, **but** execution is strictly faculty-initiated with missing Student team/project creation, Faculty AI-Proposal Review UI, granular task boards, direct Guide–Student chat, Admin dashboard UI, and live AI progress coaching.
- **Build & Type Safety:** Frontend `oxlint` (`0` errors, `78` warnings), Frontend `tsc` (`0` errors), Temp Vite production build (`0` errors, `1,140.42 kB` single JS chunk warning), and Backend `tsc` (`0` errors) all pass cleanly.
- **Automated Tests:** No frontend test runner exists. All **28 backend test files (258 tests)** pass with `0` failures when executed sequentially; however, default `npm test` (`tsx --test src/tests/*.test.ts`) hangs under parallel test-file execution after `ai.test.ts`.
- **Database State:** Local MongoDB (`127.0.0.1:27017`) is active and reachable. Production fail-closed guards (`503 DATABASE_UNAVAILABLE`) are enforced unless `ALLOW_INMEMORY_FALLBACK=true` in non-production environments.

---

## 2. Project Inventory

### 2.1 Technology Stack & Deployment Configuration
- **Frontend (`package.json`):** React `19.3.1`, React Router DOM `7.18.5`, TypeScript `~7.0.2`, Vite `8.3.6`, Tailwind CSS `@tailwindcss/vite 4.3.5`, Framer Motion `14.10.1`, Lucide React `1.70.0`, `oxlint 1.90.0`.
  - **Proxy (`vite.config.ts`):** Proxies `/api/*` to `http://127.0.0.1:5000` (30s timeout).
  - **Deployment (`netlify.toml`, `public/_redirects`):** Configured for static SPA deployment (`npm run build` -> `dist/`, `/* -> /index.html 200`). No `netlify/functions` are configured; backend deploys separately as a stateful Node.js + Express service.
- **Backend (`backend/package.json`):** Node.js + Express `4.21.2`, TypeScript `5.7.3` (`NodeNext`), Mongoose `8.9.5`, Zod `3.24.1`, JSONWebToken `9.0.2`, Multer `2.1.1`, PDFKit `0.20.2`, `docx 9.15.3`, `express-rate-limit 7.5.0`, `tsx 4.19.2`.
- **Environment Variables (`backend/src/config/env.ts`, `backend/.env`):**
  - Configured in `backend/.env`: `PORT=5000`, `NODE_ENV=development`, `CLIENT_URL=http://localhost:5173`, `MONGODB_URI`, placeholder dev `JWT_SECRET`, `AI_PROVIDER=mock`, empty `GEMINI_API_KEY` and `OPENAI_API_KEY`.
  - Optional variables in `envSchema`: `ALLOW_INMEMORY_FALLBACK` (default `'false'`), `JWT_EXPIRES_IN` (`'7d'`), `FACULTY_INVITE_CODE`, `ADMIN_PROVISION_SECRET`, `SMTP_HOST/PORT/USER/PASS/FROM`, `REMINDER_INTERVAL_MINUTES` (`15`).
- **Pre-existing Git Working Tree State (`git status --short`):**
  - `M src/components/notifications/NotificationBell.tsx` (CSS dropdown positioning tweaks)
  - `M src/pages/FinalCompletionPage.tsx` (main container top/bottom padding adjustment)

### 2.2 Module-by-Module Inventory

| Subsystem | Frontend Files | Backend Files | Status |
| :--- | :--- | :--- | :--- |
| **Auth & RBAC** | `SignInPage.tsx`, `SignUpPage.tsx`, `ProtectedRoute.tsx`, `AuthButtons.tsx`, `authService.ts`, `sessionService.ts` | `modules/auth/*`, `middleware/auth.middleware.ts`, `rateLimit.ts` | **Implemented** (Admin user management UI missing; Forgot Password is static modal) |
| **Project Repository** | `ExploreProjectsPage.tsx`, `ProjectDetailsPage.tsx`, `ExploreProjectCard.tsx`, `TeamModal.tsx`, `ProjectCommunitySection.tsx`, `repositoryService.ts` | `modules/repository/*` (projects, search, ingestion, submission, audit logs) | **Implemented** (Community likes/comments are local mock state; Admin CSV UI & student draft UI unused) |
| **AI Project Mentor** | `AIMentorPage.tsx`, `components/ai-mentor/*`, `aiMentorApiService.ts`, `aiMentorService.ts`, `aiEvaluationApiService.ts`, `voiceService.ts` | `modules/ai/*` (conversational-engine, feature-evaluation, comparison, personalization, quality-eval, knowledge, voice) | **Implemented** (Uses `MockAcademicMentorProvider` when `AI_PROVIDER=mock`; no live PM progress integration) |
| **Academic Proposals** | `ProposalEditorPage.tsx`, `FinalScopeModal.tsx`, `aiProposalApiService.ts` | `modules/proposals/*` (engine, readiness, export DOCX/PDF, templates) | **Partially Complete** (Student generation/export/submit works; Faculty Proposal Review UI missing; guide is free-text) |
| **Senior–Junior Connections** | `MyConnectionsModal.tsx`, `RequestGuidanceModal.tsx`, `connectionService.ts` | `modules/connections/*` | **Implemented** (Peer mentorship only; not usable for Faculty Guide–Team messaging) |
| **Schedule Manager** | `AcademicSchedulePage.tsx`, `scheduleApiService.ts` | `modules/schedules/*` (templates, versions, calendar utils, seeder) | **Implemented** (Faculty/Admin only; Admin guide picker & template creation UI missing) |
| **Activity Submissions** | `StudentActivityTrackerPage.tsx`, `activitySubmissionApiService.ts` | `modules/activity-submissions/*` (evidence storage, revisions) | **Implemented** (Local disk storage under `backend/storage/private-evidence/`) |
| **Weekly Reports** | `WeeklyReportsPage.tsx`, `weeklyReportApiService.ts` | `modules/weekly-reports/*` (calendar periods, contributions) | **Implemented** |
| **Notifications & Reminders** | `NotificationBell.tsx`, `NotificationsPage.tsx`, `notificationApiService.ts` | `modules/notifications/*` (delivery, reminder engine, preferences) | **Implemented** (Email falls back to `NOT_CONFIGURED` without SMTP; `'PUBLICATION'` category missing in TS union) |
| **Faculty Review** | `FacultyReviewPage.tsx`, `facultyReviewApiService.ts` | `modules/faculty-review/*` | **Partially Complete** (Covers Activity Submissions & Weekly Reports; lacks AI Proposal review) |
| **Final Lifecycle & Pub** | `FinalCompletionPage.tsx`, `finalLifecycleApiService.ts` | `modules/final-lifecycle/*` (eligibility, publication curation) | **Implemented** (UI advertises unsupported `.pptx`/`.svg` extensions) |
| **Admin Portal** | *None* (inline fragments only in `AcademicSchedulePage` & `FinalCompletionPage`) | Endpoints spread across `auth`, `repository`, `schedules`, `proposals`, `notifications`, `ai/quality-eval` | **Backend Partial / UI Missing** |
| **Student Project/Team/Task** | `TeamWorkspacePreview.tsx` (static demo) | *None* | **Not Implemented** |

---

## 3. Existing Architecture

CampusProjectHub follows a **modular monolith** backend organized by feature domain under `backend/src/modules/`, backed by Mongoose repositories with explicit dual-mode in-memory dev/test stores, and a React Router SPA frontend with domain-specific `*ApiService.ts` clients.

```
[React 19 SPA (src/pages/*, src/components/*)]
        │  (Bearer JWT in localStorage via sessionService.ts)
        ▼  Vite dev proxy /api -> 127.0.0.1:5000
[Express App (backend/src/app.ts)]
  ├── Security headers, CORS, 2MB JSON (25MB on /api/ai/voice), rateLimit.ts
  ├── authenticate + requireRole(...) [auth.middleware.ts]
  ├── Domain Modules:
  │     auth | repository | ai | proposals | connections
  │     schedules | activity-submissions | weekly-reports
  │     notifications | faculty-review | final-lifecycle
  ├── Background Scheduler: ReminderEngineService (setInterval in server.ts)
  ├── Local Private File Storage: evidence.storage.ts (backend/storage/private-evidence/)
  └── Data Access: *Repository objects -> MongoDB (Mongoose) or InMemory*Store (when allowed)
```

### Architectural Audit Findings
1. **Clean Boundaries (Strengths):** Controllers generally parse Zod schemas and delegate business rules to `*Service` classes; file streaming uses authenticated `Blob` fetches (`Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`) rather than static file serving.
2. **Duplicate Business Logic:**
   - URL validation (`validateLinks` / `assertValidOptionalUrl`) is duplicated in `submission.service.ts`, `weeklyReport.service.ts`, and `lifecycle.service.ts`.
   - Schedule authorization (`loadAuthorizedSchedule`) is duplicated across `schedule.service.ts`, `submission.service.ts`, `weeklyReport.service.ts`, and `lifecycle.service.ts`.
   - Multipart JSON field extraction helpers are duplicated across `submission.controller.ts`, `weeklyReport.controller.ts`, and `lifecycle.controller.ts`.
3. **Inconsistent Error Handling & Validation:**
   - `connection.controller.ts` catches errors locally and formats raw `res.status(error.statusCode || error.status || 500).json(...)`, bypassing `errorHandler` (`ZodError` -> `400`, `CastError` -> `400`, `11000` -> `409`, `DatabaseUnavailableError` -> `503`).
   - `repository.controller.ts` validates several endpoints (`ingestHistorical`, `createStudentDraft`, `updateStudentSubmission`, `verifyHistorical`, `reviewSubmission`) manually instead of using Zod schemas.
   - `errorHandler` (`backend/src/middleware/error.middleware.ts`) relies on brittle string-matching (`err.message?.includes('Forbidden')`, `'not found'`) for plain `Error` objects thrown by `scope.generator.ts` and `voice.service.ts`.
4. **Inconsistent API Surfaces & Duplicate Routes:**
   - `app.ts` mounts `proposalRoutes` twice (`/api/proposals` and `/api/ai/proposals`).
   - `repository.routes.ts` defines duplicate aliases (`/search` & `/projects`, `/admin/import` & `/admin/ingest`, `/submissions/draft` & `/student/draft`, etc.).
   - Review mutations exist on both resource routes (`/api/activity-submissions/:id/review`, `/api/weekly-reports/:id/review`) and `/api/faculty-review/*`.
5. **Dual-Store Complexity:** Maintaining 15+ parallel `InMemory*Store` implementations introduces subtle behavior divergence (e.g., `NotificationCentreRepository.findById` returns `null` in in-memory mode).
6. **Scalability & Background Processing Concerns:**
   - `ReminderEngineService` runs an in-process `setInterval` inside `server.ts`, which is not safe across multi-instance horizontal scaling without distributed locking, and must be cleanly stopped during tests/shutdown.
   - Private evidence files are stored on local filesystem (`backend/storage/private-evidence/`), which will not persist across ephemeral containers unless backed by persistent volume or object storage.
   - Frontend builds into a single `1.14 MB` JS bundle without route-level `React.lazy` code splitting.

---

## 4. Module Implementation Status (Detailed 6-Category Matrix)

### 4.1 Platform, Auth & Repository
| Capability | Category | Verified Evidence |
| :--- | :--- | :--- |
| Student/Faculty Registration & JWT Login | **Completed and working** | `auth.routes.ts`, `auth.service.ts`, `SignInPage.tsx`, `SignUpPage.tsx`, `ProtectedRoute.tsx` |
| Forgot Password Recovery | **UI placeholder only** | `SignInPage.tsx` opens static notice modal; no backend endpoint |
| Admin User Management API | **Backend implemented, UI missing** | `GET/POST /api/auth/admin/users`, `PATCH .../status` in `auth.routes.ts`; zero callers in `src/` |
| Repository Catalog, Search, Dossier, Similarity | **Completed and working** | `ExploreProjectsPage.tsx`, `ProjectDetailsPage.tsx`, `repository.routes.ts`, `repository.search.service.ts` |
| Repository Likes & Comments | **UI implemented, backend missing** | `ProjectCommunitySection.tsx` uses local state + `INITIAL_COMMENTS` mock data |
| Repository Student Draft & Admin CSV UI | **Backend implemented, UI missing** | `repositoryService.ts` (`createStudentDraft`, `importCsv`) has zero UI callers |

### 4.2 Project Management Requirements (26 Audited Requirements)
| Module | Requirement | Category | Key Evidence |
| :--- | :--- | :--- | :--- |
| **Student** | 1. Create & register a project | **Partially implemented** | `schedule.service.ts` blocks students (`403`); only unused repo draft exists |
| **Student** | 2. Create teams & add members | **Not implemented** | No `Team` model/API; faculty selects `assignedStudents` in `AcademicSchedulePage.tsx` |
| **Student** | 3. Submit project proposals | **Partially implemented** | `ProposalEditorPage.tsx` submits with hardcoded default guide name & no `facultyId` |
| **Student** | 4. Track project progress | **Partially implemented** | Activity statuses & completion checklist exist; no % progress or task board (`TeamWorkspacePreview.tsx` is demo-only) |
| **Student** | 5. Update weekly progress reports | **Completed and working** | `WeeklyReportsPage.tsx`, `weeklyReport.service.ts` |
| **Student** | 6. Upload project documents | **Implemented with errors** | Works for PDF/DOCX/Images; `FinalCompletionPage.tsx` advertises unsupported `PPTX`/`SVG` |
| **Student** | 7. View deadlines & milestones | **Completed and working** | `AcademicSchedulePage.tsx`, `StudentActivityTrackerPage.tsx`, `NotificationsPage.tsx` |
| **Student** | 8. Communicate with assigned guides | **Not implemented** | `connections` module is Senior–Junior only; no guide–student chat |
| **Student** | 9. Submit final project reports | **Completed and working** | `FinalCompletionPage.tsx`, `lifecycle.service.ts` |
| **Faculty** | 10. View assigned student teams | **Completed and working** | `AcademicSchedulePage.tsx`, `FacultyReviewPage.tsx`, `WeeklyReportsPage.tsx`, `FinalCompletionPage.tsx` |
| **Faculty** | 11. Approve/reject project proposals | **Backend impl, UI missing** | `POST /api/proposals/:id/faculty/review` exists; `FacultyReviewPage.tsx` lacks Proposals tab |
| **Faculty** | 12. Assign tasks & milestones | **Partially implemented** | Template milestones work; no granular task assignment or `submissionMode` UI toggle |
| **Faculty** | 13. Monitor weekly progress | **Completed and working** | `FacultyReviewPage.tsx` Weekly Reports view + `WeeklyReportsPage.tsx` |
| **Faculty** | 14. Provide feedback & comments | **Completed and working** | Activity, Weekly, and Final review feedback + audit history |
| **Faculty** | 15. Track project completion | **Completed and working** | `FinalCompletionPage.tsx` eligibility checklist & metrics |
| **Faculty** | 16. Review final submissions | **Completed and working** | `FinalCompletionPage.tsx` completion approval & publication curation |
| **Admin** | 17. Manage students & faculty | **Backend impl, UI missing** | `/api/auth/admin/users` has no frontend page |
| **Admin** | 18. Allocate project guides | **Backend partial, UI missing** | `initializeSchedule` supports `facultyGuideId`, omitted in `AcademicSchedulePage.tsx`; no reassignment API |
| **Admin** | 19. Monitor all projects | **Partially implemented** | Admin sees raw lists on faculty pages; no Admin Overview Dashboard |
| **Admin** | 20. Manage project approvals | **Partially implemented** | Deliverable rules & template versioning exist; no repo verify/CSV or proposal approval UI |
| **Admin** | 21. View PM activities | **Partially implemented** | Per-entity audit trails exist; no centralized audit/reminder log UI |
| **AI Mentor** | 22. Assist in project planning | **Completed and working** | `AIMentorPage.tsx`, `conversational.engine.ts`, 7D Feature Evaluation (`AI_PROVIDER=mock` in `.env`) |
| **AI Mentor** | 23. Suggest milestones & tasks | **Partially implemented** | `scope.generator.ts` outputs 3 high-level phases; not synced to `ProjectSchedule` or tasks |
| **AI Mentor** | 24. Identify duplicate projects | **Completed and working** | `repository.search.service.ts`, `IdeaSimilarityModal.tsx`, `comparison/` |
| **AI Mentor** | 25. Help improve proposals | **Completed and working** | `ProposalEditorPage.tsx`, `proposal.engine.ts`, `proposal.readiness.ts`, DOCX/PDF export |
| **AI Mentor** | 26. Progress-related suggestions | **Not implemented** | `modules/ai/**` has zero integration with schedules, submissions, or weekly reports |

---

## 5. Workflow Verification (14 Core Workflows + 17-Stage Lifecycle)

### 5.1 Verification of the 14 Operational Workflows

| # | Workflow | Frontend | Backend & DB | Auth/RBAC | Bugs / Missing Links & Evidence |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | **Student Registration & Login** | `SignUpPage.tsx`, `SignInPage.tsx` | `auth.service.ts` -> `users`, `auth_sessions` | `student` open; `faculty` invite-gated; `admin` secret-gated | Forgot password has no backend; JWT stored in `localStorage` (`sessionService.ts`). |
| 2 | **Student Profile & Team Management** | `MyConnectionsModal.tsx` (mentorship profile only) | `StudentProfile` in `connections` | Authenticated user owns profile | No active project `Team` model/UI; team membership only exists inside `ProjectSchedule.assignedStudents`. |
| 3 | **Mini/Major Project Creation** | `AcademicSchedulePage.tsx` (Faculty/Admin only) | `ProjectRepository` + `ProjectScheduleRepository` | `requireRole('faculty', 'admin')` | Students cannot create/register a project; no `mini` vs `major` project type field exists. |
| 4 | **Guide Allocation** | Missing in UI | `schedule.service.ts` accepts `facultyGuideId` (admin only) | `admin` on init; faculty restricted to self | `AcademicSchedulePage.tsx` omits `facultyGuideId`; no endpoint to reassign guides post-init. |
| 5 | **Project Proposal Submission** | `ProposalEditorPage.tsx` | `academic_proposals` (`proposal.controller.ts`) | Owner student only | Hardcoded default guide name; `facultyId` defaults to `'faculty-guide-default'`; disconnected from `ProjectSchedule`. |
| 6 | **Faculty Review & Approval** | `FacultyReviewPage.tsx` | `facultyReview.service.ts` + `submission.service.ts` | `faculty` (assigned) / `admin` | Works for Activities & Weekly Reports; **missing UI for AI Proposals** (`GET /api/proposals` unused by faculty). |
| 7 | **Weekly Progress Tracking** | `WeeklyReportsPage.tsx` | `WeeklyProgressReport` (`weeklyReport.service.ts`) | Team students / assigned faculty | Fully operational (`task3.weekly.report.test.ts` 5/5 pass). `teamId` aliases `scheduleId`. |
| 8 | **Documentation & File Uploads** | `StudentActivityTrackerPage.tsx`, `WeeklyReportsPage.tsx`, `FinalCompletionPage.tsx` | `evidence.storage.ts` + `EvidenceFileRecord` | Authenticated assigned team/guide | **UI mismatch**: `FinalCompletionPage.tsx` lists `PPTX`/`SVG`, backend rejects them. Stored on local disk. |
| 9 | **Project Feedback & Review** | `FacultyReviewPage.tsx`, `WeeklyReportsPage.tsx`, `FinalCompletionPage.tsx` | Embedded `reviewHistory`, `facultyComments`, `facultyFeedback` | Assigned faculty / admin | Works cleanly with notifications (`academicNotificationService`), except missing AI Proposal review UI. |
| 10 | **Final Project Submission** | `FinalCompletionPage.tsx` | `FinalProjectLifecycle` (`lifecycle.service.ts`) | Eligibility checked; student submits | Fully operational (`task6.final.publication.test.ts` 8/8 pass). |
| 11 | **Approved Project Repository** | `ProjectDetailsPage.tsx` | `projects` (`publicationStatus: 'PUBLISHED'`) | Public/auth rules; assets via `/published-files/` | Works cleanly. `ProjectCommunitySection.tsx` comments/likes are mock local state. |
| 12 | **Search & Discovery** | `ExploreProjectsPage.tsx` | `repository.search.service.ts` | `/api/repository/*` requires JWT | Unauthenticated visitors see `DEMO_PROJECTS` fallback instead of live public catalog. |
| 13 | **AI Mentor Functionality** | `AIMentorPage.tsx`, `VoiceModePreview.tsx` | `modules/ai/*` (10 collections/submodules) | Owner-isolated; quality-eval faculty/admin | Works with SSE streaming & repository grounding in `mock` mode; unauthenticated `/voice/transcribe` & `/synthesize`; no PM progress context. |
| 14 | **Admin Management** | Inline config in `AcademicSchedulePage` & `FinalCompletionPage` | Endpoints in `auth`, `repository`, `schedules`, `notifications`, `final-lifecycle` | `requireRole('admin')` | No `/admin` route, no user management UI, no project monitoring dashboard, no guide allocation UI. |

### 5.2 Industry-Level 17-Stage Project Lifecycle Evaluation
- **Supported (7 stages):** Problem identification (AI Mentor + Repo search), Feasibility analysis (7D Feature Evaluation), Project proposal (15-section generator + DOCX/PDF), Implementation tracking (Activity evidence + Weekly reports), Testing/Validation evidence submission (Activity #8 & tests), Documentation (IEEE proposal + Final Report), Final evaluation & archival (`final-lifecycle` + Repository).
- **Partially Supported (5 stages):** Requirement gathering (AI conversation only, no SRS artifact tracker), Planning & task breakdown (template milestones only, no granular task board), Architecture & design (static deliverables only), Version control (URL links only, no webhook/commit verification), Security/Code review (manual evidence upload only).
- **Missing / Weak (5 stages):** Environment setup checklists, Deployment tracking, Live production monitoring/observability dashboard, Structured peer/faculty code review workflow, Post-publication maintenance/issue tracking.

---

## 6. Database Audit

### 6.1 Existing MongoDB Collections & Schema Inventory (20 Models)

| Collection / Model | File | Key Indexes & Constraints | Ownership / Relationships |
| :--- | :--- | :--- | :--- |
| `users` (`User`) | `user.model.ts` | `email` (unique), `role`, `isActive` | Root identity (`student`, `faculty`, `admin`) |
| `auth_sessions` (`AuthSession`) | `session.model.ts` | `jti` (unique), `userId`, TTL on `expiresAt` (`expireAfterSeconds: 0`) | `userId` -> `users._id` (String) |
| `projects` (`Project`) | `project.model.ts` | Text index, `title`, `slug`, `category`, `academicYear`, `department`, `collegeId`, `sourceType`, `reviewStatus`, `verificationStatus`, `publicationStatus`, `sourceScheduleId` | `uploadedBy`, `teamMembers[].studentId`, `sourceScheduleId` (String) |
| `auditlogs` (`AuditLog`) | `auditLog.model.ts` | `{ projectId: 1, timestamp: -1 }` | `projectId`, `actorId` (String) |
| `studentprofiles` (`StudentProfile`) | `connection.model.ts` | `studentId` (unique), `isAvailableForMentoring` | `studentId` (String) |
| `connections` (`Connection`) | `connection.model.ts` | `{ juniorId, seniorId, projectId, status }` | `juniorId`, `seniorId`, `projectId` (String) |
| `mentorshipmessages` (`MentorshipMessage`) | `connection.model.ts` | `connectionId`, `senderId` | `connectionId` (String) |
| `notifications` (`Notification`) | `connection.model.ts` | `recipientId`, `category`, `cleared` | `recipientId` (String) |
| `reminderpolicyconfigs`, `usernotificationpreferences`, `notificationdispatchlogs`, `reminderjobruns` | `notification.model.ts` | `configKey` (unique), `userId` (unique), `deduplicationKey` (unique), `startedAt: -1` | Per-user prefs & idempotent reminder deduplication |
| `scheduletemplates`, `scheduletemplateversions`, `projectschedules`, `schedulechangehistories` | `schedule.model.ts` | `code` (unique), `{ templateId, version }` (unique), `{ assignedStudentIds, status }`, `{ facultyGuideId, status, updatedAt }` | `projectId`, `facultyGuideId`, `assignedStudentIds[]` (String) |
| `activitysubmissions`, `activitysubmissionrevisions`, `evidencefilerecords` | `submission.model.ts` | `{ scheduleId, activityId, submissionKey }` (unique), `{ submissionId, revisionNumber }` (unique), `fileId` (unique) | `scheduleId`, `projectId`, `ownerStudentId` (String) |
| `weeklyprogressreports` (`WeeklyProgressReport`) | `weeklyReport.model.ts` | `{ scheduleId, weekNumber }` (unique) | `scheduleId`, `projectId`, `teamId` (String) |
| `finaldeliverableconfigs`, `finalprojectlifecycles` | `lifecycle.model.ts` | `configKey` (unique), `scheduleId` (unique), `projectId` | `scheduleId`, `projectId` (String) |
| `academic_proposals`, `college_templates` | `proposal.model.ts`, `template.model.ts` | `id` (unique sparse), `studentId`, `templateId` (unique) | `studentId`, `sourceEvaluationId`, `submission.facultyId` (String) |
| `conversations`, `messages`, `aimessagefeedbacks`, `evaluations`, `ai_comparison_sessions`, `student_learning_profiles`, `aievalruns`, `voicesessions` | `modules/ai/**/*.model.ts` | `{ ownerId, lastMessageAt }`, `{ conversationId, createdAt }`, `{ conversationId, messageId, ownerId }` (unique), `userId` (unique) | `ownerId` / `userId` (String) |

### 6.2 Database Structural Findings
1. **String-Based Foreign Keys Without Referential Integrity:** Every cross-collection reference (`projectId`, `scheduleId`, `facultyGuideId`, `studentId`, `ownerId`) is stored as plain `String` rather than `Schema.Types.ObjectId` with `ref`, preventing `.populate()` joins and allowing orphaned references if records are deleted.
2. **Missing `ProjectTeam` Entity:** `Project.teamId` and `WeeklyProgressReport.teamId` exist in schemas, yet no `Team` collection exists (`WeeklyProgressReport` substitutes `scheduleId` as `teamId`).
3. **Missing `ProjectTask` Entity:** No collection exists for granular sprint/board tasks, assignees, or subtask completion.
4. **Missing Unique Constraint on `ProjectSchedule.projectId`:** Nothing prevents creating duplicate schedules for the same `projectId`.
5. **Dual-Store Field Divergences:** `academic_proposals` stores `createdAt`/`updatedAt` as ISO `String` with `timestamps: false` and a custom `id` string field alongside `_id`, whereas newer models use `Date` with `timestamps: true`.
6. **Repository Guide Identity Gap:** `Project.facultyGuide` stores only `{ name, designation, department, officialEmail }` without `facultyId` (user reference).

---

## 7. Complete API Inventory

All endpoints return JSON `{ success, data }` (or binary streams for exports/files) unless noted.

| Prefix | Endpoints | Auth & Roles | Validation & Persistence | Findings / Duplicates |
| :--- | :--- | :--- | :--- | :--- |
| `/health` | `GET /health` | Public | Returns DB mode (`ok`/`degraded`/`unavailable`, 200 or 503) | Clean |
| `/api/auth` | `POST /register`, `/login`, `/bootstrap-admin`; `POST /logout`, `GET /me`; `GET/POST /admin/users`, `PATCH /admin/users/:userId/status` | Public for login/register/bootstrap; JWT for `/me`/`/logout`; `admin` for `/admin/*` | Zod + `authRateLimiter` (30/15m) -> `users`, `auth_sessions` | Admin endpoints have **no UI**; no password reset route |
| `/api/repository` | `GET /search`, `/projects`, `/projects/:id`, `/audit/:projectId`; `POST /compare`; `POST /admin/import`, `/admin/ingest`, `/admin/import/csv`, `/admin/import/batch`, `/admin/verify/:id`; `POST /submissions/draft`, `/student/draft`, `PUT/PATCH /submissions/:id`, `PUT /student/edit/:id`, `POST /submissions/:id/submit`, `/student/submit/:id`, `POST /submissions/:id/review`, `/faculty/review/:id` | All require JWT (`router.use(authenticate)`); `/admin/*` require `admin`; review requires `faculty`/`admin` | Zod only on `/compare`; manual checks elsewhere -> `projects`, `auditlogs` | **Duplicate route aliases**; `ExploreProjectsPage` fallback triggers when unauthenticated |
| `/api/proposals` & `/api/ai/proposals` | `GET /templates`, `POST /templates`, `DELETE /templates/:id`; `POST /generate`, `GET /`, `GET /:id`, `PATCH /:id/template`, `PUT /:id/draft`; section CRUD/improve/reorder; version snapshot/compare/restore; `POST /:id/readiness`; `GET /:id/export`; `POST /:id/submit`, `POST /:id/faculty/review`, `POST /:id/resubmit` | All require JWT; templates write `admin`; `faculty/review` requires `faculty`/`admin` | Zod -> `academic_proposals`, `college_templates` | **Duplicate mount** (`/api/proposals` & `/api/ai/proposals`); `findForFaculty()` not scoped to guide; **no Faculty UI** |
| `/api/connections` | `GET/PATCH /profile/me`, `GET /profile/:studentId`; `GET /notifications`, `PATCH /notifications/read-all`, `/:notifId/read`; `POST/GET /requests`, `GET /:id`, `PATCH /:id/(accept\|decline\|cancel\|block)`; `GET/POST /:id/messages`, `PATCH /:id/messages/read` | All require JWT | Zod -> `StudentProfile`, `Connection`, `MentorshipMessage`, `Notification` | **Bypasses `errorHandler`** (local `res.status().json`); peer-only, not for guide chat |
| `/api/schedules` | `GET /templates`, `/templates/:id/versions`, `POST /templates`, `/templates/:id/versions`; `GET /initialization-options`, `POST /suggest-dates`, `POST /`; `GET /my`, `/:id`, `/:id/history`; `PUT /:id`, `POST /:id/publish`, `PATCH /:id/published` | All require JWT; templates write `admin`; init/edit/publish `faculty`/`admin` | Zod -> `ScheduleTemplate*`, `ProjectSchedule`, `ScheduleChangeHistory` | Students blocked (`403`) from creating projects/schedules; `facultyGuideId` unused in UI |
| `/api/activity-submissions` | `GET /workspaces`, `/workspaces/:scheduleId`, `/workspaces/:scheduleId/activities/:activityId`; `POST .../submit`, `.../resubmit`; `POST /:submissionId/review`; `GET /files/:fileId` | JWT; submit/resubmit `student`; review `faculty`/`admin` | Multer (10MB, 5 files) + magic bytes + Zod -> `ActivitySubmission*`, `EvidenceFileRecord` | Overlaps `/api/faculty-review` |
| `/api/weekly-reports` | `GET /reminder-candidates`, `/files/:fileId`, `/workspaces`, `/projects/:scheduleId`, `.../weeks/:weekNumber`; `PUT .../draft`, `POST .../contributions`, `POST .../submit`; `POST /:reportId/review` | JWT; draft/contrib/submit `student`; review/candidates `faculty`/`admin` | Multer + Zod -> `WeeklyProgressReport` | Overlaps `/api/faculty-review` |
| `/api/notifications` | `GET /`, `/unread-count`, `PATCH /read-all`, `/:id/read`, `DELETE /`; `GET/PUT /preferences`; `GET/PUT /config`, `GET /delivery-status`, `POST /reminders/run` | JWT; `PUT /config` `admin`; delivery/run `faculty`/`admin` | Zod -> `Notification`, `ReminderPolicyConfig`, `UserNotificationPreferences`, `NotificationDispatchLog`, `ReminderJobRun` | Clean; `delivery-status` & `reminders/run` have no UI |
| `/api/faculty-review` | `GET /dashboard`, `GET /submissions/:id`, `POST /submissions/:id/decision`, `POST /submissions/:id/feedback`, `POST /weekly-reports/:reportId/review` | JWT + `requireRole('faculty', 'admin')` | Zod -> delegates to `activitySubmissionService` & `weeklyReportService` | Missing AI Proposal review endpoints/UI |
| `/api/final-lifecycle` | `GET/PUT /config`; `GET /published-files/:projectId/:fileId`, `GET /files/:fileId`; `GET /projects`, `/projects/:scheduleId`; `PUT .../draft`, `POST .../submit`; `POST .../final-review`, `PUT .../publication-draft`, `POST .../publish`, `.../unpublish`, `.../archive` | JWT (incl. `/published-files`!); `PUT /config` `admin`; submit `student`; review/pub `faculty`/`admin` | Multer + Zod -> `FinalDeliverableConfig`, `FinalProjectLifecycle`, updates `Project` | `PPTX`/`SVG` advertised in UI but rejected here |
| `/api/ai` | `GET /status`, `/knowledge`, `/knowledge/:docId`; `/evaluations/*`; `/comparisons/*`; `/quality-eval/*` (`faculty`/`admin`); `/voice/*`; `/learning-profile`, `/conversations/*` | `/status`, `/knowledge*`, `/voice/transcribe`, `/voice/synthesize` are **Public**; others JWT + `aiRateLimiter` | Zod -> 8 AI collections | Public `/voice/transcribe` & `/synthesize` accept 25MB payloads without auth |

---

## 8. Security Findings

1. **[P1] Unauthenticated AI Voice Utility Endpoints (`voice.routes.ts:9-10`, `app.ts:61`):** `POST /api/ai/voice/transcribe` and `POST /api/ai/voice/synthesize` sit before `router.use(authenticate)` and receive a `25mb` JSON body limit. When `AI_PROVIDER` is set to `gemini`/`openai`, unauthenticated callers can consume external API quota (mitigated only by 60 req/10min IP rate limit).
2. **[P2] Cross-Guide Proposal Visibility (`proposal.controller.ts:294-308, 1120-1178`):** `GET /api/proposals` (`findForFaculty()`) and `POST /api/proposals/:id/faculty/review` allow *any* faculty member to view and review *any* student's non-draft proposal because `submission.facultyId` defaults to `'faculty-guide-default'` and ownership isn't bound to an assigned guide.
3. **[P2] Cross-Project Repository Draft Visibility (`repository.controller.ts:142-143`):** Any authenticated `faculty` user can read any non-`DRAFT` student repository submission regardless of guide assignment.
4. **[P2] Client-Side Token Storage (`sessionService.ts:31-59`):** Bearer JWTs are stored in `localStorage`, exposing them to any XSS script compared to `HttpOnly` SameSite cookies.
5. **[P2] Error Handler Bypass in Connections (`connection.controller.ts`):** Local `try/catch` error responses can leak `error.message` on `500` errors in production and skip `DatabaseUnavailableError` (`503`) mapping.
6. **Verified Controls (Working Properly):**
   - Server-side `scrypt` password hashing with `crypto.timingSafeEqual`, session `jti` revocation in MongoDB, and role-gated `faculty`/`admin` provisioning.
   - `authenticate` never trusts client-supplied `X-Student-Id` or `X-User-Role` headers.
   - Private evidence files require auth, validate extension + MIME + magic bytes, prevent path traversal (`path.resolve` prefix check), and serve with `X-Content-Type-Options: nosniff`.
   - Production startup aborts if `JWT_SECRET` is weak/default or `ALLOW_INMEMORY_FALLBACK=true` (`env.ts:38-57`).
   - Baseline security headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cross-Origin-Resource-Policy: same-site`) and environment-aware CORS are active.

---

## 9. Testing Results (Observed Non-Destructive Verification)

| Check | Command | Outcome | Details |
| :--- | :--- | :--- | :--- |
| **Frontend Lint** | `npm run lint` (`oxlint`) | **Exit 0** | `0` errors, `78` warnings across 209 files (React hook deps, immutability, unused vars) |
| **Frontend Typecheck** | `npx tsc -p tsconfig.app.json --noEmit` & `tsconfig.node.json --noEmit` | **Exit 0** | Zero TypeScript errors |
| **Frontend Build** | `npx vite build --outDir $env:TEMP\cph_vite_dist_audit` | **Exit 0** | Built in `30.15s` (`2557` modules); warning: `index-*.js` is `1,140.42 kB` (>500 kB) |
| **Backend Typecheck** | `Set-Location backend; npx tsc --noEmit` | **Exit 0** | Zero TypeScript errors |
| **MongoDB Check** | `Test-NetConnection 127.0.0.1 -Port 27017` | **True** | MongoDB daemon listening locally |
| **Backend Tests (Parallel)** | `npm test` (`tsx --test src/tests/*.test.ts`) | **Hung** | Hangs after `ai.test.ts` when test files execute concurrently |
| **Backend Tests (Sequential)** | `npx tsx --test <file>` for all 28 files | **28/28 Exit 0** | **258 passed, 0 failed, 0 skipped** across all 28 test suites |
| **Frontend Unit / E2E Tests** | *(Checked `package.json` & `src/`)* | **Not Configured** | Zero frontend unit, component, or browser E2E test suites exist |

---

## 10. Known Bugs & Integration Gaps Summary

1. **Parallel Test Runner Hang:** `backend/package.json` `npm test` hangs in Node's parallel test runner; sequential execution passes 258/258.
2. **Evidence Upload Extension Mismatch:** `FinalCompletionPage.tsx` advertises `PPTX` & `SVG`, but `evidence.storage.ts` rejects them (`400 UNSUPPORTED_FILE_TYPE`).
3. **Disconnected Proposal-to-Faculty Pipeline:** `ProposalEditorPage.tsx` uses a hardcoded default guide name without `facultyId`, and `FacultyReviewPage.tsx` has no Proposals review tab.
4. **Admin Guide Allocation Hidden in UI:** `AcademicSchedulePage.tsx` ignores `initOptions.facultyGuides` and never sends `facultyGuideId`.
5. **No Student Project/Team Creation:** Students get `403` on `POST /api/schedules` and have no team formation UI; `TeamWorkspacePreview.tsx` is purely marketing demo data.
6. **No Guide–Team Direct Chat:** `connections` only handles Senior–Junior peer requests on repository records.
7. **Mocked Repository Community Section:** `ProjectCommunitySection.tsx` stores likes/comments only in React component state.
8. **Notification Category Type Drift:** `'PUBLICATION'` exists in backend `Notification` schema but is omitted from `NotificationCategory` in `notificationApiService.ts`.
9. **AI Mentor Live Progress Blindness:** AI Mentor cannot access active schedules, overdue deadlines, or weekly blockers; `.env` currently runs `AI_PROVIDER=mock`.
10. **Hook & Linter Warnings:** `78` `oxlint` warnings, including `handleSelectSchedule` before-initialization reference in `AcademicSchedulePage.tsx:156`.

---

## 11. Proposed Professional Architecture (Target Design)

### 11.1 Architectural Principles
- **Keep the Modular Monolith:** Retain Express + Mongoose + React Router SPA (no microservices overhead; scale cleanly with shared middleware and clean module boundaries).
- **Preserve the Repository Module:** Keep `publicationStatus: 'NOT_PUBLISHED'` on all active/in-progress projects so `ProjectRepository.getAllAccessible()` and `/api/repository/*` remain strictly isolated from active student workspaces until explicit faculty publication.

### 11.2 Target Architecture Diagram
```mermaid
flowchart TB
  subgraph Client["React 19 SPA (Code-Split Routes via React.lazy)"]
    PublicUI["Landing / Explore Repository / Dossier"]
    StudentUI["Student Workspace (Project Setup, Team, Proposal, Schedule, Tasks, Activities, Weekly, Final)"]
    FacultyUI["Faculty Workspace (Assigned Teams, Proposal Review, Activity & Weekly Review, Final & Publication)"]
    AdminUI["Admin Console (Users, Guide Allocation, Project Monitor, Templates, Audit & Reminders)"]
    MentorUI["AI Mentor (Planning, Repo Similarity, Proposal Assist, Progress Coach)"]
  end

  subgraph API["Express API Gateway Layer (Shared Auth, RBAC, Zod, ErrorHandler)"]
    SharedMW["authenticate | requireRole | resourceGuard | validate(Zod) | central errorHandler"]
    CoreModules["auth | teams | projects/schedules | tasks | proposals | guide-chat"]
    TrackModules["activity-submissions | weekly-reports | faculty-review | final-lifecycle | notifications"]
    RepoAI["repository (preserved) | connections | ai (+ progress context adapter)"]
  end

  subgraph Data["MongoDB + Private Storage"]
    Mongo[(MongoDB Collections + ObjectId Refs)]
    Storage["StorageProvider Interface (Local PrivateFS -> S3/Blob ready)"]
  end

  Client --> SharedMW --> CoreModules & TrackModules & RepoAI
  CoreModules & TrackModules & RepoAI --> Mongo
  TrackModules --> Storage
```

### 11.3 Proposed Database Relationships (New + Existing Integration)
```mermaid
erDiagram
  User ||--o{ ProjectTeam : "leads / member"
  User ||--o{ ProjectSchedule : "facultyGuideId"
  ProjectTeam ||--|| Project : "owns active project"
  Project ||--o| ProjectSchedule : "1:1 active schedule"
  Project ||--o{ AcademicProposal : "linked proposal"
  ProjectSchedule ||--o{ ProjectTask : "granular tasks"
  ProjectSchedule ||--o{ ActivitySubmission : "milestone evidence"
  ProjectSchedule ||--o{ WeeklyProgressReport : "weekly updates"
  ProjectSchedule ||--o{ GuideMessage : "team-guide chat"
  ProjectSchedule ||--|| FinalProjectLifecycle : "completion & publication"
```

### 11.4 Component-by-Component Design & Rationale

| Proposed Change | Problem Solved | Reuse Existing? | Dependencies | Priority | Regression Risk |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **1. Secure Voice Endpoints & Unify `errorHandler`** | Removes unauthenticated 25MB voice exposure & fixes `connection.controller` error hygiene | Reuse `authenticate`, `error.middleware.ts` | None | **P0** | Low (ensure Voice UI handles 401 cleanly) |
| **2. Fix `FinalCompletionPage` File Labels & Backend Test Runner** | Resolves `PPTX`/`SVG` upload rejection & parallel `npm test` hang | Reuse `evidence.storage.ts`, test suites | None | **P0** | Very Low |
| **3. Wire Faculty Proposal Review UI & Guide Picker** | Completes end-to-end Proposal Submit -> Faculty Approve/Reject flow | Reuse `GET/POST /api/proposals/*`, `FacultyReviewPage.tsx`, `ProposalEditorPage.tsx` | `auth` faculty list | **P1** | Low |
| **4. Shared Backend Helpers (`loadAuthorizedSchedule`, `validateLinks`, `StorageProvider`)** | Eliminates 3x duplicated logic & prepares file storage abstraction | Refactor inside existing `schedules`, `submissions`, `weekly`, `lifecycle` | None | **P2** | Low (covered by Tasks 1–6 E2E tests) |
| **5. Admin Portal UI (`/admin`) + Guide Reassignment API** | Exposes existing `/api/auth/admin/users`, `/repository/admin/*`, `/notifications/*`, adds guide allocation/monitoring | Reuse existing backend admin endpoints + `AcademicSchedulePage` options | `auth`, `schedules`, `notifications` | **P1** | Low (additive route) |
| **6. `ProjectTeam` & Student Project Registration Flow** | Enables student-initiated project creation, team invites, and guide request/approval | Reuse `Project` (`publicationStatus: 'NOT_PUBLISHED'`) & `Schedule` init | `users`, `notifications` | **P1** | Medium (must keep `getAllAccessible` untouched) |
| **7. `ProjectTask` Kanban Board & Progress % Aggregation** | Fulfills granular task assignment & real-time progress tracking | Attach to `ProjectSchedule.id` & `StudentActivityTrackerPage` | `ProjectSchedule`, `ProjectTeam` | **P2** | Low (additive collection) |
| **8. Guide–Team Messaging (`GuideMessage`)** | Enables direct communication between assigned guide and team | Patterned after `connections` messaging + `academicNotificationService` | `ProjectSchedule` | **P2** | Low |
| **9. AI Mentor Live Progress Adapter** | Lets AI Mentor inspect schedule deadlines, overdue items, and weekly blockers | Reuse `AIService` context injection + `ActivitySubmissionService` | `schedules`, `submissions`, `weekly-reports` | **P2** | Low (read-only context) |
| **10. Frontend Code-Splitting, Hook Cleanup & Community Persistence** | Fixes 78 lint warnings, 1.14MB bundle warning, and persists repository likes/comments | Reuse `React.lazy`, `ProjectCommunitySection.tsx` | `repository` module | **P3** | Low |

---

## 12. Prioritized Findings & Implementation Roadmap

### Finding Severity Classification
- **P0 (Critical):** Unauthenticated `/api/ai/voice/transcribe` & `/synthesize` (25MB body); `FinalCompletionPage` advertising unsupported `PPTX`/`SVG` formats; `npm test` parallel runner hang.
- **P1 (Major Workflow Failures):** Students cannot register projects or form teams; Faculty Review UI missing AI Proposals; `ProposalEditorPage` hardcoded guide name; Admin UI missing for user management, guide allocation (`facultyGuideId`), and project monitoring; `Guide–Team` direct communication missing.
- **P2 (Important Integration & Reliability):** No granular `ProjectTask` board/progress %; AI Mentor lacks live schedule/progress context; `connection.controller.ts` bypasses `errorHandler`; cross-guide proposal visibility; duplicated `loadAuthorizedSchedule`/`validateLinks` logic; `NotificationCategory` missing `'PUBLICATION'`; local-disk file storage coupling; `oxlint` `handleSelectSchedule` immutability warning.
- **P3 (Technical Debt & UX):** `ProjectCommunitySection` local mock state; `1.14 MB` unsplit Vite chunk; duplicate route mounts (`/api/ai/proposals`, `/repository` aliases); string `ObjectId` refs instead of Mongoose `ObjectId` refs; Forgot Password stub modal; `AI_PROVIDER=mock` in dev `.env`.

### Milestone Implementation Sequence (Post-Approval)
- **Milestone 1 — Stabilization & Quick Wins (P0 + P2 hygiene):** Lock down `/api/ai/voice/*` auth, fix `FinalCompletionPage` file labels, stabilize `npm test` script, standardize `connection.controller.ts` onto `errorHandler`, add `'PUBLICATION'` to `NotificationCategory`, extract shared schedule-auth/link-validation helpers, resolve `oxlint` warnings.
- **Milestone 2 — Proposal & Admin Completion (P1):** Add Faculty Proposal Review tab + real guide selector in `ProposalEditorPage`, expose `facultyGuideId` in `AcademicSchedulePage`, build `/admin` portal (Users, Guide Allocation/Reassignment, All-Project Monitor, Audit/Reminders, Template & Repo Import UIs).
- **Milestone 3 — Student Project Registration & Team Formation (P1):** Add `ProjectTeam` model + `/api/teams/*` + student project registration (`NOT_PUBLISHED`) feeding into faculty guide approval & schedule initialization.
- **Milestone 4 — Task Board, Guide Chat & AI Progress Coach (P2):** Add `ProjectTask` Kanban board + progress %, Guide–Team chat channel, and AI Mentor read-only progress context integration.
- **Milestone 5 — Polish & Production Hardening (P3):** Persist Repository comments/likes, add Vite route-level `React.lazy`, introduce frontend Vitest/Playwright smoke tests, and validate live `AI_PROVIDER` + SMTP deployment configs.

---

## 13. Risks & Dependencies
- **Repository Isolation Risk:** Allowing students to create `Project` drafts must strictly default `publicationStatus: 'NOT_PUBLISHED'` and `verificationStatus: 'PENDING_VERIFICATION'` so `ProjectRepository.getAllAccessible()` never leaks active student projects into `/explore-projects` or similarity search.
- **Uncommitted User Edits:** `NotificationBell.tsx` and `FinalCompletionPage.tsx` contain local CSS edits; future edits in Milestone 1+ must merge cleanly without reverting them.
- **Parallel Test Contention:** Multiple test files share hardcoded MongoDB test DB names or `process.env` flags (`ALLOW_INMEMORY_FALLBACK`); refactoring test helpers for per-worker DB isolation is required before re-enabling concurrent test execution.

---

## 14. Files Changed During Milestone 0
- **Created:** `docs/audits/MILESTONE_0_AUDIT_AND_ARCHITECTURE.md` (this audit report).
- **Modified:** `0` existing files modified (pre-existing user edits in `src/components/notifications/NotificationBell.tsx` and `src/pages/FinalCompletionPage.tsx` preserved untouched).
- **Deleted / Renamed / Moved:** `0`.
