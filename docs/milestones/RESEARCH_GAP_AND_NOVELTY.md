# Academic Documentation — CampusProjectHub

**Repository Baseline:** `D:\miniproject2.0` (`main` @ `2de2109`)

---

## 1. Project Title
**CampusProjectHub: An Evidence-Verified Academic Project Lifecycle, Continuity Intelligence, and Fresh-Team Reproduction Platform**

---

## 2. Abstract
Engineering institutions produce large volumes of student mini-projects and capstone deliverables every semester, yet most project artifacts become inaccessible, unrunnable, or poorly understood immediately after final evaluation. Existing academic portals typically track administrative approvals and static PDF reports without verifying setup reproducibility, architectural rationale, or cross-team maintainability. **CampusProjectHub** addresses this institutional knowledge-loss problem by integrating an end-to-end academic project lifecycle platform with a **Project Continuity & Verification Engine**. Built using React, TypeScript, Express, and MongoDB/Mongoose, the system connects four-member student teams, faculty guides, institutional administrators, and incoming student cohorts across proposal approval, milestone tracking, workspace collaboration, deterministic evidence verification, architectural decision records (ADRs), secret-safe Knowledge Passports, individual module understanding reviews, and an impartial **Fresh-Team Reproduction Challenge** workflow that records baseline reproducibility and modification outcomes independently. All `34` automated backend integration/unit suites (`304/304` tests) and multi-viewport Playwright browser verification checks passed on the local baseline with zero errors.

---

## 3. Problem Statement
Conventional academic project supervision exhibits four persistent structural problems:
1. **Ephemeral Institutional Knowledge:** After graduation, source repositories often lack working configuration guides, known limitation records, and rationale behind design trade-offs, forcing junior cohorts to repeat solved problems or abandon prior work.
2. **Unverified Handover Quality:** "Working" demonstrations conducted on the original developer's laptop frequently omit prerequisite runtime versions, schema expectations, or environment variable keys (`envVariableKeys`), causing clean-room rebuilds to fail.
3. **Evaluation Conflation and Conflict of Interest:** Original guides evaluate their own supervised teams without independent reproducibility checks, and generic pass/fail grading conflates whether a project cannot run at all versus whether a follow-on feature extension fails.
4. **Fragmented Academic Workflows:** Proposal drafting, team formation, guide allocation, weekly tracking, milestone submissions, repository search, and mentorship occur across disconnected tools without requirement-to-evidence traceability.

---

## 4. Existing System
Existing student project management approaches fall into three informal practices verified against campus workflows:
- **Ad-hoc Document & Spreadsheet Portals:** Institutional forms collect abstracts, guide names, and final `.pdf`/`.docx` reports at semester checkpoints with minimal validation linking objectives to implementation.
- **General Code Hosting (`GitHub`) + Generic Task Boards:** Students manage code in standalone repositories and tasks in external boards that remain uncoupled from university team limits, guide assignments, weekly faculty reviews, and graduation handover schemas.
- **Static Institutional Archives:** Completed project titles and abstracts sit in searchable or static catalogs without verified build/test instructions, architectural memory, or follow-on reproduction attempts.

---

## 5. Limitations of Existing Systems
1. **No Clean-Room Reproduction Proof:** Static report uploads and single-team demos do not verify whether another independent team can configure, launch, and test the application.
2. **Missing Secret Hygiene During Knowledge Handover:** Ad-hoc setup documents frequently leak credentials (`=`, API keys, DB connection strings) or omit required environment identifier lists altogether.
3. **Zero Requirement Traceability:** Objectives approved in early proposals are rarely linked deterministically to workspace tasks, submissions, deployment URLs, or faculty-verified evidence files.
4. **Absence of Impartial Supervision Guards:** Existing portals allow original guides to certify final quality without an independent continuity check or separation between baseline reproduction and extension outcomes.
5. **Privacy Risks in Public Archives:** Exposing raw project records publicly risks leaking student emails, university seat numbers (USNs), internal viva evaluations, or unapproved draft projects.

---

## 6. Research Gap
Prior academic project platforms treat **project delivery** (creating teams, logging tasks, submitting reports) and **repository archival** (storing abstracts and code links) as terminal endpoints once semester marks are published. There is a clear functional gap in connecting academic project management with **verifiable cross-cohort continuity**:
- Ensuring approved proposal objectives remain linked to inspectable implementation evidence;
- Structuring architecture trade-offs and runbooks while validating against accidental credential exposure;
- Empirically testing handover quality through an authorized **disjoint fresh student team** under **conflict-free faculty supervision**; and
- Publishing anonymized, faculty-verified continuity dossiers (recording both baseline reproducibility and modification outcomes honestly) to accelerate subsequent student cohorts.

---

## 7. Proposed System
**CampusProjectHub** extends a unified academic project lifecycle platform with two interlocking intelligence layers integrated directly into existing MongoDB collections and Express APIs:
1. **Project Intelligence & Evidence Verification Engine (`backend/src/modules/intelligence/`):** Executes SSRF-safe external repository/deployment URL validation (`ssrfSafeVerifier.ts`), SHA-256 verified file uploads (`evidence.storage.ts`), cross-stage consistency diagnostics (linking objectives, tasks, links, and final completion), and faculty readiness decisions.
2. **Project Continuity & Verification Engine (`backend/src/modules/continuity/`):** Combines five verified modules—(a) Requirement Traceability Matrix, (b) Engineering Decision Records (ADRs), (c) secret-free Project Knowledge Passport, (d) Individual Module Understanding, and (e) the 8-step **Fresh-Team Reproduction Challenge** workflow—feeding both an authenticated Project Verification Report (`VerificationReportSection`) and an unauthenticated sanitized Public Continuity Dossier (`/api/continuity/public/projects/:projectId`).

---

## 8. Project Objectives
1. Provide role-isolated workflows for **Students**, **Faculty/Guides**, **Administrators**, and **Public Repository Visitors** backed by strict server-side authorization and MongoDB persistence.
2. Connect the complete academic project lifecycle—team creation (`<= 4` members), proposal approval, guide allocation, milestone scheduling, weekly reporting, workspace collaboration, and faculty-controlled publication—without breaking backward compatibility.
3. Verify external links and uploaded artifacts deterministically via SSRF-protected URL probes, magic-byte MIME/extension checks, and SHA-256 digests (`ProjectEvidenceRecord`).
4. Capture structured architectural memory (ADRs), requirement traceability, and secret-checked `ProjectKnowledgePassport` runbooks.
5. Enable independent student teams to reproduce and safely extend completed projects through an audited 8-step **Reproduction Challenge** supervised by non-conflicted faculty.
6. Preserve student PII and private faculty notes by scrubbing public endpoints and dossiers while publishing verified institutional outcomes honestly.

---

## 9. Novel Contributions
1. **Fresh-Team Disjoint Reproduction Verification:** Enforces strict member/owner/guide separation (`assertChallengerTeamDisjointFromTargetProject`) and partial database uniqueness (`uniq` active index on `{ targetProjectId, challengerTeamId }`) so only genuinely independent teams challenge a completed project.
2. **Conflict-of-Interest Supervision Isolation:** Automatically blocks the original project guide from approving modification proposals (`403 ORIGINAL_GUIDE_APPROVAL_FORBIDDEN`) or assigning themselves (`409 CONFLICTING_ORIGINAL_GUIDE_ASSIGNMENT`), routing supervision either to the challenger team's guide or an Admin-appointed independent faculty reviewer.
3. **Decoupled Baseline vs. Modification Outcome Accounting:** Explicitly stores `reproductionOutcome` (`NOT_EVALUATED | REPRODUCED | PARTIALLY_REPRODUCED | FAILED_REPRODUCTION`) separately from `modificationOutcome` (`NOT_PROPOSED | NOT_ATTEMPTED | COMPLETED | PARTIAL | FAILED`), preventing extension failures from erasing verified baseline reproducibility.
4. **Secret-Safe Handover Passport Validation:** Validates `envVariableKeys` strictly as uppercase environment key tokens (`validateEnvVariableKeys`) and blocks assignments, URLs, JWT strings, PEM keys, and provider API token prefixes before saving to MongoDB.
5. **Privacy-Scrubbed Public Continuity Dossier:** Aggregates only `PUBLISHED` / faculty-verified project data, public-eligible ADRs, and anonymized reproduction summaries for public viewing (`PublicContinuityDossierSection`), excluding student emails, USNs, confidential module explanations, and internal faculty remarks.

---

## 10. System Architecture
CampusProjectHub follows a decoupled 3-tier client–API–database architecture:
- **Presentation Tier (`src/`):** React `19.3` + TypeScript + Vite `8.3` single-page application styled with Tailwind CSS `v4` and routed via `react-router-dom` `v7`. Protected routes wrap role-aware dashboards, workspace tabs, continuity editors, reproduction workflow screens, faculty review queues, and the admin portal inside `AppShell`. Public routes (`/`, `/explore-projects`, `/explore-projects/:projectId`) consume sanitized read-only APIs.
- **Application & Security Tier (`backend/src/`):** Node.js (`>=20`) + Express `4.21` TypeScript REST API (`app.ts` + `server.ts`) configured with security headers (`nosniff`, `DENY`, `no-referrer`), strict CORS origin normalization, `express-rate-limit` throttling (`auth`, `ai`, `verification`), custom JWT + persisted `AuthSession` middleware (`authenticate`, `requireRole`), `multer.memoryStorage()` upload scanning, and `zod`/domain validators across `16` backend modules.
- **Persistence Tier (MongoDB / Mongoose `8.9.5`):** `44` Mongoose models across `27` schema files manage all users, sessions, teams, proposals, projects, schedules, tasks, submissions, weekly reports, evidence records, continuity entities, reproduction challenges, and immutable `AuditLog` entries. `ALLOW_INMEMORY_FALLBACK=false` enforces fail-closed persistence in production (`validateSecurityConfig()`).

---

## 11. Main Modules

### Backend Modular Breakdown (`backend/src/modules/`, `16` Directories)
1. **`auth`:** Registration (`/register`), login (`/login`), session-backed JWT logout/me, invite-guarded faculty signup, `/bootstrap-admin`, and admin user provisioning/status control.
2. **`teams` & `registrations`:** 4-member team lifecycle with duplicate/overflow guards and partial unique index `uniq_active_project_team`, atomic registration status transitions, and guide assignment/reassignment rollback safety.
3. **`proposals` & `schedules`:** Structured proposal editor, college document templates, and guide-initialized cohort schedules (`ProjectSchedule`).
4. **`activity-submissions` & `weekly-reports`:** Milestone activity deliverable submissions with revision tracking and structured weekly progress logs.
5. **`workspace`:** Unified project hub supporting `OVERVIEW`, Kanban `TASKS`, `MILESTONES`, `TEAM`, `DISCUSSIONS`, `RESOURCES & DEV`, `REVIEWS`, `INTELLIGENCE`, `CONTINUITY`, and `AI_MENTOR`.
6. **`intelligence`:** Deterministic Project Intelligence analyzer, cross-stage consistency findings, SSRF-safe external probe verifier, evidence storage, and readiness decisions.
7. **`continuity`:** Requirement Traceability, Engineering Decisions (ADRs), Knowledge Passport, Individual Module Understanding, 8-step Fresh-Team Reproduction Challenge workflow, Verification Report aggregator, and public Continuity Dossier sanitizer.
8. **`faculty-review` & `final-lifecycle`:** Supervisor approval queues, completion validation, GitHub/deployment URL tracking, and controlled publication into the institutional repository.
9. **`repository`:** Semantic/keyword repository search, idea comparison, bookmarks, public project read APIs, and `AuditLogRepository`.
10. **`connections` & `notifications`:** Student mentorship directory, consent-gated peer connections, in-app notifications, and `reminder.engine.ts` scheduler (optional SMTP).
11. **`ai`:** Conversational AI Project Mentor grounded in `docs/ai-mentor/knowledge/`, 7-dimensional feature evaluation, scope versioning, `.pdf`/`.docx` export support (`pdfkit`, `docx`), and authenticated voice endpoints (`/api/ai/voice/*`).

---

## 12. Technology Stack

| Layer | Technologies & Verified Versions (`package.json` / `backend/package.json`) |
| :--- | :--- |
| **Frontend Core** | React `^19.3.1`, React DOM `^19.3.1`, React Router DOM `^7.18.5`, TypeScript `~7.0.2` |
| **UI & Animation** | Tailwind CSS `^4.3.5`, `@tailwindcss/vite` `^4.3.5`, Framer Motion `^14.10.1`, Lucide React `^1.70.0` |
| **Frontend Build & Lint** | Vite `^8.3.6`, `@vitejs/plugin-react` `^6.1.2`, Oxlint `^1.90.0` |
| **Backend Runtime & API** | Node.js `>=20.0.0`, Express `^4.21.2`, TypeScript `^5.7.3`, TSX `^4.19.2`, Zod `^3.24.1`, CORS `^2.8.5` |
| **Database & Persistence** | MongoDB + Mongoose `^8.9.5` (`44` schemas across `16` feature modules) |
| **Security & File Processing** | `jsonwebtoken` `^9.0.2`, Node `crypto` (`scryptSync` + SHA-256), `express-rate-limit` `^7.5.0`, `multer` `^2.1.1` |
| **Document Export** | `pdfkit` `^0.20.2`, `docx` `^9.15.3` |
| **Cloud Target Config** | Netlify (`netlify.toml` SPA build), Render Free (`render.yaml`), MongoDB Atlas (`MONGODB_URI`) |

---

## 13. Implementation Details
- **Database Index Guarantees (`continuity.model.ts` & `team.model.ts`):** `ensureContinuityIndexes()` initializes and verifies unique/partial/text indexes on startup across all 5 continuity collections while preserving unrelated custom indexes (`customNonContinuityTag` verified via integration test). `ProjectTeamSchema` enforces `uniq_active_project_team` on `{ projectId: 1 }` for `ACTIVE`/`LOCKED` teams.
- **SSRF Protection (`ssrfSafeVerifier.ts`):** Rejects non-HTTP(S) schemes, credentials in URLs, localhost/loopback, RFC1918 private subnets, link-local metadata IPs (`169.254.0.0/16`), and private IPv6 (`fc00::/7`, `fe80::/10`, `::1`) via DNS lookup prior to probing external links.
- **Immutable Audit Trail (`auditLog.model.ts`):** Records lifecycle, workspace, intelligence, and `14` distinct continuity audit actions (`TRACEABILITY_UPDATED`, `DECISION_CREATED`, `DECISION_UPDATED`, `DECISION_REVIEWED`, `PASSPORT_UPDATED`, `MODULE_UNDERSTANDING_SUBMITTED`, `MODULE_UNDERSTANDING_REVIEWED`, `REPRODUCTION_STARTED`, `REPRODUCTION_STEP_RECORDED`, `REPRODUCTION_MODIFICATION_PROPOSED`, `REPRODUCTION_MODIFICATION_REVIEWED`, `REPRODUCTION_SUBMITTED`, `REPRODUCTION_REVIEWED`, `REPRODUCTION_SUPERVISOR_ASSIGNED`).
- **Role-Based UI Isolation & Defensive Coding:** `ProtectedRoute`, `AppShell` navigation filtering, server `requireRole` middleware, and actor-scoped payload scrubbing (`scrubDecisionForActor`, `scrubPassportForActor`, `scrubChallengeForViewer`, `sanitizeContinuityForPublicDossier`) prevent client-side privilege assumptions from becoming server vulnerabilities.

---

## 14. Testing and Verification Results (Post-Final-Edit Phase 7 Run)

| Verification Suite | Scope & Method | Latest Verified Result |
| :--- | :--- | :--- |
| **Frontend Static Checks** | `npm run lint -- --quiet` (`oxlint`), `npx tsc -p tsconfig.app.json --noEmit`, `npx tsc -p tsconfig.node.json --noEmit` | **Passed** (`0` lint errors, `91` warnings across `271` files; `0` TS errors) |
| **Production Builds** | Root `npm run build` (`vite build`) & Backend `npm run build` (`tsc`) | **Passed** (`2581` Vite modules built in `1.33s`; backend `tsc` exit `0`) |
| **Backend Automated Suites** | All `34/34` `backend/src/tests/*.test.ts` suites executed sequentially via `.\node_modules\.bin\tsx.cmd --test --test-reporter=tap` | **Passed: `304/304` tests** (`0` failed, `0` skipped, `0` cancelled, `0` unexecuted) |
| **Playwright Chromium E2E** | Isolated compiled backend (`dist/server.js`) + Vite client + dedicated MongoDB (`campusprojecthub_audit_phase_g`) across Desktop (`1440x900`), Tablet (`768x1024`), Mobile (`390x844`) and `11` routes | **Passed** (`0` pageErrors, `0` consoleErrors, `0` localFailedRequests, `0` HTTP `5xx`, `0` broken images, `0` horizontal overflow) |

---

### 15. Expected Outcomes
1. Graduating capstone projects transition from one-semester grade submissions into verified institutional knowledge assets containing ADRs, traceability matrices, and secret-free Knowledge Passports.
2. Incoming student cohorts discover published solutions, inspect documented blockers before choosing topics, and empirically validate buildability via structured Reproduction Challenges.
3. Faculty advisors gain centralized visibility into individual student module understanding, requirement evidence coverage, and impartial external verification outcomes without exposing confidential grading notes.

---

### 16. Future Enhancements
1. **Isolated Container / GitHub Actions Reproduction Runner:** Connect Passport run/verification commands to an ephemeral, network-sandboxed container runner (outside the Render API web server) for optional automated clean-room smoke checks.
2. **External Object Storage Adapter:** Replace or complement local `EVIDENCE_STORAGE_DIR` disk writes with signed S3/R2/Cloudflare object storage so uploaded evidence files persist cleanly across ephemeral free-tier backend restarts.
3. **Production Live LLM Key Activation:** Enable `AI_PROVIDER=gemini` or `AI_PROVIDER=openai` with institutional API quota/budget controls instead of `mock` mode.
4. **Institutional SSO / LDAP Integration:** Extend authentication beyond invite-coded/email accounts to college Google Workspace or Microsoft Entra OIDC domains.
5. **Cross-Semester Longitudinal Analytics:** Aggregate anonymized reproduction pass rates and recurring dependency blockers across departments and academic years.

---

## 17. Conclusion
**CampusProjectHub** demonstrates a working, verified architecture that goes beyond standard project task tracking and static file archiving. By combining full academic lifecycle administration, deterministic SSRF-safe and SHA-256 evidence checking, Architectural Decision Memory, secret-safe Knowledge Passports, and an impartially supervised **Fresh-Team Reproduction Challenge**, the platform creates a defensible engineering solution to inter-semester knowledge loss. Every core workflow described in this report is verified directly against the source repository (`main` @ `2de2109`), `304/304` passing backend tests, and end-to-end Playwright Chromium execution.
