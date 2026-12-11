# CampusProjectHub — Milestone 1: Security, Stability & Lifecycle Protection

**Completion Date:** 2026-12-10  
**Workspace:** `D:\miniproject2.0`  
**Scope:** Work Packages A–F (Security hardening, faculty authorization, repository lifecycle protection, parallel test runner fix, API/upload/notification consistency, full regression verification). No Milestone 2+ features were started.

---

## 1. Executive Summary

Milestone 1 resolved every confirmed critical security, authorization, repository-protection, parallel-test, and API/UI consistency issue identified in `docs/audits/MILESTONE_0_AUDIT_AND_ARCHITECTURE.md` and the Milestone 0.1 Independent Audit Verification Report while preserving all existing working modules and pre-existing local user CSS edits (`src/components/notifications/NotificationBell.tsx` and `src/pages/FinalCompletionPage.tsx`).

- **Backend Parallel Test Suite (`npm test`):** **264 passed, 0 failed, 0 skipped** across **28 test files** (exit code `0`).
- **Backend Sequential Test Suite:** **264 passed, 0 failed, 0 skipped** across **28/28 files** (exit code `0`).
- **Backend & Frontend Typechecks (`tsc`):** `0` errors across backend and frontend (`tsconfig.app.json`, `tsconfig.node.json`).
- **Frontend Lint (`oxlint`):** `0` errors (`77` pre-existing warnings across `209` files).
- **Frontend Production Build (`vite build`):** Exit code `0` (`2,557` modules, `1,140.82 kB` single JS chunk warning).

---

## 2. Confirmed Issues Addressed

| Work Package | Confirmed Issue | Resolution Implemented |
| :--- | :--- | :--- |
| **WP-A** | `POST /api/ai/voice/transcribe` & `/synthesize` ran unauthenticated with a broad `25mb` `/api/ai/voice` JSON limit | Moved `authenticate` & `aiRateLimiter` above both routes; gated `/api/ai/voice/transcribe` with `authenticate` + `express.json({ limit: '10mb' })`, leaving `/synthesize` & `/sessions*` under the `2mb` limit; added `max(10_000_000)` Zod bound on `audioBase64`. |
| **WP-B** | Faculty proposal `list`, `canReadProposal`, and `facultyReview` only checked `submission.status !== 'DRAFT'` and allowed cross-guide access | Scoped `findForFaculty(facultyId?)`, `canReadProposal`, and `facultyReview` strictly to the assigned `submission.facultyId` (ignoring placeholders such as `'faculty-guide-default'`) while preserving explicit `admin` and student-owner access. |
| **WP-B** | `RepositoryController.getProjectById`, `reviewSubmission`, and `getAuditTrail` granted any faculty member access to any non-`DRAFT` private submission | Added `facultyGuide.facultyId` schema field, persisted real guide identity across schedule/publication/draft flows, and gated non-public faculty access and reviews via `isAssignedRepositoryGuide(...)`. |
| **WP-C** | `ProjectSchema.publicationStatus` lacked a default for active projects; `ScheduleService.initializeSchedule` could attach to and overwrite historical/published repository projects | Automatically defaulted `publicationStatus: 'NOT_PUBLISHED'` for new active/student projects (without breaking `VERIFIED_HISTORICAL` / `FACULTY_APPROVED` seed records), filtered `listSchedulableDrafts` in schedule options, blocked `409 REPOSITORY_PROJECT_PROTECTED` attachments, and guarded `publishToRepository` against historical mutations. |
| **WP-D** | `npm test` failed/hung under parallel execution due to TCP port collisions (`5057`, `5058`) and unrejected `app.listen` promises | Added shared `startTestServer` (OS port `0`, `127.0.0.1`, `server.once('error', reject)`) and `closeTestServer` helpers in `testAuth.ts` and migrated all 10 hardcoded-port test suites. |
| **WP-E** | `FinalCompletionPage.tsx` advertised unsupported `.pptx`/`.svg`; `NotificationCategory` missed `'PUBLICATION'`; `connection.controller.ts` bypassed `errorHandler` | Aligned `FinalCompletionPage.tsx` labels and `accept` attributes with `PDF/DOCX/PNG/JPG/JPEG/WEBP`; added `'PUBLICATION'` across `notificationApiService.ts`, `NotificationsPage.tsx`, and `NotificationBell.tsx`; forwarded all `ConnectionController` catches to centralized `errorHandler` via `connection.routes.ts`. |

---

## 3. Files Changed and Reasons

### Backend Production Files
- `backend/src/app.ts` — Require `authenticate` before parsing `10mb` JSON payloads on `/api/ai/voice/transcribe`; bound all other voice routes to the standard `2mb` JSON limit.
- `backend/src/modules/ai/voice/voice.routes.ts` — Apply `router.use(authenticate)` and `router.use(aiRateLimiter)` before `/transcribe` and `/synthesize`.
- `backend/src/modules/ai/voice/voice.controller.ts` — Bound `transcribeSchema.audioBase64` (`max(10_000_000)`).
- `backend/src/modules/proposals/proposal.model.ts` — Export `LEGACY_PLACEHOLDER_FACULTY_IDS` and `isValidAssignedFacultyId`; support `assignedFacultyId` filtering in `proposalRepository.findForFaculty` and `inMemoryProposalStore.findForFaculty`.
- `backend/src/modules/proposals/proposal.controller.ts` — Enforce `isAssignedSupervisor` on `list`, `canReadProposal`, and `facultyReview` for `faculty` role while preserving `admin` and student-owner permissions.
- `backend/src/modules/repository/project.model.ts` — Add optional `facultyGuide.facultyId` index/field; default `publicationStatus: 'NOT_PUBLISHED'` on new non-verified/non-historical projects in `ProjectRepository.create` and `inMemoryProjectStore.create`; add `listSchedulableDrafts`.
- `backend/src/modules/repository/repository.submission.service.ts` — Support optional `facultyId` and `facultyGuideName` on student draft creation (ignoring placeholder IDs) and set `publicationStatus: 'NOT_PUBLISHED'`.
- `backend/src/modules/repository/repository.controller.ts` — Enforce `isAssignedRepositoryGuide` on private/unverified `getProjectById`, `reviewSubmission`, and `getAuditTrail`; preserve public catalog queries and contact masking.
- `backend/src/modules/schedules/schedule.service.ts` — Switch `getInitializationOptions` to `ProjectRepository.listSchedulableDrafts('rvce-main')`; reject attaching schedules to historical/published repository projects (`409 REPOSITORY_PROJECT_PROTECTED`); set `publicationStatus: 'NOT_PUBLISHED'` and `facultyGuide.facultyId` on `newProject`.
- `backend/src/modules/final-lifecycle/lifecycle.service.ts` — Guard `publishToRepository` against mutating `ADMIN_IMPORTED_HISTORICAL`, `VERIFIED_HISTORICAL`, or unrelated `sourceScheduleId` records (`409 HISTORICAL_PROJECT_PROTECTED`); persist `facultyGuide.facultyId`.
- `backend/src/modules/connections/connection.controller.ts` — Standardize all error paths through `next(error)` (`errorHandler`) instead of manual status formatting.
- `backend/src/modules/connections/connection.routes.ts` — Forward `next` into every `connectionController` route handler.

### Backend Test Files
- `backend/src/tests/helpers/testAuth.ts` — Added `startTestServer` (ephemeral port `0`, `error` listener rejection) and `closeTestServer`.
- `backend/src/tests/voice.test.ts` — Added HTTP security tests covering `401` on unauthenticated, invalid, expired, and revoked tokens, `200` for valid callers, and `413` for >2MB payloads on non-transcribe endpoints.
- `backend/src/tests/academic.proposal.test.ts` — Bound real `facultyId` in submission fixture and added Tests 17–18 for cross-guide isolation and `faculty-guide-default` placeholder rejection.
- `backend/src/tests/repository.test.ts` — Bound `facultyId` in submission fixture and added Test 10 verifying cross-guide, unassigned, student, and admin repository access rules.
- `backend/src/tests/repository.intelligence.test.ts` — Bound `facultyId` in Test 3–4 submission fixture; migrated to `startTestServer`/`closeTestServer`.
- `backend/src/tests/task14.e2e.integration.test.ts` — Bound `facultyId` on proposal submission; migrated to `startTestServer`/`closeTestServer`.
- `backend/src/tests/task15.security.persistence.test.ts` — Bound `facultyId` on proposal submission; migrated to `startTestServer`/`closeTestServer`.
- `backend/src/tests/ai.test.ts`, `backend/src/tests/connection.intelligence.test.ts`, `backend/src/tests/evaluation.engine.test.ts`, `backend/src/tests/evaluation.test.ts`, `backend/src/tests/proposal.test.ts` — Migrated hardcoded ports (`5055`–`5059`, `5064`) to `startTestServer`/`closeTestServer`.
- `backend/src/tests/task1.academic.schedule.test.ts` — Added Test 9 verifying `NOT_PUBLISHED` default, search exclusion, initialization-options filtering, and `409` historical protection.
- `backend/src/tests/task6.final.publication.test.ts` — Added Test 9 verifying historical repository preservation and active project publication scoping.

### Frontend Files
- `src/pages/AcademicSchedulePage.tsx` — Default `projectChoiceMode` to `'new'` when `opts.projects.length === 0`.
- `src/pages/FinalCompletionPage.tsx` — Updated deliverable upload labels and `<input accept="...">` filters to match backend-supported `PDF`, `DOCX`, `PNG`, `JPG`, `JPEG`, and `WEBP` (preserving existing user padding change at line 508).
- `src/services/notificationApiService.ts` — Added `'PUBLICATION'` to `NotificationCategory`.
- `src/pages/NotificationsPage.tsx` — Added `'Publication'` category filter tab and icon handler.
- `src/components/notifications/NotificationBell.tsx` — Added `'PUBLICATION'` icon case (preserving existing user dropdown positioning changes at lines 150 and 171).

### Documentation Created
- `docs/milestones/MILESTONE_1_COMPLETION_REPORT.md` — This completion report.

---

## 4. Security Changes and Authorization Rules

1. **AI Voice Endpoints (`/api/ai/voice/*`):** All routes now require a valid, non-revoked Bearer JWT (`authenticate`) and IP/user rate limiting (`aiRateLimiter`). `/api/ai/voice/transcribe` enforces authentication *before* parsing up to `10mb` JSON payloads (`audioBase64` capped at 10,000,000 chars); `/synthesize` and `/sessions*` remain bounded to `2mb`.
2. **Academic Proposal Access (`/api/proposals/*` & `/api/ai/proposals/*`):**
   - `student`: Can list, read, and edit only proposals where `proposal.studentId === req.user.id`.
   - `faculty`: Can list (`findForFaculty(req.user.id)`), read (`canReadProposal`), and review (`facultyReview`) only non-`DRAFT` proposals where `proposal.submission.facultyId === req.user.id` and is not a legacy placeholder (`'faculty-guide-default'`, `'default'`, `'unassigned'`, `'faculty-user'`, `'Assigned Faculty Guide'`).
   - `admin`: Retains administrative visibility across non-`DRAFT` proposals and triage review capability.
3. **Repository Submission & Dossier Access (`/api/repository/*`):**
   - Publicly verified/published records (`isProjectPubliclyVerified`: not `NOT_PUBLISHED`/`UNPUBLISHED`/`ARCHIVED` and `VERIFIED_HISTORICAL` or `FACULTY_APPROVED + APPROVED`) remain readable to authenticated catalog callers with student contacts masked.
   - Unpublished/non-public submissions (`getProjectById`, `reviewSubmission`, `getAuditTrail`) allow only the owner (`uploadedBy`), `admin`, or the explicitly assigned supervisor (`project.facultyGuide.facultyId` or linked `ProjectSchedule.facultyGuideId`/`createdByFacultyId` on non-`DRAFT` records).

---

## 5. Repository Lifecycle Safeguards

- **Default `NOT_PUBLISHED` Status:** `ProjectRepository.create` and `inMemoryProjectStore.create` automatically default `publicationStatus = 'NOT_PUBLISHED'` for newly created records that are not already verified historical or approved public records (`ADMIN_IMPORTED_HISTORICAL`, `VERIFIED_HISTORICAL`, or `FACULTY_APPROVED + APPROVED`). `ScheduleService.initializeSchedule` and `RepositorySubmissionService.createDraft` also set `publicationStatus: 'NOT_PUBLISHED'` explicitly.
- **Schedule Attachment Guard:** `ScheduleService.getInitializationOptions` uses `ProjectRepository.listSchedulableDrafts('rvce-main')` so historical/published projects no longer appear in the setup picker, and `ScheduleService.initializeSchedule` rejects attaching a schedule to any historical or published `Project` (`409 REPOSITORY_PROJECT_PROTECTED`). Existing `ProjectSchedule` versioning and multi-schedule compatibility are preserved without adding a destructive unique index on `ProjectSchedule.projectId`.
- **Publication Isolation:** `FinalLifecycleService.publishToRepository` verifies the linked `Project` is not `ADMIN_IMPORTED_HISTORICAL`, `VERIFIED_HISTORICAL`, or owned by another `sourceScheduleId` (`409 HISTORICAL_PROJECT_PROTECTED`) before updating it cleanly in place.

---

## 6. Test-Port and Parallel-Runner Fixes

- Replaced all 10 hardcoded HTTP test server ports (`5055`–`5059`, `5064`, `5074`, `5075`) with shared `startTestServer(app)` and `closeTestServer(server)` helpers in `backend/src/tests/helpers/testAuth.ts`.
- `startTestServer` binds OS-assigned ephemeral port `0` on `127.0.0.1` and registers `server.once('error', reject)` before `server.listen(...)` so bind/startup errors reject immediately rather than hanging `before()` hooks.

---

## 7. API / Upload / Notification Consistency Changes

- **Upload Formats (`FinalCompletionPage.tsx`):** Removed unsupported `PPTX` and `SVG` extensions from upload box labels and added explicit `accept` filters (`.pdf,.docx`, `.png,.jpg,.jpeg,.webp,.pdf`, `.png,.jpg,.jpeg,.webp`) matching `backend/src/modules/activity-submissions/evidence.storage.ts`.
- **Notification Category (`PUBLICATION`):** Synchronized `'PUBLICATION'` across `notificationApiService.ts` (`NotificationCategory`), `NotificationsPage.tsx` (filter tab + icon), and `NotificationBell.tsx` (icon switch).
- **Centralized Error Hygiene (`connection.controller.ts` + `connection.routes.ts`):** Delegated all `ConnectionController` errors via `next(error)` to `errorHandler`, ensuring consistent `400`/`403`/`404`/`409`/`503` responses and production `500` message sanitization.

---

## 8. Exact Test and Build Results

| Check | Exact Command | Exit Code | Results / Details |
| :--- | :--- | :---: | :--- |
| **Backend Typecheck** | `Set-Location backend; npx tsc --noEmit` | `0` | Clean (`0` errors). |
| **Backend Full Suite (Parallel)** | `Set-Location backend; npm test` (`tsx --test src/tests/*.test.ts`) | `0` | **`264` passed, `0` failed, `0` skipped** across `28` test files (`23` suites + subtests). |
| **Backend Full Suite (Sequential)** | Loop running `.\node_modules\.bin\tsx.cmd --test --test-reporter=tap $f.FullName` per file | `0` | **`28/28` files exited `0`; `264` tests, `264` passed, `0` failed, `0` skipped.** |
| **Frontend Lint** | `npm run lint` (`oxlint`) | `0` | `0` errors, `77` pre-existing warnings across `209` files. |
| **Frontend Typecheck (App)** | `npx tsc -p tsconfig.app.json --noEmit` | `0` | Clean (`0` errors). |
| **Frontend Typecheck (Node)** | `npx tsc -p tsconfig.node.json --noEmit` | `0` | Clean (`0` errors). |
| **Frontend Vite Build** | `npx vite build --outDir $env:TEMP\cph_vite_dist_m1` *(temp dir removed after)* | `0` | Built `2,557` modules in `6.04s`; warning: single JS chunk `1,140.82 kB` (`>500 kB`). |

---

## 9. Existing User Changes Preserved

- Verified via `git diff src/components/notifications/NotificationBell.tsx src/pages/FinalCompletionPage.tsx`:
  - `NotificationBell.tsx` keeps the user's dropdown positioning edits (`absolute right-0 mt-2 ...`) at lines 150 and 171.
  - `FinalCompletionPage.tsx` keeps the user's main container padding edit (`py-8 sm:py-10`) at line 508.
- No files were reset, discarded, deleted, renamed, or overwritten.

---

## 10. Remaining Bugs and Risks

- **JWT Storage in `localStorage`:** Client auth tokens remain in `localStorage` (`sessionService.ts`), which is unchanged in Milestone 1 and carries XSS token-read risk relative to `HttpOnly` cookies.
- **Browser UI & Frontend Unit Tests:** No automated frontend unit or Playwright/Cypress browser tests exist in the repository; frontend changes were verified via `oxlint`, `tsc`, and `vite build`, not automated browser execution.
- **Unsplit Frontend Bundle & Lint Warnings:** Vite single JS chunk warning (`1,140.82 kB`) and `77` pre-existing `oxlint` warnings (`react-hooks/exhaustive-deps`, `react/immutability` in `AcademicSchedulePage.tsx`, `no-unused-vars`) remain out of Milestone 1 scope.
- **Legacy Unassigned Records:** Pre-existing database proposals/projects with `'faculty-guide-default'` or missing `facultyGuide.facultyId` can no longer be modified by arbitrary faculty accounts and require Admin review or explicit guide assignment UI in Milestone 2.

---

## 11. Deferred Features (Milestone 2+)

Not started per scope boundaries: `ProjectTeam` model/UI, Student-initiated project registration UI, `ProjectTask` Kanban board, Guide–student messaging, Admin portal UI, Faculty AI Proposal Review UI, AI Mentor live progress context, Repository community likes/comments persistence, and route-level `React.lazy` code splitting.

---

## 12. Evidence of Real Workflow Verification

Automated HTTP/MongoDB integration tests executed in Milestone 1 directly verified all 10 required workflows:
1. Unauthenticated, invalid, expired, and revoked voice calls return `401` (`voice.test.ts` #9).
2. Authenticated `/transcribe` and `/synthesize` return `200` with expected transcripts/WAV audio (`voice.test.ts` #9).
3. Unrelated faculty receive `403` on another guide's proposal and placeholder `'faculty-guide-default'` (`academic.proposal.test.ts` #17, #18).
4. Unrelated faculty receive `403` on private/unassigned repository submissions and audit trails (`repository.test.ts` #10).
5. Assigned faculty can access/review assigned proposals (`academic.proposal.test.ts` #13, #17), repository submissions (`repository.test.ts` #7, #10), schedules, and publications.
6. Admin permissions work across unassigned proposals (`academic.proposal.test.ts` #18), repository drafts (`repository.test.ts` #10), and schedule templates (`task1` #7).
7. Published/historical repository projects are excluded from initialization options, reject `POST /api/schedules` with `409 REPOSITORY_PROJECT_PROTECTED`, and remain unchanged (`task1` #9, `task6` #9).
8. New active projects start with `publicationStatus: 'NOT_PUBLISHED'` and stay hidden from `/api/repository/search` until explicit final publication (`task1` #9, `task6` #5–#7).
9. UI upload labels and `<input accept>` attributes in `FinalCompletionPage.tsx` match backend `evidence.storage.ts` extensions (`PDF/DOCX/PNG/JPG/JPEG/WEBP`); browser-level interactive upload clicking was not executed in a live browser.
10. Full parallel backend suite (`npm test`) completed cleanly in `28` files (`264/264` passing, `0` port collisions).

---

## 13. Migration & Deployment Considerations

- **No Destructive Migrations Needed:** `facultyGuide.facultyId` and `publicationStatus` changes are strictly additive (`String` identifiers preserved; no `ObjectId` conversions).
- **Existing Unassigned Records:** Any legacy MongoDB `academic_proposals` with `submission.facultyId: 'faculty-guide-default'` or `projects` missing `facultyGuide.facultyId` are treated as unassigned for regular `faculty` users and remain accessible to `admin`.
- **Environment:** Production deployments must keep `ALLOW_INMEMORY_FALLBACK=false` and ensure MongoDB + persistent private evidence volume (`EVIDENCE_STORAGE_DIR`) are mounted.
