import type { IProjectProgressReport, IProjectTask } from '../workspace/workspace.types.js'
import type { IProject } from '../repository/project.model.js'
import type { IProjectSchedule } from '../schedules/schedule.types.js'
import { sanitizeForExternalAI } from './aiQuota.service.js'

export interface AuthorizedProjectSnapshot {
  projectId: string
  title: string
  projectType: string
  department: string
  academicYear: string
  academicStatus: string
  problemSummary?: string
  objectives: string[]
  moduleNames: string[]
  techStack: string[]
  facultyGuideName: string
  hasSchedule: boolean
  hasProposal: boolean
  hasGithubUrl: boolean
  hasLiveUrl: boolean
  progress: IProjectProgressReport
  blockedTaskTitles: string[]
  blockedTasksDetail: string[]
  overdueTasksDetail: string[]
  activeTaskTitles: string[]
  pendingMilestoneTitles: string[]
  teamMemberCount: number
}

export function buildAuthorizedProjectSnapshot(bundle: {
  project: IProject
  proposal: { id: string } | null
  team: { members: Array<{ invitationStatus: string }> } | null
  schedule: IProjectSchedule | null
  tasks: IProjectTask[]
  progress: IProjectProgressReport
}): AuthorizedProjectSnapshot {
  const { project, proposal, team, schedule, tasks, progress } = bundle

  const blockedTasks = tasks.filter((t) => t.status === 'BLOCKED').slice(0, 5)
  const blockedTaskTitles = blockedTasks.map((t) => sanitizeForExternalAI(t.title))
  const blockedTasksDetail = blockedTasks.map((t) => {
    const title = sanitizeForExternalAI(t.title)
    const reason = t.blockedReason
      ? sanitizeForExternalAI(t.blockedReason).slice(0, 120)
      : ''
    return reason ? `${title} (Blocker: ${reason})` : title
  })

  const nowIso = new Date().toISOString().slice(0, 10)
  const overdueTasksDetail = tasks
    .filter(
      (t) =>
        t.status !== 'COMPLETED' &&
        typeof t.dueDate === 'string' &&
        t.dueDate.trim().length > 0 &&
        t.dueDate.slice(0, 10) < nowIso
    )
    .slice(0, 5)
    .map(
      (t) =>
        `${sanitizeForExternalAI(t.title)} (${t.priority}, due ${t.dueDate!.slice(0, 10)})`
    )

  const activeTaskTitles = tasks
    .filter((t) => t.status === 'IN_PROGRESS' || t.status === 'TODO' || t.status === 'IN_REVIEW')
    .slice(0, 6)
    .map((t) => `${sanitizeForExternalAI(t.title)} (${t.status})`)

  const pendingMilestoneTitles = (schedule?.activities || [])
    .filter((a) => a.facultyReviewStatus !== 'APPROVED' && a.activityStatus !== 'COMPLETED')
    .slice(0, 5)
    .map(
      (a) =>
        `${sanitizeForExternalAI(a.title)}${a.deadline ? ` — due ${a.deadline}` : ''}`
    )

  const problemRaw = (project.problemStatement || project.abstract || '').trim()
  const problemSummary = problemRaw
    ? sanitizeForExternalAI(problemRaw).slice(0, 260)
    : undefined

  const objectives = Array.isArray(project.objectives)
    ? project.objectives
        .map((obj) => sanitizeForExternalAI(String(obj || '')).trim().slice(0, 140))
        .filter(Boolean)
        .slice(0, 4)
    : []

  const moduleNames = Array.isArray(project.modules)
    ? project.modules
        .map((m) =>
          m?.name ? sanitizeForExternalAI(String(m.name)).trim().slice(0, 80) : ''
        )
        .filter(Boolean)
        .slice(0, 6)
    : []

  const acceptedTeamCount = team
    ? team.members.filter((m) => m.invitationStatus === 'ACCEPTED').length
    : project.teamMembers?.length || 0

  const techStack = Array.isArray(project.technologyStack)
    ? project.technologyStack
        .map((t) => (typeof t === 'string' ? t : t?.name))
        .filter((name): name is string => Boolean(name && name.trim()))
        .map((name) => sanitizeForExternalAI(name))
        .slice(0, 12)
    : []

  return {
    projectId: project.id,
    title: sanitizeForExternalAI(project.title),
    projectType: project.projectType || 'MINI_PROJECT',
    department: project.department || 'Not specified',
    academicYear: project.academicYear || 'Not specified',
    academicStatus: progress.academicStatus,
    problemSummary,
    objectives,
    moduleNames,
    techStack,
    facultyGuideName: sanitizeForExternalAI(project.facultyGuide?.name || 'Unassigned'),
    hasSchedule: Boolean(schedule),
    hasProposal: Boolean(proposal),
    hasGithubUrl: Boolean(project.githubUrl && project.githubUrl.trim()),
    hasLiveUrl: Boolean(
      (project.demoUrl && project.demoUrl.trim()) ||
        (project.backendDeploymentUrl && project.backendDeploymentUrl.trim())
    ),
    progress,
    blockedTaskTitles,
    blockedTasksDetail,
    overdueTasksDetail,
    activeTaskTitles,
    pendingMilestoneTitles,
    teamMemberCount: acceptedTeamCount,
  }
}

export function formatProjectContextForPrompt(snapshot: AuthorizedProjectSnapshot): string {
  const p = snapshot.progress
  const lines = [
    `[AUTHORIZED_PROJECT_WORKSPACE_CONTEXT]`,
    `Note: The details below come strictly from the authenticated user's authorized CampusProjectHub workspace record (sanitized; never fabricate metrics outside these facts).`,
    `- Project Title: ${snapshot.title}`,
    `- Type & Department: ${snapshot.projectType} | ${snapshot.department} | ${snapshot.academicYear}`,
    `- Academic Lifecycle Stage: ${snapshot.academicStatus}`,
    `- Assigned Faculty Guide: ${snapshot.facultyGuideName}`,
    `- Team Size (Accepted): ${snapshot.teamMemberCount}`,
    `- Tech Stack: ${snapshot.techStack.length > 0 ? snapshot.techStack.join(', ') : 'Not yet recorded'}`,
    ...(snapshot.problemSummary ? [`- Problem Focus: ${snapshot.problemSummary}`] : []),
    ...(snapshot.objectives.length > 0
      ? [`- Stated Objectives: ${snapshot.objectives.join('; ')}`]
      : []),
    ...(snapshot.moduleNames.length > 0
      ? [`- Planned Modules: ${snapshot.moduleNames.join(', ')}`]
      : []),
    `- Overall Progress: ${p.overallProgressPercent}% | Tasks: ${p.completedTasks}/${p.totalTasks} completed (${p.taskCompletionPercent}%), ${p.inProgressTasks} in progress, ${p.inReviewTasks} in review, ${p.blockedTasks} blocked, ${p.overdueTasks} overdue`,
    `- Milestones: ${p.completedMilestones}/${p.totalMilestones} completed (${p.milestoneCompletionPercent}%)${snapshot.hasSchedule ? '' : ' (Official schedule not yet initialized)'}`,
    `- Health Status: ${p.health}${p.healthReasons.length > 0 ? ` — ${p.healthReasons.join('; ')}` : ''}`,
    `- Repository & Deployment Links: GitHub=${snapshot.hasGithubUrl ? 'Connected' : 'Missing'}, Live Demo=${snapshot.hasLiveUrl ? 'Connected' : 'Missing'}`,
    `- Recommended System Action: ${p.recommendedNextAction}`,
  ]

  if (snapshot.blockedTasksDetail.length > 0) {
    lines.push(`- Blocked Tasks: ${snapshot.blockedTasksDetail.join('; ')}`)
  }
  if (snapshot.overdueTasksDetail.length > 0) {
    lines.push(`- Overdue Tasks: ${snapshot.overdueTasksDetail.join('; ')}`)
  }
  if (snapshot.activeTaskTitles.length > 0) {
    lines.push(`- Active/Open Tasks: ${snapshot.activeTaskTitles.join('; ')}`)
  }
  if (snapshot.pendingMilestoneTitles.length > 0) {
    lines.push(`- Pending Milestones: ${snapshot.pendingMilestoneTitles.join('; ')}`)
  }

  return sanitizeForExternalAI(`\n\n${lines.join('\n')}`)
}

function formatTechStack(techStack: string[]): string {
  return techStack.length > 0 ? techStack.join(', ') : 'Not yet recorded in workspace'
}

export function buildProjectAwareMockMentorResponse(
  userPrompt: string,
  snapshot: AuthorizedProjectSnapshot | null
): string | null {
  const p = userPrompt.toLowerCase().trim()

  const isProposingNewIdea =
    /\b(i want to (develop|build|create|design|make)|i am developing|propose|proposed|new project idea|automatic project progress prediction)\b/.test(
      p
    )

  if (isProposingNewIdea) {
    return null
  }

  const asksProgress =
    /\b(review (?:my|our) development progress|review (?:my|our) progress|track (?:my|our) progress|milestone progress|how is (?:my|our) project progressing|(?:review|check) (?:my|our) (?:current )?project (?:progress|status))\b/.test(
      p
    ) ||
    (Boolean(snapshot) && /\b(project progress|project status|development progress)\b/.test(p))
  const asksRisks =
    /\b(identify project risks|identify (?:my|our) risks|blockers in (?:my|our) project|current blockers)\b/.test(
      p
    ) ||
    (Boolean(snapshot) && /\b(project risks|identify risks|risk analysis|what risks)\b/.test(p))
  const asksNextSteps =
    /\b(recommend the next development steps|next development steps|what should (?:i|we) build next|what should (?:i|we) do next|next coding step|next milestone step)\b/.test(
      p
    )
  const asksDebug =
    /\b(help me debug|debug an issue|debug this|stack trace|debugging checklist|fix this error)\b/.test(
      p
    )
  const asksPlan =
    /\b(help me plan my project|project plan for my workspace|plan my project)\b/.test(p) &&
    Boolean(snapshot)

  if (!asksProgress && !asksRisks && !asksNextSteps && !asksDebug && !asksPlan) {
    return null
  }

  if (asksDebug) {
    const stackText = snapshot ? formatTechStack(snapshot.techStack) : 'Web / Full-Stack (specify your exact stack for deeper guidance)'
    const projHeading = snapshot ? ` — \`${snapshot.title}\`` : ''
    return `### Debugging & Root-Cause Analysis${projHeading}

> **Source Transparency:** Grounded in general software engineering methodology${snapshot ? ` and your workspace stack (\`${stackText}\`)` : ''}. Automated runtime debugging requires sharing your actual error log or failing snippet.

#### 1. Understanding the problem
To isolate a software defect quickly without breaking working code, separate **reproduction conditions** (exact input, route, user role), **observed failure** (HTTP status, stack trace, UI symptom), and **expected behavior**.

#### 2. Recommended solution
Follow a deterministic **Reproduce -> Trace -> Narrow -> Verify** loop instead of guessing fixes blindly:
- Capture the exact failing request or console stack trace first.
- Verify authentication headers, payload shape, and database connectivity before editing business logic.

\`\`\`ts
// Quick request/response boundary diagnostic wrapper
export async function traceBoundary<T>(label: string, fn: () => Promise<T>): Promise<T> {
  const startedAt = Date.now()
  try {
    const result = await fn()
    console.info(\`[DEBUG:\${label}] ok in \${Date.now() - startedAt}ms\`)
    return result
  } catch (err) {
    console.error(\`[DEBUG:\${label}] failed in \${Date.now() - startedAt}ms\`, err)
    throw err
  }
}
\`\`\`

#### 3. Implementation steps
1. Reproduce the bug reliably in isolation and copy the full terminal/browser console error.
2. Inspect the failing boundary (UI state -> API client payload -> route validator -> service/DB query).
3. Write a minimal reproduction test or API call asserting the broken behavior.
4. Apply the smallest root-cause fix and re-run regression tests.

#### 4. Tools required
- Stack context: \`${stackText}\`
- Browser DevTools Network & Console inspector + backend structured error logs

#### 5. Potential risks
- Applying broad catch-all fallbacks can mask validation or permission bugs.
- Leaving temporary debug logging or hardcoded values before production build checks.

#### 6. Expected result
A verified root cause with a clean fix covered by a regression check. Paste the exact **error message**, **file path**, and **what triggered it** below if you want me to pinpoint the line-level fix.`
  }

  if (!snapshot) {
    return `### Honest Project Workspace Disclosure

> **No Active Project Workspace Linked:** No authorized project workspace is currently connected to this conversation, so I cannot inspect live tasks, milestones, or blockers without fabricating numbers.

#### How to Unlock Live Project-Aware Guidance
1. **Select a Project in Context Panel:** If you belong to an active CampusProjectHub project, click **Project Context** in the top bar and select your project.
2. **Or Register Your Project First:** Open **Project Registration** from the dashboard to register your team, title, tech stack, and proposal.
3. **Or Describe Manually:** Paste your project goal, tech stack, completed features, and current blocker directly in chat so I can give you a concrete engineering plan.`
  }

  const prog = snapshot.progress
  const stackStr = formatTechStack(snapshot.techStack)

  if (asksProgress) {
    const activeLines =
      snapshot.activeTaskTitles.length > 0
        ? snapshot.activeTaskTitles.map((t) => `- ${t}`).join('\n')
        : '- No open tasks currently recorded in your workspace task board.'

    const milestoneLines =
      snapshot.pendingMilestoneTitles.length > 0
        ? snapshot.pendingMilestoneTitles.map((m) => `- ${m}`).join('\n')
        : snapshot.hasSchedule
          ? '- All scheduled milestones are marked approved/completed.'
          : '- Official schedule milestones have not been initialized by your faculty guide yet.'

    return `### Development Progress Review — ${snapshot.title}

> **Verified from Authorized Workspace Record** (\`${snapshot.academicStatus}\` · Health: \`${prog.health}\`)

| Metric | Recorded Status |
| :--- | :--- |
| **Overall Progress** | **${prog.overallProgressPercent}%** (Tasks ${prog.taskCompletionPercent}% · Milestones ${prog.milestoneCompletionPercent}%) |
| **Tasks Breakdown** | ${prog.completedTasks}/${prog.totalTasks} Completed · ${prog.inProgressTasks} In Progress · ${prog.inReviewTasks} In Review · ${prog.blockedTasks} Blocked · ${prog.overdueTasks} Overdue |
| **Milestones** | ${prog.completedMilestones}/${prog.totalMilestones} Approved/Completed |
| **Faculty Guide** | ${snapshot.facultyGuideName} |
| **Links Recorded** | GitHub: ${snapshot.hasGithubUrl ? 'Connected' : 'Not yet added'} · Live URL: ${snapshot.hasLiveUrl ? 'Connected' : 'Not yet added'} |

#### Active Open Tasks
${activeLines}

#### Upcoming / Pending Milestones
${milestoneLines}

#### Recommended Focus Right Now
${prog.recommendedNextAction}`
  }

  if (asksRisks) {
    const verifiedRisks: string[] = []
    if (prog.blockedTasks > 0) {
      verifiedRisks.push(
        `**Blocked Tasks (${prog.blockedTasks}):** ${snapshot.blockedTaskTitles.join(', ') || 'See Workspace Tasks board'}.`
      )
    }
    if (prog.overdueTasks > 0) {
      verifiedRisks.push(`**Overdue Tasks (${prog.overdueTasks}):** Missed due dates can delay milestone verification.`)
    }
    if (!snapshot.hasSchedule && (snapshot.academicStatus === 'APPROVED' || snapshot.academicStatus === 'IN_PROGRESS')) {
      verifiedRisks.push(`**Unscheduled Milestones:** Official schedule has not been initialized yet.`)
    }
    if (snapshot.facultyGuideName === 'Unassigned') {
      verifiedRisks.push(`**No Assigned Faculty Guide:** Guide allocation is required before formal milestone approvals.`)
    }
    if (!snapshot.hasGithubUrl) {
      verifiedRisks.push(`**Missing GitHub Repository Link:** Code evidence and continuity checks require a verified repo URL.`)
    }
    if (prog.totalTasks === 0) {
      verifiedRisks.push(`**Empty Task Breakdown (0 tasks):** Unplanned work often causes last-minute integration failure.`)
    }
    if (prog.healthReasons.length > 0) {
      verifiedRisks.push(...prog.healthReasons.map((r) => `**Health Flag:** ${r}`))
    }

    const riskList =
      verifiedRisks.length > 0
        ? verifiedRisks.map((r, i) => `${i + 1}. ${r}`).join('\n')
        : '1. No critical blocked or overdue items are flagged in your current workspace record, though missing automated end-to-end tests remains the main late-stage academic defense risk.'

    return `### Risk & Blocker Assessment — ${snapshot.title}

> **Grounded in Verified Workspace Metrics** (Health: \`${prog.health}\`, Stage: \`${snapshot.academicStatus}\`)

#### Detected Workspace Risks
${riskList}

#### Mitigation Plan
1. **Unblock Critical Path First:** Clear any \`BLOCKED\` or overdue tasks before starting new optional features.
2. **Verify Guide Alignment:** Keep weekly progress reports and milestone deliverables updated ahead of deadlines.
3. **Lock Evidence Early:** Connect your GitHub repository URL and document verification tests alongside implementation.`
  }

  // Next Steps or Project Planning grounded in workspace
  const firstActionTitle =
    snapshot.blockedTaskTitles[0] ||
    snapshot.activeTaskTitles[0] ||
    snapshot.pendingMilestoneTitles[0] ||
    prog.recommendedNextAction

  return `### ${asksPlan ? 'Project Execution Plan' : 'Recommended Next Development Steps'} — ${snapshot.title}

> **Grounded in Authorized Project Context** (\`${snapshot.academicStatus}\` · Stack: \`${stackStr}\`)

#### 1. Understanding the problem
Your workspace is currently at **${prog.overallProgressPercent}% overall progress** (${prog.completedTasks}/${prog.totalTasks} tasks done, ${prog.completedMilestones}/${prog.totalMilestones} milestones complete). The highest-leverage next target is: **${firstActionTitle}**.

#### 2. Recommended solution
Focus the next sprint strictly on closing open milestone prerequisites rather than expanding scope:
- Prioritize overdue or \`BLOCKED\` tasks (${prog.blockedTasks} blocked, ${prog.overdueTasks} overdue).
- Keep code, tests, and evidence submissions synchronized with **${snapshot.facultyGuideName}**'s expectations.

#### 3. Implementation steps
1. **Clear Immediate Bottleneck:** ${prog.recommendedNextAction}
2. **Advance Active Tasks:** Move in-progress items (${prog.inProgressTasks}) through verification (\`IN_REVIEW\` -> \`COMPLETED\`).
3. **Attach Deliverable Evidence:** Ensure each completed milestone includes reproducible test results and an updated repository link (${snapshot.hasGithubUrl ? 'GitHub connected' : 'GitHub link missing'}).

#### 4. Tools required
- Project Stack: \`${stackStr}\`
- CampusProjectHub Workspace Tasks, Weekly Reports & Continuity Traceability

#### 5. Potential risks
- Accumulating \`${prog.todoTasks + prog.backlogTasks}\` unstarted tasks without integration testing.
- Advancing modules without guide review feedback (\`${prog.pendingReviews}\` reviews currently pending).

#### 6. Expected result
Measurable advancement toward \`${snapshot.pendingMilestoneTitles[0] || 'your next milestone review'}\`, cleaner task velocity, and verifiable audit evidence for faculty defense.`
}
