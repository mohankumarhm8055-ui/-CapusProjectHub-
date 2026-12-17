# CampusProjectHub — Phase 10 Full Regression & Authentication Security Audit

**Workspace:** `D:\miniproject2.0`  
**Audit Scope:** Full application validation, authentication & academic profile security audit, faculty governance audit, and sequential backend/frontend regression following the Student & Faculty Registration & Onboarding redesign.  
**Git Branch / HEAD:** `main` @ `2de2109` (no commits, pushes, resets, or deployments executed)  
**Protected Files Preserved:**
- `src/pages/FinalCompletionPage.tsx`: pre-existing user changes preserved (`+98 / -17`, `115` diff lines)
- `src/components/notifications/NotificationBell.tsx`: unchanged (`0` diff lines)

---

## 1. Test Suite Inventory

Discovered `35` `*.test.ts` suites under `backend/src/tests/`:

| # | Test Suite File | Module / Coverage Scope |
| :-: | :--- | :--- |
| 1 | `academic.proposal.test.ts` | Academic proposal generation, sections, readiness, versioning, export, faculty review |
| 2 | `ai.test.ts` | AI Project Mentor conversations, mock provider mode, context handling |
| 3 | `auth.onboarding.test.ts` | Redesigned 3-field student signup, progressive academic gate, USN uniqueness, single-use faculty invitations, approval workflows, RBAC & JWT/session checks |
| 4 | `connection.intelligence.test.ts` | Senior-junior mentorship directory privacy, connection requests, in-app messaging |
| 5 | `continuity.phase1.test.ts` | Continuity domain validators, schemas, permission guards, SSRF & secret-free checks |
| 6 | `continuity.phase2.integration.test.ts` | Continuity APIs, traceability, ADRs, knowledge passports, understanding, reproduction supervision, sanitized dossier |
| 7 | `conversational.engine.test.ts` | AI Mentor conversational intent classification and multi-turn responses |
| 8 | `critical.bugfix.mentor.voice.test.ts` | Voice transcription/synthesis security & mentor continuity regression checks |
| 9 | `evaluation.engine.test.ts` | Deterministic feature evaluation engine and scope generation |
| 10 | `evaluation.test.ts` | Feature evaluation routes, persistence, and mentor integration |
| 11 | `knowledge.test.ts` | Curated knowledge base indexing and retrieval |
| 12 | `master.product.regression.test.ts` | Role dashboards, repository likes/bookmarks/comments, public repository masking, workspace dev links |
| 13 | `milestone2.lifecycle.test.ts` | Project registration lifecycle, team creation/invites, guide allocation/reassignment, schedule linking |
| 14 | `milestone3.workspace.test.ts` | Workspace RBAC, task lifecycle state machine, milestones, discussions, workspace AI Mentor |
| 15 | `phase2.intelligence.test.ts` | Project Intelligence analysis, evidence SSRF validation, readiness decisions |
| 16 | `proposal.test.ts` | Proposal repository persistence and faculty comments history |
| 17 | `repository.intelligence.test.ts` | Semantic similarity and repository duplicate detection |
| 18 | `repository.test.ts` | Repository search, ingestion, student submissions, review, audit trail RBAC |
| 19 | `task1.academic.schedule.test.ts` | Academic schedule template versioning, initialization, publishing, role scoping |
| 20 | `task12.quality.assurance.test.ts` | Cross-module quality assurance assertions |
| 21 | `task14.e2e.integration.test.ts` | End-to-end backend lifecycle workflow integration |
| 22 | `task15.security.persistence.test.ts` | Password scrypt hashing, session invalidation, RBAC, DB fail-closed `503` recovery |
| 23 | `task19.mentor.intelligence.test.ts` | AI Mentor project intelligence & typo-tolerance flows |
| 24 | `task2.activity.submission.test.ts` | Student activity evidence uploads, resubmissions, private file downloads |
| 25 | `task20.quality.evaluation.test.ts` | Automated AI response quality evaluation benchmark |
| 26 | `task21.personalization.test.ts` | Student learning profile personalization and reset boundaries |
| 27 | `task22.comparison.research.gap.test.ts` | Idea comparison and research gap synthesis |
| 28 | `task23.acceptance.e2e.test.ts` | Full AI Mentor 15-step workflow + DB restart persistence + failure recovery matrix |
| 29 | `task24.usability.feedback.test.ts` | Message feedback submission and usability metrics |
| 30 | `task26.existing.vs.proposed.test.ts` | Existing system vs proposed architecture comparative validation |
| 31 | `task3.weekly.report.test.ts` | Weekly progress drafts, contributions, submissions, faculty feedback |
| 32 | `task4.notifications.reminders.test.ts` | In-app notifications, preferences, broadcasts, reminder engine |
| 33 | `task5.faculty.review.test.ts` | Faculty review dashboard, submission decisions, weekly report reviews |
| 34 | `task6.final.publication.test.ts` | Final deliverables, completion review, controlled repository publication & unpublish |
| 35 | `voice.test.ts` | Voice transcription/synthesis authentication, payload guards, error handling |

---

## 2. Individual Test Results (Post-Final-Edit Sequential Execution)

All `35` suites executed one-by-one sequentially via `.\node_modules\.bin\tsx.cmd --test --test-reporter=tap` against isolated test databases with zero parallel DB interference (`Total runtime: 6m59s`).

| # | Test Suite File | Exit Code | Status | Tests | Pass | Fail | Skipped | Cancelled | Duration (s) |
| :-: | :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| 1 | `academic.proposal.test.ts` | `0` | `PASS` | `18` | `18` | `0` | `0` | `0` | `12.23` |
| 2 | `ai.test.ts` | `0` | `PASS` | `9` | `9` | `0` | `0` | `0` | `14.87` |
| 3 | `auth.onboarding.test.ts` | `0` | `PASS` | `6` | `6` | `0` | `0` | `0` | `14.69` |
| 4 | `connection.intelligence.test.ts` | `0` | `PASS` | `18` | `18` | `0` | `0` | `0` | `9.70` |
| 5 | `continuity.phase1.test.ts` | `0` | `PASS` | `7` | `7` | `0` | `0` | `0` | `11.66` |
| 6 | `continuity.phase2.integration.test.ts` | `0` | `PASS` | `7` | `7` | `0` | `0` | `0` | `16.21` |
| 7 | `conversational.engine.test.ts` | `0` | `PASS` | `9` | `9` | `0` | `0` | `0` | `5.48` |
| 8 | `critical.bugfix.mentor.voice.test.ts` | `0` | `PASS` | `17` | `17` | `0` | `0` | `0` | `5.03` |
| 9 | `evaluation.engine.test.ts` | `0` | `PASS` | `15` | `15` | `0` | `0` | `0` | `9.72` |
| 10 | `evaluation.test.ts` | `0` | `PASS` | `9` | `9` | `0` | `0` | `0` | `9.57` |
| 11 | `knowledge.test.ts` | `0` | `PASS` | `6` | `6` | `0` | `0` | `0` | `5.09` |
| 12 | `master.product.regression.test.ts` | `0` | `PASS` | `6` | `6` | `0` | `0` | `0` | `17.61` |
| 13 | `milestone2.lifecycle.test.ts` | `0` | `PASS` | `7` | `7` | `0` | `0` | `0` | `15.31` |
| 14 | `milestone3.workspace.test.ts` | `0` | `PASS` | `4` | `4` | `0` | `0` | `0` | `15.06` |
| 15 | `phase2.intelligence.test.ts` | `0` | `PASS` | `8` | `8` | `0` | `0` | `0` | `16.44` |
| 16 | `proposal.test.ts` | `0` | `PASS` | `11` | `11` | `0` | `0` | `0` | `9.48` |
| 17 | `repository.intelligence.test.ts` | `0` | `PASS` | `11` | `11` | `0` | `0` | `0` | `10.24` |
| 18 | `repository.test.ts` | `0` | `PASS` | `10` | `10` | `0` | `0` | `0` | `9.98` |
| 19 | `task1.academic.schedule.test.ts` | `0` | `PASS` | `9` | `9` | `0` | `0` | `0` | `13.49` |
| 20 | `task12.quality.assurance.test.ts` | `0` | `PASS` | `19` | `19` | `0` | `0` | `0` | `5.57` |
| 21 | `task14.e2e.integration.test.ts` | `0` | `PASS` | `7` | `7` | `0` | `0` | `0` | `10.53` |
| 22 | `task15.security.persistence.test.ts` | `0` | `PASS` | `9` | `9` | `0` | `0` | `0` | `14.66` |
| 23 | `task19.mentor.intelligence.test.ts` | `0` | `PASS` | `15` | `15` | `0` | `0` | `0` | `29.16` |
| 24 | `task2.activity.submission.test.ts` | `0` | `PASS` | `7` | `7` | `0` | `0` | `0` | `13.27` |
| 25 | `task20.quality.evaluation.test.ts` | `0` | `PASS` | `6` | `6` | `0` | `0` | `0` | `8.45` |
| 26 | `task21.personalization.test.ts` | `0` | `PASS` | `6` | `6` | `0` | `0` | `0` | `6.91` |
| 27 | `task22.comparison.research.gap.test.ts` | `0` | `PASS` | `6` | `6` | `0` | `0` | `0` | `7.22` |
| 28 | `task23.acceptance.e2e.test.ts` | `0` | `PASS` | `5` | `5` | `0` | `0` | `0` | `21.28` |
| 29 | `task24.usability.feedback.test.ts` | `0` | `PASS` | `2` | `2` | `0` | `0` | `0` | `9.97` |
| 30 | `task26.existing.vs.proposed.test.ts` | `0` | `PASS` | `6` | `6` | `0` | `0` | `0` | `8.73` |
| 31 | `task3.weekly.report.test.ts` | `0` | `PASS` | `5` | `5` | `0` | `0` | `0` | `9.38` |
| 32 | `task4.notifications.reminders.test.ts` | `0` | `PASS` | `6` | `6` | `0` | `0` | `0` | `12.62` |
| 33 | `task5.faculty.review.test.ts` | `0` | `PASS` | `5` | `5` | `0` | `0` | `0` | `10.45` |
| 34 | `task6.final.publication.test.ts` | `0` | `PASS` | `9` | `9` | `0` | `0` | `0` | `11.72` |
| 35 | `voice.test.ts` | `0` | `PASS` | `10` | `10` | `0` | `0` | `0` | `8.02` |

### Static Analysis, Builds & Browser Verification (Post-Final-Edit)

| Check | Command | Exit Code | Result Summary | Warnings / Notes |
| :--- | :--- | :-: | :--- | :--- |
| Frontend Lint | `npm run lint -- --quiet` | `0` | **0 errors** across 274 files (`992ms`) | `96` pre-existing lint warnings |
| Frontend App TypeScript | `npx tsc -p tsconfig.app.json --noEmit` | `0` | **0 errors** | Clean |
| Frontend Node TypeScript | `npx tsc -p tsconfig.node.json --noEmit` | `0` | **0 errors** | Clean |
| Frontend Production Build | `npm run build` (`tsc -b && vite build`) | `0` | Built `2582` modules (`2.96s`) into `dist/` | Clean |
| Backend TypeScript Build | `npm run build` (`tsc` in `backend/`) | `0` | **0 errors** | Clean |
| Playwright Chromium E2E | `phase_onboarding_e2e.py` (isolated DB) | `0` | Desktop (`1440x900`, `1280x860`), Tablet (`768x1024`), Mobile (`390x844`) all **PASS** | `0` console/page errors, `0` HTTP `5xx`, `0` horizontal overflow |

---

## 3. Total Tests Passed and Failed

- **Total Backend Suites Discovered & Executed:** `35 / 35` (`0` unexecuted, `0` skipped suites)
- **Passed Suites:** `35`
- **Failed Suites:** `0`
- **Total Individual Backend Tests Executed:** `310`
- **Passed Individual Tests:** `310`
- **Failed Individual Tests:** `0`
- **Skipped Tests:** `0`
- **Cancelled Tests:** `0`

---

## 4. Authentication Security Findings

1. **Password Hashing & Validation (`backend/src/modules/auth/auth.service.ts`):**
   - Uses per-user 16-byte random salt (`crypto.randomBytes(16)`) + `crypto.scryptSync(password, salt, 64)` (`scrypt:${salt}:${derivedKey}`) verified with `crypto.timingSafeEqual`.
   - `validatePasswordStrength` enforces 8–128 chars, at least one letter + one digit/symbol, and rejects `COMMON_WEAK_PASSWORDS`. Applied consistently to student signup, faculty invitation signup, faculty access request, and admin provisioning.
2. **Registration & Role Escalation Prevention (`auth.controller.ts`, `auth.service.ts`):**
   - `role: 'admin'` self-registration is strictly blocked (`403 ADMIN_SELF_REGISTRATION_FORBIDDEN`).
   - `role: 'faculty'` via `POST /api/auth/register` without a valid cryptographic `invitationToken` (or explicitly passed configured `FACULTY_INVITE_CODE`) is rejected (`403 FACULTY_INVITATION_REQUIRED`).
   - `PUT /api/auth/profile` uses Zod `UpdateAcademicProfileSchema`, which omits `role`, `isActive`, and `approvalStatus`; extra payload fields (e.g., `{ role: 'faculty' }`) are stripped cleanly.
3. **Login, JWT Validation & Session Revocation (`auth.middleware.ts`, `session.model.ts`, `auth.service.ts`):**
   - JWTs are signed with `config.JWT_SECRET` and carry a unique `jti`, `sub`, `role`, `email`, and `name`.
   - `authenticate` never trusts `X-Student-Id` or `X-User-Role` headers; every request verifies JWT signature/expiry, active `AuthSession` (`revokedAt: { $exists: false }`, `expiresAt > new Date()`, backed by MongoDB TTL index on `expiresAt`), user `isActive === true`, and `getEffectiveApprovalStatus(user) === 'APPROVED'`.
   - Logout (`POST /api/auth/logout`), rejection (`REJECT`), or deactivation (`isActive: false`) revokes server-side session records immediately.
   - `auth.onboarding.test.ts` verified tampered JWTs return `401` and post-logout tokens return `401 SESSION_REVOKED`.
4. **Rate Limiting (`backend/src/middleware/rateLimit.ts`, `auth.routes.ts`):**
   - `authRateLimiter` enforces `30` requests per `15` minutes per IP (`429 AUTH_RATE_LIMIT_EXCEEDED`) across `/faculty-invitations/validate`, `/faculty/register`, `/faculty/request-access`, `/register`, `/login`, and `/bootstrap-admin`.
5. **Email Ownership vs. Invitation Matching (Important Finding & Resolution):**
   - **Verified invariant:** The `User` schema (`user.model.ts`) does **not** set or store any `emailVerified: true` flag based on an invitation email match, and no route treats an invitation match as proof of inbox ownership. Matching `invitationToken` + `intendedEmail` proves possession of an administrator-issued single-use token, not email inbox control.
   - **Wording fix applied during audit:** Updated `AuthController.registerFaculty` (`backend/src/modules/auth/auth.controller.ts`) response message from `'Faculty account registered and verified.'` to `'Faculty account registered via administrator invitation.'` so the API does not imply inbox verification.
   - **Missing Email-Verification Mechanism (Documented Gap):** CampusProjectHub currently has no outbound SMTP OTP or signed email-confirmation link flow to verify mailbox ownership at student signup, faculty invitation signup, or password reset (`SignInPage.tsx` displays an institutional coordinator notice).

---

## 5. Academic Profile Security Findings

1. **Progressive Academic Gating (`user.model.ts`, `registration.service.ts`, `team.service.ts`):**
   - New v2 student accounts created with 3 fields (`fullName`, `email`, `password`) start with `onboardingVersion: 2`, `academicProfileCompleted: false`, and `profileStatus.projectEligible: false`.
   - Server-side `assertStudentProjectEligibility` blocks direct API bypass attempts with `403 ACADEMIC_PROFILE_INCOMPLETE` across:
     - `POST /api/registrations` (`RegistrationService.createRegistration`)
     - `POST /api/registrations/:projectId/submit` (`RegistrationService.submitRegistration`)
     - `POST /api/teams` (`TeamService.createTeam` — checked before project lookup)
     - `POST /api/teams/:teamId/respond` when `decision === 'ACCEPT'` (`TeamService.respondToInvitation`; `REJECT` remains permitted).
   - Exploratory AI Mentor workflows (`/api/ai/...`, `/api/proposals/...`) and repository discovery remain accessible right after signup, matching onboarding design.
2. **USN Uniqueness & Consistency (`user.model.ts`, `auth.service.ts`, `team.service.ts`):**
   - `normalizeStudentUsn` strips spaces and hyphens and uppercases student USNs (`1rv-23cs001` and `1RV23CS001` normalize identically to `1RV23CS001`).
   - Partial unique index `uniq_student_usn_normalized` on `{ role: 'student', usnNormalized: { $type: 'string' } }` backs application-layer duplicate checks across create/update (`409 USN_ALREADY_EXISTS`), and `findStudentByIdentifier` allows case/punctuation-tolerant teammate invitations while syncing updated USNs onto `ProjectTeam` members upon invitation acceptance.
   - **Audit Note on Legacy Pre-v2 Docs:** Existing pre-v2 student records created without `usnNormalized` still match exact case-insensitive USNs via regex in `UserRepository.findStudentByUsn`, whereas space/hyphen normalization relies on `usnNormalized` being populated (automatically added on profile save without requiring a destructive migration).
3. **Legacy Account Compatibility:**
   - Verified via `auth.onboarding.test.ts` and Playwright E2E that pre-v2 students without `onboardingVersion === 2` (`onboardingVersion !== 2 && academicProfileCompleted !== false`) log in cleanly and remain `projectEligible: true`.

---

## 6. Faculty Invitation & Administration Findings

1. **Invitation Token Lifecycle (`facultyInvitation.model.ts`, `auth.service.ts`):**
   - Raw 256-bit `base64url` invitation tokens are returned **once** at creation (`POST /api/auth/admin/faculty-invitations`) and never persisted in MongoDB; only SHA-256 `tokenHash` and `tokenPreview` (`...<last6>`) are stored.
   - Atomic `consumeActiveByTokenHash` (`findOneAndUpdate` filtering `{ tokenHash, status: 'ACTIVE', expiresAt: { $gt: now } }`) defeats parallel single-use replay attacks (`Promise.allSettled` verified strictly 1 fulfilled / 1 rejected), with rollback to `ACTIVE` if downstream user creation fails.
   - Enforces `INVITATION_EMAIL_MISMATCH`, `INVITATION_INSTITUTION_MISMATCH`, `INVITATION_EXPIRED`, `INVITATION_REVOKED`, and `INVITATION_USED`.
2. **Pending Faculty Requests & RBAC (`auth.routes.ts`, `auth.service.ts`):**
   - `POST /api/auth/faculty/request-access` honors `FACULTY_SELF_REQUEST_ENABLED` and stores applicants with `isActive: false`, `approvalStatus: 'PENDING_APPROVAL'`.
   - Unapproved and rejected faculty cannot log in (`403 FACULTY_APPROVAL_PENDING` / `403 FACULTY_ACCESS_REJECTED`), cannot pass `verifyBearerToken`, and are excluded from `GET /api/registrations/guides`.
   - Non-admin users (`student` and approved `faculty`) are rejected with `403 FORBIDDEN` across `/api/auth/admin/faculty-requests*` and `/api/auth/admin/faculty-invitations*`.
3. **Guide & Supervisor Assignment Hardening (Audit Fixes Applied):**
   - `registration.service.ts` (`resolveFacultyGuide`) already rejected inactive/unapproved faculty (`400 INVALID_FACULTY_GUIDE`).
   - **Fixed Gap 1 (`schedule.service.ts` — `initializeSchedule`):** Previously verified only `targetGuide.role`, not `isActive` or `approvalStatus`. Updated to enforce `targetGuide.isActive && getEffectiveApprovalStatus(targetGuide) === 'APPROVED'` (`400 INVALID_FACULTY_GUIDE`).
   - **Fixed Gap 2 (`continuity.service.ts` — `assignSupervisorByAdmin`):** Previously verified `assignedUser.role` without checking `isActive` or `approvalStatus`. Updated to enforce `assignedUser.isActive && getEffectiveApprovalStatus(assignedUser) === 'APPROVED'` (`409 FACULTY_SUPERVISOR_UNAPPROVED`).
   - Added automated assertions covering all three guide-assignment boundaries (`assign-guide`, `initializeSchedule`, `assign-supervisor`) in `auth.onboarding.test.ts`.

---

## 7. Existing Module Regression Findings

Across all `35` executed test suites (`310/310` individual tests) plus Playwright browser checks (`dist/` + `backend/dist/server.js`):
- **Project Registration & Team Management:** Draft/submit/resubmit/review transitions, 4-member team invitations/acceptances/disbanding, concurrency uniqueness, and incomplete-profile gating pass cleanly (`milestone2.lifecycle.test.ts`, `auth.onboarding.test.ts`).
- **Guide Allocation & Academic Schedules:** Guide assignment/reassignment rollback, schedule access revocation on reassignment, template versioning, and schedule publication pass (`milestone2.lifecycle.test.ts`, `task1.academic.schedule.test.ts`).
- **Workspace, Tasks, Milestones, Discussions & Development Links:** Role scoping, task transition validation, acceptance criteria guards, blockers, milestones progress metrics, scoped discussions, and validated development URLs pass (`milestone3.workspace.test.ts`, `master.product.regression.test.ts`).
- **Weekly Reports, Activity Submissions & Faculty Reviews:** Evidence uploads, private file download RBAC, weekly contributions, faculty feedback/reviews pass (`task2`, `task3`, `task5`).
- **AI Mentor & Voice Intelligence:** Proposal generation, evaluation, idea comparison, personalization, authenticated/SSRF-protected voice routes pass (`ai.test.ts`, `academic.proposal.test.ts`, `task19`–`task24`, `voice.test.ts`, `critical.bugfix.mentor.voice.test.ts`).
- **Notifications, Final Completion & Repository:** Broadcasts, reminder readiness, final lifecycle approval, controlled repository publication/unpublish, PII masking on public routes, and continuity verification/reproduction separation all pass (`task4`, `task6`, `repository.test.ts`, `master.product.regression.test.ts`, `continuity.phase1.test.ts`, `continuity.phase2.integration.test.ts`).
- **Zero regressions** from the onboarding redesign were observed in any module (`testAuth.ts` updated solely to supply eligible student academic fields for baseline test fixtures).

---

## 8. Unresolved Issues & Documented Limitations

1. **No Inbound/Outbound Email Verification or Password Reset:** SMTP email confirmation/OTP and self-service password reset links are not implemented; administrator invitation links are copied manually from `/admin` (`Users` tab).
2. **Pre-Existing ESLint (`oxlint`) Warnings:** `96` lint warnings (`0` errors) remain in legacy/existing frontend files.
3. **Legacy USN Punctuation Backfill:** Un-migrated pre-v2 student records lacking `usnNormalized` are checked via exact case-insensitive USN regex rather than space/hyphen-stripped normalization until their profile is saved or backfilled.
4. **AI Provider Mode & Rate Limit Scope:** `AI_PROVIDER` runs in `mock` mode locally/by default when external LLM credentials are omitted; `authRateLimiter` (`30 req / 15m` per IP) enforces per-IP limits uniformly across public auth routes.

---

## 9. Changed-File Inventory

**Hardened & Updated During Phase 10 Audit:**
- `backend/src/modules/continuity/continuity.service.ts` (`assignSupervisorByAdmin` active + approved faculty check)
- `backend/src/modules/schedules/schedule.service.ts` (`initializeSchedule` active + approved guide check)
- `backend/src/modules/auth/auth.controller.ts` (accurate non-email-verified faculty invitation registration message)
- `backend/src/tests/auth.onboarding.test.ts` (expanded with incomplete invite-accept gate, JWT/session revocation, non-admin RBAC, and all 3 guide-assignment boundary tests)
- `docs/milestones/PHASE_10_REGRESSION_SECURITY_AUDIT.md` (new report)

**Onboarding Redesign Working-Tree Files (Preserved & Verified):**
- **Backend:** `backend/.env.example`, `backend/src/config/env.ts`, `backend/src/server.ts`, `backend/src/modules/auth/facultyInvitation.model.ts`, `backend/src/modules/auth/user.model.ts`, `backend/src/modules/auth/auth.service.ts`, `backend/src/modules/auth/auth.routes.ts`, `backend/src/modules/registrations/registration.service.ts`, `backend/src/modules/teams/team.service.ts`, `backend/src/tests/helpers/testAuth.ts`
- **Frontend:** `src/services/sessionService.ts`, `src/services/authService.ts`, `src/services/lifecycleApiService.ts`, `src/components/onboarding/AcademicProfileCard.tsx`, `src/pages/SignUpPage.tsx`, `src/pages/SignInPage.tsx`, `src/pages/DashboardPage.tsx`, `src/pages/ProjectRegistrationPage.tsx`, `src/pages/NetworkProfilePage.tsx`, `src/pages/AdminPortalPage.tsx`

---

## 10. Final Readiness Recommendation

**READY WITH DOCUMENTED LIMITATIONS**
