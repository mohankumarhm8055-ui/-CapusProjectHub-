import type { IProject } from '../repository/project.model.js'
import type { IProjectSchedule } from '../schedules/schedule.types.js'
import type { IActivitySubmission } from '../activity-submissions/submission.types.js'
import type { IWeeklyProgressReport } from '../weekly-reports/weeklyReport.types.js'
import type {
  IProjectProgressReport,
  IProjectTask,
  ProjectHealthStatus,
} from './workspace.types.js'

export function calculateProjectProgressAndHealth(params: {
  project: IProject
  tasks: IProjectTask[]
  schedule: IProjectSchedule | null
  submissions: IActivitySubmission[]
  weeklyReports: IWeeklyProgressReport[]
  todayIso?: string
}): IProjectProgressReport {
  const { project, tasks, schedule, submissions, weeklyReports } = params
  const todayIso = params.todayIso || new Date().toISOString().slice(0, 10)
  const in7DaysIso = new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10)
  const in30DaysIso = new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10)

  const totalTasks = tasks.length
  const completedTasks = tasks.filter((t) => t.status === 'COMPLETED').length
  const inProgressTasks = tasks.filter((t) => t.status === 'IN_PROGRESS').length
  const inReviewTasks = tasks.filter((t) => t.status === 'IN_REVIEW').length
  const todoTasks = tasks.filter((t) => t.status === 'TODO').length
  const backlogTasks = tasks.filter((t) => t.status === 'BACKLOG').length
  const blockedTasks = tasks.filter((t) => t.status === 'BLOCKED').length

  const overdueTaskItems = tasks.filter(
    (t) => Boolean(t.dueDate) && t.dueDate! < todayIso && t.status !== 'COMPLETED'
  )
  const overdueTasks = overdueTaskItems.length
  const overdueCriticalTasks = overdueTaskItems.filter((t) => t.priority === 'CRITICAL').length

  const activities = schedule?.activities || []
  const approvedActivityIds = new Set(
    submissions.filter((s) => s.status === 'APPROVED').map((s) => s.activityId)
  )
  const isMilestoneCompleted = (a: (typeof activities)[number]) =>
    a.facultyReviewStatus === 'APPROVED' ||
    a.activityStatus === 'COMPLETED' ||
    approvedActivityIds.has(a.activityId)

  const totalMilestones = activities.length
  const completedMilestones = activities.filter(isMilestoneCompleted).length
  const overdueMilestones = activities.filter(
    (a) => a.deadline < todayIso && !isMilestoneCompleted(a)
  ).length

  const pendingSubmissionReviews = submissions.filter(
    (s) => s.status === 'SUBMITTED' || s.status === 'UNDER_REVIEW' || s.status === 'RESUBMITTED' || s.status === 'CHANGES_REQUESTED'
  ).length
  const pendingWeeklyReviews = weeklyReports.filter(
    (w) => w.status === 'SUBMITTED' || w.status === 'UNDER_REVIEW' || w.status === 'CLARIFICATION_REQUESTED'
  ).length
  const pendingTaskReviews = inReviewTasks
  const pendingReviews = pendingSubmissionReviews + pendingWeeklyReviews + pendingTaskReviews

  const taskCompletionPercent =
    totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0
  const milestoneCompletionPercent =
    totalMilestones > 0 ? Math.round((completedMilestones / totalMilestones) * 100) : 0

  let overallProgressPercent = 0
  if (totalTasks > 0 && totalMilestones > 0) {
    overallProgressPercent = Math.round(taskCompletionPercent * 0.5 + milestoneCompletionPercent * 0.5)
  } else if (totalTasks > 0) {
    overallProgressPercent = taskCompletionPercent
  } else if (totalMilestones > 0) {
    overallProgressPercent = milestoneCompletionPercent
  }

  const upcomingDeadlines: IProjectProgressReport['upcomingDeadlines'] = []
  for (const t of tasks) {
    if (t.dueDate && t.status !== 'COMPLETED' && t.dueDate <= in7DaysIso) {
      upcomingDeadlines.push({
        kind: 'TASK',
        id: t.id,
        title: t.title,
        dueDate: t.dueDate,
        priority: t.priority,
        isOverdue: t.dueDate < todayIso,
      })
    }
  }
  for (const a of activities) {
    if (!isMilestoneCompleted(a) && a.deadline <= in30DaysIso) {
      upcomingDeadlines.push({
        kind: 'MILESTONE',
        id: a.activityId,
        title: a.title,
        dueDate: a.deadline,
        isOverdue: a.deadline < todayIso,
      })
    }
  }
  if (upcomingDeadlines.length === 0) {
    for (const a of activities) {
      if (!isMilestoneCompleted(a)) {
        upcomingDeadlines.push({
          kind: 'MILESTONE',
          id: a.activityId,
          title: a.title,
          dueDate: a.deadline,
          isOverdue: a.deadline < todayIso,
        })
      }
      if (upcomingDeadlines.length >= 2) break
    }
  }
  upcomingDeadlines.sort((a, b) => a.dueDate.localeCompare(b.dueDate))

  const healthReasons: string[] = []
  let health: ProjectHealthStatus = 'ON_TRACK'

  if (blockedTasks > 0) {
    health = 'BLOCKED'
    healthReasons.push(`${blockedTasks} task${blockedTasks > 1 ? 's are' : ' is'} currently BLOCKED.`)
  }
  if (overdueCriticalTasks > 0 || overdueMilestones >= 2 || overdueTasks >= 3) {
    if (health !== 'BLOCKED') health = 'AT_RISK'
    if (overdueCriticalTasks > 0) {
      healthReasons.push(`${overdueCriticalTasks} CRITICAL task${overdueCriticalTasks > 1 ? 's are' : ' is'} overdue.`)
    }
    if (overdueMilestones >= 2) {
      healthReasons.push(`${overdueMilestones} schedule milestones are past their deadline.`)
    }
    if (overdueTasks >= 3) {
      healthReasons.push(`${overdueTasks} tasks are past their due date.`)
    }
  } else if (overdueTasks > 0 || overdueMilestones > 0 || project.academicStatus === 'CHANGES_REQUESTED') {
    if (health === 'ON_TRACK') health = 'NEEDS_ATTENTION'
    if (overdueTasks > 0) {
      healthReasons.push(`${overdueTasks} task${overdueTasks > 1 ? 's are' : ' is'} overdue.`)
    }
    if (overdueMilestones > 0) {
      healthReasons.push(`${overdueMilestones} milestone${overdueMilestones > 1 ? 's are' : ' is'} overdue.`)
    }
    if (project.academicStatus === 'CHANGES_REQUESTED') {
      healthReasons.push('Faculty requested changes on the project proposal.')
    }
  }

  if (healthReasons.length === 0) {
    if (totalTasks === 0 && totalMilestones === 0) {
      healthReasons.push('Project workspace is ready; create initial tasks or initialize a schedule to begin tracking.')
    } else {
      healthReasons.push('No blocked tasks or overdue milestones; active work is progressing on schedule.')
    }
  }

  const status = project.academicStatus || project.reviewStatus || 'DRAFT'
  let recommendedNextAction = 'Keep updating task statuses and weekly progress reports.'
  if (status === 'DRAFT') {
    recommendedNextAction =
      'Complete your project scope and 4-member team invitations, then submit your proposal for faculty review.'
  } else if (status === 'SUBMITTED' || status === 'UNDER_REVIEW') {
    recommendedNextAction =
      'Proposal is under faculty guide review; draft initial tasks and architecture notes while awaiting approval.'
  } else if (status === 'REJECTED') {
    recommendedNextAction =
      'Review faculty rejection remarks in Project Registration and revise your proposal before resubmitting.'
  } else if (status === 'CHANGES_REQUESTED') {
    recommendedNextAction = 'Address faculty proposal feedback and resubmit in Project Registration.'
  } else if (status === 'APPROVED' && !schedule) {
    recommendedNextAction = 'Wait for your assigned faculty guide to initialize the official project schedule.'
  } else if (blockedTasks > 0) {
    recommendedNextAction = 'Resolve blocked tasks or discuss the blocker with your faculty guide in Discussions.'
  } else if (overdueTasks > 0 || overdueMilestones > 0) {
    recommendedNextAction = 'Prioritize overdue tasks and submit pending milestone deliverables.'
  } else if (totalTasks === 0) {
    recommendedNextAction = 'Break down your approved project scope into concrete tasks in the Tasks tab.'
  } else if (inReviewTasks > 0) {
    recommendedNextAction = 'Review tasks awaiting verification in In Review and mark verified criteria complete.'
  }

  return {
    taskCompletionPercent,
    milestoneCompletionPercent,
    overallProgressPercent,
    academicStatus: project.academicStatus || project.reviewStatus || 'DRAFT',
    totalTasks,
    completedTasks,
    inProgressTasks,
    inReviewTasks,
    todoTasks,
    backlogTasks,
    blockedTasks,
    overdueTasks,
    upcomingDeadlines: upcomingDeadlines.slice(0, 8),
    completedMilestones,
    totalMilestones,
    pendingReviews,
    health,
    healthReasons,
    recommendedNextAction,
  }
}
