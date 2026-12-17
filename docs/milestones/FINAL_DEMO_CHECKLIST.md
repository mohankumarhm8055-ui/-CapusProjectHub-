# CampusProjectHub — Final Teacher Demonstration Checklist

**Workspace:** `D:\miniproject2.0`  
**Verified Baseline:** Branch `main` @ `2de2109` (`0` application code edits in Phase 9 rehearsal)  
**AI Mode Disclosure:** `AI_PROVIDER=mock` (`Simulated Mock AI (Not Live LLM)`)

---

## 1. Pre-Session Environment & Build Checklist

- `[x]` **Backend Production Build (`backend/dist/server.js`):** Compiled cleanly (`tsc`, exit `0`).
- `[x]` **Frontend Production Build (`dist/index.html`):** Compiled cleanly (`2581` modules via `vite build`, `2.31s`, exit `0`).
- `[x]` **TypeScript & Linter Baseline:** `tsc -p tsconfig.app.json` (`0` errors), `tsc -p tsconfig.node.json` (`0` errors), `oxlint --quiet` (`0` errors, `91` warnings across `271` files).
- `[x]` **Local MongoDB Active:** Port `127.0.0.1:27017` open and verified persistent (`ALLOW_INMEMORY_FALLBACK=false`).
- `[x]` **Health & AI Status Endpoints Verified During Rehearsal:**
  - `GET /health` -> HTTP `200`, `status: "ok"`, `database.mode: "mongodb"`, `database.persistent: true`
  - `GET /api/ai/status` -> HTTP `200`, `activeProvider: "mock"`, `knowledgeDocsCount: 23`
- `[x]` **Secret & Hygiene Guard Confirmed:** Only `.env.example`, `backend/.env.example`, and `backend/src/config/env.ts` are tracked by Git; `0` leaked credentials in source/configs; `FinalCompletionPage.tsx` and `NotificationBell.tsx` preserved untouched.

---

## 2. Live Role & Account Preparation Checklist

No hardcoded demo credentials or default backdoor passwords exist in source code. Before stepping into evaluation, provision disposable accounts against your local rehearsal database (`campusprojecthub`) via `/signup`, `POST /api/auth/bootstrap-admin` (with `ADMIN_PROVISION_SECRET`), and `/admin` (`POST /api/auth/admin/users`):

- `[ ]` **Administrator (`demo.admin@rvce.edu`):** Verified access to `/admin`, guide assignment, and independent reproduction supervisor assignment.
- `[ ]` **Original Faculty Guide (`demo.fac.orig@rvce.edu`):** Registered via `FACULTY_INVITE_CODE` or `/admin`; assigned to **Project A** / **Team A**.
- `[ ]` **Independent Supervising Faculty (`demo.fac.indep@rvce.edu`):** Registered via `FACULTY_INVITE_CODE` or `/admin`; NOT assigned to Project A.
- `[ ]` **Student A1 — Team A Leader (`demo.stua1@rvce.edu`):** Registered on `/signup`; pre-created Team A (`<= 4` cap) + Project A (published with Continuity A–D).
- `[ ]` **Student B1 — Challenger Team B Leader (`demo.stub1@rvce.edu`):** Registered on `/signup`; owns active disjoint **Team B**.

---

## 3. Core Rehearsal Verification Checklist (Verified `26/26` in Phase 9)

- `[x]` **Startup Verification:** MongoDB connected, continuity indexes verified across `5` collections, `7` verified projects seeded cleanly.
- `[x]` **Role Isolation Verified:**
  - Unauthenticated Continuity Passport request -> rejected `401`
  - Non-leader teammate invite -> rejected `403`
  - Outsider student reading registration or workspace -> rejected `403`
  - Student or unassigned faculty approving registration -> rejected `403`
  - Faculty hitting admin overview -> rejected `403`
  - Faculty signup without valid `FACULTY_INVITE_CODE` -> rejected `403`
- `[x]` **Innovation Flows Verified:**
  - Duplicate idea comparison (`POST /api/repository/compare`) matched `3` existing projects
  - AI Mentor displays explicit `"Simulated Mock AI (Not Live LLM)"` banner
  - Continuity A–D authoring + Faculty Verification verified end-to-end in UI
- `[x]` **Failure Scenarios Rehearsed Live:**
  - Missing evidence detected (`readiness=IN_PROGRESS`, `findings=9`, `missingReqs=8`)
  - SSRF loopback probe (`http://127.0.0.1/internal`) blocked (`FAILED`, `SSRF_PRIVATE_IP`, `externalAttempted=false`)
  - Spoofed magic-byte PDF upload (`fake_report.pdf`) rejected (`400`)
  - Incomplete final lifecycle submission rejected (`409` citing missing activities, weekly reports, deliverables & metadata)
  - Raw secret (`JWT_SECRET=leaked_value`) blocked inline in Passport UI
  - Self-team reproduction attempt blocked (`409 SELF_REPRODUCTION_TEAM_MATCH`)
  - Original Guide approval blocked (`Original Project Guide Mode` in UI + `403` API) & conflicting supervisor assignment rejected (`409`)
  - Step 7 Modification `FAIL` recorded separately from passing baseline (`Baseline: REPRODUCED`, `Modification: FAILED`)
  - Challenge #2 baseline startup failure recorded cleanly (`FAILED_REPRODUCTION`)
- `[x]` **Privacy & Responsive Hygiene:**
  - Unpublished draft dossier blocked (`403`)
  - Public `/explore-projects/:id` scrubbed (`0` emails, `0` USNs, `0` internal faculty/supervisor remarks)
  - Desktop (`1440x900`), Tablet (`768x1024`), and Mobile (`390x844`) verified with `0` page errors, `0` console errors, `0` HTTP `5xx`, and `0` horizontal overflow.
