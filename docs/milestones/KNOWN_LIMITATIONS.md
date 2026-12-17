# CampusProjectHub — Known Limitations & Scope Boundaries

**Workspace:** `D:\miniproject2.0` (`main` @ `2de2109`)  
**Policy:** Every limitation below reflects the verified system implementation without concealment or overclaiming.

---

## 1. Functional & Architectural Limitations

1. **AI Mentor Operates in `mock` Provider Mode by Default (`AI_PROVIDER=mock`)**
   - *Detail:* Both [env.ts](file:///d:/miniproject2.0/backend/src/config/env.ts) and [render.yaml](file:///d:/miniproject2.0/render.yaml) configure `AI_PROVIDER=mock` by default (`GET /api/ai/status` reports `"activeProvider": "mock"`).
   - *Impact:* AI Mentor outputs deterministic, knowledge-base-grounded responses (`23` docs under `docs/ai-mentor/knowledge/`) rather than calling an external live LLM API, and `/ai-mentor` visibly displays `"Simulated Mock AI (Not Live LLM)"`. Switching to live Gemini or OpenAI responses requires setting `AI_PROVIDER=gemini|openai` and provisioning an API key.

2. **No Automated Server-Side Execution of Untrusted Student Code**
   - *Detail:* Commands saved in `ProjectKnowledgePassport` (`runCommands`, `verificationCommands`) and steps in `/reproductions` are intentionally **not** executed via `child_process` or remote container runners on the API server.
   - *Impact:* Reproduction verification relies on guided clean-room execution by an independent student team (`Team B`), structured step evidence/blocker logging, and impartial faculty verification rather than an automated containerized CI sandbox.

3. **Render Free Filesystem Ephemerality for Uploaded Evidence**
   - *Detail:* Uploaded activity and final completion documents are validated in memory (`multer.memoryStorage()`) and stored locally under `EVIDENCE_STORAGE_DIR` (default `backend/storage/private-evidence`).
   - *Impact:* On Render Free web services without an attached persistent disk or external object storage (S3/R2), local disk uploads reset across container restarts or redeployments.

4. **Optional Email Delivery (`SMTP_*` Environment Variables)**
   - *Detail:* In-app `Notification` persistence and `reminder.engine.ts` work standalone without SMTP configuration; external email notifications remain inactive unless `SMTP_HOST`, `SMTP_USER`, and `SMTP_PASS` are provisioned.

---

## 2. Testing, Tooling & Repository Notes

5. **Non-Blocking Linter Warnings (`91` Warnings / `0` Errors)**
   - *Detail:* `npm run lint -- --quiet` (`oxlint`) exits `0` with `0` errors and `91` warnings across `271` files (`task-4629`). These do not block compilation or runtime execution.

6. **Sequential Backend Test Execution Requirement on Windows**
   - *Detail:* Running `npx tsx --test src/tests/*.test.ts` simultaneously launches parallel suite runners that contend on local MongoDB setup/drops and hang on Windows. Suites execute reliably sequentially (`.\node_modules\.bin\tsx.cmd --test --test-reporter=tap <suite>`).

7. **Partial Re-Run Scope Within Phase 9 vs. Complete Phase 7 Run**
   - *Detail:* During Phase 9 specifically, `11/11` core relevant suites (`86/86` tests) plus `26/26` live browser/API rehearsal checks and all frontend/backend builds were executed fresh; the remaining `23` legacy/feature suites passed in the prior Phase 7 full `34/34` (`304/304`) sequential run on identical application code.

8. **Uncommitted Working Tree & Pre-Existing Artifacts (Preserved Pending Approval)**
   - *Detail:* Repository has uncommitted Milestone changes on `main` @ `2de2109`, untracked Chromium diagnostic log `debug.log` (`32,496` bytes), and outdated Milestone 0 status descriptions in root `README.md`. All remain intentionally untouched pending user approval for cleanup/commit.

9. **Classroom / Offline External CDN Behavior**
   - *Detail:* In offline environments without internet access, third-party Google Fonts and Unsplash sample URLs fail DNS lookup cleanly in the browser while local SVG visual fallbacks render without layout break or HTTP 5xx errors.
