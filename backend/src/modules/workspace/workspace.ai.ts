import { z } from 'zod'
import { getAIProviderChain } from '../ai/ai.provider.js'
import { aiQuotaService, sanitizeForExternalAI } from '../ai/aiQuota.service.js'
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

const liveWorkspaceResponseSchema = z.object({
  summary: z.string().trim().min(10).max(1800),
  recommendations: z.array(z.string().trim().min(4).max(400)).min(1).max(6),
  suggestedSubtasks: z
    .array(
      z.object({
        title: z.string().trim().min(4).max(140),
        description: z.string().trim().min(8).max(500),
        priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
        estimatedHours: z.number().min(1).max(40),
        acceptanceCriteria: z.array(z.string().trim().min(3).max(200)).min(1).max(5),
      })
    )
    .optional(),
})

function extractJsonObject(raw: string): unknown | null {
  const trimmed = (raw || '').trim()
  if (!trimmed) return null

  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed
  try {
    return JSON.parse(candidate)
  } catch {
    const start = candidate.indexOf('{')
    const end = candidate.lastIndexOf('}')
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(candidate.slice(start, end + 1))
      } catch {
        return null
      }
    }
    return null
  }
}

function buildGroundedFacts(ctx: WorkspaceAIContext): string[] {
  const { project, team, schedule, tasks, progress } = ctx
  const acceptedCount =
    team?.members.filter((m) => m.invitationStatus === 'ACCEPTED').length ??
    project.teamMembers.length
  const techList =
    project.technologyStack.map((t) => sanitizeForExternalAI(t.name)).join(', ') || 'Not specified'
  const safeTitle = sanitizeForExternalAI(project.title)
  const safeGuide = sanitizeForExternalAI(project.facultyGuide?.name || 'Unassigned')
  const problemSnippet = sanitizeForExternalAI(
    (project.problemStatement || project.abstract || '').trim()
  ).slice(0, 180)

  const facts = [
    `Project "${safeTitle}" (${project.projectType || 'ACADEMIC_PROJECT'}) is in academic status ${progress.academicStatus} and publication status ${project.publicationStatus || 'NOT_PUBLISHED'}.`,
    ...(problemSnippet ? [`Problem statement summary: ${problemSnippet}`] : []),
    `Team size: ${acceptedCount} accepted member(s). Assigned faculty guide: ${safeGuide}.`,
    `Technology stack: ${techList}.`,
    `Tasks: ${progress.completedTasks}/${progress.totalTasks} completed (${progress.taskCompletionPercent}%), ${progress.inProgressTasks} in progress, ${progress.blockedTasks} blocked, ${progress.overdueTasks} overdue.`,
    `Milestones: ${progress.completedMilestones}/${progress.totalMilestones} completed (${progress.milestoneCompletionPercent}%). Overall health: ${progress.health}.`,
  ]
  const blockedWithReason = tasks.filter((t) => t.status === 'BLOCKED').slice(0, 3)
  if (blockedWithReason.length > 0) {
    facts.push(
      `Blocked tasks: ${blockedWithReason
        .map((t) =>
          t.blockedReason
            ? `${sanitizeForExternalAI(t.title)} (${sanitizeForExternalAI(t.blockedReason).slice(0, 90)})`
            : sanitizeForExternalAI(t.title)
        )
        .join('; ')}.`
    )
  }
  if (schedule?.activities.length) {
    const nextMs = schedule.activities.find(
      (a) => a.facultyReviewStatus !== 'APPROVED' && a.activityStatus !== 'COMPLETED'
    )
    if (nextMs) {
      facts.push(
        `Next pending milestone: "${sanitizeForExternalAI(nextMs.title)}" (deadline ${nextMs.deadline}).`
      )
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
    recs.push(
      'Create initial tasks from your approved proposal features so responsibilities and deadlines are trackable.'
    )
  }
  const missingCriteria = tasks.filter(
    (t) => t.status !== 'COMPLETED' && t.acceptanceCriteria.length === 0
  )
  if (missingCriteria.length > 0) {
    recs.push(
      `${missingCriteria.length} active task(s) lack acceptance criteria—add testable completion checks to prevent premature sign-off.`
    )
  }
  const hasTestingTask = tasks.some((t) =>
    /test|qa|verify|jest|playwright/i.test(t.title + ' ' + t.description)
  )
  if (tasks.length > 0 && !hasTestingTask) {
    recs.push(
      'No explicit testing/QA task found—add unit and integration test tasks before implementation wraps up.'
    )
  }
  const hasDocsTask = tasks.some((t) =>
    /doc|readme|manual|report|diagram/i.test(t.title + ' ' + t.description)
  )
  if (tasks.length > 0 && !hasDocsTask) {
    recs.push(
      'No documentation or architecture diagram task found—schedule documentation alongside development.'
    )
  }
  if (progress.blockedTasks > 0) {
    recs.push(
      'Address blocked tasks immediately and post the blocker details in Project Discussions for guide support.'
    )
  }
  if (progress.overdueTasks > 0) {
    recs.push('Re-prioritize overdue tasks and update realistic target dates with your team.')
  }
  if (schedule && weeklyReports.length === 0) {
    recs.push(
      'No weekly progress reports submitted yet—record your first weekly update to maintain eligibility for final review.'
    )
  }
  if (project.academicStatus === 'CHANGES_REQUESTED') {
    recs.push('Resolve all requested proposal changes before continuing major implementation.')
  }
  if (recs.length === 0) {
    recs.push(
      'Current scope, task criteria, and milestone tracking look balanced. Continue submitting weekly reports and reviewing completed work.'
    )
  }
  return recs
}

function buildDeterministicWorkspaceResult(params: {
  ctx: WorkspaceAIContext
  mode: IAIMentorWorkspaceResponse['mode']
  prompt?: string
  taskToBreakDown?: IProjectTask | null
  groundedFacts: string[]
  qualityRecs: string[]
  providerName: string
  fallbackReason?: string
}): IAIMentorWorkspaceResponse {
  const {
    ctx,
    mode,
    prompt,
    taskToBreakDown,
    groundedFacts,
    qualityRecs,
    providerName,
    fallbackReason,
  } = params

  if (mode === 'TASK_BREAKDOWN') {
    const targetTitle =
      taskToBreakDown?.title || prompt?.trim() || ctx.project.title
    const targetDesc =
      taskToBreakDown?.description || ctx.project.problemStatement || ctx.project.abstract || ''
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
        description: `Implement the primary backend/frontend logic for "${targetTitle}" using ${
          ctx.project.technologyStack.map((t) => t.name).join(', ') || 'the project stack'
        }.`,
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
      provider: providerName,
      providerMode: 'DETERMINISTIC_FALLBACK',
      isFallback: true,
      fallbackReason,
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

  if (mode === 'TECH_GUIDANCE') {
    const stack = ctx.project.technologyStack.map((t) => t.name)
    summary = `Technology guidance tailored to "${ctx.project.title}" (${
      stack.length ? stack.join(', ') : 'general web/software stack'
    }).`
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
    const userQuestion = prompt?.trim() || 'What should our team focus on next?'
    summary = `Grounded guidance for "${ctx.project.title}" on "${userQuestion}": ${ctx.progress.recommendedNextAction}`
  }

  return {
    aiGenerated: true,
    provider: providerName,
    providerMode: 'DETERMINISTIC_FALLBACK',
    isFallback: true,
    fallbackReason,
    mode,
    summary,
    groundedFacts,
    recommendations,
    limitationsNote:
      'Recommendations are AI-generated. Verified facts above come directly from your persisted project, task, and schedule records.',
  }
}

export async function runWorkspaceAIMentor(params: {
  ctx: WorkspaceAIContext
  mode: IAIMentorWorkspaceResponse['mode']
  prompt?: string
  taskToBreakDown?: IProjectTask | null
  actorId?: string
}): Promise<IAIMentorWorkspaceResponse> {
  const { ctx, mode, prompt, taskToBreakDown, actorId } = params
  const groundedFacts = buildGroundedFacts(ctx)
  const qualityRecs = buildQualityRecommendations(ctx)

  const chain = getAIProviderChain()
  const liveCandidates = chain.providers.filter((p) => p.name !== 'mock')
  const fallbackReasons: string[] = []

  if (liveCandidates.length > 0) {
    let quotaAllowed = true
    if (actorId) {
      const quotaCheck = await aiQuotaService.checkAndConsumeLiveQuota(actorId)
      quotaAllowed = quotaCheck.allowed
      if (!quotaAllowed) {
        fallbackReasons.push(
          `Per-user daily live AI quota (${quotaCheck.status.limit}/day) reached.`
        )
      }
    }

    if (quotaAllowed) {
      const sanitizedPrompt = prompt ? sanitizeForExternalAI(prompt.trim()).slice(0, 600) : ''
      const sanitizedTaskTarget = taskToBreakDown
        ? sanitizeForExternalAI(`${taskToBreakDown.title}: ${taskToBreakDown.description}`).slice(0, 400)
        : ''

      const systemPrompt =
        mode === 'TASK_BREAKDOWN'
          ? 'You are an academic software engineering mentor. Return ONLY a valid JSON object matching: {"summary": string, "recommendations": string[], "suggestedSubtasks": [{"title": string, "description": string, "priority": "LOW"|"MEDIUM"|"HIGH"|"CRITICAL", "estimatedHours": number, "acceptanceCriteria": string[]}]}. Never invent student names, emails, or completed metrics.'
          : 'You are an academic software engineering mentor. Ground every answer strictly in the verified workspace facts provided. Never invent approvals, test passes, or deadlines. Return ONLY a valid JSON object matching: {"summary": string, "recommendations": string[]}.'

      const userMessageParts = [
        `Mode: ${mode}`,
        `Verified Grounded Facts:\n${groundedFacts.join('\n')}`,
        `Workspace Quality Observations:\n${qualityRecs.join('\n')}`,
      ]
      if (sanitizedTaskTarget) {
        userMessageParts.push(`Target Task to Break Down:\n${sanitizedTaskTarget}`)
      }
      if (sanitizedPrompt) {
        userMessageParts.push(`Team Request / Question:\n${sanitizedPrompt}`)
      }

      for (let i = 0; i < liveCandidates.length; i++) {
        const candidate = liveCandidates[i]
        try {
          const aiReply = await candidate.generateResponse({
            systemPrompt,
            messages: [{ role: 'user', content: userMessageParts.join('\n\n') }],
            temperature: 0.25,
            maxTokens: 1200,
          })

          const parsedJson = extractJsonObject(aiReply.content)
          const validated = parsedJson ? liveWorkspaceResponseSchema.safeParse(parsedJson) : null

          if (mode === 'TASK_BREAKDOWN') {
            if (
              validated?.success &&
              validated.data.suggestedSubtasks &&
              validated.data.suggestedSubtasks.length >= 2
            ) {
              return {
                aiGenerated: true,
                provider: candidate.name,
                providerMode: 'LIVE',
                isFallback: i > 0,
                fallbackReason:
                  i > 0 && fallbackReasons.length > 0
                    ? fallbackReasons.join(' | ')
                    : undefined,
                mode,
                summary: validated.data.summary,
                groundedFacts,
                recommendations: validated.data.recommendations,
                suggestedSubtasks: validated.data.suggestedSubtasks,
                limitationsNote:
                  'AI suggestions do not modify tasks, assignments, or deadlines until you explicitly confirm creation.',
              }
            }
            throw new Error(
              `${candidate.name} returned invalid JSON structure for TASK_BREAKDOWN.`
            )
          }

          if (validated?.success) {
            return {
              aiGenerated: true,
              provider: candidate.name,
              providerMode: 'LIVE',
              isFallback: i > 0,
              fallbackReason:
                i > 0 && fallbackReasons.length > 0
                  ? fallbackReasons.join(' | ')
                  : undefined,
              mode,
              summary: validated.data.summary,
              groundedFacts,
              recommendations: validated.data.recommendations,
              limitationsNote:
                'Recommendations are AI-generated. Verified facts above come directly from your persisted project, task, and schedule records.',
            }
          }

          if (mode === 'QA' && aiReply.content.trim().length > 10) {
            return {
              aiGenerated: true,
              provider: candidate.name,
              providerMode: 'LIVE',
              isFallback: i > 0,
              fallbackReason:
                i > 0 && fallbackReasons.length > 0
                  ? fallbackReasons.join(' | ')
                  : undefined,
              mode,
              summary: aiReply.content.trim(),
              groundedFacts,
              recommendations: qualityRecs,
              limitationsNote:
                'Recommendations are AI-generated. Verified facts above come directly from your persisted project, task, and schedule records.',
            }
          }

          throw new Error(`${candidate.name} returned invalid structured output for ${mode}.`)
        } catch (err: any) {
          fallbackReasons.push(err?.message || `${candidate.name} error`)
        }
      }
    }
  } else if (chain.primaryName !== 'mock') {
    fallbackReasons.push(
      `Live provider (${chain.primaryName}) unavailable or unconfigured; using deterministic fallback.`
    )
  }

  return buildDeterministicWorkspaceResult({
    ctx,
    mode,
    prompt,
    taskToBreakDown,
    groundedFacts,
    qualityRecs,
    providerName: 'mock',
    fallbackReason: fallbackReasons.length > 0 ? fallbackReasons.join(' | ') : undefined,
  })
}
