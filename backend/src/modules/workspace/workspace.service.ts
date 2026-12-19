import type { AuthUser } from '../../middleware/auth.middleware.js'
import { ActivitySubmissionRepository } from '../activity-submissions/submission.model.js'
import { UserRepository } from '../auth/user.model.js'
import { FinalLifecycleRepository } from '../final-lifecycle/lifecycle.model.js'
import { academicNotificationService } from '../notifications/notification.service.js'
import { isValidAssignedFacultyId, proposalRepository } from '../proposals/proposal.model.js'
import { AuditLogRepository } from '../repository/auditLog.model.js'
import { ProjectRepository, type IProject } from '../repository/project.model.js'
import { ProjectScheduleRepository } from '../schedules/schedule.model.js'
import type { IScheduledActivity } from '../schedules/schedule.types.js'
import { ProjectTeamRepository } from '../teams/team.model.js'
import type { IProjectTeam } from '../teams/team.types.js'
import { WeeklyReportRepository } from '../weekly-reports/weeklyReport.model.js'
import { ProjectDiscussionRepository } from './projectDiscussion.model.js'
import { ProjectTaskRepository } from './projectTask.model.js'
import { runWorkspaceAIMentor } from './workspace.ai.js'
import { getContextualSdlcConcepts } from './workspace.learning.js'
import { calculateProjectProgressAndHealth } from './workspace.progress.js'
import type {
  DiscussionThreadType,
  IAIMentorWorkspaceResponse,
  IProjectDiscussion,
  IProjectTask,
  ITaskAcceptanceCriterion,
  TaskPriority,
  TaskStatus,
} from './workspace.types.js'

function httpError(statusCode: number, code: string, message: string) {
  return Object.assign(new Error(message), { statusCode, code })
}

const ALLOWED_TASK_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  BACKLOG: ['BACKLOG', 'TODO', 'IN_PROGRESS', 'BLOCKED'],
  TODO: ['BACKLOG', 'TODO', 'IN_PROGRESS', 'BLOCKED'],
  IN_PROGRESS: ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'BLOCKED', 'COMPLETED'],
  IN_REVIEW: ['IN_PROGRESS', 'IN_REVIEW', 'BLOCKED', 'COMPLETED'],
  BLOCKED: ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'BLOCKED'],
  COMPLETED: ['IN_PROGRESS', 'COMPLETED'],
}

export class WorkspaceService {
  private async loadAuthorizedContext(actor: AuthUser, projectId: string) {
    const project = await ProjectRepository.findById(projectId)
    if (!project || project.sourceType !== 'STUDENT_SUBMISSION') {
      throw httpError(404, 'PROJECT_NOT_FOUND', 'Academic project workspace was not found.')
    }

    const team = project.teamId
      ? await ProjectTeamRepository.findById(project.teamId)
      : await ProjectTeamRepository.findByProjectId(project.id)

    if (actor.role === 'admin') {
      // Authorized
    } else if (actor.role === 'faculty') {
      const guideId = project.facultyGuide?.facultyId
      if (!isValidAssignedFacultyId(guideId) || guideId !== actor.id) {
        throw httpError(403, 'FORBIDDEN', 'You can only access workspaces for projects assigned to you.')
      }
    } else {
      const isOwner = project.uploadedBy === actor.id
      const isAcceptedMember =
        team?.members.some((m) => m.studentId === actor.id && m.invitationStatus === 'ACCEPTED') ||
        project.teamMembers.some((m) => m.studentId === actor.id)
      if (!isOwner && !isAcceptedMember) {
        throw httpError(403, 'FORBIDDEN', 'You do not have permission to access this project workspace.')
      }
    }

    const schedule = project.sourceScheduleId
      ? await ProjectScheduleRepository.findById(project.sourceScheduleId)
      : (await ProjectScheduleRepository.listAll()).find((s) => s.projectId === project.id) || null

    const [proposal, tasks, discussions, auditHistory, submissions, weeklyReports] =
      await Promise.all([
        project.proposalId ? proposalRepository.findById(project.proposalId) : Promise.resolve(null),
        ProjectTaskRepository.listByProject(project.id),
        ProjectDiscussionRepository.listByProject(project.id),
        AuditLogRepository.findByProject(project.id),
        schedule ? ActivitySubmissionRepository.listBySchedule(schedule.id) : Promise.resolve([]),
        schedule ? WeeklyReportRepository.listBySchedule(schedule.id) : Promise.resolve([]),
      ])

    const progress = calculateProjectProgressAndHealth({
      project,
      tasks,
      schedule,
      submissions,
      weeklyReports,
    })

    return {
      project,
      proposal,
      team,
      schedule,
      tasks,
      discussions,
      auditHistory,
      submissions,
      weeklyReports,
      progress,
    }
  }

  private getAcceptedMemberIds(project: IProject, team: IProjectTeam | null): Set<string> {
    const ids = new Set<string>([project.uploadedBy])
    if (team) {
      for (const m of team.members) {
        if (m.invitationStatus === 'ACCEPTED') ids.add(m.studentId)
      }
    } else {
      for (const m of project.teamMembers) {
        if (m.studentId) ids.add(m.studentId)
      }
    }
    return ids
  }

  async listAccessibleWorkspaces(actor: AuthUser) {
    let projects: IProject[] = []
    if (actor.role === 'admin') {
      projects = await ProjectRepository.listAllRegistrations()
    } else if (actor.role === 'faculty') {
      const all = await ProjectRepository.listAllRegistrations()
      projects = all.filter(
        (p) =>
          isValidAssignedFacultyId(p.facultyGuide?.facultyId) &&
          p.facultyGuide.facultyId === actor.id &&
          p.reviewStatus !== 'DRAFT'
      )
    } else {
      const [direct, teams] = await Promise.all([
        ProjectRepository.listStudentProjects(actor.id),
        ProjectTeamRepository.listForStudent(actor.id),
      ])
      const map = new Map<string, IProject>()
      for (const p of direct) map.set(p.id, p)
      for (const t of teams) {
        const accepted = t.members.some(
          (m) => m.studentId === actor.id && m.invitationStatus === 'ACCEPTED'
        )
        if ((t.ownerId === actor.id || accepted) && !map.has(t.projectId)) {
          const p = await ProjectRepository.findById(t.projectId)
          if (p && p.sourceType === 'STUDENT_SUBMISSION') map.set(p.id, p)
        }
      }
      projects = Array.from(map.values())
    }

    const allSchedules = await ProjectScheduleRepository.listAll()
    return Promise.all(
      projects.map(async (project) => {
        const schedule = project.sourceScheduleId
          ? allSchedules.find((s) => s.id === project.sourceScheduleId) || null
          : allSchedules.find((s) => s.projectId === project.id) || null
        const [tasks, submissions, weeklyReports] = await Promise.all([
          ProjectTaskRepository.listByProject(project.id),
          schedule ? ActivitySubmissionRepository.listBySchedule(schedule.id) : Promise.resolve([]),
          schedule ? WeeklyReportRepository.listBySchedule(schedule.id) : Promise.resolve([]),
        ])
        const progress = calculateProjectProgressAndHealth({
          project,
          tasks,
          schedule,
          submissions,
          weeklyReports,
        })
        return {
          projectId: project.id,
          title: project.title,
          projectType: project.projectType || 'MINI_PROJECT',
          academicStatus: progress.academicStatus,
          publicationStatus: project.publicationStatus || 'NOT_PUBLISHED',
          facultyGuideName: project.facultyGuide?.name || 'Unassigned',
          scheduleId: schedule?.id || null,
          progress,
        }
      })
    )
  }

  async getRoleDashboard(actor: AuthUser) {
    const [actorRecord, workspaces, notifResult, unreadNotifications, studentTeams, allSchedules] =
      await Promise.all([
        UserRepository.findById(actor.id),
        this.listAccessibleWorkspaces(actor),
        academicNotificationService.listNotifications(actor, { page: 1, limit: 6 }),
        academicNotificationService.getUnreadCount(actor),
        actor.role === 'student'
          ? ProjectTeamRepository.listForStudent(actor.id)
          : Promise.resolve([]),
        ProjectScheduleRepository.listAll(),
      ])

    const activeStatuses = new Set(['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'IN_PROGRESS'])
    const scheduleIds = workspaces
      .map((w) => w.scheduleId)
      .filter((id): id is string => Boolean(id))

    const [lifecycles, allSubmissions] = await Promise.all([
      scheduleIds.length > 0
        ? FinalLifecycleRepository.listByScheduleIds(scheduleIds)
        : Promise.resolve([]),
      actor.role === 'faculty' || actor.role === 'admin'
        ? ActivitySubmissionRepository.listBySchedules(scheduleIds)
        : Promise.resolve([]),
    ])

    const lifecycleBySchedule = new Map(lifecycles.map((l) => [l.scheduleId, l]))

    const pendingInvitations: Array<{
      teamId: string
      teamName: string
      projectId: string
      projectTitle: string
      invitedAt?: Date
      maxMembers: number
      acceptedCount: number
    }> = []

    if (actor.role === 'student') {
      const pendingTeams = studentTeams.filter((team) =>
        team.members.some(
          (m) => m.studentId === actor.id && m.invitationStatus === 'PENDING'
        )
      )
      const invitedProjects = await Promise.all(
        pendingTeams.map((team) => ProjectRepository.findById(team.projectId))
      )
      pendingTeams.forEach((team, idx) => {
        const proj = invitedProjects[idx]
        pendingInvitations.push({
          teamId: team.id,
          teamName: team.name,
          projectId: team.projectId,
          projectTitle: proj?.title || 'Academic Project',
          invitedAt: team.members.find((m) => m.studentId === actor.id)?.invitedAt,
          maxMembers: team.maxMembers,
          acceptedCount: team.members.filter((m) => m.invitationStatus === 'ACCEPTED').length,
        })
      })
    }

    const pendingReviewQueue: Array<{
      kind: 'PROPOSAL_REVIEW' | 'SCHEDULE_INIT' | 'ACTIVITY_SUBMISSION' | 'FINAL_REVIEW'
      projectId: string
      title: string
      subtitle: string
      to: string
      priority: 'HIGH' | 'MEDIUM'
      status: string
    }> = []

    if (actor.role === 'faculty' || actor.role === 'admin') {
      const projectById = new Map(workspaces.map((w) => [w.projectId, w]))

      for (const w of workspaces) {
        if (w.academicStatus === 'SUBMITTED' || w.academicStatus === 'UNDER_REVIEW') {
          pendingReviewQueue.push({
            kind: 'PROPOSAL_REVIEW',
            projectId: w.projectId,
            title: w.title,
            subtitle: `Project proposal awaiting guide decision (${w.academicStatus.replaceAll('_', ' ')})`,
            to: '/faculty-review',
            priority: 'HIGH',
            status: w.academicStatus,
          })
        } else if (w.academicStatus === 'APPROVED' && !w.scheduleId) {
          pendingReviewQueue.push({
            kind: 'SCHEDULE_INIT',
            projectId: w.projectId,
            title: w.title,
            subtitle: 'Proposal approved — initialize academic schedule & milestones',
            to: '/academic-schedule',
            priority: 'MEDIUM',
            status: 'NEEDS_SCHEDULE',
          })
        }
        if (w.scheduleId) {
          const lc = lifecycleBySchedule.get(w.scheduleId)
          if (lc && lc.status === 'FINAL_REVIEW_PENDING') {
            pendingReviewQueue.push({
              kind: 'FINAL_REVIEW',
              projectId: w.projectId,
              title: w.title,
              subtitle: 'Final submission ready for faculty completion review',
              to: `/faculty-final-review/${w.scheduleId}`,
              priority: 'HIGH',
              status: lc.status,
            })
          }
        }
      }

      for (const sub of allSubmissions) {
        if (sub.status === 'SUBMITTED' || sub.status === 'RESUBMITTED') {
          const proj = projectById.get(sub.projectId)
          pendingReviewQueue.push({
            kind: 'ACTIVITY_SUBMISSION',
            projectId: sub.projectId,
            title: `${proj?.title || 'Project'} · ${sub.activityTitle}`,
            subtitle: `Submitted by ${sub.lastSubmittedByStudentName}`,
            to: `/faculty-review/submissions/${sub.id}`,
            priority: sub.isLate ? 'HIGH' : 'MEDIUM',
            status: sub.status,
          })
        }
      }
    }

    const upcomingDeadlines = workspaces
      .flatMap((w) =>
        w.progress.upcomingDeadlines.map((d) => ({
          projectId: w.projectId,
          projectTitle: w.title,
          scheduleId: w.scheduleId,
          kind: d.kind,
          id: d.id,
          title: d.title,
          dueDate: d.dueDate,
          priority: d.priority,
          isOverdue: d.isOverdue,
          to:
            d.kind === 'MILESTONE' && w.scheduleId
              ? `/activity-tracker/${w.scheduleId}/activities/${d.id}`
              : `/workspace/${w.projectId}`,
        }))
      )
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 8)

    let adminSummary:
      | {
          totalUsers: number
          studentsCount: number
          facultyCount: number
          totalRegistrations: number
          unassignedGuideCount: number
          pendingApprovalsCount: number
          approvedAwaitingScheduleCount: number
        }
      | undefined

    if (actor.role === 'admin') {
      const [allUsers, allRegs] = await Promise.all([
        UserRepository.listAll(),
        ProjectRepository.listAllRegistrations(),
      ])
      const scheduleProjectIds = new Set(allSchedules.map((s) => s.projectId))
      const unassignedGuideCount = allRegs.filter(
        (p) => !isValidAssignedFacultyId(p.facultyGuide?.facultyId)
      ).length
      const pendingApprovalsCount = allRegs.filter(
        (p) =>
          p.academicStatus === 'SUBMITTED' ||
          p.academicStatus === 'UNDER_REVIEW' ||
          p.reviewStatus === 'SUBMITTED' ||
          p.reviewStatus === 'UNDER_REVIEW'
      ).length
      const approvedAwaitingScheduleCount = allRegs.filter(
        (p) =>
          (p.academicStatus === 'APPROVED' || p.reviewStatus === 'APPROVED') &&
          !p.sourceScheduleId &&
          !scheduleProjectIds.has(p.id)
      ).length

      adminSummary = {
        totalUsers: allUsers.length,
        studentsCount: allUsers.filter((u) => u.role === 'student').length,
        facultyCount: allUsers.filter((u) => u.role === 'faculty').length,
        totalRegistrations: allRegs.length,
        unassignedGuideCount,
        pendingApprovalsCount,
        approvedAwaitingScheduleCount,
      }
    }

    const totalTasks = workspaces.reduce((sum, w) => sum + w.progress.totalTasks, 0)
    const completedTasks = workspaces.reduce((sum, w) => sum + w.progress.completedTasks, 0)
    const overdueItems = workspaces.reduce((sum, w) => sum + w.progress.overdueTasks, 0)
    const pendingReviews =
      actor.role === 'faculty' || actor.role === 'admin'
        ? pendingReviewQueue.length
        : workspaces.reduce((sum, w) => sum + w.progress.pendingReviews, 0) +
          pendingInvitations.length

    return {
      user: {
        id: actor.id,
        fullName: actor.fullName,
        email: actor.email,
        role: actor.role,
        department: actorRecord?.department,
      },
      metrics: {
        totalProjects: workspaces.length,
        activeProjects: workspaces.filter((w) => activeStatuses.has(w.academicStatus)).length,
        totalTasks,
        completedTasks,
        overdueItems,
        pendingReviews,
        unreadNotifications,
      },
      projects: workspaces,
      pendingInvitations,
      pendingReviewQueue: pendingReviewQueue.slice(0, 12),
      upcomingDeadlines,
      recentNotifications: notifResult.items,
      adminSummary,
    }
  }

  async getWorkspaceBundle(actor: AuthUser, projectId: string) {
    const ctx = await this.loadAuthorizedContext(actor, projectId)
    const learningConcepts = getContextualSdlcConcepts(ctx.project)
    return {
      ...ctx,
      learningConcepts,
    }
  }

  async createTask(
    actor: AuthUser,
    projectId: string,
    input: {
      title: string
      description?: string
      milestoneActivityId?: string
      assignedTo?: string[]
      priority?: TaskPriority
      status?: TaskStatus
      startDate?: string
      dueDate?: string
      estimatedHours?: number
      dependencies?: string[]
      acceptanceCriteria?: Array<{ text: string; met?: boolean }>
      links?: Array<{ label: string; url: string }>
    }
  ): Promise<IProjectTask> {
    const ctx = await this.loadAuthorizedContext(actor, projectId)
    const allowedMembers = this.getAcceptedMemberIds(ctx.project, ctx.team)
    const assignedTo = Array.from(new Set(input.assignedTo || []))
    for (const assigneeId of assignedTo) {
      if (!allowedMembers.has(assigneeId)) {
        throw httpError(
          400,
          'INVALID_ASSIGNEE',
          'Tasks can only be assigned to accepted members of this project team.'
        )
      }
    }

    const initialStatus: TaskStatus = input.status || 'TODO'
    if (initialStatus === 'COMPLETED' || initialStatus === 'BLOCKED') {
      throw httpError(
        400,
        'INVALID_INITIAL_STATUS',
        'New tasks cannot start directly in COMPLETED or BLOCKED status.'
      )
    }

    const criteria: ITaskAcceptanceCriterion[] = (input.acceptanceCriteria || []).map((c, idx) => ({
      id: `crit-${Date.now()}-${idx}`,
      text: c.text.trim(),
      met: Boolean(c.met),
    }))

    const task = await ProjectTaskRepository.create({
      projectId: ctx.project.id,
      milestoneActivityId: input.milestoneActivityId,
      title: input.title.trim(),
      description: input.description?.trim() || '',
      assignedTo,
      createdBy: actor.id,
      priority: input.priority || 'MEDIUM',
      status: initialStatus,
      startDate: input.startDate,
      dueDate: input.dueDate,
      estimatedHours: input.estimatedHours,
      dependencies: input.dependencies || [],
      acceptanceCriteria: criteria,
      links: input.links || [],
      comments: [],
    })

    await AuditLogRepository.record({
      projectId: ctx.project.id,
      action: 'TASK_CREATED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName,
      newStatus: task.status,
      notes: `Created task "${task.title}" (${task.priority}).`,
    })

    if (assignedTo.length > 0) {
      await AuditLogRepository.record({
        projectId: ctx.project.id,
        action: 'TASK_ASSIGNED',
        actorId: actor.id,
        actorRole: actor.role,
        actorName: actor.fullName,
        notes: `Assigned "${task.title}" to ${assignedTo.length} team member(s).`,
      })
      const ts = Date.now()
      await Promise.all(
        assignedTo
          .filter((id) => id !== actor.id)
          .map((recipientId) =>
            academicNotificationService
              .dispatchAcademicNotification({
                recipientId,
                type: 'TASK_ASSIGNED',
                category: 'ACTIVITY',
                title: `Task Assigned: ${task.title}`,
                message: `${actor.fullName || 'Teammate'} assigned "${task.title}" to you in ${ctx.project.title}.`,
                actionUrl: `/workspace/${ctx.project.id}`,
                deduplicationKey: `taskassign:${task.id}:${recipientId}:${ts}`,
                projectId: ctx.project.id,
                projectTitle: ctx.project.title,
                entityType: 'SUBMISSION',
                entityId: task.id,
                data: { senderId: actor.id, senderName: actor.fullName },
              })
              .catch(() => {})
          )
      )
    }

    return task
  }

  async updateTask(
    actor: AuthUser,
    projectId: string,
    taskId: string,
    input: {
      title?: string
      description?: string
      milestoneActivityId?: string
      assignedTo?: string[]
      priority?: TaskPriority
      status?: TaskStatus
      blockedReason?: string
      startDate?: string
      dueDate?: string
      estimatedHours?: number
      actualHours?: number
      dependencies?: string[]
      acceptanceCriteria?: ITaskAcceptanceCriterion[]
      links?: Array<{ label: string; url: string }>
    }
  ): Promise<IProjectTask> {
    const ctx = await this.loadAuthorizedContext(actor, projectId)
    const existing = await ProjectTaskRepository.findById(taskId)
    if (!existing || existing.projectId !== ctx.project.id) {
      throw httpError(404, 'TASK_NOT_FOUND', 'Project task was not found.')
    }

    const patch: Partial<IProjectTask> = {}
    if (input.title !== undefined) patch.title = input.title.trim()
    if (input.description !== undefined) patch.description = input.description.trim()
    if (input.milestoneActivityId !== undefined) patch.milestoneActivityId = input.milestoneActivityId
    if (input.priority !== undefined) patch.priority = input.priority
    if (input.startDate !== undefined) patch.startDate = input.startDate
    if (input.dueDate !== undefined) patch.dueDate = input.dueDate
    if (input.estimatedHours !== undefined) patch.estimatedHours = input.estimatedHours
    if (input.actualHours !== undefined) patch.actualHours = input.actualHours
    if (input.dependencies !== undefined) patch.dependencies = input.dependencies
    if (input.acceptanceCriteria !== undefined) patch.acceptanceCriteria = input.acceptanceCriteria
    if (input.links !== undefined) patch.links = input.links

    if (input.assignedTo !== undefined) {
      const allowedMembers = this.getAcceptedMemberIds(ctx.project, ctx.team)
      const uniqueAssignees = Array.from(new Set(input.assignedTo))
      for (const assigneeId of uniqueAssignees) {
        if (!allowedMembers.has(assigneeId)) {
          throw httpError(
            400,
            'INVALID_ASSIGNEE',
            'Tasks can only be assigned to accepted members of this project team.'
          )
        }
      }
      patch.assignedTo = uniqueAssignees
    }

    const nextCriteria = patch.acceptanceCriteria ?? existing.acceptanceCriteria
    if (input.status !== undefined && input.status !== existing.status) {
      const allowedNext = ALLOWED_TASK_TRANSITIONS[existing.status] || []
      if (!allowedNext.includes(input.status)) {
        throw httpError(
          409,
          'INVALID_TASK_TRANSITION',
          `Cannot move task directly from ${existing.status} to ${input.status}.`
        )
      }
      if (input.status === 'BLOCKED') {
        const reason = (input.blockedReason ?? existing.blockedReason ?? '').trim()
        if (reason.length < 5) {
          throw httpError(
            400,
            'BLOCKED_REASON_REQUIRED',
            'Provide a clear blocker explanation (at least 5 characters) when marking a task BLOCKED.'
          )
        }
        patch.blockedReason = reason
      } else {
        patch.blockedReason = undefined
      }
      if (input.status === 'COMPLETED') {
        const unmet = nextCriteria.filter((c) => !c.met)
        if (unmet.length > 0) {
          throw httpError(
            409,
            'ACCEPTANCE_CRITERIA_UNMET',
            `${unmet.length} acceptance criterion/criteria must be checked before marking this task COMPLETED.`
          )
        }
        patch.completedAt = new Date()
      } else if (existing.status === 'COMPLETED') {
        patch.completedAt = undefined
      }
      patch.status = input.status
    } else if (input.blockedReason !== undefined) {
      patch.blockedReason = input.blockedReason.trim()
    }

    const updated = (await ProjectTaskRepository.update(existing.id, patch))!

    if (patch.status && patch.status !== existing.status) {
      const action =
        patch.status === 'BLOCKED'
          ? 'TASK_BLOCKED'
          : patch.status === 'COMPLETED'
          ? 'TASK_COMPLETED'
          : 'TASK_STATUS_CHANGED'
      await AuditLogRepository.record({
        projectId: ctx.project.id,
        action,
        actorId: actor.id,
        actorRole: actor.role,
        actorName: actor.fullName,
        previousStatus: existing.status,
        newStatus: patch.status,
        notes:
          patch.status === 'BLOCKED'
            ? `Task "${updated.title}" blocked: ${updated.blockedReason}`
            : `Task "${updated.title}" moved ${existing.status} -> ${patch.status}.`,
      })

      if (patch.status === 'BLOCKED' && isValidAssignedFacultyId(ctx.project.facultyGuide?.facultyId)) {
        await academicNotificationService
          .dispatchAcademicNotification({
            recipientId: ctx.project.facultyGuide.facultyId!,
            type: 'TASK_BLOCKED',
            category: 'ACTIVITY',
            title: `Blocker Reported: ${updated.title}`,
            message: `${actor.fullName || 'Team member'} marked "${updated.title}" as BLOCKED: ${updated.blockedReason}`,
            actionUrl: `/workspace/${ctx.project.id}`,
            deduplicationKey: `taskblock:${updated.id}:${Date.now()}`,
            projectId: ctx.project.id,
            projectTitle: ctx.project.title,
            entityType: 'SUBMISSION',
            entityId: updated.id,
            data: { senderId: actor.id, senderName: actor.fullName },
          })
          .catch(() => {})
      }
    }

    return updated
  }

  async addTaskComment(
    actor: AuthUser,
    projectId: string,
    taskId: string,
    input: { body: string; isCorrectionRequest?: boolean }
  ): Promise<IProjectTask> {
    const ctx = await this.loadAuthorizedContext(actor, projectId)
    const existing = await ProjectTaskRepository.findById(taskId)
    if (!existing || existing.projectId !== ctx.project.id) {
      throw httpError(404, 'TASK_NOT_FOUND', 'Project task was not found.')
    }

    const isCorrection = Boolean(input.isCorrectionRequest)
    if (isCorrection && actor.role !== 'faculty' && actor.role !== 'admin') {
      throw httpError(403, 'FORBIDDEN', 'Only assigned faculty or administrators can request task corrections.')
    }

    const nextComments = [
      ...existing.comments,
      {
        id: `tcmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        authorId: actor.id,
        authorName: actor.fullName || actor.email || actor.id,
        authorRole: actor.role,
        body: input.body.trim(),
        isCorrectionRequest: isCorrection,
        createdAt: new Date(),
      },
    ]

    const nextPatch: Partial<IProjectTask> = { comments: nextComments }
    if (isCorrection && (existing.status === 'IN_REVIEW' || existing.status === 'COMPLETED')) {
      nextPatch.status = 'IN_PROGRESS'
      nextPatch.completedAt = undefined
    }

    const updated = (await ProjectTaskRepository.update(existing.id, nextPatch))!
    await AuditLogRepository.record({
      projectId: ctx.project.id,
      action: 'TASK_COMMENTED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName,
      notes: isCorrection
        ? `Requested correction on task "${existing.title}".`
        : `Commented on task "${existing.title}".`,
    })

    if (isCorrection) {
      const targets = Array.from(new Set([ctx.project.uploadedBy, ...existing.assignedTo]))
      const ts = Date.now()
      await Promise.all(
        targets.map((recipientId) =>
          academicNotificationService
            .dispatchAcademicNotification({
              recipientId,
              type: 'TASK_CORRECTION_REQUESTED',
              category: 'REVIEW',
              title: `Correction Requested on Task: ${existing.title}`,
              message: `${actor.fullName || 'Faculty Guide'}: ${input.body.trim()}`,
              actionUrl: `/workspace/${ctx.project.id}`,
              deduplicationKey: `taskcorr:${existing.id}:${recipientId}:${ts}`,
              projectId: ctx.project.id,
              projectTitle: ctx.project.title,
              entityType: 'SUBMISSION',
              entityId: existing.id,
              data: { senderId: actor.id, senderName: actor.fullName },
            })
            .catch(() => {})
        )
      )
    }

    return updated
  }

  async configureMilestones(
    actor: AuthUser,
    projectId: string,
    activities: Array<{
      activityId?: string
      title: string
      description: string
      startDate: string
      deadline: string
      isMandatory: boolean
      requiredSubmissionDescription: string
    }>
  ) {
    if (actor.role !== 'faculty' && actor.role !== 'admin') {
      throw httpError(
        403,
        'FORBIDDEN',
        'Only the assigned faculty guide or an administrator can configure project milestones.'
      )
    }
    const ctx = await this.loadAuthorizedContext(actor, projectId)
    if (!ctx.schedule) {
      throw httpError(
        409,
        'SCHEDULE_NOT_INITIALIZED',
        'Initialize the official project schedule before configuring milestones.'
      )
    }

    const existingMap = new Map(ctx.schedule.activities.map((a) => [a.activityId, a]))
    const nextActivities: IScheduledActivity[] = activities.map((item, idx) => {
      const existing = item.activityId ? existingMap.get(item.activityId) : undefined
      return {
        activityId: existing?.activityId || item.activityId || `ms-${Date.now()}-${idx + 1}`,
        sequenceNumber: idx + 1,
        title: item.title.trim(),
        description: item.description.trim(),
        startDate: item.startDate,
        deadline: item.deadline,
        isMandatory: item.isMandatory,
        requiredSubmissionDescription: item.requiredSubmissionDescription.trim(),
        acceptedEvidenceFormats: existing?.acceptedEvidenceFormats || ['PDF_DOCUMENT', 'REPOSITORY_LINK'],
        weeklyUpdateRequired: existing?.weeklyUpdateRequired ?? true,
        studentUpdateInstructions:
          existing?.studentUpdateInstructions || 'Submit evidence and progress notes for this milestone.',
        submissionMode: existing?.submissionMode || 'TEAM_SHARED',
        activityStatus: existing?.activityStatus || 'NOT_STARTED',
        facultyReviewStatus: existing?.facultyReviewStatus || 'NOT_REVIEWED',
      }
    })

    const updatedSchedule = await ProjectScheduleRepository.update(ctx.schedule.id, {
      activities: nextActivities,
    })

    await AuditLogRepository.record({
      projectId: ctx.project.id,
      action: 'MILESTONE_CONFIGURED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName,
      notes: `Configured ${nextActivities.length} project milestone(s) on schedule "${ctx.schedule.templateName}".`,
    })

    return updatedSchedule
  }

  async createDiscussion(
    actor: AuthUser,
    projectId: string,
    input: {
      threadType?: DiscussionThreadType
      title: string
      body: string
      taskId?: string
      milestoneActivityId?: string
      isPinned?: boolean
    }
  ): Promise<IProjectDiscussion> {
    const ctx = await this.loadAuthorizedContext(actor, projectId)
    const threadType = input.threadType || 'GENERAL'
    if (threadType === 'ANNOUNCEMENT' && actor.role !== 'faculty' && actor.role !== 'admin') {
      throw httpError(403, 'FORBIDDEN', 'Only assigned faculty or administrators can post announcements.')
    }

    const thread = await ProjectDiscussionRepository.create({
      projectId: ctx.project.id,
      threadType,
      title: input.title.trim(),
      body: input.body.trim(),
      taskId: input.taskId,
      milestoneActivityId: input.milestoneActivityId,
      authorId: actor.id,
      authorName: actor.fullName || actor.email || actor.id,
      authorRole: actor.role,
      isPinned: Boolean(input.isPinned && (actor.role === 'faculty' || actor.role === 'admin')),
      readBy: [actor.id],
      replies: [],
    })

    await AuditLogRepository.record({
      projectId: ctx.project.id,
      action: 'DISCUSSION_CREATED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName,
      notes: `Started ${thread.threadType.toLowerCase()} discussion "${thread.title}".`,
    })

    const teamRecipients = Array.from(this.getAcceptedMemberIds(ctx.project, ctx.team))
    if (isValidAssignedFacultyId(ctx.project.facultyGuide?.facultyId)) {
      teamRecipients.push(ctx.project.facultyGuide.facultyId!)
    }
    const recipients = Array.from(new Set(teamRecipients)).filter((id) => id !== actor.id)
    const ts = Date.now()
    await Promise.all(
      recipients.map((recipientId) =>
        academicNotificationService
          .dispatchAcademicNotification({
            recipientId,
            type:
              threadType === 'ANNOUNCEMENT' ? 'DISCUSSION_ANNOUNCEMENT' : 'DISCUSSION_REPLY_RECEIVED',
            category: 'ACTIVITY',
            title:
              threadType === 'ANNOUNCEMENT'
                ? `Announcement: ${thread.title}`
                : `New Discussion: ${thread.title}`,
            message: `${actor.fullName || actor.role} posted in ${ctx.project.title}.`,
            actionUrl: `/workspace/${ctx.project.id}`,
            deduplicationKey: `disc:${thread.id}:${recipientId}:${ts}`,
            projectId: ctx.project.id,
            projectTitle: ctx.project.title,
            entityType: 'SUBMISSION',
            entityId: thread.id,
            data: { senderId: actor.id, senderName: actor.fullName },
          })
          .catch(() => {})
      )
    )

    return thread
  }

  async replyToDiscussion(
    actor: AuthUser,
    projectId: string,
    threadId: string,
    body: string
  ): Promise<IProjectDiscussion> {
    const ctx = await this.loadAuthorizedContext(actor, projectId)
    const thread = await ProjectDiscussionRepository.findById(threadId)
    if (!thread || thread.projectId !== ctx.project.id) {
      throw httpError(404, 'DISCUSSION_NOT_FOUND', 'Discussion thread was not found.')
    }

    const nextReplies = [
      ...thread.replies,
      {
        id: `rep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        authorId: actor.id,
        authorName: actor.fullName || actor.email || actor.id,
        authorRole: actor.role,
        body: body.trim(),
        createdAt: new Date(),
      },
    ]

    const readBy = Array.from(new Set([...thread.readBy, actor.id]))
    const updated = (await ProjectDiscussionRepository.update(thread.id, {
      replies: nextReplies,
      readBy,
    }))!

    await AuditLogRepository.record({
      projectId: ctx.project.id,
      action: 'DISCUSSION_REPLIED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName,
      notes: `Replied to discussion "${thread.title}".`,
    })

    return updated
  }

  async markDiscussionRead(
    actor: AuthUser,
    projectId: string,
    threadId: string
  ): Promise<IProjectDiscussion> {
    const ctx = await this.loadAuthorizedContext(actor, projectId)
    const thread = await ProjectDiscussionRepository.findById(threadId)
    if (!thread || thread.projectId !== ctx.project.id) {
      throw httpError(404, 'DISCUSSION_NOT_FOUND', 'Discussion thread was not found.')
    }
    const readBy = Array.from(new Set([...thread.readBy, actor.id]))
    return (await ProjectDiscussionRepository.update(thread.id, { readBy }))!
  }

  async askProjectAIMentor(
    actor: AuthUser,
    projectId: string,
    input: {
      mode: IAIMentorWorkspaceResponse['mode']
      prompt?: string
      taskId?: string
    }
  ): Promise<IAIMentorWorkspaceResponse> {
    const ctx = await this.loadAuthorizedContext(actor, projectId)
    const taskToBreakDown = input.taskId
      ? ctx.tasks.find((t: IProjectTask) => t.id === input.taskId) || null
      : null

    return runWorkspaceAIMentor({
      ctx,
      mode: input.mode,
      prompt: input.prompt,
      taskToBreakDown,
      actorId: actor.id,
    })
  }

  async updateDevelopmentLinks(
    actor: AuthUser,
    projectId: string,
    input: {
      githubUrl?: string
      demoUrl?: string
      backendDeploymentUrl?: string
      documentationUrl?: string
    }
  ): Promise<IProject> {
    const ctx = await this.loadAuthorizedContext(actor, projectId)
    const patch: Partial<IProject> = {}
    if (input.githubUrl !== undefined) patch.githubUrl = input.githubUrl.trim() || undefined
    if (input.demoUrl !== undefined) patch.demoUrl = input.demoUrl.trim() || undefined
    if (input.backendDeploymentUrl !== undefined) {
      patch.backendDeploymentUrl = input.backendDeploymentUrl.trim() || undefined
    }
    if (input.documentationUrl !== undefined) {
      patch.documentationUrl = input.documentationUrl.trim() || undefined
    }

    const updated = (await ProjectRepository.update(ctx.project.id, patch)) || ctx.project

    await AuditLogRepository.record({
      projectId: ctx.project.id,
      action: 'DEVELOPMENT_LINKS_UPDATED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName,
      notes: 'Updated workspace GitHub repository or deployment URLs.',
    })

    return updated
  }
}

export const workspaceService = new WorkspaceService()
