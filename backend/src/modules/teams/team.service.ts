import type { AuthUser } from '../../middleware/auth.middleware.js'
import { assertStudentProjectEligibility, UserRepository } from '../auth/user.model.js'
import { academicNotificationService } from '../notifications/notification.service.js'
import { proposalRepository } from '../proposals/proposal.model.js'
import { AuditLogRepository } from '../repository/auditLog.model.js'
import { ProjectRepository } from '../repository/project.model.js'
import { ProjectTeamRepository } from './team.model.js'
import type { IProjectTeam, ITeamMemberEntry } from './team.types.js'

export const DEFAULT_MAX_TEAM_SIZE = 4
export const MAX_CONFIGURABLE_TEAM_SIZE = 8

function httpError(statusCode: number, code: string, message: string) {
  return Object.assign(new Error(message), { statusCode, code })
}

export class TeamService {
  private async syncProjectAndProposalTeam(team: IProjectTeam): Promise<void> {
    const acceptedMembers = team.members
      .filter((m) => m.invitationStatus === 'ACCEPTED')
      .map((m) => ({
        studentId: m.studentId,
        name: m.fullName,
        role: m.role === 'LEADER' ? 'Team Leader' : 'Team Member',
        department: m.department,
        isLeader: m.role === 'LEADER',
      }))

    const project = await ProjectRepository.findById(team.projectId)
    if (project) {
      await ProjectRepository.update(project.id, {
        teamId: team.id,
        teamMembers: acceptedMembers,
      })
      if (project.proposalId) {
        const prop = await proposalRepository.findById(project.proposalId)
        if (prop) {
          prop.teamId = team.id
          await proposalRepository.save(prop)
        }
      }
    }
  }

  private assertCanReadTeam(actor: AuthUser, team: IProjectTeam): void {
    if (actor.role === 'admin') return
    if (actor.role === 'faculty') {
      if (team.facultyGuideId === actor.id) return
      throw httpError(403, 'FORBIDDEN', 'You can only view teams for projects assigned to you.')
    }
    const isMemberOrInvitee =
      team.ownerId === actor.id ||
      team.members.some(
        (m) =>
          m.studentId === actor.id &&
          (m.invitationStatus === 'ACCEPTED' || m.invitationStatus === 'PENDING')
      )
    if (!isMemberOrInvitee) {
      throw httpError(403, 'FORBIDDEN', 'You are not a member or invitee of this project team.')
    }
  }

  private assertTeamEditable(actor: AuthUser, team: IProjectTeam, projectReviewStatus?: string): void {
    if (actor.role === 'admin') return
    if (team.status !== 'ACTIVE') {
      throw httpError(
        409,
        'TEAM_LOCKED',
        'Team membership is locked because the project has been approved or scheduled.'
      )
    }
    if (projectReviewStatus === 'APPROVED') {
      throw httpError(
        409,
        'TEAM_LOCKED',
        'Team membership cannot be modified after project approval without administrator approval.'
      )
    }
  }

  async createTeam(
    actor: AuthUser,
    input: { projectId: string; name: string; maxMembers?: number }
  ): Promise<IProjectTeam> {
    if (actor.role !== 'student') {
      throw httpError(403, 'FORBIDDEN', 'Only registered students can create project teams.')
    }

    const ownerUser = await UserRepository.findById(actor.id)
    if (!ownerUser || !ownerUser.isActive) {
      throw httpError(403, 'ACCOUNT_INACTIVE', 'Your student account must be active to create a team.')
    }
    assertStudentProjectEligibility(ownerUser)

    const project = await ProjectRepository.findById(input.projectId)
    if (!project || project.sourceType !== 'STUDENT_SUBMISSION') {
      throw httpError(404, 'PROJECT_NOT_FOUND', 'Active student project registration was not found.')
    }
    if (project.uploadedBy !== actor.id) {
      throw httpError(
        403,
        'FORBIDDEN',
        'Only the project registration owner can initialize a team for this project.'
      )
    }

    const existing = await ProjectTeamRepository.findByProjectId(project.id)
    if (existing) {
      throw httpError(409, 'TEAM_ALREADY_EXISTS', 'An active team already exists for this project.')
    }

    const maxMembers = input.maxMembers ?? DEFAULT_MAX_TEAM_SIZE
    if (maxMembers < 1 || maxMembers > MAX_CONFIGURABLE_TEAM_SIZE) {
      throw httpError(
        400,
        'INVALID_TEAM_SIZE',
        `Team size limit must be between 1 and ${MAX_CONFIGURABLE_TEAM_SIZE}.`
      )
    }

    const leaderEntry: ITeamMemberEntry = {
      studentId: ownerUser.id,
      fullName: ownerUser.fullName,
      email: ownerUser.email,
      usnOrEmployeeId: ownerUser.usnOrEmployeeId,
      department: ownerUser.department,
      role: 'LEADER',
      invitationStatus: 'ACCEPTED',
      invitedBy: ownerUser.id,
      invitedAt: new Date(),
      respondedAt: new Date(),
    }

    const team = await ProjectTeamRepository.create({
      name: input.name.trim(),
      projectId: project.id,
      ownerId: ownerUser.id,
      facultyGuideId: project.facultyGuide?.facultyId,
      facultyGuideName: project.facultyGuide?.name,
      maxMembers,
      status: project.reviewStatus === 'APPROVED' ? 'LOCKED' : 'ACTIVE',
      members: [leaderEntry],
    })

    await this.syncProjectAndProposalTeam(team)

    await AuditLogRepository.record({
      projectId: project.id,
      action: 'TEAM_CREATED',
      actorId: ownerUser.id,
      actorRole: actor.role,
      actorName: ownerUser.fullName,
      newStatus: team.status,
      notes: `Created project team "${team.name}" (max ${team.maxMembers} members).`,
    })

    return team
  }

  async listTeams(actor: AuthUser): Promise<IProjectTeam[]> {
    if (actor.role === 'admin') {
      return ProjectTeamRepository.listAll()
    }
    if (actor.role === 'faculty') {
      return ProjectTeamRepository.listForFaculty(actor.id)
    }
    const teams = await ProjectTeamRepository.listForStudent(actor.id)
    return teams.filter(
      (t) =>
        t.ownerId === actor.id ||
        t.members.some(
          (m) =>
            m.studentId === actor.id &&
            (m.invitationStatus === 'ACCEPTED' || m.invitationStatus === 'PENDING')
        )
    )
  }

  async getTeamById(actor: AuthUser, teamId: string): Promise<IProjectTeam> {
    const team = await ProjectTeamRepository.findById(teamId)
    if (!team) {
      throw httpError(404, 'TEAM_NOT_FOUND', 'Project team was not found.')
    }
    this.assertCanReadTeam(actor, team)
    return team
  }

  async getTeamByProjectId(actor: AuthUser, projectId: string): Promise<IProjectTeam | null> {
    const team = await ProjectTeamRepository.findByProjectId(projectId)
    if (!team) return null
    this.assertCanReadTeam(actor, team)
    return team
  }

  async inviteStudent(
    actor: AuthUser,
    teamId: string,
    identifier: string
  ): Promise<IProjectTeam> {
    const team = await ProjectTeamRepository.findById(teamId)
    if (!team) {
      throw httpError(404, 'TEAM_NOT_FOUND', 'Project team was not found.')
    }
    if (actor.role !== 'admin' && team.ownerId !== actor.id) {
      throw httpError(403, 'FORBIDDEN', 'Only the team owner can invite students to this team.')
    }

    const project = await ProjectRepository.findById(team.projectId)
    this.assertTeamEditable(actor, team, project?.reviewStatus)

    const invitee = await UserRepository.findStudentByIdentifier(identifier)
    if (!invitee || !invitee.isActive) {
      throw httpError(
        404,
        'STUDENT_NOT_FOUND',
        'No active student account matched the provided email, USN, or student ID.'
      )
    }
    if (invitee.id === team.ownerId) {
      throw httpError(400, 'SELF_INVITE', 'You are already the leader of this project team.')
    }

    const existingMember = team.members.find((m) => m.studentId === invitee.id)
    if (existingMember) {
      if (existingMember.invitationStatus === 'ACCEPTED') {
        throw httpError(409, 'DUPLICATE_MEMBER', `${invitee.fullName} is already an accepted team member.`)
      }
      if (existingMember.invitationStatus === 'PENDING') {
        throw httpError(409, 'INVITE_ALREADY_PENDING', `${invitee.fullName} already has a pending invitation.`)
      }
    }

    const reservedSeats = team.members.filter(
      (m) => m.invitationStatus === 'ACCEPTED' || m.invitationStatus === 'PENDING'
    ).length
    if (reservedSeats >= team.maxMembers) {
      throw httpError(
        409,
        'TEAM_CAPACITY_REACHED',
        `Team capacity limit (${team.maxMembers}) has been reached including pending invitations.`
      )
    }

    const now = new Date()
    const nextEntry: ITeamMemberEntry = {
      studentId: invitee.id,
      fullName: invitee.fullName,
      email: invitee.email,
      usnOrEmployeeId: invitee.usnOrEmployeeId,
      department: invitee.department,
      role: 'MEMBER',
      invitationStatus: 'PENDING',
      invitedBy: actor.id,
      invitedAt: now,
    }

    const nextMembers = existingMember
      ? team.members.map((m) => (m.studentId === invitee.id ? nextEntry : m))
      : [...team.members, nextEntry]

    const updated = (await ProjectTeamRepository.update(team.id, { members: nextMembers }))!

    await AuditLogRepository.record({
      projectId: team.projectId,
      action: 'TEAM_MEMBER_INVITED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName,
      notes: `Invited ${invitee.fullName} (${invitee.email}) to team "${team.name}".`,
    })

    await academicNotificationService
      .dispatchAcademicNotification({
        recipientId: invitee.id,
        type: 'TEAM_INVITATION_RECEIVED',
        category: 'SUBMISSION',
        title: `Team Invitation: ${team.name}`,
        message: `${actor.fullName || 'A project owner'} invited you to join "${team.name}" for "${project?.title || 'a project registration'}".`,
        actionUrl: '/project-registration',
        deduplicationKey: `teaminv:${team.id}:${invitee.id}:${now.getTime()}`,
        projectId: team.projectId,
        projectTitle: project?.title,
        entityType: 'SUBMISSION',
        entityId: team.id,
        data: { senderId: actor.id, senderName: actor.fullName },
      })
      .catch(() => {})

    return updated
  }

  async respondToInvitation(
    actor: AuthUser,
    teamId: string,
    decision: 'ACCEPT' | 'REJECT'
  ): Promise<IProjectTeam> {
    if (actor.role !== 'student') {
      throw httpError(403, 'FORBIDDEN', 'Only invited student accounts can respond to team invitations.')
    }

    const team = await ProjectTeamRepository.findById(teamId)
    if (!team) {
      throw httpError(404, 'TEAM_NOT_FOUND', 'Project team was not found.')
    }

    const entry = team.members.find((m) => m.studentId === actor.id)
    if (!entry || entry.invitationStatus !== 'PENDING') {
      throw httpError(403, 'NO_PENDING_INVITATION', 'You do not have a pending invitation for this team.')
    }

    const project = await ProjectRepository.findById(team.projectId)
    let responderUsn: string | undefined
    let responderDept: string | undefined
    if (decision === 'ACCEPT') {
      const responder = await UserRepository.findById(actor.id)
      assertStudentProjectEligibility(responder)
      responderUsn = responder?.usnOrEmployeeId
      responderDept = responder?.department
      this.assertTeamEditable(actor, team, project?.reviewStatus)
      const acceptedCount = team.members.filter((m) => m.invitationStatus === 'ACCEPTED').length
      if (acceptedCount >= team.maxMembers) {
        throw httpError(
          409,
          'TEAM_CAPACITY_REACHED',
          `Team "${team.name}" has already reached its maximum size (${team.maxMembers}).`
        )
      }
    }

    const now = new Date()
    const nextStatus = decision === 'ACCEPT' ? 'ACCEPTED' : 'REJECTED'
    const nextMembers = team.members.map((m) =>
      m.studentId === actor.id
        ? {
            ...m,
            usnOrEmployeeId: decision === 'ACCEPT' ? responderUsn ?? m.usnOrEmployeeId : m.usnOrEmployeeId,
            department: decision === 'ACCEPT' ? responderDept ?? m.department : m.department,
            invitationStatus: nextStatus as any,
            respondedAt: now,
          }
        : m
    )

    const updated = (await ProjectTeamRepository.update(team.id, { members: nextMembers }))!
    await this.syncProjectAndProposalTeam(updated)

    await AuditLogRepository.record({
      projectId: team.projectId,
      action: 'TEAM_INVITATION_RESPONDED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName,
      previousStatus: 'PENDING',
      newStatus: nextStatus,
      notes: `${actor.fullName || actor.email} ${decision === 'ACCEPT' ? 'accepted' : 'rejected'} team invitation for "${team.name}".`,
    })

    await academicNotificationService
      .dispatchAcademicNotification({
        recipientId: team.ownerId,
        type: decision === 'ACCEPT' ? 'TEAM_INVITATION_ACCEPTED' : 'TEAM_INVITATION_REJECTED',
        category: 'SUBMISSION',
        title: `Team Invitation ${decision === 'ACCEPT' ? 'Accepted' : 'Declined'}: ${team.name}`,
        message: `${actor.fullName || actor.email} ${decision === 'ACCEPT' ? 'joined' : 'declined'} "${team.name}".`,
        actionUrl: '/project-registration',
        deduplicationKey: `teamresp:${team.id}:${actor.id}:${nextStatus}:${now.getTime()}`,
        projectId: team.projectId,
        projectTitle: project?.title,
        entityType: 'SUBMISSION',
        entityId: team.id,
        data: { senderId: actor.id, senderName: actor.fullName },
      })
      .catch(() => {})

    return updated
  }

  async removeMemberOrLeave(
    actor: AuthUser,
    teamId: string,
    targetStudentId: string
  ): Promise<IProjectTeam> {
    const team = await ProjectTeamRepository.findById(teamId)
    if (!team) {
      throw httpError(404, 'TEAM_NOT_FOUND', 'Project team was not found.')
    }

    const isOwner = team.ownerId === actor.id
    const isSelf = actor.id === targetStudentId
    if (actor.role !== 'admin' && !isOwner && !isSelf) {
      throw httpError(403, 'FORBIDDEN', 'Only the team owner or administrator can remove other members.')
    }

    if (targetStudentId === team.ownerId) {
      throw httpError(
        409,
        'LEADER_CANNOT_LEAVE',
        'The team owner cannot be removed or leave an active project team.'
      )
    }

    const target = team.members.find((m) => m.studentId === targetStudentId)
    if (!target || (target.invitationStatus !== 'ACCEPTED' && target.invitationStatus !== 'PENDING')) {
      throw httpError(404, 'MEMBER_NOT_FOUND', 'Active or pending team member not found.')
    }

    const project = await ProjectRepository.findById(team.projectId)
    this.assertTeamEditable(actor, team, project?.reviewStatus)

    const nextStatus = isSelf && target.invitationStatus === 'ACCEPTED' ? 'LEFT' : 'REMOVED'
    const nextMembers = team.members.map((m) =>
      m.studentId === targetStudentId
        ? { ...m, invitationStatus: nextStatus as any, respondedAt: new Date() }
        : m
    )

    const updated = (await ProjectTeamRepository.update(team.id, { members: nextMembers }))!
    await this.syncProjectAndProposalTeam(updated)

    await AuditLogRepository.record({
      projectId: team.projectId,
      action: 'TEAM_MEMBER_REMOVED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName,
      previousStatus: target.invitationStatus,
      newStatus: nextStatus,
      notes: `${target.fullName} (${nextStatus}) removed from team "${team.name}".`,
    })

    return updated
  }
}

export const teamService = new TeamService()
