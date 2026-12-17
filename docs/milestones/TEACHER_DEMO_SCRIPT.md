# CampusProjectHub — Teacher Evaluation & Live Demonstration Script

**Workspace:** `D:\miniproject2.0`  
**Verified Baseline:** Branch `main` @ `2de2109` (`AI_PROVIDER=mock`, `ALLOW_INMEMORY_FALLBACK=false`)

---

## 1. Local Startup & Safe Demo Account Policy

CampusProjectHub intentionally contains **no hardcoded backdoor credentials or seeded production user passwords**. On startup (`backend/src/server.ts`), only catalog/template records (`seedRepository()`, `seedMentorProfiles()`, `seedCollegeTemplates()`, `seedScheduleTemplates()`) are seeded.

### Local Launch Commands (PowerShell)
1. **Start MongoDB** locally on `mongodb://127.0.0.1:27017/campusprojecthub` (or configured `MONGODB_URI` in `backend/.env`).
2. **Terminal 1 — Backend API (`http://127.0.0.1:5000`):**
   ```powershell
   Set-Location 'd:\miniproject2.0\backend'
   npm run build
   npm start
   ```
   Verify `GET http://127.0.0.1:5000/health` returns `{"status":"ok","database":{"persistent":true,...}}`.
3. **Terminal 2 — Frontend Client (`http://localhost:5173`):**
   ```powershell
   Set-Location 'd:\miniproject2.0'
   npm run dev
   ```

### Recommended Disposable Local Test Accounts (No Production Credentials)
Provision these disposable local accounts against your demo database prior to evaluation using `/signup`, `POST /api/auth/bootstrap-admin` (with your local `ADMIN_PROVISION_SECRET` from `backend/.env`), and `/admin` -> Users (`POST /api/auth/admin/users`):

| Demo Role | Suggested Disposable Email | Provisioning Mechanism | Purpose During Evaluation |
| :--- | :--- | :--- | :--- |
| **Administrator** | `demo.admin@rvce.edu` | `POST /api/auth/bootstrap-admin` (`provisionSecret` from local `backend/.env`) | Guide allocation, user management, independent reproduction supervisor assignment |
| **Original Faculty Guide** | `demo.fac.orig@rvce.edu` | `/admin` provision or `/signup` with local `FACULTY_INVITE_CODE` | Approves Team A Continuity (A–D) + blocked from approving Team A's Reproduction Challenge |
| **Independent Faculty** | `demo.fac.indep@rvce.edu` | `/admin` provision or `/signup` with local `FACULTY_INVITE_CODE` | Supervises Team B's Reproduction Challenge + evaluates baseline vs. modification separately |
| **Student A (Team A Lead)** | `demo.stua@rvce.edu` | Public `/signup` (`role: 'student'`) | Original capstone team lead creating Continuity A–D & published Knowledge Passport |
| **Student B (Challenger Lead)** | `demo.stub@rvce.edu` | Public `/signup` (`role: 'student'`) | Independent Team B challenger executing `/reproductions` Steps 1–8 |

> **Pre-Demo Seed Tip:** To stay cleanly within a 5- or 10-minute presentation window, pre-create **Project A** (published with Team A + Guide `demo.fac.orig@rvce.edu`) and **Team B** (disjoint active team with `demo.stub@rvce.edu`) before walking into the viva room, OR keep two browser profiles / Incognito sessions ready for role switching.

---

## 2. 5-Minute Executive Demonstration Script

| Time | Role & Exact Route / Navigation | Action Taken Live | Expected Screen Output |
| :-: | :--- | :--- | :--- |
| **0:00 – 0:45** | **Guest** (`/explore-projects`) | Open public repository catalog; search & click published **Project A** (`/explore-projects/:projectId`). Try clicking an unpublished draft ID or observe only published entries appear. | Shows Project A technical details and `Project Continuity Dossier` (`Knowledge Passport`, `Verified Decisions`, `Attempt Reproduction` button). Excludes student emails, USNs, and private faculty notes. |
| **0:45 – 1:45** | **Student A** (`/signin` -> `/workspace/:projectId?tab=continuity`) | Navigate `Sidebar -> Project Lifecycle -> Workspace` -> click **`Continuity`** tab. Inspect **A. Traceability**, **B. Decisions (ADRs)**, and open **C. Knowledge Passport**. Paste `JWT_SECRET=leaked_value` into the env key input and click `Add Variable Name`, then add `JWT_SECRET`. | Inline rejection: `"Store environment variable key names only..."` (`SECRET_OR_VALUE_IN_ENV_KEY`); uppercase token `JWT_SECRET` saves cleanly. |
| **1:45 – 2:30** | **Student B** (`/signin` -> `/explore-projects/:projectId` -> `/reproductions`) | Sign in as `demo.stub@rvce.edu`, open Project A dossier, click **`Attempt Reproduction`**, choose Team B, click **`Start Challenge`**. Open tabs **`2. Env Setup`** through **`5. Testing`** (record `PASS`), then **`6. Mod Proposal`** -> submit scope proposal. | Notice Team B creates a clean `ReproductionChallenge` (`IN_PROGRESS` -> `MODIFICATION_PROPOSED`). If Student A tries starting a challenge on Project A, backend blocks overlap. |
| **2:30 – 3:15** | **Original Faculty vs Admin** (`/reproductions`) | Quickly show `demo.fac.orig@rvce.edu` on `/reproductions`: observe **`Original Project Guide Mode:`** banner (`Approve Modification Scope` is hidden). Switch to `demo.admin@rvce.edu` -> select `demo.fac.indep@rvce.edu` -> click **`Assign Independent Supervisor`**. | Notice: `"Independent supervising faculty assigned cleanly."` Proves conflict-of-interest enforcement live. |
| **3:15 – 4:15** | **Independent Supervisor -> Student B -> Supervisor** (`/reproductions/:id`) | As `demo.fac.indep@rvce.edu` on `6. Mod Proposal`, click **`Approve Modification Scope`**. Switch to `demo.stub@rvce.edu` on `7. Mod Impl`, select **`FAIL`**, record blocker & submit report on **`8. Submit & Review`**. As `demo.fac.indep@rvce.edu` on `8. Submit & Review`, set Baseline = **`REPRODUCED`**, Modification = **`FAILED`**, enter private `internalSupervisorNotes`, click **`Record Final Independent Outcomes`**. | Toast: `"Saved final evaluation (VERIFIED): Baseline REPRODUCED / Modification FAILED."` |
| **4:15 – 5:00** | **Guest & Verification Report** (`/explore-projects/:projectId` & `E. Verification Report`) | Sign out and reload `/explore-projects/:projectId`; open Project A `Continuity -> E. Verification Report`. Also quickly visit `/ai-mentor` if asked. | Public dossier renders both **`Baseline: REPRODUCED`** and **`Modification: FAILED`** pills separately, while private `internalSupervisorNotes` and student emails/USNs are completely absent. `/ai-mentor` clearly shows **`Simulated Mock AI (Not Live LLM)`**. |

---

## 3. 10-Minute Detailed Demonstration Script

| Segment | Role & Exact Route Sequence | Detailed Step-by-Step Narration & Actions | Expected UI & Backend Verification |
| :-: | :--- | :--- | :--- |
| **1 (0:00–1:15)** | **Landing & Repository Hygiene** (`/` -> `/explore-projects`) | Introduce the institutional problem (ephemeral capstones, broken handovers). Show `/explore-projects` filters (`Department`, `Year`, `Compare Projects` modal, semantic search). Note live verified projects vs draft isolation. | Only `PUBLISHED` / verified repository entries load; `ExploreProjectsPage` renders SVG fallbacks cleanly if offline. |
| **2 (1:15–2:30)** | **Full Project Lifecycle Governance** (`demo.stua@rvce.edu` on `/dashboard` -> `/project-registration` -> `/weekly-reports` -> `/final-completion`) | Explain Team A (`<= 4` member cap + partial unique DB index `uniq_active_project_team`), proposal submission, guide allocation (`/admin`), schedule initialization, weekly reports, and final submission links. | Dashboard displays role-aware queue & milestones without fabricated percentages; `/weekly-reports` and `/final-completion` show live schedule bindings. |
| **3 (2:30–4:00)** | **Workspace & Deterministic Evidence Intelligence** (`/workspace/:projectId`) | Navigate to `Workspace`: walk through `Tasks`, `Discussions`, `Resources & Dev` (GitHub/Frontend/Backend URLs), and `Intelligence & Evidence` (`Cross-Stage Consistency Matrix`). Explain SSRF-safe HTTP/DNS checks (`ssrfSafeVerifier.ts`) and SHA-256 evidence file hashing (`evidence.storage.ts`). | Consistency Matrix aligns objectives, tasks, links, and readiness findings deterministically. |
| **4 (4:00–5:30)** | **Continuity Engine A–D Authoring & Faculty Sign-Off** (`/workspace/:projectId?tab=continuity`) | Demonstrate all continuity artifacts: **A. Traceability** (`OBJ-*`), **B. Decisions (ADRs)** (`ADR-*` with alternatives & trade-offs + `isPublicEligible` toggle), **C. Knowledge Passport** (showing real-time rejection of `JWT_SECRET=...` secrets), **D. Module Understanding** (individual student accountability), and **E. Verification Report**. Switch to `demo.fac.orig@rvce.edu` and verify A–D with internal faculty notes. | `Faculty Verified` badges appear on A–D; Verification Report aggregates real counts (`verifiedCount/totalRecords`) with zero guessed scores. |
| **5 (5:30–7:00)** | **Challenger Setup & Disjointness Protection** (`demo.stub@rvce.edu` on `/reproductions`) | Log in as `demo.stub@rvce.edu`, open `/explore-projects/:projectId`, click **`Attempt Reproduction`**, start Challenge with Team B. Complete Steps `1. Understand` through `5. Testing` cleanly. Note Team A students are blocked by `assertChallengerTeamDisjointFromTargetProject` if they attempt self-reproduction. | Step cards timestamp each `PASS` and update `HonestReproductionReport` counters. |
| **6 (7:00–8:30)** | **Modification Gate, Conflict Guard & Honest Failure** (`/reproductions/:id`) | Propose scope in **`6. Mod Proposal`**, show **`7. Mod Impl`** `PASS` is locked until supervisor approval. Switch to `demo.fac.orig@rvce.edu` to confirm **`Original Project Guide Mode`** blocks approval (`Approve Modification Scope` absent). Switch to `demo.admin@rvce.edu` -> **`Assign Independent Supervisor`** (`demo.fac.indep@rvce.edu`). Have `demo.fac.indep@rvce.edu` approve scope; have `demo.stub@rvce.edu` log **`FAIL`** on Step 7 and submit on **`8. Submit & Review`**. | Clear lock warning on Step 7 before approval; original guide restriction visible in UI and enforced via API `403`. Step 8 report retains `REPRODUCED` baseline alongside modification `FAILED`. |
| **7 (8:30–9:30)** | **Independent Verification & Privacy-Scrubbed Public Dossier** (`demo.fac.indep@rvce.edu` -> Logged Out `/explore-projects/:id`) | As `demo.fac.indep@rvce.edu` on **`8. Submit & Review`**, verify **`VERIFIED`**, Baseline **`REPRODUCED`**, Modification **`FAILED`**, add `internalSupervisorNotes`. Sign out and inspect `/explore-projects/:projectId`. | Dossier shows sanitized Passport, public-eligible verified ADRs, `Baseline: REPRODUCED`, `Modification: FAILED`, and zero leaked PII or `internalSupervisorNotes`. |
| **8 (9:30–10:00)** | **AI Mentor Honesty & Q&A Wrap-Up** (`/ai-mentor`) | Open `/ai-mentor` cleanly to show grounded project ideation assistance + explicit `"Simulated Mock AI (Not Live LLM)"` banner. Summarize `304/304` backend tests and multi-viewport Playwright verification. | Transparent disclosure of Mock AI mode and security controls (`AppShell` mobile responsiveness if toggled in DevTools). |

---

## 4. Recovery Procedures During Live Demonstration

| Possible Issue | Root Cause | Immediate Recovery Action |
| :--- | :--- | :--- |
| **API request fails / Sign In shows "Database Persistence Unavailable"** | MongoDB service stopped or backend not listening on port `5000`. | Verify MongoDB Windows service is running, confirm `http://127.0.0.1:5000/health` returns `200 ok`, or restart `npm start` inside `d:\miniproject2.0\backend`. |
| **Rate-limit error (`429`) during rapid switching/login demos** | `authRateLimiter` triggered across rapid repeated logins from localhost. | Wait `~1` minute or reuse already open Incognito / secondary browser windows per role rather than repeatedly signing in and out in one browser tab. |
| **Step 7 (`PASS`) appears locked inside `/reproductions`** | Modification proposal on Step 6 has not been approved by an independent faculty reviewer (`approvalStatus !== 'APPROVED'`). | Open Step `6. Mod Proposal` as `demo.fac.indep@rvce.edu` (NOT original guide) and click `Approve Modification Scope`. |
| **Original guide cannot see approval buttons on `/reproductions`** | Expected conflict-of-interest safeguard (`ORIGINAL_GUIDE_APPROVAL_FORBIDDEN`). | Sign in as `demo.admin@rvce.edu` -> check **Only needs independent supervisor** -> select non-conflicted faculty -> click `Assign Independent Supervisor`, then evaluate as that faculty user. |
| **Attempt Reproduction dropdown does not list Project A** | Project A is still `NOT_PUBLISHED` (`publicationStatus !== 'PUBLISHED'`). | Open `/faculty-final-review` as faculty/admin and approve publication cleanly before initiating Team B's challenge. |
| **External Google Fonts or Unsplash thumbnails blocked offline** | Demo machine has no internet access during classroom evaluation. | Continue normally: SVG fallback covers (`getProjectCoverFallback`) and system fallback fonts render cleanly with `0` console/page errors. |

---

## 5. Evidence Screenshots Checklist (For Project Record / Viva Report)

Capture these `10` screenshots during local live execution (`1440x900` recommended, plus 1 mobile check):
1. `01_public_explore_projects.png` — Public `/explore-projects` catalog displaying verified published projects only.
2. `02_student_workspace_tasks_intel.png` — `/workspace/:id` (`Intelligence & Evidence` cross-stage consistency matrix + SSRF/SHA-256 verification status).
3. `03_continuity_passport_secret_guard.png` — `/workspace/:id?tab=continuity` (`C. Knowledge Passport` rejecting raw secret `JWT_SECRET=...` while storing key names).
4. `04_continuity_traceability_adr_verified.png` — Faculty-verified `Requirement Traceability` & `Engineering Decisions (ADR)` badges.
5. `05_continuity_verification_report.png` — `E. Verification Report` factual count cards across Evidence, Traceability, ADRs, Passport, and Understanding.
6. `06_reproduction_step7_fail_report.png` — Team B `/reproductions/:id` Step 7 modification `FAIL` alongside passing clean-room baseline Steps 2–5.
7. `07_original_guide_conflict_isolation.png` — Original Project Guide view showing read-only `"Original Project Guide Mode"` + Admin assigning independent supervisor.
8. `08_independent_faculty_final_eval.png` — Independent supervisor Step 8 form recording separate Baseline `REPRODUCED` and Modification `FAILED` outcomes.
9. `09_public_sanitized_dossier.png` — Unauthenticated `/explore-projects/:id` rendering `PublicContinuityDossierSection` with separated outcomes and zero private remarks/PII.
10. `10_ai_mentor_and_mobile_responsive.png` — `/ai-mentor` showing explicit `"Simulated Mock AI (Not Live LLM)"` disclosure banner (plus `390x844` mobile layout check).
