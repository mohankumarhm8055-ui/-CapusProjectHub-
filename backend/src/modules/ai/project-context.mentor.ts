import type { IProjectProgressReport, IProjectTask } from '../workspace/workspace.types.js'
import type { IProject } from '../repository/project.model.js'
import type { IProjectSchedule } from '../schedules/schedule.types.js'
import type { IProjectTeam } from '../teams/team.types.js'
import type { IWeeklyProgressReport } from '../weekly-reports/weeklyReport.types.js'
import type {
  IEngineeringDecision,
  IRequirementTraceabilityRecord,
} from '../continuity/continuity.types.js'
import type { IProjectEvidenceRecord } from '../intelligence/intelligence.types.js'
import { sanitizeForExternalAI } from './aiQuota.service.js'

export interface TeamMemberResponsibilitiesSummary {
  name: string
  role: string
  assignedTasksCount: number
  assignedTaskTitles: string[]
}

export interface EngineeringDecisionSummary {
  decisionKey: string
  title: string
  selectedDecision: string
  rationale: string
  reviewStatus: string
}

export interface DiscussionThreadSummary {
  threadType: string
  title: string
  replyCount: number
  isPinned: boolean
}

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
  proposalStatus?: string
  hasSchedule: boolean
  hasProposal: boolean
  hasGithubUrl: boolean
  hasLiveUrl: boolean
  githubUrl?: string
  liveUrl?: string
  documentationUrl?: string
  reportDocuments: Array<{ title: string; verified: boolean }>
  progress: IProjectProgressReport
  blockedTaskTitles: string[]
  blockedTasksDetail: string[]
  overdueTasksDetail: string[]
  activeTaskTitles: string[]
  pendingMilestoneTitles: string[]
  teamMemberCount: number
  teamMembersSummary: TeamMemberResponsibilitiesSummary[]
  unassignedTaskCount: number
  engineeringDecisionsSummary: EngineeringDecisionSummary[]
  discussionsSummary: DiscussionThreadSummary[]
  weeklyReportsSummary: {
    totalSubmitted: number
    latestWeek?: number
    latestStatus?: string
    latestWorkSnippet?: string
  }
  continuitySummary: {
    evidenceTotal: number
    verifiedEvidence: number
    traceabilityTotal: number
    linkedTraceability: number
  }
  requirementGaps: string[]
}

function sanitizeSafeUrl(raw?: string): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined
  const trimmed = raw.trim()
  if (!/^https?:\/\//i.test(trimmed)) return undefined
  return sanitizeForExternalAI(trimmed).slice(0, 180)
}

function detectRequirementAndImplementationGaps(params: {
  academicStatus: string
  facultyGuideName: string
  hasProposal: boolean
  hasSchedule: boolean
  hasGithubUrl: boolean
  objectives: string[]
  moduleNames: string[]
  tasks: IProjectTask[]
  progress: IProjectProgressReport
  decisionsCount: number
  weeklySubmittedCount: number
  evidenceTotal: number
}): string[] {
  const gaps: string[] = []
  const {
    academicStatus,
    facultyGuideName,
    hasProposal,
    hasSchedule,
    hasGithubUrl,
    objectives,
    moduleNames,
    tasks,
    progress,
    decisionsCount,
    weeklySubmittedCount,
    evidenceTotal,
  } = params

  if ((hasProposal || objectives.length > 0 || moduleNames.length > 0) && progress.totalTasks === 0) {
    gaps.push(
      'Proposal objectives or planned modules exist, but 0 workspace tasks have been created to execute them.'
    )
  }

  if (moduleNames.length > 0 && tasks.length > 0) {
    const taskCorpus = tasks.map((t) => `${t.title} ${t.description || ''}`.toLowerCase()).join(' ')
    const unmapped = moduleNames.filter((mod) => {
      const tokens = mod
        .toLowerCase()
        .split(/[\s/&_-]+/)
        .filter((w) => w.length >= 4)
      if (tokens.length === 0) return false
      return !tokens.some((tok) => taskCorpus.includes(tok))
    })
    if (unmapped.length > 0) {
      gaps.push(
        `Planned module(s) with no matching workspace task yet: ${unmapped.slice(0, 4).join(', ')}.`
      )
    }
  }

  if (
    (academicStatus === 'APPROVED' || academicStatus === 'IN_PROGRESS' || academicStatus === 'COMPLETED') &&
    !hasSchedule
  ) {
    gaps.push(
      `Project is in ${academicStatus} stage, but the official faculty schedule milestones have not been initialized yet.`
    )
  }

  if (academicStatus !== 'DRAFT' && facultyGuideName === 'Unassigned') {
    gaps.push('Project is beyond DRAFT stage without an assigned Faculty Guide.')
  }

  if (progress.completedTasks > 0 && !hasGithubUrl) {
    gaps.push('Tasks have already been completed, but no GitHub repository URL is linked yet.')
  }

  if (progress.completedTasks >= 2 && decisionsCount === 0) {
    gaps.push(
      'Active implementation progress exists, but no architectural Engineering Decisions (ADRs) have been logged yet.'
    )
  }

  if (progress.completedTasks >= 1 && evidenceTotal === 0) {
    gaps.push(
      'Completed tasks do not yet have linked Continuity/Verification Evidence records.'
    )
  }

  if (progress.overallProgressPercent >= 40 && weeklySubmittedCount === 0 && hasSchedule) {
    gaps.push('Implementation is underway alongside a schedule, but 0 weekly progress reports are submitted.')
  }

  if (tasks.length >= 3) {
    const hasTestingTask = tasks.some((t) =>
      /\b(test|tests|testing|qa|verif|e2e|playwright|unit|integration|security|audit)\b/i.test(
        `${t.title} ${t.description || ''}`
      )
    )
    if (!hasTestingTask) {
      gaps.push('Task board has multiple development tasks but no dedicated testing or verification task yet.')
    }
  }

  return gaps.slice(0, 6)
}

export function buildAuthorizedProjectSnapshot(bundle: {
  project: IProject
  proposal: { id: string; facultyReview?: { status?: string } } | null
  team: IProjectTeam | null
  schedule: IProjectSchedule | null
  tasks: IProjectTask[]
  progress: IProjectProgressReport
  discussions?: Array<{
    threadType: string
    title: string
    isPinned: boolean
    replies?: unknown[]
  }>
  weeklyReports?: IWeeklyProgressReport[]
  decisions?: IEngineeringDecision[]
  evidenceRecords?: IProjectEvidenceRecord[]
  traceabilityRecords?: IRequirementTraceabilityRecord[]
}): AuthorizedProjectSnapshot {
  const {
    project,
    proposal,
    team,
    schedule,
    tasks,
    progress,
    discussions = [],
    weeklyReports = [],
    decisions = [],
    evidenceRecords = [],
    traceabilityRecords = [],
  } = bundle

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
        .slice(0, 5)
    : []

  const moduleNames = Array.isArray(project.modules)
    ? project.modules
        .map((m) =>
          m?.name ? sanitizeForExternalAI(String(m.name)).trim().slice(0, 80) : ''
        )
        .filter(Boolean)
        .slice(0, 8)
    : []

  const projectRoleByStudentId = new Map<string, string>()
  for (const pm of project.teamMembers || []) {
    if (pm.studentId && pm.role) {
      projectRoleByStudentId.set(pm.studentId, sanitizeForExternalAI(pm.role).slice(0, 60))
    }
  }

  const teamMembersSummary: TeamMemberResponsibilitiesSummary[] = []
  if (team?.members?.length) {
    for (const m of team.members) {
      if (m.invitationStatus !== 'ACCEPTED') continue
      const assigned = tasks.filter((t) => t.assignedTo.includes(m.studentId))
      const roleDesc =
        projectRoleByStudentId.get(m.studentId) ||
        (m.role === 'LEADER' ? 'Team Leader' : 'Team Member')
      teamMembersSummary.push({
        name: sanitizeForExternalAI(m.fullName || 'Team Member').slice(0, 60),
        role: m.role === 'LEADER' && !roleDesc.toLowerCase().includes('leader')
          ? `LEADER — ${roleDesc}`
          : roleDesc,
        assignedTasksCount: assigned.length,
        assignedTaskTitles: assigned.slice(0, 3).map((t) => sanitizeForExternalAI(t.title).slice(0, 70)),
      })
    }
  } else if (project.teamMembers?.length) {
    for (const m of project.teamMembers) {
      const assigned = m.studentId ? tasks.filter((t) => t.assignedTo.includes(m.studentId!)) : []
      teamMembersSummary.push({
        name: sanitizeForExternalAI(m.name || 'Team Member').slice(0, 60),
        role: sanitizeForExternalAI(m.role || (m.isLeader ? 'Team Leader' : 'Team Member')).slice(0, 60),
        assignedTasksCount: assigned.length,
        assignedTaskTitles: assigned.slice(0, 3).map((t) => sanitizeForExternalAI(t.title).slice(0, 70)),
      })
    }
  }

  const acceptedTeamCount = teamMembersSummary.length
  const unassignedTaskCount = tasks.filter((t) => !t.assignedTo || t.assignedTo.length === 0).length

  const techStack = Array.isArray(project.technologyStack)
    ? project.technologyStack
        .map((t) => (typeof t === 'string' ? t : t?.name))
        .filter((name): name is string => Boolean(name && name.trim()))
        .map((name) => sanitizeForExternalAI(name))
        .slice(0, 12)
    : []

  const githubUrl = sanitizeSafeUrl(project.githubUrl)
  const liveUrl = sanitizeSafeUrl(project.demoUrl || project.backendDeploymentUrl)
  const documentationUrl = sanitizeSafeUrl(project.documentationUrl)

  const reportDocuments = Array.isArray(project.reportDocuments)
    ? project.reportDocuments.slice(0, 5).map((d) => ({
        title: sanitizeForExternalAI(d.title || 'Project Document').slice(0, 80),
        verified: Boolean(d.verified),
      }))
    : []

  const engineeringDecisionsSummary: EngineeringDecisionSummary[] = decisions.slice(0, 6).map((d) => ({
    decisionKey: sanitizeForExternalAI(d.decisionKey).slice(0, 40),
    title: sanitizeForExternalAI(d.title).slice(0, 90),
    selectedDecision: sanitizeForExternalAI(d.selectedDecision).slice(0, 130),
    rationale: sanitizeForExternalAI(d.rationale).slice(0, 150),
    reviewStatus: d.reviewStatus,
  }))

  const discussionsSummary: DiscussionThreadSummary[] = [...discussions]
    .sort((a, b) => Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned)))
    .slice(0, 5)
    .map((d) => ({
      threadType: d.threadType,
      title: sanitizeForExternalAI(d.title).slice(0, 90),
      replyCount: Array.isArray(d.replies) ? d.replies.length : 0,
      isPinned: Boolean(d.isPinned),
    }))

  const submittedReports = weeklyReports.filter((r) => r.status !== 'DRAFT')
  const sortedReports = [...submittedReports].sort((a, b) => b.weekNumber - a.weekNumber)
  const latestReport = sortedReports[0]
  const weeklyReportsSummary = {
    totalSubmitted: submittedReports.length,
    latestWeek: latestReport?.weekNumber,
    latestStatus: latestReport?.status,
    latestWorkSnippet: latestReport?.workCompleted
      ? sanitizeForExternalAI(latestReport.workCompleted).slice(0, 120)
      : undefined,
  }

  const continuitySummary = {
    evidenceTotal: evidenceRecords.length,
    verifiedEvidence: evidenceRecords.filter((e) => e.verificationStatus === 'VERIFIED').length,
    traceabilityTotal: traceabilityRecords.length,
    linkedTraceability: traceabilityRecords.filter(
      (r) => r.coverageStatus === 'LINKED' || r.coverageStatus === 'FACULTY_VERIFIED'
    ).length,
  }

  const facultyGuideName = sanitizeForExternalAI(project.facultyGuide?.name || 'Unassigned')

  const requirementGaps = detectRequirementAndImplementationGaps({
    academicStatus: progress.academicStatus,
    facultyGuideName,
    hasProposal: Boolean(proposal),
    hasSchedule: Boolean(schedule),
    hasGithubUrl: Boolean(githubUrl),
    objectives,
    moduleNames,
    tasks,
    progress,
    decisionsCount: decisions.length,
    weeklySubmittedCount: submittedReports.length,
    evidenceTotal: evidenceRecords.length,
  })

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
    facultyGuideName,
    proposalStatus: proposal?.facultyReview?.status,
    hasSchedule: Boolean(schedule),
    hasProposal: Boolean(proposal),
    hasGithubUrl: Boolean(githubUrl),
    hasLiveUrl: Boolean(liveUrl),
    githubUrl,
    liveUrl,
    documentationUrl,
    reportDocuments,
    progress,
    blockedTaskTitles,
    blockedTasksDetail,
    overdueTasksDetail,
    activeTaskTitles,
    pendingMilestoneTitles,
    teamMemberCount: acceptedTeamCount,
    teamMembersSummary,
    unassignedTaskCount,
    engineeringDecisionsSummary,
    discussionsSummary,
    weeklyReportsSummary,
    continuitySummary,
    requirementGaps,
  }
}

export function formatProjectContextForPrompt(snapshot: AuthorizedProjectSnapshot): string {
  const p = snapshot.progress
  const teamText =
    snapshot.teamMembersSummary.length > 0
      ? snapshot.teamMembersSummary
          .slice(0, 6)
          .map(
            (m) =>
              `${m.name} (${m.role}, ${m.assignedTasksCount} task(s)${m.assignedTaskTitles.length ? `: ${m.assignedTaskTitles.join(', ')}` : ''})`
          )
          .join('; ')
      : `${snapshot.teamMemberCount} member(s)`

  const resourceParts = [
    `GitHub=${snapshot.githubUrl || (snapshot.hasGithubUrl ? 'Connected' : 'Missing')}`,
    `LiveDemo=${snapshot.liveUrl || (snapshot.hasLiveUrl ? 'Connected' : 'Missing')}`,
    ...(snapshot.documentationUrl ? [`Docs=${snapshot.documentationUrl}`] : []),
    ...(snapshot.reportDocuments.length > 0
      ? [
          `Reports=${snapshot.reportDocuments
            .map((d) => `${d.title}${d.verified ? ' [Verified]' : ''}`)
            .join(', ')}`,
        ]
      : []),
  ]

  const lines = [
    `[AUTHORIZED_PROJECT_WORKSPACE_CONTEXT]`,
    `Note: The details below come strictly from the authenticated user's authorized CampusProjectHub workspace record (sanitized; never fabricate metrics outside these facts and clearly distinguish verified project data from your recommendations).`,
    `- Project Title: ${snapshot.title}`,
    `- Type & Department: ${snapshot.projectType} | ${snapshot.department} | ${snapshot.academicYear}`,
    `- Academic Lifecycle Stage: ${snapshot.academicStatus}${snapshot.proposalStatus ? ` (Proposal Review: ${snapshot.proposalStatus})` : ''}`,
    `- Assigned Faculty Guide: ${snapshot.facultyGuideName}`,
    `- Team Size & Responsibilities (Sanitized): ${teamText}`,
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
    `- Project Resources & Reports: ${resourceParts.join(' | ')}`,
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
  if (snapshot.engineeringDecisionsSummary.length > 0) {
    lines.push(
      `- Recorded Engineering Decisions (ADRs): ${snapshot.engineeringDecisionsSummary
        .map((d) => `[${d.decisionKey}] ${d.title}: ${d.selectedDecision} (${d.reviewStatus})`)
        .join('; ')}`
    )
  } else {
    lines.push(`- Recorded Engineering Decisions (ADRs): None logged yet`)
  }
  if (snapshot.discussionsSummary.length > 0) {
    lines.push(
      `- Workspace Discussions: ${snapshot.discussionsSummary
        .map((d) => `[${d.threadType}] ${d.title} (${d.replyCount} replies)`)
        .join('; ')}`
    )
  }
  lines.push(
    `- Weekly Reports: ${snapshot.weeklyReportsSummary.totalSubmitted} submitted${
      snapshot.weeklyReportsSummary.latestWeek
        ? ` (Latest Week ${snapshot.weeklyReportsSummary.latestWeek}: ${snapshot.weeklyReportsSummary.latestStatus})`
        : ''
    }`
  )
  lines.push(
    `- Continuity & Evidence: ${snapshot.continuitySummary.evidenceTotal} evidence item(s) (${snapshot.continuitySummary.verifiedEvidence} verified); ${snapshot.continuitySummary.traceabilityTotal} traceability record(s)`
  )
  if (snapshot.requirementGaps.length > 0) {
    lines.push(`- Detected Consistency / Requirement Gaps: ${snapshot.requirementGaps.join(' | ')}`)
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

  const isRepoOrIdeaGapQuery = /\b(research gaps?|skill[- ]gap|seniors? face|previous projects?)\b/.test(p)

  const asksTeam = Boolean(snapshot)
    ? /\b(team members?|responsibilities|who is working|role allocation|workload|who is assigned|my team|our team|guide name|faculty guide)\b/.test(
        p
      )
    : /\b((?:my|our) team(?: members?)?|our responsibilities|my team and responsibilities)\b/.test(p)

  const asksDecisions =
    Boolean(snapshot) &&
    /\b(engineering decisions?|adrs?|architecture decisions?|previous decisions?|trade-?offs?|why did we choose|decision history|decision log)\b/.test(
      p
    )
  const asksResources =
    Boolean(snapshot) &&
    /\b(resources?|discussions?|discussion threads?|weekly reports?|uploaded documents?|report documents?|github link|github repo|documentation link|continuity evidence|evidence status)\b/.test(
      p
    )
  const asksInconsistencies =
    Boolean(snapshot) &&
    !isRepoOrIdeaGapQuery &&
    /\b(inconsistenc(?:y|ies)|missing requirements?|incomplete requirements?|gaps?|mismatch|requirements? vs implementation|align with proposal)\b/.test(
      p
    )
  const asksOverview =
    /\b(project overview|current stage|development stage|objectives?|planned modules?|tech stack summary|summarize (?:my|our) project)\b/.test(
      p
    ) && Boolean(snapshot)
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
    ) || (Boolean(snapshot) && /\bwhere should (?:i|we) start\b/.test(p))
  const asksDebug =
    /\b(help me debug|debug an issue|debug this|stack trace|debugging checklist|fix this error)\b/.test(
      p
    ) ||
    (Boolean(snapshot) &&
      /\b(explain (?:this|the) error|typeerror|referenceerror|econnrefused|cors error|403 forbidden|401 unauthorized|404 not found|500 error)\b/.test(
        p
      ))
  const asksPlan =
    /\b(help me plan my project|project plan for my workspace|plan my project)\b/.test(p) &&
    Boolean(snapshot)
  const isGeneralKnowledgeOrIntro =
    /[\u0C80-\u0CFF\u0900-\u097F]/.test(userPrompt) ||
    /\b(campusprojecthub|campus project hub|different from trello|vs trello|why not just use whatsapp|senior-junior|16 modules|kannada|hindi)\b/.test(
      p
    )
  const referencesProjectWork =
    /\b(my project|our project|this project|workspace|task|tasks|milestone|milestones|module|modules|api|endpoint|route|routes|schema|database|mongodb|sql|auth|jwt|rbac|deploy|deployment|test|tests|testing|frontend|backend|bug|error|how should (?:i|we)|what should (?:i|we)|architecture|stack|improve|fix|missing|incomplete)\b/.test(
      p
    ) ||
    Boolean(
      snapshot &&
        (snapshot.techStack.some((t) => p.includes(t.toLowerCase())) ||
          snapshot.moduleNames.some((m) => p.includes(m.toLowerCase())))
    )

  const asksWorkspaceFollowUp =
    Boolean(snapshot) &&
    !isGeneralKnowledgeOrIntro &&
    referencesProjectWork &&
    !/^(hi|hello|hey|ok|yes|no|thanks|thank you)$/i.test(p) &&
    !asksTeam &&
    !asksDecisions &&
    !asksResources &&
    !asksInconsistencies &&
    !asksOverview &&
    !asksProgress &&
    !asksRisks &&
    !asksNextSteps &&
    !asksDebug &&
    !asksPlan

  if (
    !asksTeam &&
    !asksDecisions &&
    !asksResources &&
    !asksInconsistencies &&
    !asksOverview &&
    !asksProgress &&
    !asksRisks &&
    !asksNextSteps &&
    !asksDebug &&
    !asksPlan &&
    !asksWorkspaceFollowUp
  ) {
    return null
  }

  if (asksDebug) {
    const stackText = snapshot ? formatTechStack(snapshot.techStack) : 'Web / Full-Stack (specify your exact stack for deeper guidance)'
    const projHeading = snapshot ? ` — \`${snapshot.title}\`` : ''
    const mentionsCorsOrAuth = /\b(cors|401|403|unauthorized|forbidden|jwt|token)\b/.test(p)
    const specificHint = mentionsCorsOrAuth
      ? `\n- Check **CORS allowed origins / credentials** and verify your **\`Authorization: Bearer <token>\`** header & server role guard cleanly before blaming database queries.`
      : `\n- Check request payload validation schema, route parameter matching, and database connection state at the failing boundary.`

    return `### Debugging & Root-Cause Analysis${projHeading}

> **Source Transparency:** Grounded in general software engineering methodology${snapshot ? ` and your workspace stack (\`${stackText}\`)` : ''}. Automated runtime debugging requires sharing your actual error log or failing snippet.

#### 1. Understanding the problem
To isolate a software defect quickly without breaking working code, separate **reproduction conditions** (exact input, route, user role), **observed failure** (HTTP status, stack trace, UI symptom), and **expected behavior**.

#### 2. Recommended solution
Follow a deterministic **Reproduce -> Trace -> Narrow -> Verify** loop instead of guessing fixes blindly:
- Capture the exact failing request or console stack trace first.${specificHint}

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

> **No Active Project Workspace Linked:** No authorized project workspace is currently connected to this conversation, so I cannot inspect live tasks, milestones, team assignments, decisions, or blockers without fabricating numbers.

#### How to Unlock Live Project-Aware Guidance
1. **Select a Project in Context Panel:** If you belong to an active CampusProjectHub project, click **Project Context** in the top bar and select your project.
2. **Or Register Your Project First:** Open **Project Registration** from the dashboard to register your team, title, tech stack, and proposal.
3. **Or Describe Manually:** Paste your project goal, tech stack, completed features, and current blocker directly in chat so I can give you a concrete engineering plan.`
  }

  const prog = snapshot.progress
  const stackStr = formatTechStack(snapshot.techStack)

  if (asksTeam) {
    const memberRows =
      snapshot.teamMembersSummary.length > 0
        ? snapshot.teamMembersSummary
            .map(
              (m) =>
                `| **${m.name}** | ${m.role} | ${m.assignedTasksCount} task(s) | ${
                  m.assignedTaskTitles.length > 0
                    ? m.assignedTaskTitles.join(', ')
                    : 'No workspace tasks assigned yet'
                } |`
            )
            .join('\n')
        : `| *(None recorded)* | — | 0 | Add accepted team members in Team Management |`

    return `### Team Members & Responsibilities — ${snapshot.title}

> **Verified from Authorized Workspace Record** (\`${snapshot.academicStatus}\` · Faculty Guide: **${snapshot.facultyGuideName}**)

| Member | Role / Responsibility | Load | Assigned Task Sample |
| :--- | :--- | :--- | :--- |
${memberRows}

- **Unassigned Workspace Tasks:** ${snapshot.unassignedTaskCount} task(s) out of ${prog.totalTasks} total.
- **Privacy Notice:** Student emails, phone numbers, and USN identifiers are automatically omitted from AI context.

#### Recommended Coordination Action
${
  snapshot.unassignedTaskCount > 0
    ? `Assign the **${snapshot.unassignedTaskCount} unassigned task(s)** evenly across your ${snapshot.teamMemberCount || 1} member(s) so ownership is traceable before milestone review.`
    : snapshot.teamMemberCount === 0
      ? `Invite/accept your team members in **Project Registration / Team Setup** so task ownership and weekly contributions can be tracked.`
      : `Confirm each teammate updates task status and attaches evidence links before weekly report submission.`
}`
  }

  if (asksDecisions) {
    const decisionsBlock =
      snapshot.engineeringDecisionsSummary.length > 0
        ? snapshot.engineeringDecisionsSummary
            .map(
              (d) =>
                `- **[\`${d.decisionKey}\`] ${d.title}** (*${d.reviewStatus}*)\n  - **Decision:** ${d.selectedDecision}\n  - **Rationale:** ${d.rationale}`
            )
            .join('\n')
        : `- No Architectural / Engineering Decisions (ADRs) have been logged in your Continuity Workspace yet.`

    return `### Engineering Decisions & Trade-Offs — ${snapshot.title}

> **Verified from Continuity Decision Repository** (\`${snapshot.engineeringDecisionsSummary.length}\` record(s) found · Stack: \`${stackStr}\`)

#### Recorded Decisions
${decisionsBlock}

#### AI Recommendation (Advised Next Documentation)
${
  snapshot.engineeringDecisionsSummary.length === 0
    ? `Record at least 2 core ADRs in **Continuity Workspace -> Engineering Decisions** explaining why you chose \`${stackStr}\` over alternatives and the known trade-offs.`
    : `Ensure pending ADRs are submitted to **${snapshot.facultyGuideName}** for faculty verification so fresh teams or evaluators understand your architectural rationale.`
}`
  }

  if (asksResources) {
    const discBlock =
      snapshot.discussionsSummary.length > 0
        ? snapshot.discussionsSummary
            .map(
              (d) =>
                `- ${d.isPinned ? '[Pinned] ' : ''}\`${d.threadType}\` **${d.title}** (${d.replyCount} replies)`
            )
            .join('\n')
        : '- No discussion threads posted in this project workspace yet.'

    const docBlock =
      snapshot.reportDocuments.length > 0
        ? snapshot.reportDocuments
            .map((r) => `- ${r.title} (${r.verified ? 'Verified' : 'Uploaded'})`)
            .join('\n')
        : '- No formal report documents uploaded yet.'

    return `### Project Resources, Discussions & Continuity Status — ${snapshot.title}

> **Verified from Authorized Workspace & Continuity Records**

#### 1. Code, Demo & Documentation Links
- **GitHub Repository:** ${snapshot.githubUrl || 'Not connected'}
- **Live / Backend Demo URL:** ${snapshot.liveUrl || 'Not connected'}
- **External Documentation URL:** ${snapshot.documentationUrl || 'Not linked'}

#### 2. Uploaded Reports & Continuity Evidence
${docBlock}
- **Weekly Progress Reports:** ${snapshot.weeklyReportsSummary.totalSubmitted} submitted${
      snapshot.weeklyReportsSummary.latestWeek
        ? ` (Latest Week ${snapshot.weeklyReportsSummary.latestWeek} — \`${snapshot.weeklyReportsSummary.latestStatus}\`: ${snapshot.weeklyReportsSummary.latestWorkSnippet || 'Summary recorded'})`
        : ''
    }
- **Verification Evidence Items:** ${snapshot.continuitySummary.evidenceTotal} total (${snapshot.continuitySummary.verifiedEvidence} faculty-verified) · Traceability items: ${snapshot.continuitySummary.traceabilityTotal}

#### 3. Workspace Discussions (${snapshot.discussionsSummary.length})
${discBlock}`
  }

  if (asksInconsistencies) {
    const gapsBlock =
      snapshot.requirementGaps.length > 0
        ? snapshot.requirementGaps.map((g, idx) => `${idx + 1}. ${g}`).join('\n')
        : '1. No structural inconsistencies were detected between your stated objectives/modules, active tasks, schedule, and repository links.'

    return `### Requirements & Implementation Consistency Audit — ${snapshot.title}

> **Verified Workspace Cross-Check** (\`${snapshot.academicStatus}\` · Tasks: ${prog.completedTasks}/${prog.totalTasks} · Objectives: ${snapshot.objectives.length} · Modules: ${snapshot.moduleNames.length})

#### Detected Gaps & Inconsistencies
${gapsBlock}

#### Corrective Steps (Prioritized)
1. **Align Every Planned Module to Trackable Tasks:** Ensure each module (${snapshot.moduleNames.slice(0, 4).join(', ') || 'in your proposal'}) has implementation + testing tasks assigned.
2. **Close Traceability & Evidence Loops:** Link repository code, weekly progress updates, and verification evidence for completed work rather than leaving progress unverified.`
  }

  if (asksOverview) {
    return `### Project Knowledge Overview — ${snapshot.title}

> **Verified Workspace Snapshot** (\`${snapshot.projectType}\` · ${snapshot.department} · \`${snapshot.academicStatus}\`)

- **Problem Statement Focus:** ${snapshot.problemSummary || 'Not yet recorded in workspace'}
- **Technology Stack:** \`${stackStr}\`
- **Stated Objectives (${snapshot.objectives.length}):** ${snapshot.objectives.length > 0 ? snapshot.objectives.join('; ') : 'None recorded'}
- **Planned Modules (${snapshot.moduleNames.length}):** ${snapshot.moduleNames.length > 0 ? snapshot.moduleNames.join(', ') : 'None recorded'}
- **Team & Supervision:** ${snapshot.teamMemberCount} accepted member(s) · Guide: **${snapshot.facultyGuideName}**
- **Execution Telemetry:** ${prog.overallProgressPercent}% overall (${prog.completedTasks}/${prog.totalTasks} tasks · ${prog.completedMilestones}/${prog.totalMilestones} milestones · Health: \`${prog.health}\`)
- **Recommended Focus:** ${prog.recommendedNextAction}`
  }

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
| **Team & Decisions** | ${snapshot.teamMemberCount} member(s) · ${snapshot.engineeringDecisionsSummary.length} ADR(s) · ${snapshot.weeklyReportsSummary.totalSubmitted} weekly report(s) |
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
    for (const gap of snapshot.requirementGaps) {
      verifiedRisks.push(`**Consistency Gap:** ${gap}`)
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

  if (asksNextSteps || asksPlan) {
    // Explicit honest bootstrap guidance when workspace has ZERO tasks/milestones
    if (prog.totalTasks === 0 && !snapshot.hasSchedule) {
      const targetModules =
        snapshot.moduleNames.length > 0
          ? snapshot.moduleNames.slice(0, 4).join(', ')
          : 'Core Authentication/Data Model, Main Workflow API, UI Integration'
      return `### Project Kickoff Plan — ${snapshot.title}

> **Verified Zero-Progress Workspace State** (\`${snapshot.academicStatus}\` · 0 tasks recorded · Official schedule not initialized yet · Stack: \`${stackStr}\`)

Your project currently has **0 completed tasks and 0 milestones**, so your priority is structured project bootstrapping rather than debugging late-stage blockers.

#### Sequential Week-1 Kickoff Steps
1. **Lock Core Modules & Schema:** Break down your stated modules (\`${targetModules}\`) into 4–6 small starter tasks in **Workspace -> Tasks**.
2. **Assign Clear Ownership:** Distribute starter tasks across your **${snapshot.teamMemberCount || 1} team member(s)** so everyone owns a testable slice.
3. **Align With Faculty Guide:** Confirm proposal readiness with **${snapshot.facultyGuideName}** so your milestone schedule can be initialized.
4. **Connect Repository Early:** Initialize your repository and attach the GitHub URL to unlock automated verification and continuity evidence.`
    }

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
- ${prog.blockedTasks > 0 || prog.overdueTasks > 0 ? `Prioritize overdue or \`BLOCKED\` tasks first (${prog.blockedTasks} blocked, ${prog.overdueTasks} overdue).` : `Complete active in-progress work (${prog.inProgressTasks} in progress) cleanly with verification tests.`}
- Keep code, tests, weekly reports, and evidence submissions synchronized with **${snapshot.facultyGuideName}**'s expectations.

#### 3. Implementation steps
1. **Clear Immediate Bottleneck:** ${prog.recommendedNextAction}
2. **Advance Active Tasks:** Move active items (\`${snapshot.activeTaskTitles.slice(0, 2).join(', ') || 'starter tasks'}\`) through verification (\`IN_REVIEW\` -> \`COMPLETED\`).
3. **Attach Deliverable Evidence:** Ensure each completed milestone includes reproducible test results and an updated repository link (${snapshot.hasGithubUrl ? 'GitHub connected' : 'GitHub link missing'}).

#### 4. Tools required
- Project Stack: \`${stackStr}\`
- CampusProjectHub Workspace Tasks, Weekly Reports & Continuity Traceability

#### 5. Potential risks
- Accumulating \`${prog.todoTasks + prog.backlogTasks}\` unstarted tasks without integration testing.${snapshot.requirementGaps[0] ? `\n- Consistency alert: ${snapshot.requirementGaps[0]}` : ''}

#### 6. Expected result
Measurable advancement toward \`${snapshot.pendingMilestoneTitles[0] || 'your next milestone review'}\`, cleaner task velocity, and verifiable audit evidence for faculty defense.`
  }

  // Contextual Technical / Follow-up Mentoring grounded strictly in linked project snapshot (fallback mode)
  const qSnippet = sanitizeForExternalAI(userPrompt.trim()).slice(0, 120)
  const relevantModule =
    snapshot.moduleNames.find((m) => p.includes(m.toLowerCase())) ||
    snapshot.moduleNames[0] ||
    'Core System Workflow'

  return `### Contextual Technical Guidance — ${snapshot.title}

> **Grounded in Linked Workspace Record** (\`${snapshot.academicStatus}\` · Progress: ${prog.overallProgressPercent}% · Stack: \`${stackStr}\`)

Addressing your question (**"${qSnippet}"**) in the context of **${snapshot.title}** (${snapshot.department}):

1. **Module & Stack Alignment (\`${relevantModule}\`):** Keep implementation strictly aligned with your recorded stack (\`${stackStr}\`) and target objectives rather than introducing disconnected dependencies.
2. **Current Priority Anchor:** ${snapshot.activeTaskTitles[0] ? `Tie this directly to active work (\`${snapshot.activeTaskTitles[0]}\`).` : prog.recommendedNextAction}
3. **Verification & Evidence:** Validate changes with an automated test or repeatable API/UI check before moving tasks to \`IN_REVIEW\`.${
    snapshot.requirementGaps.length > 0
      ? `\n\n**Consistency Check Note:** ${snapshot.requirementGaps[0]}`
      : ''
  }`
}
