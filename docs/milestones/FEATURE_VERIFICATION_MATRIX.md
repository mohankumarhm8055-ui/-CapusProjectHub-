# CampusProjectHub — Feature Verification Matrix

**Workspace:** `D:\miniproject2.0` (`main` @ `2de2109`)  
**Evidence Scope:** Live Phase 9 Rehearsal (`26/26` checks passed, `task-4623`), Fresh Phase 9 Core Suite + Build Run (`11/11` suites = `86/86` tests + lint/builds, `task-4629`), and Phase 7 Complete Sequential Baseline (`34/34` suites = `304/304` tests, `task-4391`, zero code edits since).

---

## 1. Feature & Control Verification Matrix

| Feature Area | Exact Verified Behavior | Phase 9 Live Rehearsal Evidence | Automated Test Evidence | Status |
| :--- | :--- | :--- | :--- | :---: |
| **Fresh Startup & Health** | Connects MongoDB (`ALLOW_INMEMORY_FALLBACK=false`), verifies continuity indexes (`5` collections), seeds `7` repo projects + templates, exposes `/health` & `/api/ai/status` | `Startup_Health_Endpoint` (`200 ok`), `Startup_AI_Mock_Status` (`activeProvider=mock`, `23` docs) | `server.ts`, `task15.security.persistence.test.ts` (`9/9`) | **VERIFIED** |
| **Auth & Provisioning RBAC** | `scryptSync` + `AuthSession` JWT `jti`, faculty invite code guard, admin bootstrap/provisioning, account status controls | `Auth_Faculty_Bad_Invite_Blocked` (`403`), `RBAC_Unauthenticated_Passport_Blocked` (`401`) | `task15.security.persistence.test.ts` (`9/9`) | **VERIFIED** |
| **Team & Lifecycle RBAC** | `<= 4` member cap, DB index `uniq_active_project_team`, leader-only invites, guide-only proposal reviews, admin oversight isolation | `RBAC_NonLeader_Invite_Blocked` (`403`), `RBAC_Outsider_Read_Registration_Blocked` (`403`), `RBAC_Student_Approve_Registration_Blocked` (`403`), `RBAC_Unassigned_Faculty_Review_Blocked` (`403`), `RBAC_Faculty_AdminOverview_Blocked` (`403`) | `milestone2.lifecycle.test.ts` (`7/7` fresh Phase 9) | **VERIFIED** |
| **Workspace & Discussions** | Kanban tasks (`OVERVIEW`, `TASKS`, `DISCUSSIONS`, `RESOURCES & DEV`), outsider access blocked | `RBAC_Outsider_Workspace_Blocked` (`403`), UI Continuity navigation | `milestone3.workspace.test.ts` (`4/4` fresh Phase 9) | **VERIFIED** |
| **Project Intelligence Engine** | Missing requirements & cross-stage findings computed deterministically without fake scores | `Failure_Missing_Evidence_Detected` (`IN_PROGRESS`, `9` findings, `8` missing requirements) | `phase2.intelligence.test.ts` (`8/8` fresh Phase 9) | **VERIFIED** |
| **Evidence SSRF & Upload Guards** | Blocks loopback/private/metadata URLs without outbound fetch; validates file magic bytes & computes SHA-256 digests | `Failure_Invalid_SSRF_Evidence_Blocked` (`FAILED`, `SSRF_PRIVATE_IP`), `Failure_Invalid_MagicByte_File_Rejected` (`400`) | `phase2.intelligence.test.ts` (`8/8`), `task2.activity.submission.test.ts` (Phase 7 `7/7`) | **VERIFIED** |
| **Final Submission Gate** | Enforces completed activities, weekly reports, required deliverables & metadata before final completion submission | `Failure_Incomplete_Final_Submission_Rejected` (`409` citing unapproved activities, weekly reports, deliverables & metadata) | `task6.final.publication.test.ts` (`9/9` fresh Phase 9) | **VERIFIED** |
| **Repository Duplicate Check** | Compares new ideas against repository projects and scores overlap | `Innovation_Duplicate_Comparison` (`200`, `3` matches) | `repository.test.ts` (`10/10` fresh Phase 9) | **VERIFIED** |
| **Continuity A–D & Secret Guard** | Traceability, ADRs, Knowledge Passport rejecting secrets/`=`/URLs, Module Understanding, Faculty verification | `Security_Passport_Secret_Rejection_UI`, `Innovation_Faculty_Continuity_Verification_UI` | `continuity.phase1.test.ts` (`7/7`), `continuity.phase2.integration.test.ts` (`7/7`) | **VERIFIED** |
| **Fresh-Team Reproduction & Conflicts** | Self-team overlap blocked; original guide UI/API blocked; conflicting admin assignment rejected; Step 7 failure & baseline failure recorded separately | `RBAC_Self_Team_Reproduction_Blocked` (`409 SELF_REPRODUCTION_TEAM_MATCH`), `Security_Original_Guide_Approval_Blocked` (`403`), `Security_Admin_Conflicting_Supervisor_Rejected` (`409`), `Failure_Modification_Fail_Separated_In_UI`, `Failure_Baseline_Reproduction_Failure_Recorded` | `continuity.phase2.integration.test.ts` (`7/7` fresh Phase 9) | **VERIFIED** |
| **Public Continuity Dossier Scrubbing** | Unpublished projects blocked; public dossier excludes emails, USNs, module explanations, internal remarks | `Privacy_Unpublished_Dossier_Blocked` (`403`), `Privacy_Public_Dossier_Scrubbed` (`0` leaks) | `continuity.phase2.integration.test.ts` (`7/7`), `repository.test.ts` (`10/10`) | **VERIFIED** |
| **AI Mentor & Voice Auth** | Mock AI mode disclosed transparently in UI; voice routes protected by auth | `Innovation_AI_Mentor_Mock_Disclosure_UI` (`Simulated Mock AI (Not Live LLM)`) | `ai.test.ts` (`9/9` fresh Phase 9), `voice.test.ts` (`10/10` fresh Phase 9) | **VERIFIED** |
| **Responsive UI & Builds** | Production Vite bundle, TS types, oxlint clean; Desktop/Tablet/Mobile `0` console/page/5xx/overflow errors | `Responsive_And_Console_Health` (`1440x900`, `768x1024`, `390x844`) | `master.product.regression.test.ts` (`6/6` fresh Phase 9) | **VERIFIED** |

---

## 2. Build, Lint & Test Totals Executed in Phase 9 vs. Phase 7 Complete Baseline

- **Phase 9 Fresh Build & Lint Execution (`task-4629`):**
  - `npm run lint -- --quiet` (`oxlint`): **`0` errors**, **`91` warnings** across `271` files (`652ms`)
  - `npx tsc -p tsconfig.app.json --noEmit`: **`0` errors**
  - `npx tsc -p tsconfig.node.json --noEmit`: **`0` errors**
  - `npm run build` (`vite build`): **`2581` modules** (`2.31s`, exit `0`)
  - `backend` `npm run build` (`tsc`): **`0` errors** (exit `0`)
- **Phase 9 Fresh Relevant Backend Suites (`task-4629`):** **`11/11` suites = `86/86` tests passing** (`0` failed, `0` skipped, `0` cancelled).
  *(The remaining `23` backend test suites were not re-run during Phase 9 rehearsal, and passed `218/218` in the Phase 7 `34/34` = `304/304` run on identical source code.)*
- **Phase 9 Live Rehearsal Harness (`task-4623`):** **`26/26` rehearsal checks passing** (`0` failed, `1m45s`, Playwright Chromium + isolated backend + `campusprojecthub_phase9_rehearsal`).
