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
import type { IMessage } from './message.model.js'
import type { IConversationContext } from './conversational-engine/context.types.js'
import { generateProjectEngineeringGuidance } from './conversational-engine/project.mentoring.handlers.js'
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

export interface ProjectModuleDetailSummary {
  name: string
  description: string
  features: string[]
}

export interface AuthorizedProjectSnapshot {
  projectId: string
  title: string
  subtitle?: string
  projectType: string
  department: string
  academicYear: string
  academicStatus: string
  publicationStatus?: string
  sourceType?: string
  category?: string
  domain?: string
  isPublicRepositoryDossier?: boolean
  abstractSummary?: string
  problemSummary?: string
  existingSystemSummary?: string
  proposedSolutionSummary?: string
  architectureDescription?: string
  hasArchitectureDiagram?: boolean
  methodologySummary?: string
  scopeSummary?: string
  objectives: string[]
  features: string[]
  moduleNames: string[]
  modulesDetail: ProjectModuleDetailSummary[]
  expectedOutcomes: string[]
  limitations: string[]
  challenges: string[]
  futureEnhancements: string[]
  techStack: string[]
  facultyGuideName: string
  proposalStatus?: string
  hasSchedule: boolean
  hasProposal: boolean
  hasGithubUrl: boolean
  hasLiveUrl: boolean
  hasReadableSourceCode: boolean
  hasDatabaseSchemaDocumented: boolean
  githubUrl?: string
  liveUrl?: string
  documentationUrl?: string
  externalAttribution?: {
    isExternal: boolean
    originalAuthor: string
    sourcePlatform?: string
    licenseName?: string
    licenseStatus?: string
    liveDemoStatus?: string
    liveDemoNotes?: string
  }
  reportDocuments: Array<{ title: string; verified: boolean; excerpt?: string }>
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

  const abstractRaw = (project.abstract || '').trim()
  const abstractSummary = abstractRaw
    ? sanitizeForExternalAI(abstractRaw).slice(0, 420)
    : undefined

  const problemRaw = (project.problemStatement || project.abstract || '').trim()
  const problemSummary = problemRaw
    ? sanitizeForExternalAI(problemRaw).slice(0, 320)
    : undefined

  const existingSystemSummary = project.existingSystem?.trim()
    ? sanitizeForExternalAI(project.existingSystem.trim()).slice(0, 260)
    : undefined

  const proposedRaw = (
    project.proposedSolution ||
    project.proposedSystem ||
    project.solution ||
    ''
  ).trim()
  const proposedSolutionSummary = proposedRaw
    ? sanitizeForExternalAI(proposedRaw).slice(0, 360)
    : undefined

  const architectureDescription = project.architecture?.description?.trim()
    ? sanitizeForExternalAI(project.architecture.description.trim()).slice(0, 380)
    : undefined

  const methodologySummary = project.methodology?.trim()
    ? sanitizeForExternalAI(project.methodology.trim()).slice(0, 280)
    : undefined

  const scopeSummary = project.scope?.trim()
    ? sanitizeForExternalAI(project.scope.trim()).slice(0, 240)
    : undefined

  const objectives = Array.isArray(project.objectives)
    ? project.objectives
        .map((obj) => sanitizeForExternalAI(String(obj || '')).trim().slice(0, 140))
        .filter(Boolean)
        .slice(0, 6)
    : []

  const features = Array.isArray(project.features)
    ? project.features
        .map((f) => sanitizeForExternalAI(String(f || '')).trim().slice(0, 120))
        .filter(Boolean)
        .slice(0, 12)
    : []

  const modulesDetail: ProjectModuleDetailSummary[] = Array.isArray(project.modules)
    ? project.modules
        .filter((m) => m?.name && String(m.name).trim())
        .slice(0, 8)
        .map((m) => ({
          name: sanitizeForExternalAI(String(m.name)).trim().slice(0, 80),
          description: sanitizeForExternalAI(String(m.description || '')).trim().slice(0, 180),
          features: Array.isArray(m.features)
            ? m.features
                .map((mf) => sanitizeForExternalAI(String(mf || '')).trim().slice(0, 90))
                .filter(Boolean)
                .slice(0, 4)
            : [],
        }))
    : []

  const moduleNames = modulesDetail.map((m) => m.name)

  const sanitizeStringArray = (arr: unknown, limit = 5, maxLen = 150): string[] =>
    Array.isArray(arr)
      ? arr
          .map((item) => sanitizeForExternalAI(String(item || '')).trim().slice(0, maxLen))
          .filter(Boolean)
          .slice(0, limit)
      : []

  const expectedOutcomes = sanitizeStringArray(project.expectedOutcomes, 5, 160)
  const limitations = sanitizeStringArray(project.limitations, 5, 160)
  const challenges = sanitizeStringArray(project.challenges, 5, 160)
  const futureEnhancements = sanitizeStringArray(project.futureEnhancements, 5, 160)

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
        ...(d.extractedText && d.extractedText.trim()
          ? { excerpt: sanitizeForExternalAI(d.extractedText.trim()).slice(0, 360) }
          : {}),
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

  const schemaCorpus = [
    architectureDescription || '',
    methodologySummary || '',
    ...reportDocuments.map((r) => r.excerpt || ''),
    ...decisions.map((d) => `${d.title} ${d.selectedDecision} ${d.rationale}`),
  ].join(' ')
  const hasDatabaseSchemaDocumented =
    /\b(schema|collection|collections|table|tables|er diagram|entity|mongoose|foreign key|primary key|indexes|relational model)\b/i.test(
      schemaCorpus
    )

  const externalAttribution = project.externalAttribution?.isExternal
    ? {
        isExternal: true,
        originalAuthor: sanitizeForExternalAI(project.externalAttribution.originalAuthor || 'Original Author').slice(0, 80),
        sourcePlatform: project.externalAttribution.sourcePlatform,
        licenseName: project.externalAttribution.licenseName,
        licenseStatus: project.externalAttribution.licenseStatus,
        liveDemoStatus: project.externalAttribution.liveDemoStatus,
        liveDemoNotes: project.externalAttribution.liveDemoNotes
          ? sanitizeForExternalAI(project.externalAttribution.liveDemoNotes).slice(0, 140)
          : undefined,
      }
    : undefined

  return {
    projectId: project.id,
    title: sanitizeForExternalAI(project.title),
    subtitle: project.subtitle ? sanitizeForExternalAI(project.subtitle).slice(0, 160) : undefined,
    projectType: project.projectType || 'MINI_PROJECT',
    department: project.department || 'Not specified',
    academicYear: project.academicYear || 'Not specified',
    academicStatus: progress.academicStatus,
    publicationStatus: project.publicationStatus,
    sourceType: project.sourceType,
    category: project.category ? sanitizeForExternalAI(project.category).slice(0, 80) : undefined,
    domain: project.domain ? sanitizeForExternalAI(project.domain).slice(0, 80) : undefined,
    isPublicRepositoryDossier: false,
    abstractSummary,
    problemSummary,
    existingSystemSummary,
    proposedSolutionSummary,
    architectureDescription,
    hasArchitectureDiagram: Boolean(sanitizeSafeUrl(project.architecture?.diagramUrl)),
    methodologySummary,
    scopeSummary,
    objectives,
    features,
    moduleNames,
    modulesDetail,
    expectedOutcomes,
    limitations,
    challenges,
    futureEnhancements,
    techStack,
    facultyGuideName,
    proposalStatus: proposal?.facultyReview?.status,
    hasSchedule: Boolean(schedule),
    hasProposal: Boolean(proposal),
    hasGithubUrl: Boolean(githubUrl),
    hasLiveUrl: Boolean(liveUrl && externalAttribution?.liveDemoStatus !== 'UNAVAILABLE'),
    hasReadableSourceCode: false,
    hasDatabaseSchemaDocumented,
    githubUrl,
    liveUrl: externalAttribution?.liveDemoStatus === 'UNAVAILABLE' ? undefined : liveUrl,
    documentationUrl,
    externalAttribution,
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

export function buildPublishedRepositorySnapshot(project: IProject): AuthorizedProjectSnapshot {
  const emptyProgress: IProjectProgressReport = {
    taskCompletionPercent: 0,
    milestoneCompletionPercent: 0,
    overallProgressPercent: 0,
    academicStatus: project.academicStatus || (project.publicationStatus === 'PUBLISHED' ? 'COMPLETED' : 'APPROVED'),
    totalTasks: 0,
    completedTasks: 0,
    inProgressTasks: 0,
    inReviewTasks: 0,
    blockedTasks: 0,
    todoTasks: 0,
    backlogTasks: 0,
    overdueTasks: 0,
    totalMilestones: 0,
    completedMilestones: 0,
    pendingReviews: 0,
    health: 'ON_TRACK',
    healthReasons: [],
    recommendedNextAction:
      'Review this published project dossier modules, architecture, limitations, and repository artifacts.',
    upcomingDeadlines: [],
  }

  const base = buildAuthorizedProjectSnapshot({
    project,
    proposal: null,
    team: null,
    schedule: null,
    tasks: [],
    progress: emptyProgress,
  })

  return {
    ...base,
    isPublicRepositoryDossier: true,
    requirementGaps: [],
    teamMembersSummary: (project.teamMembers || []).map((m) => ({
      name: sanitizeForExternalAI(m.name || 'Contributor').slice(0, 60),
      role: sanitizeForExternalAI(m.role || (m.isLeader ? 'Project Lead' : 'Contributor')).slice(0, 60),
      assignedTasksCount: 0,
      assignedTaskTitles: [],
    })),
  }
}

export function formatProjectContextForPrompt(snapshot: AuthorizedProjectSnapshot): string {
  const p = snapshot.progress
  const teamText =
    snapshot.teamMembersSummary.length > 0
      ? snapshot.teamMembersSummary
          .slice(0, 6)
          .map((m) =>
            snapshot.isPublicRepositoryDossier
              ? `${m.name} (${m.role})`
              : `${m.name} (${m.role}, ${m.assignedTasksCount} task(s)${
                  m.assignedTaskTitles.length ? `: ${m.assignedTaskTitles.join(', ')}` : ''
                })`
          )
          .join('; ')
      : `${snapshot.teamMemberCount} member(s)`

  const resourceParts = [
    `GitHub=${snapshot.githubUrl || (snapshot.hasGithubUrl ? 'Connected' : 'Missing')}`,
    `LiveDemo=${
      snapshot.externalAttribution?.liveDemoStatus === 'UNAVAILABLE'
        ? 'Unavailable (verified)'
        : snapshot.liveUrl || (snapshot.hasLiveUrl ? 'Connected' : 'Missing')
    }`,
    ...(snapshot.documentationUrl ? [`Docs=${snapshot.documentationUrl}`] : []),
    ...(snapshot.reportDocuments.length > 0
      ? [
          `Reports=${snapshot.reportDocuments
            .map((d) => `${d.title}${d.verified ? ' [Verified]' : ''}`)
            .join(', ')}`,
        ]
      : []),
  ]

  const modulesText =
    snapshot.modulesDetail.length > 0
      ? snapshot.modulesDetail
          .map(
            (m) =>
              `${m.name}${m.description ? ` (${m.description})` : ''}${
                m.features.length > 0 ? ` [Features: ${m.features.join(', ')}]` : ''
              }`
          )
          .join(' | ')
      : ''

  const lines = [
    `[AUTHORIZED_PROJECT_WORKSPACE_CONTEXT]`,
    snapshot.isPublicRepositoryDossier
      ? `Scope: Sanitized Published Repository Dossier (read-only project record; private team execution tasks/chats do not apply). NEVER fabricate unrecorded code or runtime state.`
      : `Scope: Authorized Team Project Workspace (sanitized; never fabricate metrics outside verified facts and distinguish verified project data from general engineering guidance).`,
    `- Project Title: ${snapshot.title}${snapshot.subtitle ? ` — ${snapshot.subtitle}` : ''}`,
    `- Type & Department: ${snapshot.projectType}${snapshot.category ? ` (${snapshot.category})` : ''} | ${snapshot.department} | ${snapshot.academicYear}`,
    `- Academic Lifecycle Stage: ${snapshot.academicStatus}${snapshot.publicationStatus ? ` | Publication: ${snapshot.publicationStatus}` : ''}${snapshot.proposalStatus ? ` (Proposal Review: ${snapshot.proposalStatus})` : ''}`,
    `- Assigned Faculty Guide: ${snapshot.facultyGuideName}`,
    `- Contributors / Team (Sanitized): ${teamText}`,
    ...(snapshot.externalAttribution?.isExternal
      ? [
          `- Open-Source Attribution: Author=${snapshot.externalAttribution.originalAuthor} | Source=${snapshot.externalAttribution.sourcePlatform || 'GitHub'} | License=${snapshot.externalAttribution.licenseName || 'Unspecified'} (${snapshot.externalAttribution.licenseStatus || 'VERIFIED'})`,
        ]
      : []),
    `- Tech Stack: ${snapshot.techStack.length > 0 ? snapshot.techStack.join(', ') : 'Not yet recorded'}`,
    ...(snapshot.abstractSummary ? [`- Abstract: ${snapshot.abstractSummary}`] : []),
    ...(snapshot.problemSummary && snapshot.problemSummary !== snapshot.abstractSummary
      ? [`- Problem Statement: ${snapshot.problemSummary}`]
      : []),
    ...(snapshot.existingSystemSummary ? [`- Existing System / Baseline: ${snapshot.existingSystemSummary}`] : []),
    ...(snapshot.proposedSolutionSummary ? [`- Proposed Solution / Approach: ${snapshot.proposedSolutionSummary}`] : []),
    ...(snapshot.objectives.length > 0
      ? [`- Stated Objectives: ${snapshot.objectives.join('; ')}`]
      : []),
    ...(snapshot.features.length > 0
      ? [`- Core Features: ${snapshot.features.join('; ')}`]
      : []),
    ...(modulesText ? [`- Modules & Workflow Breakdown: ${modulesText}`] : []),
    ...(snapshot.architectureDescription
      ? [
          `- Documented System Architecture: ${snapshot.architectureDescription}${
            snapshot.hasArchitectureDiagram ? ' (Architecture diagram attached)' : ''
          }`,
        ]
      : []),
    ...(snapshot.methodologySummary ? [`- Methodology: ${snapshot.methodologySummary}`] : []),
    ...(snapshot.expectedOutcomes.length > 0
      ? [`- Expected Outcomes: ${snapshot.expectedOutcomes.join('; ')}`]
      : []),
    ...(snapshot.challenges.length > 0
      ? [`- Documented Challenges: ${snapshot.challenges.join('; ')}`]
      : []),
    ...(snapshot.limitations.length > 0
      ? [`- Documented Limitations: ${snapshot.limitations.join('; ')}`]
      : []),
    ...(snapshot.futureEnhancements.length > 0
      ? [`- Future Enhancements: ${snapshot.futureEnhancements.join('; ')}`]
      : []),
    `- Project Resources & Reports: ${resourceParts.join(' | ')}`,
    `- Inspection Boundary (Strict Honesty): Source code & external GitHub README files are NOT cloned/readable here (never claim to have inspected repo files unless the user pasted code in chat). Database schema explicitly documented in project record: ${
      snapshot.hasDatabaseSchemaDocumented
        ? 'Partial notes present'
        : 'Not explicitly documented (any DB schema suggested must be clearly labeled as recommended architecture, not inspected codebase schema)'
    }.`,
  ]

  for (const doc of snapshot.reportDocuments) {
    if (doc.excerpt) {
      lines.push(`- Report Document Excerpt (${doc.title}): ${doc.excerpt}`)
    }
  }

  if (!snapshot.isPublicRepositoryDossier) {
    lines.push(
      `- Overall Progress: ${p.overallProgressPercent}% | Tasks: ${p.completedTasks}/${p.totalTasks} completed (${p.taskCompletionPercent}%), ${p.inProgressTasks} in progress, ${p.inReviewTasks} in review, ${p.blockedTasks} blocked, ${p.overdueTasks} overdue`,
      `- Milestones: ${p.completedMilestones}/${p.totalMilestones} completed (${p.milestoneCompletionPercent}%)${snapshot.hasSchedule ? '' : ' (Official schedule not yet initialized)'}`,
      `- Health Status: ${p.health}${p.healthReasons.length > 0 ? ` — ${p.healthReasons.join('; ')}` : ''}`,
      `- Recommended System Action: ${p.recommendedNextAction}`
    )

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
  }

  return sanitizeForExternalAI(`\n\n${lines.join('\n')}`)
}

function formatTechStack(techStack: string[]): string {
  return techStack.length > 0 ? techStack.join(', ') : 'Not yet recorded in workspace'
}

export function buildProjectAwareMockMentorResponse(
  userPrompt: string,
  snapshot: AuthorizedProjectSnapshot | null,
  options?: {
    history?: IMessage[]
    context?: Partial<IConversationContext>
  }
): string | null {
  const p = userPrompt.toLowerCase().trim()

  const isProposingNewIdea =
    !snapshot &&
    /\b(i want to (develop|build|create|design|make)|i am developing|propose|proposed|new project idea|automatic project progress prediction)\b/.test(
      p
    )

  if (isProposingNewIdea) {
    return null
  }

  const isRepoOrIdeaGapQuery = /\b(research gaps?|skill[- ]gap|seniors? face|previous projects?)\b/.test(p)

  const asksTeam = Boolean(snapshot)
    ? /\b(team members?|responsibilities|who is working|role allocation|workload|who is assigned|my team|our team|guide name|faculty guide|contributors)\b/.test(
        p
      )
    : /\b((?:my|our) team(?: members?)?|our responsibilities|my team and responsibilities)\b/.test(p)

  const asksDecisions =
    Boolean(snapshot) &&
    /\b(engineering decisions?|adrs?|architecture decisions?|previous decisions?|decision history|decision log)\b/.test(
      p
    )
  const asksResources =
    Boolean(snapshot) &&
    /\b(discussion threads?|weekly reports?|uploaded documents?|report documents?|continuity evidence|evidence status|workspace resources)\b/.test(
      p
    )
  const asksInconsistencies =
    Boolean(snapshot) &&
    !isRepoOrIdeaGapQuery &&
    /\b(inconsistenc(?:y|ies)|missing requirements?|incomplete requirements?|gaps?|mismatch|requirements? vs implementation|align with proposal)\b/.test(
      p
    )
  const asksProgress =
    /\b(review (?:my|our) development progress|review (?:my|our) progress|track (?:my|our) progress|milestone progress|how is (?:my|our) project progressing|(?:review|check) (?:my|our) (?:current )?project (?:progress|status))\b/.test(
      p
    ) ||
    (Boolean(snapshot) && !snapshot?.isPublicRepositoryDossier && /\b(project progress|project status|development progress)\b/.test(p))
  const asksRisks =
    /\b(identify project risks|identify (?:my|our) risks|blockers in (?:my|our) project|current blockers)\b/.test(
      p
    ) ||
    (Boolean(snapshot) && !snapshot?.isPublicRepositoryDossier && /\b(project risks|identify risks|risk analysis|what risks)\b/.test(p))
  const asksNextSteps =
    /\b(recommend the next development steps|next development steps|what should (?:i|we) build next|what should (?:i|we) do next|next coding step|next milestone step)\b/.test(
      p
    ) || (Boolean(snapshot) && !snapshot?.isPublicRepositoryDossier && /\bwhere should (?:i|we) start\b/.test(p))
  const asksPlan =
    /\b(help me plan my project|project plan for my workspace|plan my project)\b/.test(p) &&
    Boolean(snapshot)
  const isGeneralKnowledgeOrIntro =
    /[\u0C80-\u0CFF\u0900-\u097F]/.test(userPrompt) ||
    /\b(campusprojecthub|campus project hub|different from trello|vs trello|why not just use whatsapp|senior-junior|16 modules|kannada|hindi)\b/.test(
      p
    )

  if (
    !asksTeam &&
    !asksDecisions &&
    !asksResources &&
    !asksInconsistencies &&
    !asksProgress &&
    !asksRisks &&
    !asksNextSteps &&
    !asksPlan
  ) {
    if (isGeneralKnowledgeOrIntro) {
      return null
    }
    const smartEngineeringReply = generateProjectEngineeringGuidance({
      userPrompt,
      snapshot,
      history: options?.history,
      context: options?.context,
    })
    return smartEngineeringReply ? smartEngineeringReply.response : null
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

  if (asksProgress) {
    if (snapshot.isPublicRepositoryDossier) {
      return `### Published Dossier Status — ${snapshot.title}

This is a **published repository dossier** (\`${snapshot.publicationStatus || 'PUBLISHED'}\`), not a private team execution workspace — task boards and private milestone submissions are not attached to public dossiers.

- **Documented Features (${snapshot.features.length}):** ${snapshot.features.slice(0, 6).join(', ') || 'See project overview'}
- **Modules (${snapshot.moduleNames.length}):** ${snapshot.moduleNames.join(', ') || 'Not listed'}
- **Links:** GitHub: ${snapshot.githubUrl || 'Not recorded'} · Live Demo: ${snapshot.externalAttribution?.liveDemoStatus === 'UNAVAILABLE' ? 'Unavailable' : snapshot.liveUrl || 'Not recorded'}`
    }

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
    if (!snapshot.isPublicRepositoryDossier && prog.totalTasks === 0 && !snapshot.hasSchedule) {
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
      (snapshot.modulesDetail[0]?.name ? `Implement & verify ${snapshot.modulesDetail[0].name}` : prog.recommendedNextAction)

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
2. **Advance Active Tasks:** Move active items (\`${snapshot.activeTaskTitles.slice(0, 2).join(', ') || snapshot.modulesDetail.slice(0, 2).map((m) => m.name).join(', ') || 'starter tasks'}\`) through verification (\`IN_REVIEW\` -> \`COMPLETED\`).
3. **Attach Deliverable Evidence:** Ensure each completed milestone includes reproducible test results and an updated repository link (${snapshot.hasGithubUrl ? 'GitHub connected' : 'GitHub link missing'}).

#### 4. Potential risks
- Accumulating \`${prog.todoTasks + prog.backlogTasks}\` unstarted tasks without integration testing.${snapshot.requirementGaps[0] ? `\n- Consistency alert: ${snapshot.requirementGaps[0]}` : ''}`
  }

  // Contextual follow-up fallback for anything inside asksPlan/asksNextSteps -> unreachable safety net
  const smartFallback = generateProjectEngineeringGuidance({
    userPrompt,
    snapshot,
    history: options?.history,
    context: options?.context,
  })
  return (
    smartFallback?.response ||
    `### Engineering Guidance — ${snapshot.title}\n\nNo specific workspace blocker flagged right now. Ask about **architecture**, **database design**, **debugging**, **testing**, **security**, or **viva questions** for targeted technical help.`
  )
}
