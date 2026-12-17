# CampusProjectHub 2.0 — Final System Verification, Security Audit & Teacher Demonstration Guide

**Workspace:** `D:\miniproject2.0`  
**Audit Date:** December 16, 2026  
**Branch:** `main` (uncommitted working tree; zero commits, pushes, or cloud deployments executed during this verification pass)

---

## PART A — TEACHER DEMONSTRATION ARCHITECTURE & FEATURE BRIEF

### 1. System Purpose & Academic Problem Solved
Standard college project submission portals typically stop at collecting a title, PDF report, and optional repository link at the end of a semester. Because those submissions are static:
- Teams routinely rebuild already-solved campus projects with minor UI changes because prior engineering trade-offs, module architectures, and setup prerequisites are poorly documented.
- Proposal claims, weekly progress reports, task execution, and final live deployments often drift apart without automated cross-checking.
- Future batches cannot practically configure, boot, test, or extend previous capstone projects because environment variable names, dependency versions, startup commands, and known limitations vanish after graduation.

**CampusProjectHub** connects both sides into a single platform: a verified **14-stage Academic Project Management Lifecycle** integrated with an **Intelligence & Evidence Verification Engine** and a **Project Continuity & Fresh-Team Reproduction Engine**.

---

### 2. Target Users
- **Students (Authors & Challengers):** Register mini/major projects, form up to 4-member teams, collaborate inside structured project workspaces, log weekly reports and activity evidence, consult the project-aware AI Mentor, document architecture decisions and Knowledge Passports, author personal module explanations, and optionally attempt **Fresh-Team Reproduction Challenges** against published projects from other teams.
- **Faculty / Guides (Original Guides & Independent Reviewers):** Supervise assigned teams, approve/request changes on proposals, configure schedule milestones, review activity submissions and weekly reports, run manual verifications on requirements/ADRs/Passports, assess individual module understanding, and serve as **independent** supervisors when reviewing reproduction attempts by external student teams.
- **Administrators:** Manage academic users (`POST /api/auth/admin/users`, status controls), resolve guide assignments and reassignments across teams/projects, inspect audit trails, configure mandatory final-deliverable checklists, and resolve conflicting or unavailable supervisors on Reproduction Challenges.

---

### 3. Complete Academic Workflow + Fresh-Team Reproduction Workflow
1. **Student Registration & Team Formation:** Project registration (`POST /api/registrations`), team creation (`POST /api/teams`), and student invitations/acceptances (`ProjectTeam`).
2. **Faculty Guide Allocation & Proposal Approval:** Official guide assignment/reassignment (`AdminPortalPage` / registration APIs), proposal drafting/review, and status transitions (`DRAFT` -> `SUBMITTED` -> `UNDER_REVIEW` -> `CHANGES_REQUESTED` / `APPROVED`).
3. **Academic Schedule Initialization:** Initializing official semester milestones (`ProjectSchedule`, `ScheduleTemplate`).
4. **Project Execution Workspace:** Kanban/list tasks (`ProjectTask`), milestone tracking, scoped team-guide discussions (`ProjectDiscussion`), and development/deployment links (`githubUrl`, `demoUrl`, `backendDeploymentUrl`, `documentationUrl`).
5. **Continuous Monitoring & Evidence Submissions:** Activity deliverables (`ActivitySubmission` with private multi-revision upload storage) and weekly student progress reports (`WeeklyProgressReport`).
6. **AI Mentor Support:** Context-grounded proposal inspection, duplicate/overlap analysis against the repository, feature scoping (`Evaluation`), and SDLC guidance.
7. **Project Intelligence & Readiness Review:** Cross-stage consistency checks (`consistency.engine.ts`), evidence verification attempts (`intelligence.service.ts`), and deterministic readiness assessment (`readiness.engine.ts`).
8. **Project Continuity Documentation (Workspace Tab):**
   - **A. Requirement Traceability:** Links objectives to workspace tasks, activity submissions, and evidence records.
   - **B. Engineering Decisions (ADRs):** Documents problem context, alternatives considered, rationale, trade-offs, and lessons learned.
   - **C. Knowledge Passport:** Captures setup prerequisites, module inventory, environment variable key names only, documentation commands, known limitations, and continuation roadmap.
   - **D. Individual Module Understanding:** Private, student-authored technical explanations & walkthrough references reviewed by the team's faculty guide.
   - **E. Verification Report:** Aggregates real verification counts and explicit unresolved blockers without fabricating progress.
9. **Final Completion & Controlled Repository Publication:** Faculty final approval keeps repository visibility disabled until an authorized faculty/admin explicitly curates and publishes (`FinalProjectLifecycle` -> `PUBLISHED`).
10. **Public Project Dossier & Fresh-Team Reproduction Challenge (Steps 1–8):** External visitors and students browse sanitized published dossiers (`/explore-projects/:id`); an independent challenger team launches an 8-step guided reproduction + small approved modification supervised independently and written back to the public dossier.

---

### 4. Why the Project Continuity & Verification Engine Was Built
Earlier project demos received a `not_new` critique at the demonstration stage because basic project registration, Kanban boards, and file upload portals resemble conventional college management tools. Rather than bolting on decorative charts or plagiarism-percentage widgets, CampusProjectHub integrates:
- **End-to-end evidence accountability** connecting initial proposal claims to executed tasks, private test files, live endpoints, and continuity artifacts.
- **Institutional engineering memory** via reviewable ADRs and secret-free Knowledge Passports.
- **Empirical reproducibility proof** via the **Fresh-Team Reproduction Challenge**, shifting grading and repository value from *"Did Team A upload a PDF?"* to *"Can Team B independently set up, run, verify, and modestly modify Team A's published work using only their Knowledge Passport?"*

---

### 5. Analyzing Existing Projects Without Naive Percentage Plagiarism Claims
- Repository search and AI comparison (`backend/src/modules/ai/conversational-engine/`, `backend/src/modules/repository/repository.search.service.ts`) inspect structured domain attributes: problem statement, proposed solution, modules, features, and technology stack.
- Matches are categorized qualitatively (e.g., *Exact/Near-Exact Duplicate*, *Similar Concept*, *Partially Related Domain*, *Related Technology Only*, *Novel/Insufficient Overlap*) alongside documented gaps (`Not Available in Documented Record`).
- Shared mainstream stacks (such as React + Express + MongoDB) never trigger false duplicate flags on their own, and the mentor explicitly disclaims that textual similarity alone is not proof of plagiarism.

---

### 6. Project Intelligence: Consistency, Scope Drift, Missing Evidence & Readiness
Implemented in `backend/src/modules/intelligence/`:
- **7 Cross-Stage Consistency Dimensions (`IStageComparisonItem`):** Checks `TITLE_ALIGNMENT`, `OBJECTIVES_VS_MODULES`, `TECH_STACK_ALIGNMENT`, `MILESTONES_VS_SUBMISSIONS`, `WEEKLY_REPORTS_VS_TASKS`, `SCOPE_VS_FINAL_INFO`, and `DEPLOYMENT_LINKS_COMPLETENESS`.
- **Actionable Findings (`IProjectIntelligenceFinding`):** Surfaces missing evidence, backend-deployment omissions when backend keywords (`express`, `mongodb`, etc.) appear in the stack, or unstarted task vs weekly report mismatches, categorized by severity (`CRITICAL`, `HIGH`, `MEDIUM`, `INFO`) with linked lifecycle stages and recommended actions.
- **Deterministic Readiness Engine (`readiness.engine.ts`):** Transitions readiness transparently across `NOT_READY`, `IN_PROGRESS`, `NEEDS_REVIEW`, `READY_FOR_FACULTY_REVIEW`, and `FACULTY_APPROVED` strictly from verified evidence records and manual applicability confirmations.

---

### 7. Evidence Verification Separation
Evidence records (`ProjectEvidenceRecord` and `EvidenceVerificationAttempt`) strictly distinguish:
1. **Student Submitted:** URL/file metadata submitted by team members (`PENDING`).
2. **Automatically Checked:** Non-authoritative automated checks (`SYNTACTIC_URL`, `GITHUB_API_INSPECTION`, `HTTP_LIVE_PROBE`, `HTTP_HEALTH_PROBE`, `ARTIFACT_RECORD_CHECK`).
3. **Faculty Verified:** Authoritative manual review decisions (`VERIFIED`, `NEEDS_REVIEW`, `FAILED`) recorded with faculty reviewer ID, timestamp, notes, and expiry handling (`EXPIRED` when evidence changes or expires) plus optional student non-applicability declarations (`isApplicable = false`) requiring explicit faculty confirmation (`NOT_APPLICABLE`).

---

### 8. Security Controls: SSRF Protection & Private File Validation
- **SSRF-Safe External Link Verification (`backend/src/modules/intelligence/ssrfSafeVerifier.ts` & `continuity.validators.ts`):**
  - Permits only `http://` and `https://` URLs with no embedded credentials (`username`/`password` rejected) and restricted safe ports (`80`, `443`, `8080`, `8443`).
  - Blocks restricted hostnames (`localhost`, `metadata.google.internal`, `169.254.169.254`, `*.local`, `*.internal`) and full private/loopback/CGNAT/link-local IPv4 (`0.0.0.0/8`, `10.0.0.0/8`, `100.64.0.0/10`, `127.0.0.0/8`, `169.254.0.0/16`, `172.16.0.0/12`, `192.168.0.0/16`) and IPv6 ULA/loopback/IPv4-mapped addresses.
  - Enforces path-traversal rejection in walkthrough anchors (`..`, leading `/` or `\`, null bytes).
- **Private File Validation (`backend/src/modules/activity-submissions/evidence.storage.ts` & `submission.controller.ts`):**
  - `multer.memoryStorage()` limits uploads to **5 files** and **10 MB** each.
  - Verifies file extension, MIME type, AND binary magic bytes (`%PDF-`, PNG, JPEG, WEBP, DOCX PK-Zip headers).
  - Computes SHA-256 checksums and stores files outside public static directories using randomized UUID paths guarded by `path.resolve(root, storageKey)` prefix validation; downloads execute exclusively behind authenticated permission checks (`/api/activity-submissions/files/:fileId`, `/api/final-lifecycle/files/:fileId`), with controlled public streaming only for actively published allowlisted assets.

---

### 9. Engineering Memory (Architectural Decision Records)
- Stores structured ADRs (`EngineeringDecision`) keyed uniquely per `{ projectId, decisionKey }` with full-text search indexing.
- Captures *Problem Context*, *Alternatives Considered*, *Selected Decision*, *Rationale*, *Trade-offs*, *Lessons Learned*, *Impacted Modules*, provenance tags, and review status (`DRAFT`, `SUBMITTED`, `FACULTY_VERIFIED`, `CHANGES_REQUESTED`).
- Supports `internalFacultyNotes` visible strictly to assigned faculty and admins and automatically cleared when scrubbed for students or public views.

---

### 10. Project Knowledge Passport (Secret-Safe Handover)
- Persists one authoritative `ProjectKnowledgePassport` per project containing `architectureSummary`, structured `moduleInventory` (responsibility, dependencies, entry points), `setupPrerequisites`, `envVariableKeys`, documentation-only `runCommands` & `verificationCommands` (never executed on the backend), `knownLimitations`, and `continuationRoadmap`.
- **Zero-Secret Key Enforcement (`validateEnvVariableKeys`):** Accepts only uppercase identifier tokens matching `^[A-Z][A-Z0-9_]{1,63}$` and explicitly rejects `=`, URLs (`://`, `http:`, `https:`), whitespace, PEM headers (`-----begin`), JWTs (`eyJ...`), Bearer strings, and common API token prefixes (`sk-`, `sk_`, `pk_`, `ghp_`, `gho_`, `glpat-`, `xox`).
- Re-edits by students automatically clear stale `FACULTY_VERIFIED` sign-offs (`READY_FOR_REVIEW`).

---

### 11. Individual Module Understanding (Without Gaming Commit Counts)
- Rather than inferring individual learning from brittle Git commit counts or multiple-choice quizzes, each accepted student team member writes and defends their own module explanation, design edge cases, and documentation anchor (`ModuleUnderstandingRecord` keyed uniquely per `{ projectId, studentId, moduleKey }`).
- **Strict Ownership & Privacy (`assertCanWriteOwnModuleUnderstanding`):** Faculty and admins can review and grade understanding (`DEMONSTRATED`, `PARTIAL`, `NEEDS_FOLLOW_UP`), but students can write ONLY their own records, peers cannot browse teammates' private evaluations, and all understanding records are excluded from public dossiers.

---

### 12. Fresh-Team Reproduction Challenge (Steps 1–8)
Implemented via `ReproductionChallenge` (`continuity.model.ts` / `continuity.service.ts`) and `ReproductionChallengesPage.tsx`:
1. **Target Eligibility & Team Disjointness (`assertChallengerTeamDisjointFromTargetProject`):** Allows challenges only against `PUBLISHED` verified projects (`FACULTY_APPROVED` + `reviewStatus === 'APPROVED'` or `VERIFIED_HISTORICAL`) and blocks any team overlapping the original owners/members/guide, plus enforces at most one active challenge per `{ targetProjectId, challengerTeamId }` using a MongoDB partial unique index.
2. **Steps 2–5 Guided Reproduction:** Environment Setup (`ENVIRONMENT_SETUP`), Configuration using documented env keys only (`CONFIGURATION`), Application Startup (`APP_STARTUP`), and Test Execution (`TEST_EXECUTION`). Each step records explicit `PASS`, `BLOCKED`, or `FAIL` outcomes plus evidence summaries and blockers.
3. **Steps 6–7 Approved Small Modification:** Challenger proposes one scoped enhancement -> Independent supervisor approves or rejects -> Challenger implements and records `APPROVED_MODIFICATION` outcome (`PASS` locked unless Step 6 proposal was supervisor-approved).
4. **Step 8 Honest Final Evaluation:** Submitting triggers independent faculty verification and posts sanitized reproduction outcomes onto the published public project dossier.

---

### 13. Separate Reproduction Outcome vs Modification Outcome
`computeHonestReproductionReport` and `validateSeparateChallengeOutcomes` prevent collapsing two distinct engineering facts into one misleading percentage:
- `reproductionOutcome`: `NOT_EVALUATED` | `REPRODUCED` | `PARTIALLY_REPRODUCED` | `FAILED_REPRODUCTION` (computed from the 4 core baseline stages).
- `modificationOutcome`: `NOT_PROPOSED` | `NOT_ATTEMPTED` | `COMPLETED` | `PARTIAL` | `FAILED`.
A challenger team can legitimately earn `REPRODUCED` (proving Team A's Knowledge Passport works!) alongside `FAILED` on the new modification — both outcomes display independently on the Verification Report and Public Project Dossier.

---

### 14. Role-Based Access Control & Supervisor Conflict Resolution
- **Default Assignment:** When a challenger team launches a challenge, `resolveInitialSupervisingGuide` defaults to the challenger team's own faculty guide *only if* distinct from the target project's original guide.
- **Conflict Prevention:** If the challenger guide is missing or matches `originalProjectGuideId`, the challenge initializes in `NEEDS_ADMIN_ASSIGNMENT`.
- **Original Guide Restriction (`assertCanSuperviseReproductionChallenge`):** The original project's faculty guide is blocked with HTTP `403 ORIGINAL_GUIDE_APPROVAL_FORBIDDEN` from approving modifications or finalizing reproduction outcomes, while remaining authorized (`ORIGINAL_PROJECT_GUIDE` role label) to post read/technical clarification notes (`contextNotes`).
- **Admin Resolution (`assignSupervisorByAdmin`):** Strictly restricted to `admin` role (`requireRole('admin')`), rejects placeholder faculty IDs and rejects re-assigning the original project guide (`409 CONFLICTING_ORIGINAL_GUIDE_ASSIGNMENT`).

---

### 15. Public Dossier Sanitization & Privacy Protection
On `GET /api/continuity/public/projects/:projectId` and `sanitizeContinuityForPublicDossier`:
- Requests against unpublished or unverified projects fail closed (`403 PROJECT_NOT_PUBLISHED_FOR_CONTINUITY`).
- Only `FACULTY_VERIFIED` Knowledge Passports, `FACULTY_VERIFIED` + `isPublicEligible` ADRs, and finalized (`VERIFIED` / `FAILED`) Fresh-Team Reproduction outcomes are returned.
- **Explicitly Scrubbed Fields:** Student emails, USNs, personal user IDs (`createdByUserId`, `challengerOwnerId`, `uploadedBy`), `internalFacultyNotes`, `internalFacultyRemarks`, `internalSupervisorNotes`, draft ADRs, unverified passports, and all Individual Module Understanding records are omitted from public payloads.

---

### 16. System Architecture Summary
- **Frontend (`src/`):** React `19.3.1`, TypeScript (`~7.0.2`), Vite `8.3.6`, Tailwind CSS `4.3.5`, React Router DOM `7.18.5`, Lucide React, lazy-loaded route bundles across `src/App.tsx` (`/dashboard`, `/project-registration`, `/workspace/:projectId`, `/weekly-reports`, `/activity-tracker`, `/faculty-review`, `/final-completion`, `/faculty-final-review`, `/admin`, `/ai-mentor`, `/reproductions`, `/explore-projects/:projectId`, `/network`, `/notifications`).
- **Backend (`backend/src/`):** Express `4.21.2`, TypeScript `5.7.3`, JWT session authentication (`auth.middleware.ts`) + per-user `scryptSync` password hashing, Zod `3.24.1` schema validation, Helmet-style security response headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cross-Origin-Resource-Policy: same-site`), Fail-closed DB checks (`NODE_ENV=production` aborts startup if MongoDB is unavailable).
- **Database (`44` Mongoose models across `25` model files):** Includes `5` Continuity collections (`RequirementTraceability`, `EngineeringDecision`, `ProjectKnowledgePassport`, `ModuleUnderstandingRecord`, `ReproductionChallenge`) with unique, compound, text, and partial-unique indexes initialized and asserted at server boot via `ensureContinuityIndexes()` (`backend/src/server.ts`).
- **AI Mentor Architecture (`backend/src/modules/ai/`):** Currently configured with `AI_PROVIDER=mock` (`MockAcademicMentorProvider`) for offline reliability and zero cost; supports switching to external `gemini` (`GEMINI_API_KEY`) or `openai` (`OPENAI_API_KEY`) with retries (`429`/`502`/`503`/`504`), 25s timeout, fallback metadata (`providerMode`, `isFallback`), and strictly zero key exposure in frontend bundles.

---

### 17. Live 5–10 Minute Teacher Demonstration Script

| Time | Role / Screen | Concrete Clicks & Actions | What to Highlight to Examiner | Expected Observable Outcome |
| :--- | :--- | :--- | :--- | :--- |
| **0:00–1:30** | **Team A Student** (`/workspace/:id`) | Show `Tasks`, `Discussions`, `Resources & Dev`, then open `Intelligence & Evidence`. | Cross-stage consistency & honest readiness engine (`7` consistency dimensions). | Live links, tasks & milestones combine into factual findings without fabricated completion % or dummy checks. |
| **1:30–3:30** | **Team A Student** (`?tab=continuity`) | Step through sub-tabs `A` (create `OBJ` linked to real task), `B` (record `ADR`), `C` (Passport: try typing `API_KEY=leaked` -> rejected -> add `PORT`, `MONGODB_URI`, `JWT_SECRET`), `D` (submit own Module Understanding). | Continuity engineering memory, SSRF-safe walkthrough checks, zero-secret key guard, and self-only understanding ownership. | Inline validation blocks secret assignment; records save as `PENDING`/`SUBMITTED` rather than self-approved. |
| **3:30–5:00** | **Team A Faculty Guide** (`?tab=continuity`) | Verify Objective `OBJ`, mark ADR `FACULTY_VERIFIED` with `Public Eligible` + enter an `internalFacultyNotes` string, verify Passport + enter `internalFacultyRemarks`, grade Understanding as `DEMONSTRATED`, open `E. Verification Report`. | Manual faculty authority separation and confidential internal review remarks. | Statuses turn `FACULTY_VERIFIED`; internal remarks stay hidden from students and public routes. |
| **5:00–6:00** | **Unauthenticated Visitor** (`/explore-projects/:id`) | Browse `/explore-projects`, confirm Team B's Draft project is invisible / returns `Project Unavailable`, open Project A's Public Dossier. | Fail-closed publication gate + PII/internal note scrubbing. | Verified ADR + Knowledge Passport keys appear cleanly; zero emails, USNs, internal faculty notes, or module explanations appear in DOM. |
| **6:00–8:30** | **Team B Challenger -> Original Guide -> Admin** (`/reproductions`) | Sign in as Team B -> click `Attempt Reproduction` from Project A's dossier -> click `Start Challenge` -> notice `NEEDS_ADMIN_ASSIGNMENT` supervisor conflict -> record Steps 2–5 `PASS` -> propose Step 6 modification. Switch to Original Guide -> attempt approval (hidden/403) -> post technical context note. Sign in as Admin (`/admin` -> `/reproductions`) -> assign Independent Faculty Guide. | Real conflict-of-interest safeguard in academic evaluation. | Original guide can help clarify setup via context notes but cannot rubber-stamp independent verification. |
| **8:30–10:00** | **Team B & Independent Faculty** (`/reproductions` -> `/explore-projects/:id`) | Team B fails Step 7 modification (`FAIL` + blocker note) and submits Step 8. Independent Faculty reviews -> records `Baseline: REPRODUCED` and `Modification: FAILED`. Reload Project A's public dossier. | Honest decoupling of baseline reproducibility from extension outcome. | Public dossier updates automatically with both separate badges (`Baseline: REPRODUCED` / `Modification: FAILED`), zero internal notes leaked. |

---

### 18. Platform Differentiators (Compared to Ordinary College Portals)
Rather than claiming global uniqueness, CampusProjectHub differentiates itself from typical college project submission portals through five tightly coupled, verified behaviors in the live codebase:
1. **Cross-Stage Consistency Before Approval:** Automatically compares proposal objectives, tech stack, tasks, weekly reports, submissions, and deployment links instead of storing disconnected forms.
2. **Evidence Provenance Separation:** Explicitly tracks Student-Submitted vs Automatically-Checked vs Faculty-Verified vs Expired statuses instead of trusting raw student-pasted URLs.
3. **Secret-Safe Handover Package (`Knowledge Passport` + `ADRs`):** Captures design rationale and runtime key identifiers (`[A-Z0-9_]+`) while rejecting leaked connection strings or API secrets.
4. **Non-Gameable Individual Understanding:** Evaluates module-level student explanations authored strictly by each team member rather than gaming commit counts or auto-graded MCQs.
5. **Independent Fresh-Team Reproduction Challenge:** Operationalizes cross-batch handover verification with supervisor conflict resolution and separate baseline-reproduction vs modification outcomes.

---

### 19. Anticipated Teacher Questions & Honest Technical Answers
1. **"How is this different from a regular MERN project portal or GitHub classroom?"**  
   Standard portals store deliverables without checking whether deployment links correspond to stated tech stacks or whether future teams can actually boot the code. CampusProjectHub enforces cross-stage readiness, secret-free Passports, and an independent peer-team reproduction workflow backlinked into the public archive.
2. **"Why does the AI Mentor run in `mock` mode right now instead of live Gemini/OpenAI?"**  
   Zero paid external APIs are activated by default (`AI_PROVIDER=mock`), keeping development and academic demonstrations reproducible, offline-safe, and free from rate-limit outages or API charges. The provider abstraction (`ai.provider.ts`) supports live `gemini` / `openai` keys via env configuration and transparently tags fallback/mock states (`providerMode`, `isFallback`) rather than pretending live AI responses.
3. **"Can a team fake reproducibility by challenging their own project or asking their own guide to pass it?"**  
   No. Backend guards block matching teams, overlapping members/owners, and target guides (`assertChallengerTeamDisjointFromTargetProject`), reject non-disjoint supervisors (`resolveInitialSupervisingGuide`, `409 CONFLICTING_ORIGINAL_GUIDE_ASSIGNMENT`), and return HTTP `403` if the original project guide attempts modification approval or final verification.
4. **"Why don't you clone and run student code inside your Render backend server?"**  
   Executing untrusted student code on shared free-tier cloud servers poses severe remote code execution and resource exhaustion risks. Reproduction is therefore structured as a guided local verification workflow backed by evidence logs, blocker tracking, and independent faculty review — while URL checks reuse SSRF-safe probes with private-IP/metadata blocks.
5. **"Does similarity detection accuse students of plagiarism using percentages?"**  
   No. Similarity analysis categorizes domain/module/tech-stack overlap qualitatively, separates documented records from unverified assumptions, and explicitly states that conceptual overlap is not proof of plagiarism.
6. **"Why report baseline reproduction separately from the small modification?"**  
   If Team B successfully installs, configures, and passes all tests for Team A's project (`REPRODUCED`) but hits an edge bug while coding a brand-new feature (`FAILED`), collapsing both into a single "fail" would unfairly erase Team A's verified reproducibility, and averaging them would hide the modification failure. Separate fields reflect the truth.

---

### 20. Honest Limitations & Production Deployment Constraints
1. **Free-Tier Hosting & Ephemeral Storage (`render.yaml`):** Render's Free plan restarts instances and uses an ephemeral local filesystem unless `EVIDENCE_STORAGE_DIR` points to mounted persistent storage or object storage is added; uploaded local PDFs/screenshots may not survive container rebuilds on a free web dyno.
2. **Cold Starts & Free-Tier MongoDB Atlas (`M0`):** Render Free instances spin down after inactivity, causing initial cold-start latency (`db.ts` uses 10s timeouts in production); Atlas M0 free tier paired with dynamic Render free outbound IPs often requires `0.0.0.0/0` IP allowlist paired with strong scrypt/DB credentials and TLS.
3. **AI Provider Mode:** `AI_PROVIDER` defaults to `mock`; live LLM synthesis requires setting `GEMINI_API_KEY` or `OPENAI_API_KEY` on the backend.
4. **Offline/Airgapped Link Verification:** External GitHub/live HTTP probes require outbound internet access; inside offline/restricted networks, external probe steps correctly record failure/unreachable diagnostics rather than faking `VERIFIED`.
5. **Pre-existing Legacy Lint Warnings:** While Continuity/Reproduction components contain **0 lint warnings**, `91` pre-existing React Compiler / `no-unused-vars` / `exhaustive-deps` warnings remain in older legacy files (e.g., `proposal.controller.ts`, `ProjectRegistrationPage.tsx`, older workspace blocks) and were intentionally left untouched where unrelated to confirmed defects.
6. **Exact Next Steps (Requires Explicit Approval Before Executing):** Create persistent/object file storage for production uploads if long-term file retention beyond Render dyno restarts is required; configure production secrets in Render Dashboard; commit, push, and trigger production deployment only when explicitly approved.

---

## PART B — COMPLETE VERIFICATION & AUDIT RECORD

### 1. Defects Found & Fixed During Final Audit Pass
1. **Broken Card Images on Offline/Failed External Covers (`ExploreProjectCard.tsx`, `RelatedProjectsCarousel.tsx`, `ProjectDetailsPage.tsx`):**  
   - **Root Cause:** Seeded repository entries (`repository.seeder.ts:74, 140`) reference external `images.unsplash.com` URLs without `onError` handlers, leaving `naturalWidth === 0` (`2` broken `<img>` elements detected on `/explore-projects` in Playwright Desktop check).
   - **Fix Applied:** Added `onError` fallbacks to `getProjectCoverFallback(...)` and `getAvatarFallback(...)` on cover images, carousel cards, detail hero/thumbnails, and card member avatars while preventing infinite fallback loops (`e.currentTarget.onerror = null`).
2. **React Continuity `react(set-state-in-effect)` Lint Warnings Eliminated (`12` warnings fixed, `103 -> 91` total warnings):**  
   - Cleaned synchronous `setState`-in-`useEffect` patterns cleanly across `TraceabilitySection.tsx`, `DecisionsSection.tsx`, `UnderstandingSection.tsx`, `PassportSection.tsx`, `ProjectContinuityPanel.tsx`, `ReproductionStepEditorCard.tsx`, `ReproductionChallengesPage.tsx`, `ProjectWorkspacePage.tsx`, and `ProjectDetailsPage.tsx` using React `key` remount boundaries (`key={projectId}` and `key={`${challenge.id}:${stepKey}`}`), render-time prop-sync adjustments that preserve post-save success banners, cancellation-guarded async effect initializers, and dependency cleanup in `ReproductionChallengesPage.tsx`.

### 2. Full 34-Suite Sequential Backend Regression (`EXIT=0` across all 34 files)
Command executed sequentially across `backend/src/tests/*.test.ts` via `npx tsx --test`:

| Suite File | Tests | Pass | Fail | Skipped | Exit |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `academic.proposal.test.ts` | 18 | 18 | 0 | 0 | 0 |
| `ai.test.ts` | 9 | 9 | 0 | 0 | 0 |
| `connection.intelligence.test.ts` | 18 | 18 | 0 | 0 | 0 |
| `continuity.phase1.test.ts` | 7 | 7 | 0 | 0 | 0 |
| `continuity.phase2.integration.test.ts` | 7 | 7 | 0 | 0 | 0 |
| `conversational.engine.test.ts` | 9 | 9 | 0 | 0 | 0 |
| `critical.bugfix.mentor.voice.test.ts` | 17 | 17 | 0 | 0 | 0 |
| `evaluation.engine.test.ts` | 15 | 15 | 0 | 0 | 0 |
| `evaluation.test.ts` | 9 | 9 | 0 | 0 | 0 |
| `knowledge.test.ts` | 6 | 6 | 0 | 0 | 0 |
| `master.product.regression.test.ts` | 6 | 6 | 0 | 0 | 0 |
| `milestone2.lifecycle.test.ts` | 7 | 7 | 0 | 0 | 0 |
| `milestone3.workspace.test.ts` | 4 | 4 | 0 | 0 | 0 |
| `phase2.intelligence.test.ts` | 8 | 8 | 0 | 0 | 0 |
| `proposal.test.ts` | 11 | 11 | 0 | 0 | 0 |
| `repository.intelligence.test.ts` | 11 | 11 | 0 | 0 | 0 |
| `repository.test.ts` | 10 | 10 | 0 | 0 | 0 |
| `task1.academic.schedule.test.ts` | 9 | 9 | 0 | 0 | 0 |
| `task12.quality.assurance.test.ts` | 19 | 19 | 0 | 0 | 0 |
| `task14.e2e.integration.test.ts` | 7 | 7 | 0 | 0 | 0 |
| `task15.security.persistence.test.ts` | 9 | 9 | 0 | 0 | 0 |
| `task19.mentor.intelligence.test.ts` | 15 | 15 | 0 | 0 | 0 |
| `task2.activity.submission.test.ts` | 7 | 7 | 0 | 0 | 0 |
| `task20.quality.evaluation.test.ts` | 6 | 6 | 0 | 0 | 0 |
| `task21.personalization.test.ts` | 6 | 6 | 0 | 0 | 0 |
| `task22.comparison.research.gap.test.ts` | 6 | 6 | 0 | 0 | 0 |
| `task23.acceptance.e2e.test.ts` | 5 | 5 | 0 | 0 | 0 |
| `task24.usability.feedback.test.ts` | 2 | 2 | 0 | 0 | 0 |
| `task26.existing.vs.proposed.test.ts` | 6 | 6 | 0 | 0 | 0 |
| `task3.weekly.report.test.ts` | 5 | 5 | 0 | 0 | 0 |
| `task4.notifications.reminders.test.ts` | 6 | 6 | 0 | 0 | 0 |
| `task5.faculty.review.test.ts` | 5 | 5 | 0 | 0 | 0 |
| `task6.final.publication.test.ts` | 9 | 9 | 0 | 0 | 0 |
| `voice.test.ts` | 10 | 10 | 0 | 0 | 0 |
| **TOTAL (`34` Suites)** | **304** | **304** | **0** | **0** | **0** |

### 3. Security Audit Matrix Summary (18 Controls Verified)
1. Unauthenticated requests rejected (`401`) on private continuity & workspace routes (`continuity.routes.ts` `router.use(authenticate)`).
2. Non-member / outsider students blocked (`403 PROJECT_MEMBERSHIP_REQUIRED`).
3. Unassigned faculty blocked (`403 FACULTY_PROJECT_NOT_ASSIGNED` with `isValidAssignedFacultyId` placeholder rejection).
4. Student self-approval blocked across traceability, ADRs, Passports, understanding, modification approval, and final outcomes (`requireRole('faculty', 'admin')` + service checks).
5. Cross-student Module Understanding authoring blocked (`403 CANNOT_WRITE_OTHER_STUDENT_UNDERSTANDING`).
6. Non-admin supervisor assignment blocked (`requireRole('admin')`, `403`).
7. Original project guide blocked from modification approval or final verification (`403 ORIGINAL_GUIDE_APPROVAL_FORBIDDEN` & `409 CONFLICTING_ORIGINAL_GUIDE_ASSIGNMENT`), restricted to read/context notes (`ORIGINAL_PROJECT_GUIDE`).
8. Challenger overlap with target team members/owners/guide blocked (`assertChallengerTeamDisjointFromTargetProject`).
9. Unpublished / unverified public dossiers & reproduction starts fail closed (`403 PROJECT_NOT_PUBLISHED_FOR_CONTINUITY`).
10. Public dossier scrubber strips student emails, USNs, internal faculty notes, supervisor remarks, drafts, and private module understanding (`sanitizeContinuityForPublicDossier`, `scrubDecisionForActor`, `scrubPassportForActor`, `scrubChallengeForViewer`).
11. Secret values rejected in `envVariableKeys` (`validateEnvVariableKeys`: uppercase tokens only, rejects `=`, URLs, whitespace, PEM/JWT/provider prefixes).
12. SSRF & path-traversal protection enforced (`validateSafeExternalReferenceUrl`, `validateWalkthroughReference`).
13. Zero shell execution primitives (`child_process`, `exec`, `spawn`, `execFile`) inside continuity modules.
14. Cross-project task/submission/evidence ID linking rejected (`400 INVALID_LINKED_*`).
15. File uploads validated via `multer.memoryStorage()` (10MB, 5 files), extension/MIME/magic-byte check (`evidence.storage.ts`), SHA-256 hash, path-prefix check, and authenticated non-static retrieval.
16. Continuity lifecycle mutations persisted to `AuditLogRepository` (`14` continuity audit actions).
17. Concurrent duplicate active reproduction challenges blocked by partial unique index `{ targetProjectId: 1, challengerTeamId: 1 }` and `11000` -> HTTP `409 ACTIVE_REPRODUCTION_CHALLENGE_EXISTS`.
18. Verification reports & public dossiers aggregate strictly recorded counts/states without unsupported percentages.

### 4. Playwright Chromium End-to-End Verification (`task-4073` — Passed After Final UI Edit)
- **Isolated Runtime:** Local `node dist/server.js` (`AI_PROVIDER=mock`, `ALLOW_INMEMORY_FALLBACK=false`) connected to dedicated `campusprojecthub_continuity_e2e_browser` MongoDB database + Vite (`npx.cmd vite`), torn down cleanly afterward.
- **Verified User Flows:** Student Team A (`/dashboard`, `/project-registration`, `/weekly-reports`, `/activity-tracker`, `/final-completion`, `/ai-mentor`, Workspace `OVERVIEW`, `TASKS` create, `MILESTONES`, `DISCUSSIONS` post, `RESOURCES & DEV` save URLs, `INTELLIGENCE` matrix/findings, `CONTINUITY` A–D including `API_KEY=leaked123` secret rejection), Faculty (`/dashboard`, `/faculty-review`, `/faculty-final-review`, Continuity review A–E), Guest (`/explore-projects` catalog + unpublished Project B isolation + sanitized Project A public dossier), Team B (`/reproductions` Steps 1–6 + Step 7 fail + Step 8 submit), Original Guide (context notes only, approval hidden), Admin (`/admin` tabs + independent supervisor assignment), Independent Faculty (modification approval + separate `Baseline: REPRODUCED` / `Modification: FAILED`), and updated Public Dossier verification.
- **Responsive & Asset Integrity:** Desktop (`1440x900`), Tablet (`768x1024`), and Mobile (`390x844`) across `/dashboard`, `/project-registration`, `/workspace/:id`, `/workspace/:id?tab=continuity`, `/reproductions`, `/explore-projects`, and `/explore-projects/:id` verified with **0 horizontal overflow**, **0 broken images**, **0 uncaught page errors**, **0 console errors**, **0 local failed requests**, and **0 HTTP 5xx responses** (`65` offline external CDN font/Unsplash DNS skips handled cleanly by SVG fallbacks).


---

### 5. Major Backend Modules Inventory (`backend/src/modules/`)

The Express + TypeScript backend organizes persistence, validation, and RBAC across `16` modular directories:

| Module | Primary Responsibility | Key Route Prefix / Role |
| :--- | :--- | :--- |
| `auth` | JWT authentication, registration, faculty invite verification, admin user/account management | `/api/auth` |
| `proposals` | Student academic project proposals and faculty review decisions (`AcademicProposal`) | `/api/proposals` |
| `registrations` | Full project registration, workflow state machine, and atomic faculty guide assignment | `/api/registrations` |
| `teams` | Multi-student team formation, invitations, capacity enforcement (`ProjectTeam`) | `/api/teams` |
| `schedules` | Milestone schedule templates, guide-driven initialization, calendar config (`ProjectSchedule`) | `/api/schedules` |
| `activity-submissions` | Milestone task/deliverable submissions tied to academic schedules | `/api/activity-submissions` |
| `weekly-reports` | Structured weekly student progress updates and supervisor tracking | `/api/weekly-reports` |
| `faculty-review` | Faculty final review queues, corrections, and final completion approvals | `/api/faculty-review` |
| `final-lifecycle` | End-of-term completion validation, GitHub/URL checks, repository publication handoff | `/api/final-lifecycle` |
| `workspace` | Project workspace tasks, Kanban status transitions, discussions, resources, and dev links | `/api/workspace` |
| `intelligence` | Project Intelligence & Evidence Verification Engine, SSRF-safe link checks, SHA-256 evidence upload | `/api/intelligence` |
| `continuity` | Requirement traceability, ADRs, Knowledge Passports, module understanding, Fresh-Team Reproduction Challenge, sanitized public dossier | `/api/continuity` |
| `repository` | Public/private project repository search, idea comparison, bookmarks, immutable audit logs (`AuditLogRepository`) | `/api/repository` |
| `connections` | Student peer networking, collaboration requests, knowledge sharing profiles | `/api/connections` |
| `notifications` | In-app notifications and reminder polling without mandatory external SMTP | `/api/notifications` |
| `ai` | AI Project Mentor (`AI_PROVIDER=mock` / live fallback) and authenticated voice transcribe/synthesize routes | `/api/ai` |

---

### 6. Deployment Architecture & Environment Model

1. **Frontend Hosting (`netlify.toml`):**
   - Build command: `npm run build`, publish directory: `dist`.
   - SPA fallback rewrite (`/* -> /index.html`, HTTP `200`).
   - Production API resolution targets the Render backend (`https://campusprojecthub-backend.onrender.com`) without embedding secrets in Vite client bundles.
2. **Backend Hosting (`render.yaml`):**
   - Service: `campusprojecthub-backend` (`type: web`, `runtime: node`, `plan: free`, `rootDir: backend`).
   - Build command: `npm ci --include=dev && npm run build`; start command: `npm start`; unauthenticated health probe: `healthCheckPath: /health`.
   - Static defaults in Blueprint: `NODE_ENV=production`, `ALLOW_INMEMORY_FALLBACK="false"`, `AI_PROVIDER=mock`, `JWT_EXPIRES_IN=7d`, `REMINDER_INTERVAL_MINUTES="15"`, `CLIENT_URL=https://cumpusprojecthub.netlify.app`.
   - Provisioned out-of-band as Render secrets (`sync: false`): `MONGODB_URI`, `JWT_SECRET`, `FACULTY_INVITE_CODE`, `ADMIN_PROVISION_SECRET`, `EVIDENCE_STORAGE_DIR`.
3. **Database & Evidence Persistence:**
   - MongoDB Atlas M0 stores all Mongoose domain collections (`ALLOW_INMEMORY_FALLBACK="false"` fails closed if MongoDB is unavailable).
   - Evidence uploads validate extension/MIME/magic bytes (`multer.memoryStorage()`), compute SHA-256 hashes, and avoid public static exposure; Render Free filesystem caveats are mitigated by configurable `EVIDENCE_STORAGE_DIR`.

---

### 7. Sequential Backend Testing Methodology

- Backend integration suites under `backend/src/tests/*.test.ts` use `node:test` via `tsx --test` against dedicated per-suite local MongoDB databases (`mongodb://127.0.0.1:27017/...`) that execute `dropDatabase()` during setup/teardown and bind HTTP test servers.
- Executing a wildcard multi-file run (`npx tsx --test src/tests/*.test.ts`) spawns concurrent worker processes that contend on database initialization, Mongoose global connection state, and index creation, causing hangs on Windows.
- Executing all `34` `*.test.ts` files sequentially (`1` suite at a time) eliminates cross-suite MongoDB and connection-state contention and yields deterministic per-suite exit codes and counts.

---

### 8. Core Dependency Version Matrix

| Stack Layer | Package / Engine | Declared Version Range |
| :--- | :--- | :--- |
| **Runtime Engine** | Node.js (`backend/package.json`) | `>=20.0.0` |
| **Frontend Core** | `react` / `react-dom` | `^19.3.1` |
| **Frontend Routing & UI** | `react-router-dom` / `framer-motion` / `lucide-react` | `^7.18.5` / `^14.10.1` / `^1.70.0` |
| **Frontend Tooling** | `vite` / `tailwindcss` / `oxlint` / `typescript` | `^8.3.6` / `^4.3.5` / `^1.90.0` / `~7.0.2` |
| **Backend Core** | `express` / `mongoose` / `zod` / `cors` | `^4.21.2` / `^8.9.5` / `^3.24.1` / `^2.8.5` |
| **Auth, Uploads & Exports** | `jsonwebtoken` / `multer` / `express-rate-limit` / `pdfkit` / `docx` | `^9.0.2` / `^2.1.1` / `^7.5.0` / `^0.20.2` / `^9.15.3` |
| **Backend Tooling** | `tsx` / `typescript` / `dotenv` | `^4.19.2` / `^5.7.3` / `^16.4.7` |
