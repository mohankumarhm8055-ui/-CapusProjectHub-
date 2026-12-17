# CampusProjectHub — Phase 9 Rehearsed Final Demonstration Script

**Workspace:** `D:\miniproject2.0`  
**Reference Script:** Builds on [TEACHER_DEMO_SCRIPT.md](file:///d:/miniproject2.0/docs/milestones/TEACHER_DEMO_SCRIPT.md) with live Phase 9 failure & RBAC proof checkpoints.  
**Important Disclosure:** `AI_PROVIDER=mock` (`Simulated Mock AI (Not Live LLM)`); code reproduction commands execute via guided clean-room workflows rather than automated backend container execution.

---

## 1. Local Demo Server Startup (2 Terminals)

```powershell
# Terminal 1 — Backend API (port 5000, MongoDB persistence forced)
Set-Location 'd:\miniproject2.0\backend'
npm start

# Terminal 2 — Frontend Vite Client (port 5173)
Set-Location 'd:\miniproject2.0'
npm run dev
```

Confirm before presenting: `http://127.0.0.1:5000/health` returns `200` (`"status": "ok"`, `"persistent": true`).

---

## 2. Live Rehearsed Flow (Success + Failure + Privacy Proof)

### Act 1 — Startup, Repository & Unpublished Privacy (1 Min)
1. Open `/explore-projects` while signed out. Show verified published institutional projects.
2. Demonstrate **Failure Case — Draft Isolation:** Attempting `/explore-projects/<draft-project-id>` (or `GET /api/continuity/public/projects/<draft-id>`) returns `"Project Unavailable"` / HTTP `403`.
3. Note **Duplicate Idea Check:** Open `Compare / Idea Check` or `/ai-mentor` (`POST /api/repository/compare`), enter `"AI Healthcare Prediction System"`, showing the engine detects overlapping prior projects (`3` matches verified in rehearsal) and displays the **`Simulated Mock AI (Not Live LLM)`** transparency banner.

### Act 2 — Role Boundaries, Missing/Invalid Evidence & Incomplete Submission Failure (2.5 Mins)
1. Sign in as **Student A1** -> open `/workspace/<projA>?tab=intelligence`.
   - **Failure — Missing Evidence:** Point out that an unlinked project explicitly reports **`IN_PROGRESS`** readiness with real missing requirement findings (verified: `9` findings, `8` missing requirements in rehearsal), never fake progress.
   - **Failure — SSRF Invalid Link:** Enter `http://127.0.0.1/internal` as Backend URL and inspect verification -> marked **`FAILED`** (`SSRF_PRIVATE_IP`) with `0` outbound server requests made.
   - **Failure — Spoofed File / Incomplete Final Submission:** Mention/show upload validation rejects malformed files disguised as PDF (`400 File signature validation failed`), and `/final-completion` rejects premature submissions (`409` citing unapproved activities, missing weekly reports, and deliverables).
2. Switch to `?tab=continuity` -> **C. Knowledge Passport**:
   - **Failure — Secret Leak Attempt:** Enter `JWT_SECRET=leaked_value` -> `Add Variable Name`. Observe immediate inline rejection (`"Store environment variable key names only"`), then add uppercase keys `PORT`, `MONGODB_URI`, `JWT_SECRET`.
3. Briefly verify **Role RBAC:** Mention non-leaders cannot invite team members (`403`), outsiders cannot open team workspaces (`403`), and students cannot approve registrations (`403`).

### Act 3 — Fresh-Team Reproduction Challenge & Independent Evaluation (4.5 Mins)
1. Sign in as **Student B1** (disjoint challenger team **Team Beta**) -> open Project A at `/explore-projects/<projA>` -> click **`Attempt Reproduction`** (`/reproductions`). *(Explain self-reproduction by Team Alpha is blocked `409 SELF_REPRODUCTION_TEAM_MATCH`.)*
2. Start Challenge -> Complete **`2. Env Setup`**, **`3. Config`**, **`4. Startup`**, **`5. Testing`** with **`PASS`**.
3. Open **`6. Mod Proposal`** -> submit scope proposal (`Add CSV telemetry export`). Show **`7. Mod Impl`** locks `PASS` until supervisor approval.
4. **Failure — Conflict of Interest Block:** Sign in as **Original Faculty Guide** (`demo.fac.orig@rvce.edu`) on `/reproductions`: show UI displays **`Original Project Guide Mode:`** with `Approve Modification Scope` hidden (`403` via API).
5. Sign in as **Admin** (`demo.admin@rvce.edu`) -> explain assigning original guide is rejected (`409`), select **Independent Faculty** (`demo.fac.indep@rvce.edu`), click **`Assign Independent Supervisor`**.
6. Sign in as **Independent Faculty** -> approve **`6. Mod Proposal`**.
7. **Failure — Honest Modification Failure:** Sign in as **Student B1** -> open **`7. Mod Impl`** -> select **`FAIL`**, enter root-cause note (`"CSV writer failed validation schema check."`), save (`Step 7 saved (FAIL)`), and submit on **`8. Submit & Review`**. *(Also note a baseline startup failure in Step 4 records `FAILED_REPRODUCTION` cleanly without masking.)*
8. Sign in as **Independent Faculty** on **`8. Submit & Review`** -> record Decision **`VERIFIED`**, Baseline **`REPRODUCED`**, Modification **`FAILED`**, plus private `internalSupervisorNotes` -> **`Record Final Independent Outcomes`**.

### Act 4 — Sanitized Public Continuity Dossier Verification (1 Min)
1. Sign out completely and visit `/explore-projects/<projA>`.
2. Scroll to **`Project Continuity Dossier`** (`PublicContinuityDossierSection`):
   - Shows verified Passport (`PORT`, `MONGODB_URI`, `JWT_SECRET`), public verified ADR, **`Baseline: REPRODUCED`**, and **`Modification: FAILED`**.
   - Confirms **0 leaked student emails, USNs, module understanding drafts, or internal faculty/supervisor remarks**.

---

## 3. Fast Contingency Backups
- **Rate limit (`429`) during rapid browser switching:** Use two separate browser windows (regular + Incognito) for Student vs Faculty to reduce `/signin` calls (`authRateLimiter` allows `30` requests / `15` min).
- **Offline classroom network:** Continue normally; external CDN font/image requests degrade cleanly to system fonts and built-in SVG cover graphics (`getProjectCoverFallback`) with zero console errors.
