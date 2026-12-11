# CampusProjectHub — Milestone 2 Completion Report
## Complete Academic Project Lifecycle (`WP A–H`)

**Status:** Complete  
**Workspace:** `D:\miniproject2.0`  
**Milestone Baseline:** Built strictly on top of Milestone 1 (`docs/milestones/MILESTONE_1_COMPLETION_REPORT.md`) while preserving all pre-existing user CSS changes and Milestone 1 security/stability fixes.

---

## 1. Executive Summary

Milestone 2 delivers the complete, connected Academic Project Lifecycle for CampusProjectHub across backend services, MongoDB persistence, server-side RBAC enforcement, lifecycle notifications, audit logging, and student/faculty/admin React UIs:

- **Student Project Registration & Proposal Lifecycle (`/project-registration`):** Students create `MINI_PROJECT` or `MAJOR_PROJECT` registrations (problem statement, objectives, features, scope, domain, technologies, expected outcomes), save drafts, submit for faculty review, respond to `CHANGES_REQUESTED`, and resubmit while maintaining strict repository isolation (`publicationStatus: NOT_PUBLISHED`).
- **Canonical Team Management (`ProjectTeam`):** Students create project teams, invite teammates by user ID, email, or USN/register number, accept/reject invitations, and manage membership with server-side owner/member permissions and team-size enforcement.
- **Faculty Proposal Review & Guide Allocation (`/faculty-review`):** Faculty view assigned proposals, filter by project type and status, inspect proposal sections and team members, perform `UNDER_REVIEW`, `CHANGES_REQUESTED`, `REJECTED`, and `APPROVED` reviews, transfer guide ownership (when permitted), and initialize the existing `ProjectSchedule` workflow.
- **Admin Portal (`/admin`):** Real database-backed dashboard overview, user management (search, role/status filtering, faculty/admin provisioning, account activation/deactivation with confirmation), project & guide allocation/reassignment with confirmation and audit history inspection.
- **Verification:** Backend TypeScript check (`npx tsc --noEmit`), full parallel backend test suite (`269/269` across `24` suites), full sequential backend test suite (`29/29` test files, `0` failures), ESLint (`0` errors, `81` pre-existing warnings), frontend app & node TypeScript checks, and Vite production build (`2560` modules) all pass after the final edit.

---

## 2. Architecture Decisions

### 2.1 Separation of Academic Lifecycle vs. Repository Publication
- `Project.academicStatus` tracks the internal academic progression:  
  `DRAFT | SUBMITTED | UNDER_REVIEW | CHANGES_REQUESTED | APPROVED | IN_PROGRESS | COMPLETED | REJECTED`
- `Project.publicationStatus` remains strictly independent:  
  `NOT_PUBLISHED | PENDING_VERIFICATION | PUBLISHED | ARCHIVED`
- Every newly registered project is created with `publicationStatus: 'NOT_PUBLISHED'`, preventing active student registrations from appearing in public repository search/catalog endpoints even after academic approval.

### 2.2 Canonical Team Ownership (`ProjectTeam`) & Schedule Compatibility
- `ProjectTeam` (`backend/src/modules/teams/team.model.ts`) is the canonical source of team membership, storing `teamName`, `projectId`, `proposalId`, `ownerId`, `facultyGuideId`, `maxSize`, `status`, and `members[]` (`PENDING | ACCEPTED | REJECTED`).
- When an approved project initializes a `ProjectSchedule`, accepted member IDs from `ProjectTeam` (plus owner fallback) populate `ProjectSchedule.assignedStudents` and preserve existing `team:${schedule.id}` compatibility for `ActivitySubmission`, `WeeklyProgressReport`, and `FinalProjectLifecycle`.

### 2.3 Single Authoritative Guide Identifier (`facultyGuideId`)
- Guide allocation resolves real active faculty records (`UserRepository.findById` with `role === 'FACULTY' && isActive`) and rejects synthetic placeholders such as `faculty-guide-default`.
- Guide assignment and reassignment propagate atomically across `Project.facultyGuideId`, `AcademicProposal.facultyGuideId`, `ProjectTeam.facultyGuideId`, and any linked `ProjectSchedule.facultyGuideId`.

### 2.4 Reuse of Existing Proposal & Schedule Engines
- `RegistrationService` reuses `proposalEngine.generateProposalFromScope` and `proposalReadinessService` to compile/update grounded `AcademicProposal` documents rather than building a second proposal engine.
- Schedule initialization delegates to `scheduleService.initializeProjectSchedule` and marks `Project.academicStatus = 'IN_PROGRESS'` on schedule publish (`schedule.service.ts`) and `'COMPLETED'` on final review approval (`lifecycle.service.ts`).

---

## 3. Files Created and Modified

### Created Files
- `backend/src/modules/teams/team.types.ts` — Team member, status, and DTO interfaces.
- `backend/src/modules/teams/team.model.ts` — Mongoose `ProjectTeam` schema, repository, and in-memory store.
- `backend/src/modules/teams/team.service.ts` — Team creation, invitation by ID/email/USN, respond, remove/leave, capacity & lock enforcement.
- `backend/src/modules/teams/team.controller.ts` — Express request handlers for `/api/teams/*`.
- `backend/src/modules/teams/team.routes.ts` — Authenticated routes for team operations.
- `backend/src/modules/registrations/registration.types.ts` — Registration, review, guide allocation, schedule bridge, and admin overview DTOs.
- `backend/src/modules/registrations/registration.service.ts` — Full lifecycle orchestration across `Project`, `AcademicProposal`, `ProjectTeam`, `ProjectSchedule`, `AcademicNotification`, and `AuditLog`.
- `backend/src/modules/registrations/registration.controller.ts` — Express request handlers for `/api/registrations/*`.
- `backend/src/modules/registrations/registration.routes.ts` — Authenticated RBAC routes for student, faculty, and admin lifecycle workflows.
- `backend/src/tests/milestone2.lifecycle.test.ts` — 5 end-to-end MongoDB integration & security suites.
- `src/services/lifecycleApiService.ts` — Typed frontend client for `/api/teams/*`, `/api/registrations/*`, and `/api/auth/users/*`.
- `src/pages/ProjectRegistrationPage.tsx` — Student project registration, proposal lifecycle, and team management UI.
- `src/pages/AdminPortalPage.tsx` — Admin dashboard, user management, project & guide allocation, and audit log UI.
- `docs/milestones/MILESTONE_2_COMPLETION_REPORT.md` — This completion report.

### Modified Files
- `backend/src/app.ts` — Mounted `/api/teams` and `/api/registrations`.
- `backend/src/modules/auth/user.model.ts` — Added `UserRepository.findStudentByIdentifier(identifier)` supporting userId, email, or USN/register number lookup.
- `backend/src/modules/connections/connection.types.ts` — Added lifecycle `NotificationType` values.
- `backend/src/modules/repository/auditLog.model.ts` — Added lifecycle `AuditAction` values.
- `backend/src/modules/repository/project.model.ts` — Added `AcademicProjectStatus`, `AcademicProjectType`, optional academic lifecycle fields (`projectType`, `domain`, `expectedOutcomes`, `proposalId`, `academicStatus`), `listStudentProjects`, and `listAllRegistrations`.
- `backend/src/modules/proposals/proposal.model.ts` — Added optional `projectId`, `projectType`, `teamId`, `domain`, `expectedOutcomes`, and `listAllForAdmin()`.
- `backend/src/modules/schedules/schedule.service.ts` — Syncs `Project.academicStatus` to `'IN_PROGRESS'` when publishing a schedule.
- `backend/src/modules/final-lifecycle/lifecycle.service.ts` — Syncs `Project.academicStatus` to `'COMPLETED'` upon final review approval.
- `src/pages/FacultyReviewPage.tsx` — Added `Proposals & Registrations` (`PROPOSALS`) tab with filters, detail panel, review decisions, guide transfer, and `Initialize Schedule`; fixed `ScheduleTemplate` type import.
- `src/App.tsx` — Registered `/project-registration` and `/admin` routes inside `ProtectedRoute`.
- `src/components/Navbar.tsx` — Added role-appropriate navigation links for `Project Registration` and `Admin Portal`.
- `src/components/AuthButtons.tsx` — Added quick-navigation links in the authenticated user menu.

### Preserved User Changes (Unaltered)
- `src/components/notifications/NotificationBell.tsx` — Pre-existing dropdown positioning CSS preserved.
- `src/pages/FinalCompletionPage.tsx` — Pre-existing `py-8 sm:py-10` main container spacing preserved.

---

## 4. Database Models and Relationships

- **`Project` (`backend/src/modules/repository/project.model.ts`):** Stores `projectType` (`MINI_PROJECT | MAJOR_PROJECT`), `domain`, `expectedOutcomes`, `proposalId`, `teamId`, `academicStatus`, `facultyGuideId`, `studentAuthors[]`, and `publicationStatus` (default `'NOT_PUBLISHED'`).
- **`AcademicProposal` (`backend/src/modules/proposals/proposal.model.ts`):** Linked via `projectId`, `teamId`, `projectType`, `domain`, `expectedOutcomes`, `facultyGuideId`, and `facultyReview` (`status`, `feedback`, `reviewedAt`, `reviewedByFacultyId`).
- **`ProjectTeam` (`backend/src/modules/teams/team.model.ts`):** Canonical team entity linked via `projectId` and `proposalId`, with `ownerId`, `facultyGuideId`, `maxSize` (`2..6`, default `4`), `status` (`FORMING | ACTIVE | LOCKED`), and embedded `members[]` (`studentId`, `name`, `email`, `registerNumber`, `role: LEADER | MEMBER`, `invitationStatus: PENDING | ACCEPTED | REJECTED`).
- **`ProjectSchedule` (`backend/src/modules/schedules/schedule.model.ts`):** Initialized from an `APPROVED` project, referencing `projectId`, `facultyGuideId`, and `assignedStudents[]` populated from accepted `ProjectTeam` members.
- **`AuditLog` & `Notification`:** Record lifecycle state changes (`TEAM_*`, `GUIDE_*`, `SCHEDULE_INITIALIZED`, `PROPOSAL_RESUBMITTED`) and dispatch non-duplicated user notifications.

---

## 5. API Endpoints Created or Changed

### Team APIs (`/api/teams`)
| Method | Route | Purpose | Auth / Role |
|---|---|---|---|
| `GET` | `/api/teams/my` | List teams owned by or inviting the current user | Authenticated |
| `POST` | `/api/teams` | Create a team for a registered project | Student / Admin |
| `GET` | `/api/teams/:teamId` | Get team details (owner, invited/accepted member, guide, or admin) | Authenticated (scoped) |
| `POST` | `/api/teams/:teamId/invite` | Invite a student by userId, email, or USN | Team Leader / Admin |
| `POST` | `/api/teams/:teamId/respond` | Accept or reject a pending team invitation | Invited Student |
| `DELETE` | `/api/teams/:teamId/members/:studentId` | Remove member (leader/admin) or leave team (member) | Team Leader / Self / Admin |

### Academic Registration, Review, Guide & Admin APIs (`/api/registrations`)
| Method | Route | Purpose | Auth / Role |
|---|---|---|---|
| `GET` | `/api/registrations/guides` | List active faculty guides for selection/assignment | Authenticated |
| `GET` | `/api/registrations/my` | List student's projects, proposals, and teams | Student / Admin |
| `GET` | `/api/registrations/faculty` | List proposals/projects assigned to the authenticated faculty guide | Faculty / Admin |
| `GET` | `/api/registrations/admin/overview` | Real DB counts, users, registrations, proposals, teams, and audit logs | Admin only |
| `POST` | `/api/registrations` | Create project registration + draft proposal | Student / Admin |
| `GET` | `/api/registrations/:projectId` | Get scoped project, proposal, team, and schedule details | Owner / Accepted Member / Assigned Guide / Admin |
| `PUT` | `/api/registrations/:projectId` | Update draft or `CHANGES_REQUESTED` registration | Owner / Admin |
| `POST` | `/api/registrations/:projectId/submit` | Submit or resubmit registration + proposal for review | Owner / Admin |
| `POST` | `/api/registrations/:projectId/review` | Set `UNDER_REVIEW`, `CHANGES_REQUESTED`, `REJECTED`, or `APPROVED` | Assigned Faculty / Admin |
| `POST` | `/api/registrations/:projectId/assign-guide` | Assign or reassign `facultyGuideId` with audit trail | Admin or current assigned Faculty |
| `POST` | `/api/registrations/:projectId/initialize-schedule` | Initialize `ProjectSchedule` for an `APPROVED` project (`409` on duplicate) | Assigned Faculty / Admin |

---

## 6. Student Workflow Implementation

Implemented in `ProjectRegistrationPage.tsx` and `RegistrationService`:
1. Select `MINI_PROJECT` or `MAJOR_PROJECT`, title, domain, problem statement, objectives, proposed features, scope summary, expected outcomes, technology stack, academic year, semester, and optional initial faculty guide.
2. Save as `DRAFT` (`publicationStatus: 'NOT_PUBLISHED'`) or submit directly (`SUBMITTED`).
3. Inspect lifecycle status badges, faculty review feedback (`CHANGES_REQUESTED` / `REJECTED` / `APPROVED`), and `NOT_PUBLISHED` repository isolation status.
4. Edit and resubmit when `CHANGES_REQUESTED`, preserving proposal history and submission logs.
5. View assigned guide and jump directly to `/academic-schedule` once a schedule is initialized.

---

## 7. Team Management Implementation

Implemented in `backend/src/modules/teams/*` and the Team Management panel in `ProjectRegistrationPage.tsx`:
- Only the project owner (or admin) can create a team and invite members.
- Invitations resolve active student accounts by userId, email, or USN (`UserRepository.findStudentByIdentifier`), reject self/duplicate invitations, and enforce configurable team `maxSize` (`2..6`).
- Invited students see pending invitations and can accept or reject them.
- Accepted members can view the project registration; leaders cannot leave their own team; approved/in-progress/completed projects lock membership changes unless reopened.
- Team membership updates automatically sync `Project.studentAuthors` and `Project.teamId`.

---

## 8. Faculty Proposal Review Implementation

Implemented in `src/pages/FacultyReviewPage.tsx` (`Proposals & Registrations` tab) backed by `/api/registrations/faculty`:
- Preserves Milestone 1 cross-guide isolation: faculty only see and act on proposals assigned to their real `facultyGuideId` (never synthetic `faculty-guide-default`).
- Filter proposals by project type (`MINI_PROJECT` / `MAJOR_PROJECT`) and review status (`SUBMITTED`, `UNDER_REVIEW`, `CHANGES_REQUESTED`, `APPROVED`, `REJECTED`).
- Inspect full project scope, expected outcomes, generated proposal sections, and canonical `ProjectTeam` members.
- Submit `UNDER_REVIEW`, `CHANGES_REQUESTED` (requires feedback), `REJECTED` (requires reason), or `APPROVED` decisions.
- Transfer guide ownership to another active faculty member or initialize `ProjectSchedule` for approved projects using existing schedule templates.

---

## 9. Admin Portal Implementation

Implemented in `src/pages/AdminPortalPage.tsx` backed by `/api/registrations/admin/overview` and `/api/auth/users/*`:
- **Overview Tab:** Live counts from MongoDB for students, active/total faculty, registered projects, submitted/pending proposals, approved/in-progress projects, and pending guide allocations.
- **Users Tab:** Search and filter students/faculty/admins, provision new `FACULTY` or `ADMIN` accounts, and activate/deactivate accounts with explicit confirmation dialogs.
- **Projects & Guide Allocation Tab:** Inspect all registered projects, team members, academic/publication status, and assign or reassign `facultyGuideId` with confirmation dialogs.
- **Audit Log Tab:** Inspect real lifecycle audit events (`GUIDE_ASSIGNED`, `GUIDE_REASSIGNED`, `SCHEDULE_INITIALIZED`, `PROPOSAL_RESUBMITTED`, `TEAM_*`).

---

## 10. Guide Assignment and Schedule Integration

- `assignGuide` validates target faculty existence and active status, rejects placeholder IDs, records `GUIDE_ASSIGNED` or `GUIDE_REASSIGNED` in `AuditLog`, and sends notifications to the student owner and new guide.
- `initializeScheduleForProject` enforces `academicStatus === 'APPROVED'`, verifies a real assigned `facultyGuideId`, prevents duplicate schedule creation (`409 Conflict`), guards against attaching to an already-published historical repository project, and propagates accepted `ProjectTeam` member IDs into `ProjectSchedule.assignedStudents`.
- Publishing the schedule updates `Project.academicStatus` to `'IN_PROGRESS'`; final completion review approval updates it to `'COMPLETED'` while keeping `publicationStatus` controlled separately.

---

## 11. Security and Authorization Tests

Verified in `backend/src/tests/milestone2.lifecycle.test.ts` (`5/5` passing against real MongoDB):
1. **Student Registration & Team Flow:** Draft save, `NOT_PUBLISHED` isolation from public repository search, team creation, invite by USN/email, accept invitation, capacity & duplicate checks.
2. **Authorization & Cross-Guide Isolation:** Unrelated student receives `403` on registration/team edits; unrelated faculty receives `403` on reading/reviewing/reassigning another guide's proposal; non-admin receives `403` on `/api/registrations/admin/overview`.
3. **Correction & Resubmission Loop:** Faculty requests changes (`CHANGES_REQUESTED`) -> student edits & resubmits (`SUBMITTED`) -> faculty approves (`APPROVED`) with feedback & history preserved.
4. **Guide Reassignment & Schedule Bridge:** Admin reassigns guide (`GUIDE_REASSIGNED` logged), new guide initializes `ProjectSchedule`, duplicate initialization returns `409 Conflict`, and active project remains `NOT_PUBLISHED`.
5. **Inactive User & Persistence Guard:** Deactivated student/faculty users are blocked from protected operations, and all registration/team/schedule records survive MongoDB reconnection.

---

## 12. Full Test and Build Results

All checks below were executed after the final edit:

| Check | Command | Exit Code | Result |
|---|---|---|---|
| Backend TypeScript | `Set-Location backend; npx tsc --noEmit` | `0` | Passed cleanly |
| Backend Parallel Suite | `Set-Location backend; npm test` | `0` | `269/269` tests passed across `24` suites (`0` failed, `0` skipped, `184366.87ms`) |
| Backend Sequential Suite | Loop over `backend/src/tests/*.test.ts` via `tsx --test` | `0` | `29/29` test files exited `0` (`0` failed files) |
| Frontend Lint | `npm run lint` | `0` | `0` errors (`81` pre-existing warnings across `222` files) |
| Frontend App TypeScript | `npx tsc -p tsconfig.app.json --noEmit` | `0` | Passed cleanly |
| Frontend Node TypeScript | `npx tsc -p tsconfig.node.json --noEmit` | `0` | Passed cleanly |
| Vite Production Build | `npx vite build --outDir <temp>` | `0` | `2560` modules transformed, built in `7.13s` (temp dir cleaned) |

---

## 13. Existing Features Preserved

- All Milestone 1 security and stability fixes remain intact (authenticated AI voice routes, faculty authorization scoping, repository historical record protection, isolated dynamic test ports, upload format alignment, `PUBLICATION` notification category, and centralized error handling).
- Existing Repository search, similarity comparison, dossier viewing, Academic Schedule milestones, Activity Submissions, Weekly Progress Reports, and Final Completion & Controlled Publication workflows continue to pass all regression suites (`269/269`).

---

## 14. Known Issues and Limitations

- ESLint reports `81` pre-existing non-blocking warnings across the repository (`0` errors).
- Vite production build emits its existing bundle-size advisory (`> 500 kB` chunk).
- Browser-level manual UI click-through against a live Vite dev server was not executed in this milestone; UI behavior was verified via TypeScript compilation, ESLint, Vite production build, and end-to-end backend API integration tests.

---

## 15. Deferred Features (Milestone 3 / Milestone 4)

Explicitly excluded from Milestone 2 per scope boundaries:
- `ProjectTask` / Kanban task management and task completion percentages.
- Guide–student direct chat or messaging.
- AI progress intelligence and AI-generated granular task schedules.
- Repository likes/comments persistence.
- Large-scale frontend redesign or deployment infrastructure replacement.

---

## 16. Evidence of End-to-End Workflow Verification

The full connected academic lifecycle (`Registration → Team Formation & Invitation Acceptance → Proposal Submission → Faculty Review / Changes Requested → Resubmission → Approval → Guide Allocation / Reassignment → Schedule Initialization → Repository Isolation → MongoDB Reconnect Persistence`) is verified end-to-end in `backend/src/tests/milestone2.lifecycle.test.ts` (`5/5` passing) alongside all `28` existing regression test files (`29/29` files sequential, `269/269` tests parallel).
