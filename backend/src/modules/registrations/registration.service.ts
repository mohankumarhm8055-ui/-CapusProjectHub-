import type { AuthUser } from '../../middleware/auth.middleware.js'
import type { IFinalScope } from '../ai/feature-evaluation/evaluation.model.js'
import {
  assertStudentProjectEligibility,
  getEffectiveApprovalStatus,
  toPublicUser,
  UserRepository,
} from '../auth/user.model.js'
import { academicNotificationService } from '../notifications/notification.service.js'
import { proposalEngine } from '../proposals/proposal.engine.js'
import {
  isValidAssignedFacultyId,
  proposalRepository,
  type IProposal,
} from '../proposals/proposal.model.js'
import { proposalReadinessService } from '../proposals/proposal.readiness.js'
import { AuditLogRepository } from '../repository/auditLog.model.js'
import {
  ProjectRepository,
  type AcademicProjectStatus,
  type IProject,
} from '../repository/project.model.js'
import { ProjectScheduleRepository } from '../schedules/schedule.model.js'
import { scheduleService } from '../schedules/schedule.service.js'
import type { IAcademicCalendarConfig, IProjectSchedule } from '../schedules/schedule.types.js'
import { ProjectTeamRepository } from '../teams/team.model.js'
import type { IProjectTeam } from '../teams/team.types.js'
import type {
  CreateRegistrationInput,
  RegistrationDetailBundle,
  RegistrationOverviewStats,
  UpdateRegistrationInput,
} from './registration.types.js'

function httpError(statusCode: number, code: string, message: string) {
  return Object.assign(new Error(message), { statusCode, code })
}

function buildFinalScopeFromRegistration(
  input: {
    title: string
    problemStatement: string
    objectives: string[]
    proposedFeatures: string[]
    scope: string
    domain: string
    technologies: string[]
    expectedOutcomes: string[]
  },
  isFinalized: boolean
): IFinalScope {
  return {
    title: input.title,
    problemStatement: input.problemStatement,
    coreObjectives: input.objectives.length > 0 ? input.objectives : [input.problemStatement],
    essentialFeatures: input.proposedFeatures.length > 0 ? input.proposedFeatures : ['Core implementation'],
    acceptedRecommendedFeatures: [],
    acceptedOptionalFeatures: [],
    excludedFeatures: [],
    technologyStack: input.technologies,
    majorDependencies: input.technologies.slice(0, 4),
    implementationMilestones: [
      { milestone: 'Phase 1: Literature Survey & Architecture', deliverables: ['Approved Proposal', input.scope], durationWeeks: 3 },
      { milestone: 'Phase 2: Core Implementation & Integration', deliverables: input.proposedFeatures.slice(0, 3), durationWeeks: 4 },
      { milestone: 'Phase 3: Testing, Validation & Final Submission', deliverables: input.expectedOutcomes.slice(0, 3), durationWeeks: 3 },
    ],
    knownRisks: [`Domain scope alignment (${input.domain})`],
    explicitAssumptions: [`Academic project scope: ${input.scope}`],
    status: isFinalized ? 'SAVED' : 'DRAFT',
  }
}

export class RegistrationService {
  private deriveAcademicStatus(
    project: IProject,
    proposal: IProposal | null,
    schedule: IProjectSchedule | null
  ): AcademicProjectStatus {
    if (project.academicStatus) return project.academicStatus
    if (schedule?.status === 'PUBLISHED') return 'IN_PROGRESS'
    const status = proposal?.submission?.status || project.reviewStatus
    switch (status) {
      case 'SUBMITTED':
        return 'SUBMITTED'
      case 'UNDER_REVIEW':
        return 'UNDER_REVIEW'
      case 'CHANGES_REQUESTED':
        return 'CHANGES_REQUESTED'
      case 'APPROVED':
        return 'APPROVED'
      case 'REJECTED':
        return 'REJECTED'
      default:
        return 'DRAFT'
    }
  }

  private async resolveFacultyGuide(facultyGuideId?: string) {
    if (!facultyGuideId || !isValidAssignedFacultyId(facultyGuideId)) return null
    const user = await UserRepository.findById(facultyGuideId.trim())
    if (
      !user ||
      !user.isActive ||
      getEffectiveApprovalStatus(user) !== 'APPROVED' ||
      (user.role !== 'faculty' && user.role !== 'admin')
    ) {
      throw httpError(400, 'INVALID_FACULTY_GUIDE', 'Selected faculty guide must be an active approved faculty or admin account.')
    }
    return user
  }

  private async findScheduleForProject(project: IProject): Promise<IProjectSchedule | null> {
    if (project.sourceScheduleId) {
      const linked = await ProjectScheduleRepository.findById(project.sourceScheduleId)
      if (linked) return linked
    }
    const all = await ProjectScheduleRepository.listAll()
    return all.find((s) => s.projectId === project.id) || null
  }

  private async buildBundle(project: IProject, includeAudit = false): Promise<RegistrationDetailBundle> {
    const [proposal, team, schedule, auditHistory] = await Promise.all([
      project.proposalId ? proposalRepository.findById(project.proposalId) : Promise.resolve(null),
      project.teamId
        ? ProjectTeamRepository.findById(project.teamId)
        : ProjectTeamRepository.findByProjectId(project.id),
      this.findScheduleForProject(project),
      includeAudit ? AuditLogRepository.findByProject(project.id) : Promise.resolve(undefined),
    ])

    return {
      project: {
        ...project,
        academicStatus: this.deriveAcademicStatus(project, proposal, schedule),
        publicationStatus: project.publicationStatus || 'NOT_PUBLISHED',
      },
      proposal,
      team,
      schedule,
      ...(auditHistory ? { auditHistory } : {}),
    }
  }

  private async assertCanReadRegistration(
    actor: AuthUser,
    project: IProject,
    team: IProjectTeam | null
  ): Promise<void> {
    if (actor.role === 'admin') return
    if (actor.role === 'faculty') {
      const assignedId = project.facultyGuide?.facultyId
      if (isValidAssignedFacultyId(assignedId) && assignedId === actor.id && project.reviewStatus !== 'DRAFT') {
        return
      }
      if (isValidAssignedFacultyId(assignedId) && assignedId === actor.id && project.academicStatus !== 'DRAFT') {
        return
      }
      throw httpError(403, 'FORBIDDEN', 'You can only view academic project registrations assigned to you.')
    }

    const isOwner = project.uploadedBy === actor.id
    const isAcceptedMember =
      team?.members.some((m) => m.studentId === actor.id && m.invitationStatus === 'ACCEPTED') ||
      project.teamMembers.some((m) => m.studentId === actor.id)
    if (!isOwner && !isAcceptedMember) {
      throw httpError(403, 'FORBIDDEN', 'You do not have permission to view this project registration.')
    }
  }

  async listActiveFacultyDirectory() {
    const users = await UserRepository.listAll()
    return users
      .filter(
        (u) =>
          u.isActive &&
          getEffectiveApprovalStatus(u) === 'APPROVED' &&
          (u.role === 'faculty' || u.role === 'admin')
      )
      .map((u) => ({
        id: u.id,
        fullName: u.fullName,
        department: u.department || 'Engineering',
        designation: u.semesterOrDesignation || (u.role === 'admin' ? 'Program Administrator' : 'Faculty Guide'),
        role: u.role,
      }))
  }

  async createRegistration(
    actor: AuthUser,
    input: CreateRegistrationInput
  ): Promise<RegistrationDetailBundle> {
    if (actor.role !== 'student') {
      throw httpError(403, 'FORBIDDEN', 'Only registered students can submit academic project registrations.')
    }

    const guide = await this.resolveFacultyGuide(input.facultyGuideId)
    const studentUser = await UserRepository.findById(actor.id)
    assertStudentProjectEligibility(studentUser)
    const slug = `${input.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')}-${Date.now().toString(36)}`

    let linkedProposal: IProposal
    if (input.sourceProposalId) {
      const found = await proposalRepository.findById(input.sourceProposalId)
      if (!found) {
        throw httpError(404, 'PROPOSAL_NOT_FOUND', 'Referenced proposal was not found.')
      }
      if (found.studentId !== actor.id) {
        throw httpError(403, 'FORBIDDEN', 'You can only link your own academic proposal.')
      }
      linkedProposal = found
    } else {
      const scope = buildFinalScopeFromRegistration(input, Boolean(input.submitImmediately))
      linkedProposal = proposalEngine.generateProposalFromScope({
        studentId: actor.id,
        projectTitle: input.title.trim(),
        documentType: input.projectType === 'MINI_PROJECT' ? 'MINI_PROJECT_PROPOSAL' : 'PROJECT_REPORT',
        finalScope: scope,
        sourceScopeVersion: 1,
        isScopeFinalized: Boolean(input.submitImmediately),
        scopeStatus: input.submitImmediately ? 'FINALIZED' : 'DRAFT',
      })
      linkedProposal.projectType = input.projectType
      linkedProposal.domain = input.domain.trim()
      linkedProposal.expectedOutcomes = input.expectedOutcomes
      linkedProposal.readiness = proposalReadinessService.assessReadiness(linkedProposal)
    }

    const initialStatus: AcademicProjectStatus = input.submitImmediately ? 'SUBMITTED' : 'DRAFT'
    const now = new Date()

    const project = await ProjectRepository.create({
      title: input.title.trim(),
      slug,
      abstract:
        input.abstract?.trim() ||
        `${input.problemStatement.trim()} Scope: ${input.scope.trim()}`,
      problemStatement: input.problemStatement.trim(),
      objectives: input.objectives,
      scope: input.scope.trim(),
      features: input.proposedFeatures,
      modules: [],
      technologyStack: input.technologies.map((name) => ({ name })),
      expectedOutcomes: input.expectedOutcomes,
      learningOutcomes: input.expectedOutcomes,
      domain: input.domain.trim(),
      category: input.domain.trim(),
      projectType: input.projectType,
      proposalId: linkedProposal.id,
      academicStatus: initialStatus,
      academicYear: input.academicYear.trim(),
      semester: input.semester?.trim() || '7th Semester',
      batch: input.batch?.trim(),
      department: input.department.trim(),
      collegeId: 'rvce-main',
      teamMembers: [
        {
          studentId: actor.id,
          name: studentUser?.fullName || actor.fullName || 'Student Owner',
          role: 'Team Leader',
          department: input.department.trim(),
          isLeader: true,
        },
      ],
      facultyGuide: guide
        ? {
            facultyId: guide.id,
            name: guide.fullName,
            designation: guide.semesterOrDesignation || 'Faculty Guide',
            department: guide.department || input.department.trim(),
          }
        : {
            name: 'Unassigned (Pending Guide Allocation)',
            department: input.department.trim(),
          },
      screenshots: [],
      reportDocuments: [],
      sourceType: 'STUDENT_SUBMISSION',
      reviewStatus: initialStatus === 'SUBMITTED' ? 'SUBMITTED' : 'DRAFT',
      verificationStatus: 'PENDING_VERIFICATION',
      publicationStatus: 'NOT_PUBLISHED',
      uploadedBy: actor.id,
    })

    linkedProposal.projectId = project.id
    linkedProposal.projectType = input.projectType
    linkedProposal.domain = input.domain.trim()
    linkedProposal.expectedOutcomes = input.expectedOutcomes
    if (input.submitImmediately) {
      const nowIso = now.toISOString()
      linkedProposal.submission = {
        status: 'SUBMITTED',
        facultyId: guide ? guide.id : 'faculty-guide-default',
        facultyGuideName: guide?.fullName || 'Unassigned (Pending Guide Allocation)',
        submittedAt: nowIso,
        facultyComments: 'Submitted project registration for faculty review.',
        feedbackHistory: [
          ...(linkedProposal.submission?.feedbackHistory || []),
          {
            date: nowIso,
            facultyId: actor.id,
            facultyName: studentUser?.fullName || actor.fullName || actor.id,
            status: 'SUBMITTED',
            comments: 'Submitted project registration for faculty review.',
          },
        ],
      }
    } else if (guide) {
      linkedProposal.submission = {
        ...(linkedProposal.submission || { status: 'DRAFT', feedbackHistory: [] }),
        facultyId: guide.id,
        facultyGuideName: guide.fullName,
      }
    }
    linkedProposal.updatedAt = now.toISOString()
    await proposalRepository.save(linkedProposal)

    await AuditLogRepository.record({
      projectId: project.id,
      action: input.submitImmediately ? 'SUBMITTED_TO_FACULTY' : 'PROJECT_CREATED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: studentUser?.fullName || actor.fullName,
      newStatus: initialStatus,
      notes: input.submitImmediately
        ? `Registered ${input.projectType} "${project.title}" and submitted for review.`
        : `Saved draft ${input.projectType} registration "${project.title}".`,
    })

    if (input.submitImmediately) {
      await this.notifyRegistrationSubmitted(actor, project, guide?.id)
    }

    return this.buildBundle(project, true)
  }

  async updateRegistration(
    actor: AuthUser,
    projectId: string,
    updates: UpdateRegistrationInput
  ): Promise<RegistrationDetailBundle> {
    const project = await ProjectRepository.findById(projectId)
    if (!project || project.sourceType !== 'STUDENT_SUBMISSION') {
      throw httpError(404, 'PROJECT_NOT_FOUND', 'Project registration was not found.')
    }
    if (project.uploadedBy !== actor.id && actor.role !== 'admin') {
      throw httpError(403, 'FORBIDDEN', 'Only the registration owner can edit this project registration.')
    }

    const bundle = await this.buildBundle(project)
    const currentAcademic = bundle.project.academicStatus || 'DRAFT'
    if (
      actor.role !== 'admin' &&
      !['DRAFT', 'CHANGES_REQUESTED', 'REJECTED'].includes(currentAcademic)
    ) {
      throw httpError(
        409,
        'REGISTRATION_LOCKED',
        `Project registration cannot be edited while in status ${currentAcademic}.`
      )
    }

    const guide = updates.facultyGuideId
      ? await this.resolveFacultyGuide(updates.facultyGuideId)
      : null

    const patch: Partial<IProject> = {}
    if (updates.projectType) patch.projectType = updates.projectType
    if (updates.title) {
      patch.title = updates.title.trim()
      patch.slug = `${updates.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')}-${project.id.slice(-6)}`
    }
    if (updates.problemStatement) patch.problemStatement = updates.problemStatement.trim()
    if (updates.abstract) patch.abstract = updates.abstract.trim()
    if (updates.objectives) patch.objectives = updates.objectives
    if (updates.proposedFeatures) patch.features = updates.proposedFeatures
    if (updates.scope) patch.scope = updates.scope.trim()
    if (updates.domain) {
      patch.domain = updates.domain.trim()
      patch.category = updates.domain.trim()
    }
    if (updates.technologies) {
      patch.technologyStack = updates.technologies.map((name) => ({ name }))
    }
    if (updates.expectedOutcomes) {
      patch.expectedOutcomes = updates.expectedOutcomes
      patch.learningOutcomes = updates.expectedOutcomes
    }
    if (updates.academicYear) patch.academicYear = updates.academicYear.trim()
    if (updates.department) patch.department = updates.department.trim()
    if (updates.semester) patch.semester = updates.semester.trim()
    if (updates.batch) patch.batch = updates.batch.trim()
    if (guide) {
      patch.facultyGuide = {
        facultyId: guide.id,
        name: guide.fullName,
        designation: guide.semesterOrDesignation || 'Faculty Guide',
        department: guide.department || updates.department || project.department,
      }
    }

    const updatedProject = (await ProjectRepository.update(project.id, patch))!

    if (project.proposalId) {
      const proposal = await proposalRepository.findById(project.proposalId)
      if (proposal) {
        if (updates.title) proposal.projectTitle = updates.title.trim()
        if (updates.projectType) proposal.projectType = updates.projectType
        if (updates.domain) proposal.domain = updates.domain.trim()
        if (updates.expectedOutcomes) proposal.expectedOutcomes = updates.expectedOutcomes
        if (guide) {
          proposal.submission = {
            ...(proposal.submission || { status: 'DRAFT', feedbackHistory: [] }),
            facultyId: guide.id,
            facultyGuideName: guide.fullName,
          }
        }
        proposal.updatedAt = new Date().toISOString()
        await proposalRepository.save(proposal)
      }
    }

    await AuditLogRepository.record({
      projectId: project.id,
      action: 'SUBMISSION_EDITED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName,
      notes: `Updated project registration details while status was ${currentAcademic}.`,
    })

    return this.buildBundle(updatedProject, true)
  }

  private async notifyRegistrationSubmitted(
    actor: AuthUser,
    project: IProject,
    guideId?: string
  ): Promise<void> {
    if (guideId && isValidAssignedFacultyId(guideId)) {
      await academicNotificationService
        .dispatchAcademicNotification({
          recipientId: guideId,
          type: 'PROJECT_REGISTRATION_SUBMITTED',
          category: 'SUBMISSION',
          title: `New Proposal Submitted: ${project.title}`,
          message: `${actor.fullName || 'A student'} submitted "${project.title}" for your review.`,
          actionUrl: '/faculty-review',
          deduplicationKey: `regsub:${guideId}:${project.id}:${Date.now()}`,
          projectId: project.id,
          projectTitle: project.title,
          entityType: 'SUBMISSION',
          entityId: project.id,
          data: { senderId: actor.id, senderName: actor.fullName },
        })
        .catch(() => {})
      return
    }

    const users = await UserRepository.listAll()
    const admins = users.filter((u) => u.isActive && u.role === 'admin')
    await Promise.all(
      admins.map((admin) =>
        academicNotificationService
          .dispatchAcademicNotification({
            recipientId: admin.id,
            type: 'PROJECT_REGISTRATION_SUBMITTED',
            category: 'SUBMISSION',
            title: `Unassigned Project Registered: ${project.title}`,
            message: `${actor.fullName || 'A student'} submitted "${project.title}" awaiting faculty guide allocation.`,
            actionUrl: '/admin',
            deduplicationKey: `regsub:${admin.id}:${project.id}:${Date.now()}`,
            projectId: project.id,
            projectTitle: project.title,
            entityType: 'SUBMISSION',
            entityId: project.id,
            data: { senderId: actor.id, senderName: actor.fullName },
          })
          .catch(() => {})
      )
    )
  }

  async submitRegistration(
    actor: AuthUser,
    projectId: string,
    input: { facultyGuideId?: string; comments?: string }
  ): Promise<RegistrationDetailBundle> {
    const project = await ProjectRepository.findById(projectId)
    if (!project || project.sourceType !== 'STUDENT_SUBMISSION') {
      throw httpError(404, 'PROJECT_NOT_FOUND', 'Project registration was not found.')
    }
    if (project.uploadedBy !== actor.id && actor.role !== 'admin') {
      throw httpError(403, 'FORBIDDEN', 'Only the registration owner can submit for review.')
    }
    if (actor.role === 'student') {
      const submitter = await UserRepository.findById(actor.id)
      assertStudentProjectEligibility(submitter)
    }

    const bundle = await this.buildBundle(project)
    const currentAcademic = bundle.project.academicStatus || 'DRAFT'
    if (['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'IN_PROGRESS', 'COMPLETED'].includes(currentAcademic)) {
      throw httpError(
        409,
        'DUPLICATE_SUBMISSION',
        `Project registration is already in status ${currentAcademic}.`
      )
    }

    const guide = input.facultyGuideId
      ? await this.resolveFacultyGuide(input.facultyGuideId)
      : isValidAssignedFacultyId(project.facultyGuide?.facultyId)
      ? await this.resolveFacultyGuide(project.facultyGuide.facultyId)
      : null

    const wasRevision = currentAcademic === 'CHANGES_REQUESTED' || currentAcademic === 'REJECTED'
    const nowIso = new Date().toISOString()

    const updatedProject = (await ProjectRepository.update(project.id, {
      reviewStatus: 'SUBMITTED',
      academicStatus: 'SUBMITTED',
      verificationStatus: 'PENDING_VERIFICATION',
      publicationStatus: 'NOT_PUBLISHED',
      ...(guide
        ? {
            facultyGuide: {
              facultyId: guide.id,
              name: guide.fullName,
              designation: guide.semesterOrDesignation || 'Faculty Guide',
              department: guide.department || project.department,
            },
          }
        : {}),
    }))!

    if (project.proposalId) {
      const proposal = await proposalRepository.findById(project.proposalId)
      if (proposal) {
        const commentText =
          input.comments?.trim() ||
          (wasRevision ? 'Resubmitted revised proposal for review.' : 'Submitted proposal for faculty review.')
        const history = proposal.submission?.feedbackHistory || []
        history.push({
          date: nowIso,
          facultyId: actor.id,
          facultyName: actor.fullName || actor.id,
          status: 'SUBMITTED',
          comments: commentText,
        })
        proposal.submission = {
          ...(proposal.submission || { feedbackHistory: [] }),
          status: 'SUBMITTED',
          facultyId: guide ? guide.id : proposal.submission?.facultyId || 'faculty-guide-default',
          facultyGuideName: guide?.fullName || proposal.submission?.facultyGuideName || 'Unassigned',
          submittedAt: nowIso,
          facultyComments: commentText,
          feedbackHistory: history,
        }
        proposal.updatedAt = nowIso
        await proposalRepository.save(proposal)
      }
    }

    if (bundle.team && guide) {
      await ProjectTeamRepository.update(bundle.team.id, {
        facultyGuideId: guide.id,
        facultyGuideName: guide.fullName,
      })
    }

    await AuditLogRepository.record({
      projectId: project.id,
      action: wasRevision ? 'PROPOSAL_RESUBMITTED' : 'SUBMITTED_TO_FACULTY',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName,
      previousStatus: currentAcademic,
      newStatus: 'SUBMITTED',
      notes: input.comments?.trim() || 'Submitted project registration for faculty review.',
    })

    await this.notifyRegistrationSubmitted(actor, updatedProject, guide?.id)
    return this.buildBundle(updatedProject, true)
  }

  async reviewRegistration(
    actor: AuthUser,
    projectId: string,
    input: {
      decision: 'UNDER_REVIEW' | 'CHANGES_REQUESTED' | 'APPROVED' | 'REJECTED'
      comments: string
    }
  ): Promise<RegistrationDetailBundle> {
    if (actor.role !== 'faculty' && actor.role !== 'admin') {
      throw httpError(403, 'FORBIDDEN', 'Only faculty supervisors or administrators can review proposals.')
    }

    const project = await ProjectRepository.findById(projectId)
    if (!project || project.sourceType !== 'STUDENT_SUBMISSION') {
      throw httpError(404, 'PROJECT_NOT_FOUND', 'Project registration was not found.')
    }

    const bundle = await this.buildBundle(project)
    const currentAcademic = bundle.project.academicStatus || 'DRAFT'
    if (currentAcademic === 'DRAFT') {
      throw httpError(403, 'FORBIDDEN', 'Cannot review an unsubmitted draft registration.')
    }

    if (actor.role === 'faculty') {
      const assignedId = project.facultyGuide?.facultyId
      if (!isValidAssignedFacultyId(assignedId) || assignedId !== actor.id) {
        throw httpError(
          403,
          'FORBIDDEN',
          'Only the assigned faculty supervisor or an administrator can review this proposal.'
        )
      }
    }

    if (
      (input.decision === 'CHANGES_REQUESTED' || input.decision === 'REJECTED') &&
      input.comments.trim().length < 5
    ) {
      throw httpError(400, 'COMMENTS_REQUIRED', 'Provide clear feedback (at least 5 characters) explaining the decision.')
    }

    const now = new Date()
    const nowIso = now.toISOString()

    const updatedProject = (await ProjectRepository.update(project.id, {
      reviewStatus: input.decision,
      academicStatus: input.decision,
      publicationStatus: 'NOT_PUBLISHED',
      ...(input.decision === 'APPROVED'
        ? {
            verificationStatus: 'FACULTY_APPROVED',
            approvedBy: actor.id,
            approvedAt: now,
          }
        : input.decision === 'REJECTED'
        ? {
            verificationStatus: 'PENDING_VERIFICATION',
            rejectionReason: input.comments.trim(),
          }
        : {
            verificationStatus: 'PENDING_VERIFICATION',
          }),
      ...(input.decision === 'CHANGES_REQUESTED'
        ? {
            changeRequests: [
              ...(project.changeRequests || []),
              {
                requestedAt: now,
                requestedBy: actor.id,
                notes: input.comments.trim(),
              },
            ],
          }
        : {}),
    }))!

    if (project.proposalId) {
      const proposal = await proposalRepository.findById(project.proposalId)
      if (proposal) {
        const history = proposal.submission?.feedbackHistory || []
        history.push({
          date: nowIso,
          facultyId: actor.id,
          facultyName: actor.fullName || 'Faculty Reviewer',
          status: input.decision,
          comments: input.comments.trim(),
        })
        proposal.submission = {
          ...(proposal.submission || { feedbackHistory: [] }),
          status: input.decision,
          facultyId: proposal.submission?.facultyId || project.facultyGuide?.facultyId || actor.id,
          facultyGuideName: project.facultyGuide?.name || actor.fullName,
          facultyComments: input.comments.trim(),
          reviewedAt: nowIso,
          feedbackHistory: history,
        }
        proposal.updatedAt = nowIso
        await proposalRepository.save(proposal)
      }
    }

    if (bundle.team && input.decision === 'APPROVED') {
      await ProjectTeamRepository.update(bundle.team.id, { status: 'LOCKED' })
    }

    const auditAction =
      input.decision === 'APPROVED'
        ? 'FACULTY_APPROVED'
        : input.decision === 'REJECTED'
        ? 'FACULTY_REJECTED'
        : input.decision === 'CHANGES_REQUESTED'
        ? 'CHANGES_REQUESTED'
        : 'STATUS_UPDATED'

    await AuditLogRepository.record({
      projectId: project.id,
      action: auditAction,
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName,
      previousStatus: currentAcademic,
      newStatus: input.decision,
      notes: input.comments.trim(),
    })

    const recipients = Array.from(
      new Set([
        project.uploadedBy,
        ...(bundle.team?.members.filter((m) => m.invitationStatus === 'ACCEPTED').map((m) => m.studentId) || []),
      ])
    )

    if (input.decision !== 'UNDER_REVIEW') {
      const notifType =
        input.decision === 'APPROVED'
          ? 'PROPOSAL_APPROVED'
          : input.decision === 'REJECTED'
          ? 'PROPOSAL_REJECTED'
          : 'PROPOSAL_CHANGES_REQUESTED'
      await Promise.all(
        recipients.map((recipientId) =>
          academicNotificationService
            .dispatchAcademicNotification({
              recipientId,
              type: notifType,
              category: 'REVIEW',
              title: `Proposal ${input.decision.replace(/_/g, ' ')}: ${project.title}`,
              message: `${actor.fullName || 'Faculty Reviewer'}: ${input.comments.trim()}`,
              actionUrl: '/project-registration',
              deduplicationKey: `proprev:${recipientId}:${project.id}:${input.decision}:${now.getTime()}`,
              projectId: project.id,
              projectTitle: project.title,
              entityType: 'SUBMISSION',
              entityId: project.id,
              data: { senderId: actor.id, senderName: actor.fullName },
            })
            .catch(() => {})
        )
      )
    }

    return this.buildBundle(updatedProject, true)
  }

  async assignGuide(
    actor: AuthUser,
    projectId: string,
    input: { facultyGuideId: string; reason?: string }
  ): Promise<RegistrationDetailBundle> {
    if (actor.role !== 'admin' && actor.role !== 'faculty') {
      throw httpError(403, 'FORBIDDEN', 'Only administrators or authorized faculty can allocate guides.')
    }

    const project = await ProjectRepository.findById(projectId)
    if (!project || project.sourceType !== 'STUDENT_SUBMISSION') {
      throw httpError(404, 'PROJECT_NOT_FOUND', 'Project registration was not found.')
    }

    const currentGuideId = project.facultyGuide?.facultyId
    if (actor.role === 'faculty') {
      if (!isValidAssignedFacultyId(currentGuideId) || currentGuideId !== actor.id) {
        throw httpError(
          403,
          'FORBIDDEN',
          'Faculty cannot assign or reassign guides on projects they do not supervise.'
        )
      }
    }

    const newGuide = await this.resolveFacultyGuide(input.facultyGuideId)
    if (!newGuide) {
      throw httpError(400, 'INVALID_FACULTY_GUIDE', 'Valid facultyGuideId is required.')
    }

    const isReassign = isValidAssignedFacultyId(currentGuideId) && currentGuideId !== newGuide.id

    // Snapshot prior state across all linked records so any partial failure rolls back cleanly
    // without requiring MongoDB replica-set multi-document transactions.
    const prevProjectGuide = { ...project.facultyGuide }
    const existingProposal = project.proposalId
      ? await proposalRepository.findById(project.proposalId)
      : null
    const prevProposalSubmission = existingProposal?.submission
      ? { ...existingProposal.submission }
      : undefined
    const existingTeam = await ProjectTeamRepository.findByProjectId(project.id)
    const prevTeamSnapshot = existingTeam
      ? {
          id: existingTeam.id,
          facultyGuideId: existingTeam.facultyGuideId,
          facultyGuideName: existingTeam.facultyGuideName,
        }
      : null
    const existingSchedule = await this.findScheduleForProject(project)
    const prevScheduleSnapshot = existingSchedule
      ? {
          id: existingSchedule.id,
          facultyGuideId: existingSchedule.facultyGuideId,
          facultyGuideName: existingSchedule.facultyGuideName,
          createdByFacultyId: existingSchedule.createdByFacultyId,
        }
      : null

    let projectUpdated = false
    let proposalUpdated = false
    let teamUpdated = false
    let scheduleUpdated = false
    let updatedProject: IProject

    try {
      updatedProject = (await ProjectRepository.update(project.id, {
        facultyGuide: {
          facultyId: newGuide.id,
          name: newGuide.fullName,
          designation: newGuide.semesterOrDesignation || 'Faculty Guide',
          department: newGuide.department || project.department,
        },
      }))!
      projectUpdated = true

      if (existingProposal) {
        existingProposal.submission = {
          ...(existingProposal.submission || { status: 'DRAFT', feedbackHistory: [] }),
          facultyId: newGuide.id,
          facultyGuideName: newGuide.fullName,
        }
        existingProposal.updatedAt = new Date().toISOString()
        await proposalRepository.save(existingProposal)
        proposalUpdated = true
      }

      if (existingTeam) {
        await ProjectTeamRepository.update(existingTeam.id, {
          facultyGuideId: newGuide.id,
          facultyGuideName: newGuide.fullName,
        })
        teamUpdated = true
      }

      if (existingSchedule) {
        await ProjectScheduleRepository.update(existingSchedule.id, {
          facultyGuideId: newGuide.id,
          facultyGuideName: newGuide.fullName,
          createdByFacultyId: newGuide.id,
        })
        scheduleUpdated = true
      }
    } catch (propagationError) {
      if (scheduleUpdated && prevScheduleSnapshot) {
        await ProjectScheduleRepository.update(prevScheduleSnapshot.id, {
          facultyGuideId: prevScheduleSnapshot.facultyGuideId,
          facultyGuideName: prevScheduleSnapshot.facultyGuideName,
          createdByFacultyId: prevScheduleSnapshot.createdByFacultyId,
        }).catch(() => {})
      }
      if (teamUpdated && prevTeamSnapshot) {
        await ProjectTeamRepository.update(prevTeamSnapshot.id, {
          facultyGuideId: prevTeamSnapshot.facultyGuideId,
          facultyGuideName: prevTeamSnapshot.facultyGuideName,
        }).catch(() => {})
      }
      if (proposalUpdated && existingProposal && prevProposalSubmission) {
        existingProposal.submission = prevProposalSubmission
        await proposalRepository.save(existingProposal).catch(() => {})
      }
      if (projectUpdated) {
        await ProjectRepository.update(project.id, {
          facultyGuide: prevProjectGuide,
        }).catch(() => {})
      }
      throw propagationError
    }

    const team = existingTeam

    await AuditLogRepository.record({
      projectId: project.id,
      action: isReassign ? 'GUIDE_REASSIGNED' : 'GUIDE_ASSIGNED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName,
      previousStatus: isValidAssignedFacultyId(currentGuideId) ? currentGuideId : 'UNASSIGNED',
      newStatus: newGuide.id,
      notes:
        input.reason?.trim() ||
        `${isReassign ? 'Reassigned' : 'Assigned'} faculty guide to ${newGuide.fullName}.`,
    })

    const recipients = Array.from(
      new Set([
        newGuide.id,
        project.uploadedBy,
        ...(team?.members.filter((m) => m.invitationStatus === 'ACCEPTED').map((m) => m.studentId) || []),
      ])
    )
    const ts = Date.now()
    await Promise.all(
      recipients.map((recipientId) =>
        academicNotificationService
          .dispatchAcademicNotification({
            recipientId,
            type: isReassign ? 'GUIDE_REASSIGNED' : 'GUIDE_ASSIGNED',
            category: 'REVIEW',
            title: `${isReassign ? 'Faculty Guide Reassigned' : 'Faculty Guide Assigned'}: ${project.title}`,
            message: `${newGuide.fullName} is now the assigned faculty guide for "${project.title}".`,
            actionUrl: recipientId === newGuide.id ? '/faculty-review' : '/project-registration',
            deduplicationKey: `guide:${recipientId}:${project.id}:${newGuide.id}:${ts}`,
            projectId: project.id,
            projectTitle: project.title,
            entityType: 'SUBMISSION',
            entityId: project.id,
            data: { senderId: actor.id, senderName: actor.fullName },
          })
          .catch(() => {})
      )
    )

    return this.buildBundle(updatedProject, true)
  }

  async initializeApprovedSchedule(
    actor: AuthUser,
    projectId: string,
    input: {
      templateId: string
      templateVersion?: number
      calendarConfig: IAcademicCalendarConfig
    }
  ): Promise<{ bundle: RegistrationDetailBundle; schedule: IProjectSchedule }> {
    if (actor.role !== 'faculty' && actor.role !== 'admin') {
      throw httpError(403, 'FORBIDDEN', 'Only assigned faculty or administrators can initialize project schedules.')
    }

    const project = await ProjectRepository.findById(projectId)
    if (!project || project.sourceType !== 'STUDENT_SUBMISSION') {
      throw httpError(404, 'PROJECT_NOT_FOUND', 'Approved project registration was not found.')
    }

    const existingSchedule = await this.findScheduleForProject(project)
    if (existingSchedule) {
      throw httpError(
        409,
        'SCHEDULE_ALREADY_EXISTS',
        'An official academic schedule has already been initialized for this project.'
      )
    }

    const guideId = project.facultyGuide?.facultyId
    if (!isValidAssignedFacultyId(guideId)) {
      throw httpError(
        400,
        'FACULTY_GUIDE_REQUIRED',
        'Assign a valid faculty guide before initializing the project schedule.'
      )
    }
    if (actor.role === 'faculty' && guideId !== actor.id) {
      throw httpError(
        403,
        'FORBIDDEN',
        'Only the assigned faculty supervisor or an administrator can initialize this schedule.'
      )
    }

    const bundle = await this.buildBundle(project)
    if (bundle.project.academicStatus !== 'APPROVED' && project.reviewStatus !== 'APPROVED') {
      throw httpError(
        409,
        'PROJECT_NOT_APPROVED',
        'Project registration must be approved before initializing the academic schedule.'
      )
    }

    const assignedStudents =
      bundle.team && bundle.team.members.some((m) => m.invitationStatus === 'ACCEPTED')
        ? bundle.team.members
            .filter((m) => m.invitationStatus === 'ACCEPTED')
            .map((m) => ({
              studentId: m.studentId,
              isTeamLeader: m.role === 'LEADER',
            }))
        : project.teamMembers
            .filter((m) => Boolean(m.studentId))
            .map((m) => ({
              studentId: m.studentId!,
              isTeamLeader: m.isLeader === true,
            }))

    if (assignedStudents.length === 0) {
      assignedStudents.push({ studentId: project.uploadedBy, isTeamLeader: true })
    }

    const { schedule } = await scheduleService.initializeSchedule(actor, {
      projectId: project.id,
      templateId: input.templateId,
      templateVersion: input.templateVersion,
      facultyGuideId: guideId,
      assignedStudents,
      calendarConfig: input.calendarConfig,
    })

    const updatedProject = (await ProjectRepository.update(project.id, {
      sourceScheduleId: schedule.id,
      academicStatus: 'IN_PROGRESS',
      publicationStatus: 'NOT_PUBLISHED',
    }))!

    if (bundle.team) {
      await ProjectTeamRepository.update(bundle.team.id, {
        status: 'LOCKED',
        facultyGuideId: guideId,
        facultyGuideName: project.facultyGuide.name,
      })
    }

    await AuditLogRepository.record({
      projectId: project.id,
      action: 'SCHEDULE_INITIALIZED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName,
      previousStatus: 'APPROVED',
      newStatus: 'IN_PROGRESS',
      notes: `Initialized schedule "${schedule.templateName}" (V${schedule.templateVersion}, ${schedule.status}).`,
    })

    const ts = Date.now()
    await Promise.all(
      assignedStudents.map((s) =>
        academicNotificationService
          .dispatchAcademicNotification({
            recipientId: s.studentId,
            type: 'SCHEDULE_INITIALIZED',
            category: 'SCHEDULE',
            title: `Project Schedule Initialized: ${project.title}`,
            message: `${actor.fullName || 'Your faculty guide'} initialized the official schedule for "${project.title}".`,
            actionUrl: '/academic-schedule',
            scheduleId: schedule.id,
            projectId: project.id,
            projectTitle: project.title,
            entityType: 'SCHEDULE',
            entityId: schedule.id,
            deduplicationKey: `schedinit:${s.studentId}:${schedule.id}:${ts}`,
            data: { senderId: actor.id, senderName: actor.fullName },
          })
          .catch(() => {})
      )
    )

    return { bundle: await this.buildBundle(updatedProject, true), schedule }
  }

  async listStudentRegistrations(actor: AuthUser): Promise<RegistrationDetailBundle[]> {
    const [directProjects, teams] = await Promise.all([
      ProjectRepository.listStudentProjects(actor.id),
      ProjectTeamRepository.listForStudent(actor.id),
    ])

    const projectMap = new Map<string, IProject>()
    for (const p of directProjects) {
      projectMap.set(p.id, p)
    }
    for (const t of teams) {
      const isAccepted = t.members.some(
        (m) => m.studentId === actor.id && m.invitationStatus === 'ACCEPTED'
      )
      if ((t.ownerId === actor.id || isAccepted) && !projectMap.has(t.projectId)) {
        const p = await ProjectRepository.findById(t.projectId)
        if (p && p.sourceType === 'STUDENT_SUBMISSION') {
          projectMap.set(p.id, p)
        }
      }
    }

    return Promise.all(Array.from(projectMap.values()).map((p) => this.buildBundle(p, true)))
  }

  async listFacultyRegistrations(
    actor: AuthUser,
    filters?: { projectType?: string; status?: string }
  ): Promise<RegistrationDetailBundle[]> {
    if (actor.role !== 'faculty' && actor.role !== 'admin') {
      throw httpError(403, 'FORBIDDEN', 'Only faculty or administrators can view assigned registrations.')
    }
    const all = await ProjectRepository.listAllRegistrations()
    const visible = all.filter((p) => {
      if (actor.role === 'admin') return true
      const guideId = p.facultyGuide?.facultyId
      return (
        isValidAssignedFacultyId(guideId) &&
        guideId === actor.id &&
        p.reviewStatus !== 'DRAFT'
      )
    })

    const bundles = await Promise.all(visible.map((p) => this.buildBundle(p, true)))
    return bundles.filter((b) => {
      if (filters?.projectType && b.project.projectType !== filters.projectType) return false
      if (filters?.status && b.project.academicStatus !== filters.status && b.project.reviewStatus !== filters.status) {
        return false
      }
      return true
    })
  }

  async getRegistrationDetail(actor: AuthUser, projectId: string): Promise<RegistrationDetailBundle> {
    const project = await ProjectRepository.findById(projectId)
    if (!project || project.sourceType !== 'STUDENT_SUBMISSION') {
      throw httpError(404, 'PROJECT_NOT_FOUND', 'Project registration was not found.')
    }
    const bundle = await this.buildBundle(project, true)
    await this.assertCanReadRegistration(actor, project, bundle.team)
    return bundle
  }

  async getAdminOverview(actor: AuthUser): Promise<{
    stats: RegistrationOverviewStats
    users: ReturnType<typeof toPublicUser>[]
    registrations: RegistrationDetailBundle[]
    recentAuditLogs: any[]
  }> {
    if (actor.role !== 'admin') {
      throw httpError(403, 'FORBIDDEN', 'Administrator access is required.')
    }

    const [allUsers, allRegs, allProposals] = await Promise.all([
      UserRepository.listAll(),
      ProjectRepository.listAllRegistrations(),
      proposalRepository.listAllForAdmin(),
    ])

    const bundles = await Promise.all(allRegs.map((p) => this.buildBundle(p, true)))
    const byStatus: Record<AcademicProjectStatus, number> = {
      DRAFT: 0,
      SUBMITTED: 0,
      UNDER_REVIEW: 0,
      CHANGES_REQUESTED: 0,
      APPROVED: 0,
      IN_PROGRESS: 0,
      COMPLETED: 0,
      REJECTED: 0,
    }

    let unassignedGuideCount = 0
    let approvedAwaitingScheduleCount = 0
    for (const b of bundles) {
      const st = b.project.academicStatus || 'DRAFT'
      byStatus[st] = (byStatus[st] || 0) + 1
      if (!isValidAssignedFacultyId(b.project.facultyGuide?.facultyId)) {
        unassignedGuideCount++
      }
      if (st === 'APPROVED' && !b.schedule) {
        approvedAwaitingScheduleCount++
      }
    }

    const recentAuditLogs = bundles
      .flatMap((b) =>
        (b.auditHistory || []).map((a) => ({
          ...a,
          projectTitle: b.project.title,
        }))
      )
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 40)

    const stats: RegistrationOverviewStats = {
      totalUsers: allUsers.length,
      studentsCount: allUsers.filter((u) => u.role === 'student').length,
      facultyCount: allUsers.filter((u) => u.role === 'faculty').length,
      adminCount: allUsers.filter((u) => u.role === 'admin').length,
      totalRegistrations: bundles.length,
      byAcademicStatus: byStatus,
      pendingApprovalsCount:
        byStatus.SUBMITTED +
        byStatus.UNDER_REVIEW +
        allProposals.filter((p) => p.submission?.status === 'SUBMITTED' && !p.projectId).length,
      unassignedGuideCount,
      approvedAwaitingScheduleCount,
    }

    return {
      stats,
      users: allUsers.map(toPublicUser),
      registrations: bundles,
      recentAuditLogs,
    }
  }
}

export const registrationService = new RegistrationService()
