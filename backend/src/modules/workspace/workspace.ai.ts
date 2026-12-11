import { getAIProvider } from '../ai/ai.provider.js'
import type { IProposal } from '../proposals/proposal.model.js'
import type { IProject } from '../repository/project.model.js'
import type { IProjectSchedule } from '../schedules/schedule.types.js'
import type { IProjectTeam } from '../teams/team.types.js'
import type { IWeeklyProgressReport } from '../weekly-reports/weeklyReport.types.js'
import type {
  IAIMentorWorkspaceResponse,
  IProjectProgressReport,
  IProjectTask,
  TaskPriority,
} from './workspace.types.js'

export interface WorkspaceAIContext {
  project: IProject
  proposal: IProposal | null
  team: IProjectTeam | null
  schedule: IProjectSchedule | null
  tasks: IProjectTask[]
  weeklyReports: IWeeklyProgressReport[]
  progress: IProjectProgressReport
}

function buildGroundedFacts(ctx: WorkspaceAIContext): string[] {
  const { project, team, schedule, tasks, progress } = ctx
  const acceptedCount =
    team?.members.filter((m) => m.invitationStatus === 'ACCEPTED').length ??
    project.teamMembers.length
  const techList =
    project.technologyStack.map((t) => t.name).join(', ') || 'Not specified'
  const facts = [
    `Project "${project.title}" (${project.projectType || 'ACADEMIC_PROJECT'}) is in academic status ${progress.academicStatus} and publication status ${project.publicationStatus || 'NOT_PUBLISHED'}.`,
    `Team size: ${acceptedCount} accepted member(s). Assigned faculty guide: ${project.facultyGuide?.name || 'Unassigned'}.`,
    `Technology stack: ${techList}.`,
    `Tasks: ${progress.completedTasks}/${progress.totalTasks} completed (${progress.taskCompletionPercent}%), ${progress.inProgressTasks} in progress, ${progress.blockedTasks} blocked, ${progress.overdueTasks} overdue.`,
    `Milestones: ${progress.completedMilestones}/${progress.totalMilestones} completed (${progress.milestoneCompletionPercent}%). Overall health: ${progress.health}.`,
  ]
  if (schedule?.activities.length) {
    const nextMs = schedule.activities.find(
      (a) => a.facultyReviewStatus !== 'APPROVED' && a.activityStatus !== 'COMPLETED'
    )
    if (nextMs) {
      facts.push(`Next pending milestone: "${nextMs.title}" (deadline ${nextMs.deadline}).`)
    }
  }
  if (tasks.some((t) => t.comments.some((c) => c.isCorrectionRequest))) {
    facts.push('There are faculty correction requests recorded on project tasks.')
  }
  return facts
}

function buildQualityRecommendations(ctx: WorkspaceAIContext): string[] {
  const recs: string[] = []
  const { project, tasks, schedule, weeklyReports, progress } = ctx

  if (tasks.length === 0) {
    recs.push('Create initial tasks from your approved proposal features so responsibilities and deadlines are trackable.')
  }
  const missingCriteria = tasks.filter(
    (t) => t.status !== 'COMPLETED' && t.acceptanceCriteria.length === 0
  )
  if (missingCriteria.length > 0) {
    recs.push(`${missingCriteria.length} active task(s) lack acceptance criteria—add testable completion checks to prevent premature sign-off.`)
  }
  const hasTestingTask = tasks.some((t) => /test|qa|verify|jest|playwright/i.test(t.title + ' ' + t.description))
  if (tasks.length > 0 && !hasTestingTask) {
    recs.push('No explicit testing/QA task found—add unit and integration test tasks before implementation wraps up.')
  }
  const hasDocsTask = tasks.some((t) => /doc|readme|manual|report|diagram/i.test(t.title + ' ' + t.description))
  if (tasks.length > 0 && !hasDocsTask) {
    recs.push('No documentation or architecture diagram task found—schedule documentation alongside development.')
  }
  if (progress.blockedTasks > 0) {
    recs.push('Address blocked tasks immediately and post the blocker details in Project Discussions for guide support.')
  }
  if (progress.overdueTasks > 0) {
    recs.push('Re-prioritize overdue tasks and update realistic target dates with your team.')
  }
  if (schedule && weeklyReports.length === 0) {
    recs.push('No weekly progress reports submitted yet—record your first weekly update to maintain eligibility for final review.')
  }
  if (project.academicStatus === 'CHANGES_REQUESTED') {
    recs.push('Resolve all requested proposal changes before continuing major implementation.')
  }
  if (recs.length === 0) {
    recs.push('Current scope, task criteria, and milestone tracking look balanced. Continue submitting weekly reports and reviewing completed work.')
  }
  return recs
}

export async function runWorkspaceAIMentor(params: {
  ctx: WorkspaceAIContext
  mode: IAIMentorWorkspaceResponse['mode']
  prompt?: string
  taskToBreakDown?: IProjectTask | null
}): Promise<IAIMentorWorkspaceResponse> {
  const { ctx, mode, prompt, taskToBreakDown } = params
  const groundedFacts = buildGroundedFacts(ctx)
  const qualityRecs = buildQualityRecommendations(ctx)
  const provider = getAIProvider()

  if (mode === 'TASK_BREAKDOWN') {
    const targetTitle = taskToBreakDown?.title || prompt?.trim() || ctx.project.title
    const targetDesc = taskToBreakDown?.description || ctx.project.problemStatement
    const suggestedSubtasks = [
      {
        title: `Design contract & edge cases: ${targetTitle}`,
        description: `Define inputs, outputs, validation rules, and error cases for "${targetTitle}" (${targetDesc.slice(0, 120)}).`,
        priority: 'HIGH' as TaskPriority,
        estimatedHours: 2,
        acceptanceCriteria: [
          'Data structures and API/UI contract documented',
          'Authorization and invalid-input edge cases listed',
        ],
      },
      {
        title: `Core implementation: ${targetTitle}`,
        description: `Implement the primary backend/frontend logic for "${targetTitle}" using ${ctx.project.technologyStack.map((t) => t.name).join(', ') || 'the project stack'}.`,
        priority: 'HIGH' as TaskPriority,
        estimatedHours: 4,
        acceptanceCriteria: [
          'Core workflow persists real state without hardcoded mocks',
          'Loading, empty, and error states handled cleanly',
        ],
      },
      {
        title: `Verification & test cases: ${targetTitle}`,
        description: `Write automated or structured manual verification checks covering happy path and unauthorized/error cases for "${targetTitle}".`,
        priority: 'MEDIUM' as TaskPriority,
        estimatedHours: 2,
        acceptanceCriteria: [
          'Happy path and permission-rejection checks pass',
          'No TypeScript or lint errors introduced',
        ],
      },
    ]

    return {
      aiGenerated: true,
      provider: provider.name,
      providerMode: 'DETERMINISTIC_FALLBACK',
      isFallback: true,
      mode,
      summary: `AI-generated subtask breakdown for "${targetTitle}". Review and confirm before adding any subtasks—nothing has been modified automatically.`,
      groundedFacts,
      recommendations: [
        'Keep subtasks small (2–4 hours) with clear acceptance criteria.',
        'Assign each subtask to an accepted team member.',
      ],
      suggestedSubtasks,
      limitationsNote:
        'AI suggestions do not modify tasks, assignments, or deadlines until you explicitly confirm creation.',
    }
  }

  let summary = ''
  let recommendations = qualityRecs
  let providerMode: IAIMentorWorkspaceResponse['providerMode'] = 'DETERMINISTIC_FALLBACK'
  let isFallback = true

  if (mode === 'TECH_GUIDANCE') {
    const stack = ctx.project.technologyStack.map((t) => t.name)
    summary = `Technology guidance tailored to "${ctx.project.title}" (${stack.length ? stack.join(', ') : 'general web/software stack'}).`
    recommendations = [
      stack.length
        ? `Keep your stack focused on ${stack.join(', ')}—avoid adding extra frameworks unless a core requirement demands it.`
        : 'Choose one cohesive frontend, backend, and database stack that all team members can debug.',
      'Use feature branches and pull requests on GitHub so teammates review changes before merging.',
      'Enforce server-side validation (e.g. Zod/schema checks) and role checks on every state-changing API.',
      'Maintain a `.env.example` file and never commit secrets or database credentials.',
    ]
  } else if (mode === 'QUALITY_CHECK') {
    summary = `AI quality audit for "${ctx.project.title}" based strictly on current workspace records.`
  } else if (mode === 'WEEKLY_REVIEW') {
    summary = `Contextual weekly review for "${ctx.project.title}": ${ctx.progress.completedTasks}/${ctx.progress.totalTasks} tasks complete, ${ctx.progress.completedMilestones}/${ctx.progress.totalMilestones} milestones complete, health is ${ctx.progress.health}.`
  } else {
    // QA mode: try live provider if not mock, with safe fallback to grounded deterministic response
    const userQuestion = prompt?.trim() || 'What should our team focus on next?'
    if (provider.name !== 'mock') {
      try {
        const aiReply = await provider.generateResponse({
          messages: [
            {
              role: 'system',
              content:
                'You are an academic software engineering mentor. Answer strictly using the provided verified project facts. Never invent test results, completions, or faculty approvals.',
            },
            {
              role: 'user',
              content: `Verified Project Facts:\n${groundedFacts.join('\n')}\n\nQuality Observations:\n${qualityRecs.join('\n')}\n\nStudent/Faculty Question: ${userQuestion}`,
            },
          ],
        })
        summary = aiReply.content
        providerMode = 'LIVE'
        isFallback = false
      } catch {
        summary = `AI model service was temporarily unavailable; showing grounded analysis for "${ctx.project.title}" regarding: "${userQuestion}".`
      }
    } else {
      summary = `Grounded guidance for "${ctx.project.title}" on "${userQuestion}": ${ctx.progress.recommendedNextAction}`
    }
  }

  return {
    aiGenerated: true,
    provider: provider.name,
    providerMode,
    isFallback,
    mode,
    summary,
    groundedFacts,
    recommendations,
    limitationsNote:
      'Recommendations are AI-generated. Verified facts above come directly from your persisted project, task, and schedule records.',
  }
}
