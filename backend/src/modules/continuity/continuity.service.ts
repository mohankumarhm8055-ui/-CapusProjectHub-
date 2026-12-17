import crypto from 'node:crypto'
import type { AuthUser } from '../../middleware/auth.middleware.js'
import { ActivitySubmissionRepository } from '../activity-submissions/submission.model.js'
import { getEffectiveApprovalStatus, UserRepository } from '../auth/user.model.js'
import {
  ProjectEvidenceRepository,
  ReadinessAssessmentRepository,
} from '../intelligence/intelligence.model.js'
import { academicNotificationService } from '../notifications/notification.service.js'
import { AuditLogRepository } from '../repository/auditLog.model.js'
import { ProjectRepository, type IProject } from '../repository/project.model.js'
import { ProjectScheduleRepository } from '../schedules/schedule.model.js'
import { ProjectTeamRepository } from '../teams/team.model.js'
import type { IProjectTeam } from '../teams/team.types.js'
import { ProjectTaskRepository } from '../workspace/projectTask.model.js'
import {
  assertCanAddReproductionContextNote,
  assertCanReviewModuleUnderstanding,
  assertCanSuperviseReproductionChallenge,
  assertCanWriteOwnModuleUnderstanding,
  assertChallengerTeamDisjointFromTargetProject,
  assertProjectEligibleForPublicContinuity,
  isAcceptedProjectMember,
  isAuthorizedProjectFaculty,
  resolveInitialSupervisingGuide,
  sanitizeContinuityForPublicDossier,
  validateAdminSupervisorResolution,
} from './continuity.guards.js'
import {
  EngineeringDecisionRepository,
  KnowledgePassportRepository,
  ModuleUnderstandingRepository,
  ReproductionChallengeRepository,
  RequirementTraceabilityRepository,
} from './continuity.model.js'
import type {
  FacultyUnderstandingAssessment,
  IEngineeringDecision,
  IHonestReproductionReport,
  IModuleUnderstandingRecord,
  IPassportModuleEntry,
  IPassportRunCommand,
  IPassportVerificationCommand,
  IProjectKnowledgePassport,
  IReproductionChallenge,
  IReproductionStepEntry,
  IRequirementTraceabilityRecord,
  ISanitizedPublicContinuityDossier,
  ModificationOutcome,
  ProvenanceTag,
  ReproductionOutcome,
  ReproductionStepCategory,
  ReproductionStepOutcome,
} from './continuity.types.js'
import {
  computeHonestReproductionReport,
  ContinuityAccessError,
  ContinuityConflictError,
  ContinuityDomainError,
  VALID_PROVENANCE_TAGS,
  validateBoundedStringList,
  validateBoundedText,
  validateEnvVariableKeys,
  validateIdentifierKey,
  validatePassportDocumentationCommands,
  validateSafeExternalReferenceUrl,
  validateSeparateChallengeOutcomes,
  validateWalkthroughReference,
} from './continuity.validators.js'

const ACTIVE_CHALLENGE_LOCKED_STATUSES = new Set(['SUBMITTED_FOR_REVIEW', 'VERIFIED', 'FAILED'])

function notFoundError(code: string, message: string): ContinuityDomainError {
  return new ContinuityDomainError(message, 404, code)
}

function normalizeUniqueStringArray(values: string[]): string[] {
  return Array.from(new Set(values.map((v) => v.trim()).filter(Boolean)))
}

function scrubDecisionForActor(
  decision: IEngineeringDecision,
  actor: AuthUser
): IEngineeringDecision {
  if (actor.role === 'faculty' || actor.role === 'admin') {
    return decision
  }
  const { internalFacultyNotes: _omitted, ...safe } = decision
  return safe as IEngineeringDecision
}

function scrubPassportForActor(
  passport: IProjectKnowledgePassport,
  actor: AuthUser
): IProjectKnowledgePassport {
  if (actor.role === 'faculty' || actor.role === 'admin') {
    return passport
  }
  const { internalFacultyRemarks: _omitted, ...safe } = passport
  return safe as IProjectKnowledgePassport
}

function scrubChallengeForViewer(
  challenge: IReproductionChallenge,
  actor: AuthUser,
  targetProject?: IProject | null
): IReproductionChallenge {
  const originalGuideId = (
    targetProject?.facultyGuide?.facultyId ||
    challenge.originalProjectGuideId ||
    ''
  ).trim()

  const canSeeSupervisorNotes =
    actor.role === 'admin' ||
    (actor.role === 'faculty' &&
      challenge.supervisingFacultyId === actor.id &&
      (!originalGuideId || originalGuideId !== actor.id))

  if (canSeeSupervisorNotes) {
    return challenge
  }

  const { internalSupervisorNotes: _omitted, ...safe } = challenge
  return safe as IReproductionChallenge
}

async function resolveProjectTeam(project: IProject): Promise<IProjectTeam | null> {
  return project.teamId
    ? ProjectTeamRepository.findById(project.teamId)
    : ProjectTeamRepository.findByProjectId(project.id)
}

async function resolveProjectScheduleId(project: IProject): Promise<string | undefined> {
  if (project.sourceScheduleId) return project.sourceScheduleId
  const all = await ProjectScheduleRepository.listAll()
  return all.find((s) => s.projectId === project.id)?.id
}

async function dispatchNoticeSafely(params: {
  recipientId?: string
  type:
    | 'FINAL_REVIEW_REQUESTED'
    | 'SUBMISSION_APPROVED'
    | 'SUBMISSION_CHANGES_REQUESTED'
    | 'SUBMISSION_FEEDBACK_ADDED'
  category: 'REVIEW' | 'SUBMISSION' | 'PUBLICATION'
  title: string
  message: string
  projectId: string
  projectTitle: string
  actionUrl?: string
  senderId?: string
  senderName?: string
}): Promise<void> {
  if (!params.recipientId) return
  try {
    await academicNotificationService.dispatchAcademicNotification({
      recipientId: params.recipientId,
      type: params.type,
      category: params.category,
      title: params.title,
      message: params.message,
      projectId: params.projectId,
      projectTitle: params.projectTitle,
      actionUrl: params.actionUrl,
      entityType: 'SUBMISSION',
      entityId: params.projectId,
      data: {
        projectId: params.projectId,
        projectTitle: params.projectTitle,
        senderId: params.senderId,
        senderName: params.senderName,
      },
    })
  } catch (err) {
    console.warn('[ContinuityService] Non-blocking notification error:', (err as Error)?.message)
  }
}

export class ContinuityService {
  private async loadAuthorizedProjectContext(
    actor: AuthUser,
    projectId: string
  ): Promise<{ project: IProject; team: IProjectTeam | null }> {
    const project = await ProjectRepository.findById(projectId)
    if (!project) {
      throw notFoundError('PROJECT_NOT_FOUND', 'Academic project was not found.')
    }

    const team = await resolveProjectTeam(project)

    if (actor.role === 'admin') {
      return { project, team }
    }

    if (actor.role === 'faculty') {
      if (!isAuthorizedProjectFaculty(actor.id, project, team)) {
        throw new ContinuityAccessError(
          'You can only access continuity records for projects assigned to you.',
          'FACULTY_PROJECT_NOT_ASSIGNED'
        )
      }
      return { project, team }
    }

    if (!isAcceptedProjectMember(actor.id, project, team)) {
      throw new ContinuityAccessError(
        'You do not have permission to access continuity records for this project.',
        'PROJECT_MEMBERSHIP_REQUIRED'
      )
    }

    return { project, team }
  }

  // ==========================================================================
  // 1. Requirement Traceability
  // ==========================================================================

  async listTraceability(
    actor: AuthUser,
    projectId: string
  ): Promise<IRequirementTraceabilityRecord[]> {
    await this.loadAuthorizedProjectContext(actor, projectId)
    return RequirementTraceabilityRepository.listByProject(projectId)
  }

  async saveTraceability(
    actor: AuthUser,
    projectId: string,
    input: {
      objectiveKey: string
      objectiveText: string
      targetModule?: string
      linkedTaskIds?: string[]
      linkedSubmissionIds?: string[]
      linkedEvidenceKeys?: string[]
      testEvidenceNote?: string
      demonstrationUrl?: string
      deploymentEvidenceUrl?: string
    },
    mode: 'CREATE' | 'UPSERT'
  ): Promise<IRequirementTraceabilityRecord> {
    const { project } = await this.loadAuthorizedProjectContext(actor, projectId)
    const objectiveKey = validateIdentifierKey(input.objectiveKey, 'objectiveKey')
    const objectiveText = validateBoundedText(input.objectiveText, 'objectiveText', {
      required: true,
      minLength: 5,
      maxLength: 500,
    })!
    const targetModule = validateBoundedText(input.targetModule, 'targetModule', {
      required: false,
      maxLength: 120,
    })
    const testEvidenceNote = validateBoundedText(input.testEvidenceNote, 'testEvidenceNote', {
      required: false,
      maxLength: 1200,
    })
    const demonstrationUrl = validateSafeExternalReferenceUrl(
      input.demonstrationUrl,
      'demonstrationUrl'
    )
    const deploymentEvidenceUrl = validateSafeExternalReferenceUrl(
      input.deploymentEvidenceUrl,
      'deploymentEvidenceUrl'
    )

    const existingList = await RequirementTraceabilityRepository.listByProject(project.id)
    const existing = existingList.find((r) => r.objectiveKey === objectiveKey)
    if (mode === 'CREATE' && existing) {
      throw new ContinuityConflictError(
        `Requirement objective key "${objectiveKey}" already exists for this project.`,
        'DUPLICATE_OBJECTIVE_KEY'
      )
    }

    const linkedTaskIds = normalizeUniqueStringArray(
      validateBoundedStringList(input.linkedTaskIds, 'linkedTaskIds', {
        maxItems: 40,
        maxItemLength: 80,
      })
    )
    const linkedSubmissionIds = normalizeUniqueStringArray(
      validateBoundedStringList(input.linkedSubmissionIds, 'linkedSubmissionIds', {
        maxItems: 30,
        maxItemLength: 80,
      })
    )
    const linkedEvidenceKeys = normalizeUniqueStringArray(
      validateBoundedStringList(input.linkedEvidenceKeys, 'linkedEvidenceKeys', {
        maxItems: 30,
        maxItemLength: 80,
      })
    )

    // Verify every linked entity genuinely belongs to this project (prevent cross-project references)
    if (linkedTaskIds.length > 0) {
      const projectTasks = await ProjectTaskRepository.listByProject(project.id)
      const validTaskIds = new Set(projectTasks.map((t) => t.id))
      for (const taskId of linkedTaskIds) {
        if (!validTaskIds.has(taskId)) {
          throw new ContinuityDomainError(
            `Linked task "${taskId}" does not belong to project "${project.id}".`,
            400,
            'INVALID_LINKED_TASK'
          )
        }
      }
    }

    if (linkedSubmissionIds.length > 0) {
      const scheduleId = await resolveProjectScheduleId(project)
      const scheduleSubmissions = scheduleId
        ? await ActivitySubmissionRepository.listBySchedule(scheduleId)
        : []
      const validSubIds = new Set(scheduleSubmissions.map((s) => s.id))
      for (const subId of linkedSubmissionIds) {
        if (!validSubIds.has(subId)) {
          throw new ContinuityDomainError(
            `Linked activity submission "${subId}" does not belong to project "${project.id}".`,
            400,
            'INVALID_LINKED_SUBMISSION'
          )
        }
      }
    }

    if (linkedEvidenceKeys.length > 0) {
      const evidenceRecords = await ProjectEvidenceRepository.listByProject(project.id)
      const validEvidenceKeys = new Set(evidenceRecords.map((e) => e.evidenceKey))
      for (const key of linkedEvidenceKeys) {
        if (!validEvidenceKeys.has(key)) {
          throw new ContinuityDomainError(
            `Linked evidence key "${key}" does not exist in Project Intelligence evidence for "${project.id}".`,
            400,
            'INVALID_LINKED_EVIDENCE_KEY'
          )
        }
      }
    }

    const totalSignals =
      linkedTaskIds.length +
      linkedSubmissionIds.length +
      linkedEvidenceKeys.length +
      (demonstrationUrl ? 1 : 0) +
      (deploymentEvidenceUrl ? 1 : 0)

    const computedCoverage =
      totalSignals === 0
        ? 'UNLINKED'
        : linkedTaskIds.length > 0 && (linkedEvidenceKeys.length > 0 || linkedSubmissionIds.length > 0)
        ? 'LINKED'
        : 'PARTIAL'

    // If a student edits an already verified mapping, require re-verification
    const facultyVerificationStatus =
      actor.role === 'student' ? 'PENDING' : existing?.facultyVerificationStatus || 'PENDING'

    const saved = await RequirementTraceabilityRepository.upsertByObjectiveKey({
      projectId: project.id,
      objectiveKey,
      objectiveText,
      targetModule,
      linkedTaskIds,
      linkedSubmissionIds,
      linkedEvidenceKeys,
      testEvidenceNote,
      demonstrationUrl,
      deploymentEvidenceUrl,
      coverageStatus: computedCoverage,
      provenance: actor.role === 'student' ? 'STUDENT_SUBMITTED' : 'FACULTY_VERIFIED',
      facultyVerificationStatus,
      facultyReviewNote: existing?.facultyReviewNote,
      reviewedByFacultyId:
        actor.role === 'student' ? undefined : existing?.reviewedByFacultyId,
      reviewedByFacultyName:
        actor.role === 'student' ? undefined : existing?.reviewedByFacultyName,
      reviewedAt: actor.role === 'student' ? undefined : existing?.reviewedAt,
      updatedByUserId: actor.id,
    })

    await AuditLogRepository.record({
      projectId: project.id,
      action: 'TRACEABILITY_UPDATED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName || actor.role,
      notes: `Traceability updated for objective "${objectiveKey}" (${saved.coverageStatus}).`,
    })

    return saved
  }

  async reviewTraceability(
    actor: AuthUser,
    projectId: string,
    objectiveKeyRaw: string,
    input: { status: 'VERIFIED' | 'NEEDS_CORRECTION'; note: string }
  ): Promise<IRequirementTraceabilityRecord> {
    if (actor.role !== 'faculty' && actor.role !== 'admin') {
      throw new ContinuityAccessError(
        'Only assigned faculty or administrators may verify traceability records.',
        'TRACEABILITY_REVIEW_FORBIDDEN'
      )
    }

    const { project } = await this.loadAuthorizedProjectContext(actor, projectId)
    const objectiveKey = validateIdentifierKey(objectiveKeyRaw, 'objectiveKey')
    const existingList = await RequirementTraceabilityRepository.listByProject(project.id)
    const existing = existingList.find((r) => r.objectiveKey === objectiveKey)
    if (!existing) {
      throw notFoundError(
        'TRACEABILITY_NOT_FOUND',
        `Requirement traceability record "${objectiveKey}" was not found.`
      )
    }

    const note = validateBoundedText(input.note, 'note', {
      required: true,
      minLength: 5,
      maxLength: 1000,
    })!

    const nextCoverage = input.status === 'VERIFIED' ? 'FACULTY_VERIFIED' : 'GAP_IDENTIFIED'
    const now = new Date().toISOString()

    const updated = await RequirementTraceabilityRepository.upsertByObjectiveKey({
      ...existing,
      coverageStatus: nextCoverage,
      provenance: 'FACULTY_VERIFIED',
      facultyVerificationStatus: input.status,
      facultyReviewNote: note,
      reviewedByFacultyId: actor.id,
      reviewedByFacultyName: actor.fullName || actor.role,
      reviewedAt: now,
      updatedByUserId: actor.id,
    })

    await AuditLogRepository.record({
      projectId: project.id,
      action: 'TRACEABILITY_UPDATED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName || actor.role,
      previousStatus: existing.facultyVerificationStatus,
      newStatus: input.status,
      notes: `Reviewed objective "${objectiveKey}": ${note}`,
    })

    return updated
  }

  // ==========================================================================
  // 2. Engineering Decision Records (ADRs)
  // ==========================================================================

  async listDecisions(
    actor: AuthUser,
    projectId: string,
    filters?: { search?: string; reviewStatus?: IEngineeringDecision['reviewStatus'] }
  ): Promise<IEngineeringDecision[]> {
    await this.loadAuthorizedProjectContext(actor, projectId)
    const decisions = await EngineeringDecisionRepository.listByProject(projectId, filters)
    return decisions.map((d) => scrubDecisionForActor(d, actor))
  }

  async createDecision(
    actor: AuthUser,
    projectId: string,
    input: {
      decisionKey: string
      title: string
      problemContext: string
      alternativesConsidered?: string[]
      selectedDecision: string
      rationale: string
      tradeOffs: string
      lessonsLearned?: string
      impactedModules?: string[]
      submitForReview?: boolean
      isPublicEligible?: boolean
      provenance?: ProvenanceTag
    }
  ): Promise<IEngineeringDecision> {
    const { project } = await this.loadAuthorizedProjectContext(actor, projectId)
    const decisionKey = validateIdentifierKey(input.decisionKey, 'decisionKey')
    const title = validateBoundedText(input.title, 'title', {
      required: true,
      minLength: 4,
      maxLength: 180,
    })!
    const problemContext = validateBoundedText(input.problemContext, 'problemContext', {
      required: true,
      minLength: 8,
      maxLength: 2000,
    })!
    const selectedDecision = validateBoundedText(input.selectedDecision, 'selectedDecision', {
      required: true,
      minLength: 5,
      maxLength: 1500,
    })!
    const rationale = validateBoundedText(input.rationale, 'rationale', {
      required: true,
      minLength: 5,
      maxLength: 2000,
    })!
    const tradeOffs = validateBoundedText(input.tradeOffs, 'tradeOffs', {
      required: true,
      minLength: 3,
      maxLength: 1500,
    })!
    const lessonsLearned =
      validateBoundedText(input.lessonsLearned, 'lessonsLearned', {
        required: false,
        maxLength: 1500,
      }) || ''
    const alternativesConsidered = validateBoundedStringList(
      input.alternativesConsidered,
      'alternativesConsidered',
      { maxItems: 15, maxItemLength: 240 }
    )
    const impactedModules = validateBoundedStringList(
      input.impactedModules,
      'impactedModules',
      { maxItems: 20, maxItemLength: 120 }
    )

    const requestedProvenance =
      input.provenance && VALID_PROVENANCE_TAGS.has(input.provenance)
        ? input.provenance
        : 'STUDENT_SUBMITTED'
    const safeProvenance: ProvenanceTag =
      actor.role === 'student' && requestedProvenance === 'FACULTY_VERIFIED'
        ? 'STUDENT_SUBMITTED'
        : requestedProvenance

    const created = await EngineeringDecisionRepository.create({
      projectId: project.id,
      decisionKey,
      title,
      problemContext,
      alternativesConsidered,
      selectedDecision,
      rationale,
      tradeOffs,
      lessonsLearned,
      impactedModules,
      provenance: safeProvenance,
      reviewStatus: input.submitForReview ? 'SUBMITTED' : 'DRAFT',
      // Public eligibility cannot take effect until reviewStatus === 'FACULTY_VERIFIED'
      isPublicEligible: false,
      createdByUserId: actor.id,
      createdByName: actor.fullName || actor.role,
    })

    await AuditLogRepository.record({
      projectId: project.id,
      action: 'DECISION_CREATED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName || actor.role,
      newStatus: created.reviewStatus,
      notes: `Created engineering decision "${created.decisionKey}: ${created.title}".`,
    })

    return scrubDecisionForActor(created, actor)
  }

  async updateDecision(
    actor: AuthUser,
    projectId: string,
    decisionId: string,
    input: {
      title?: string
      problemContext?: string
      alternativesConsidered?: string[]
      selectedDecision?: string
      rationale?: string
      tradeOffs?: string
      lessonsLearned?: string
      impactedModules?: string[]
      submitForReview?: boolean
    }
  ): Promise<IEngineeringDecision> {
    const { project } = await this.loadAuthorizedProjectContext(actor, projectId)
    const existing = await EngineeringDecisionRepository.findById(decisionId)
    if (!existing || existing.projectId !== project.id) {
      throw notFoundError('DECISION_NOT_FOUND', 'Engineering decision record was not found.')
    }

    const patch: Partial<IEngineeringDecision> = {}
    if (input.title !== undefined) {
      patch.title = validateBoundedText(input.title, 'title', {
        required: true,
        minLength: 4,
        maxLength: 180,
      })!
    }
    if (input.problemContext !== undefined) {
      patch.problemContext = validateBoundedText(input.problemContext, 'problemContext', {
        required: true,
        minLength: 8,
        maxLength: 2000,
      })!
    }
    if (input.selectedDecision !== undefined) {
      patch.selectedDecision = validateBoundedText(input.selectedDecision, 'selectedDecision', {
        required: true,
        minLength: 5,
        maxLength: 1500,
      })!
    }
    if (input.rationale !== undefined) {
      patch.rationale = validateBoundedText(input.rationale, 'rationale', {
        required: true,
        minLength: 5,
        maxLength: 2000,
      })!
    }
    if (input.tradeOffs !== undefined) {
      patch.tradeOffs = validateBoundedText(input.tradeOffs, 'tradeOffs', {
        required: true,
        minLength: 3,
        maxLength: 1500,
      })!
    }
    if (input.lessonsLearned !== undefined) {
      patch.lessonsLearned =
        validateBoundedText(input.lessonsLearned, 'lessonsLearned', {
          required: false,
          maxLength: 1500,
        }) || ''
    }
    if (input.alternativesConsidered !== undefined) {
      patch.alternativesConsidered = validateBoundedStringList(
        input.alternativesConsidered,
        'alternativesConsidered',
        { maxItems: 15, maxItemLength: 240 }
      )
    }
    if (input.impactedModules !== undefined) {
      patch.impactedModules = validateBoundedStringList(
        input.impactedModules,
        'impactedModules',
        { maxItems: 20, maxItemLength: 120 }
      )
    }

    if (actor.role === 'student') {
      // Editing an ADR after review invalidates verification until faculty re-verifies
      patch.reviewStatus = input.submitForReview ? 'SUBMITTED' : 'DRAFT'
      patch.isPublicEligible = false
      patch.reviewedByFacultyId = undefined
      patch.reviewedByFacultyName = undefined
      patch.reviewedAt = undefined
    } else if (input.submitForReview) {
      patch.reviewStatus = 'SUBMITTED'
    }

    const updated = await EngineeringDecisionRepository.update(existing.id, patch)
    if (!updated) {
      throw notFoundError('DECISION_NOT_FOUND', 'Engineering decision record was not found.')
    }

    await AuditLogRepository.record({
      projectId: project.id,
      action: 'DECISION_UPDATED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName || actor.role,
      previousStatus: existing.reviewStatus,
      newStatus: updated.reviewStatus,
      notes: `Updated engineering decision "${existing.decisionKey}".`,
    })

    return scrubDecisionForActor(updated, actor)
  }

  async reviewDecision(
    actor: AuthUser,
    projectId: string,
    decisionId: string,
    input: {
      decision: 'FACULTY_VERIFIED' | 'CHANGES_REQUESTED'
      isPublicEligible?: boolean
      internalFacultyNotes?: string
    }
  ): Promise<IEngineeringDecision> {
    if (actor.role !== 'faculty' && actor.role !== 'admin') {
      throw new ContinuityAccessError(
        'Only assigned faculty or administrators may verify engineering decisions.',
        'DECISION_REVIEW_FORBIDDEN'
      )
    }

    const { project } = await this.loadAuthorizedProjectContext(actor, projectId)
    const existing = await EngineeringDecisionRepository.findById(decisionId)
    if (!existing || existing.projectId !== project.id) {
      throw notFoundError('DECISION_NOT_FOUND', 'Engineering decision record was not found.')
    }

    const internalFacultyNotes = validateBoundedText(
      input.internalFacultyNotes,
      'internalFacultyNotes',
      { required: false, maxLength: 1500 }
    )

    const isVerified = input.decision === 'FACULTY_VERIFIED'
    const updated = await EngineeringDecisionRepository.update(existing.id, {
      reviewStatus: input.decision,
      isPublicEligible: isVerified ? Boolean(input.isPublicEligible) : false,
      internalFacultyNotes,
      provenance: isVerified ? 'FACULTY_VERIFIED' : existing.provenance,
      reviewedByFacultyId: actor.id,
      reviewedByFacultyName: actor.fullName || actor.role,
      reviewedAt: new Date().toISOString(),
    })
    if (!updated) {
      throw notFoundError('DECISION_NOT_FOUND', 'Engineering decision record was not found.')
    }

    await AuditLogRepository.record({
      projectId: project.id,
      action: 'DECISION_REVIEWED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName || actor.role,
      previousStatus: existing.reviewStatus,
      newStatus: updated.reviewStatus,
      notes: `Reviewed decision "${existing.decisionKey}" as ${updated.reviewStatus}.`,
    })

    await dispatchNoticeSafely({
      recipientId: existing.createdByUserId,
      type: isVerified ? 'SUBMISSION_APPROVED' : 'SUBMISSION_CHANGES_REQUESTED',
      category: 'REVIEW',
      title: `Decision ${existing.decisionKey}: ${isVerified ? 'Verified' : 'Changes Requested'}`,
      message: `Engineering Decision "${existing.title}" marked ${updated.reviewStatus}.`,
      projectId: project.id,
      projectTitle: project.title,
      senderId: actor.id,
      senderName: actor.fullName || actor.role,
    })

    return updated
  }

  // ==========================================================================
  // 3. Project Knowledge Passport
  // ==========================================================================

  async getPassport(actor: AuthUser, projectId: string): Promise<IProjectKnowledgePassport | null> {
    await this.loadAuthorizedProjectContext(actor, projectId)
    const passport = await KnowledgePassportRepository.findByProjectId(projectId)
    return passport ? scrubPassportForActor(passport, actor) : null
  }

  async upsertPassport(
    actor: AuthUser,
    projectId: string,
    input: {
      architectureSummary: string
      moduleInventory?: IPassportModuleEntry[]
      setupPrerequisites?: string[]
      envVariableKeys?: string[]
      runCommands?: IPassportRunCommand[]
      verificationCommands?: IPassportVerificationCommand[]
      knownLimitations?: string[]
      continuationRoadmap?: string[]
      sectionProvenance?: IProjectKnowledgePassport['sectionProvenance']
      submitForReview?: boolean
    }
  ): Promise<IProjectKnowledgePassport> {
    const { project } = await this.loadAuthorizedProjectContext(actor, projectId)
    const existing = await KnowledgePassportRepository.findByProjectId(project.id)

    const architectureSummary = validateBoundedText(input.architectureSummary, 'architectureSummary', {
      required: true,
      minLength: 10,
      maxLength: 3500,
    })!

    if (input.moduleInventory !== undefined && !Array.isArray(input.moduleInventory)) {
      throw new ContinuityDomainError('moduleInventory must be an array.', 400, 'INVALID_MODULES')
    }
    if ((input.moduleInventory || []).length > 30) {
      throw new ContinuityDomainError('moduleInventory cannot exceed 30 entries.', 400, 'TOO_MANY_MODULES')
    }

    const moduleInventory: IPassportModuleEntry[] = (input.moduleInventory || []).map((entry) => {
      if (!entry || typeof entry !== 'object') {
        throw new ContinuityDomainError('Invalid module inventory item.', 400, 'INVALID_MODULE_ENTRY')
      }
      return {
        moduleName: validateBoundedText(entry.moduleName, 'moduleInventory.moduleName', {
          required: true,
          maxLength: 120,
        })!,
        responsibility: validateBoundedText(entry.responsibility, 'moduleInventory.responsibility', {
          required: true,
          maxLength: 600,
        })!,
        dependencies: validateBoundedStringList(entry.dependencies, 'moduleInventory.dependencies', {
          maxItems: 20,
          maxItemLength: 100,
        }),
        entryPoints: validateBoundedStringList(entry.entryPoints, 'moduleInventory.entryPoints', {
          maxItems: 20,
          maxItemLength: 180,
        }),
      }
    })

    const setupPrerequisites = validateBoundedStringList(
      input.setupPrerequisites,
      'setupPrerequisites',
      { maxItems: 30, maxItemLength: 240 }
    )
    const envVariableKeys = validateEnvVariableKeys(input.envVariableKeys || [])
    const runCommands = validatePassportDocumentationCommands<IPassportRunCommand>(
      input.runCommands,
      'runCommands'
    )
    const verificationCommands = validatePassportDocumentationCommands<IPassportVerificationCommand>(
      input.verificationCommands,
      'verificationCommands'
    ).map((cmd) => ({
      label: cmd.label,
      command: cmd.command,
      expectedOutcome:
        validateBoundedText(cmd.expectedOutcome, 'verificationCommands.expectedOutcome', {
          required: true,
          maxLength: 300,
        })!,
    }))
    const knownLimitations = validateBoundedStringList(input.knownLimitations, 'knownLimitations', {
      maxItems: 30,
      maxItemLength: 400,
    })
    const continuationRoadmap = validateBoundedStringList(
      input.continuationRoadmap,
      'continuationRoadmap',
      { maxItems: 30, maxItemLength: 400 }
    )

    const rawProv = input.sectionProvenance || {}
    const pickProv = (tag?: ProvenanceTag): ProvenanceTag | undefined => {
      if (!tag || !VALID_PROVENANCE_TAGS.has(tag)) return undefined
      if (actor.role === 'student' && tag === 'FACULTY_VERIFIED') return 'STUDENT_SUBMITTED'
      return tag
    }

    const sectionProvenance: IProjectKnowledgePassport['sectionProvenance'] = {
      architecture: pickProv(rawProv.architecture) || 'STUDENT_SUBMITTED',
      modules: pickProv(rawProv.modules) || 'STUDENT_SUBMITTED',
      reproduction: pickProv(rawProv.reproduction) || 'STUDENT_SUBMITTED',
      limitations: pickProv(rawProv.limitations) || 'STUDENT_SUBMITTED',
      roadmap: pickProv(rawProv.roadmap) || 'STUDENT_SUBMITTED',
    }

    const nextSignOff =
      actor.role === 'student'
        ? input.submitForReview
          ? 'READY_FOR_REVIEW'
          : 'DRAFT'
        : input.submitForReview
        ? 'READY_FOR_REVIEW'
        : existing?.facultySignOffStatus || 'DRAFT'

    const saved = await KnowledgePassportRepository.upsertByProjectId({
      projectId: project.id,
      architectureSummary,
      moduleInventory,
      setupPrerequisites,
      envVariableKeys,
      runCommands,
      verificationCommands,
      knownLimitations,
      continuationRoadmap,
      sectionProvenance,
      facultySignOffStatus: nextSignOff,
      internalFacultyRemarks: existing?.internalFacultyRemarks,
      verifiedByFacultyId: actor.role === 'student' ? undefined : existing?.verifiedByFacultyId,
      verifiedByFacultyName: actor.role === 'student' ? undefined : existing?.verifiedByFacultyName,
      verifiedAt: actor.role === 'student' ? undefined : existing?.verifiedAt,
      lastUpdatedByUserId: actor.id,
    })

    await AuditLogRepository.record({
      projectId: project.id,
      action: 'PASSPORT_UPDATED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName || actor.role,
      previousStatus: existing?.facultySignOffStatus,
      newStatus: saved.facultySignOffStatus,
      notes: `Updated Knowledge Passport (${saved.envVariableKeys.length} env keys declared).`,
    })

    return scrubPassportForActor(saved, actor)
  }

  async reviewPassport(
    actor: AuthUser,
    projectId: string,
    input: {
      decision: 'FACULTY_VERIFIED' | 'CHANGES_REQUESTED'
      internalFacultyRemarks?: string
    }
  ): Promise<IProjectKnowledgePassport> {
    if (actor.role !== 'faculty' && actor.role !== 'admin') {
      throw new ContinuityAccessError(
        'Only assigned faculty or administrators may verify Knowledge Passports.',
        'PASSPORT_REVIEW_FORBIDDEN'
      )
    }

    const { project } = await this.loadAuthorizedProjectContext(actor, projectId)
    const existing = await KnowledgePassportRepository.findByProjectId(project.id)
    if (!existing) {
      throw notFoundError(
        'PASSPORT_NOT_FOUND',
        'Knowledge Passport must be created before it can be reviewed.'
      )
    }

    const internalFacultyRemarks = validateBoundedText(
      input.internalFacultyRemarks,
      'internalFacultyRemarks',
      { required: false, maxLength: 1500 }
    )
    const verified = input.decision === 'FACULTY_VERIFIED'

    const updated = await KnowledgePassportRepository.upsertByProjectId({
      ...existing,
      facultySignOffStatus: input.decision,
      internalFacultyRemarks,
      verifiedByFacultyId: actor.id,
      verifiedByFacultyName: actor.fullName || actor.role,
      verifiedAt: verified ? new Date().toISOString() : undefined,
      lastUpdatedByUserId: actor.id,
    })

    await AuditLogRepository.record({
      projectId: project.id,
      action: 'PASSPORT_UPDATED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName || actor.role,
      previousStatus: existing.facultySignOffStatus,
      newStatus: updated.facultySignOffStatus,
      notes: `Faculty reviewed Knowledge Passport as ${updated.facultySignOffStatus}.`,
    })

    await dispatchNoticeSafely({
      recipientId: project.uploadedBy,
      type: verified ? 'SUBMISSION_APPROVED' : 'SUBMISSION_CHANGES_REQUESTED',
      category: 'REVIEW',
      title: `Knowledge Passport ${verified ? 'Verified' : 'Needs Changes'}`,
      message: `Your Knowledge Passport for "${project.title}" is now ${updated.facultySignOffStatus}.`,
      projectId: project.id,
      projectTitle: project.title,
      senderId: actor.id,
      senderName: actor.fullName || actor.role,
    })

    return updated
  }

  // ==========================================================================
  // 4. Individual Module Understanding (Strictly Private)
  // ==========================================================================

  async listModuleUnderstanding(
    actor: AuthUser,
    projectId: string
  ): Promise<IModuleUnderstandingRecord[]> {
    await this.loadAuthorizedProjectContext(actor, projectId)
    // Students read strictly their own private records; teammates cannot view each other's explanations
    const studentFilter = actor.role === 'student' ? actor.id : undefined
    return ModuleUnderstandingRepository.listByProject(projectId, studentFilter)
  }

  async upsertOwnModuleUnderstanding(
    actor: AuthUser,
    projectId: string,
    moduleKeyRaw: string,
    input: {
      targetStudentId?: string
      moduleName: string
      studentExplanation: string
      designChoicesAndEdgeCases: string
      walkthroughReference?: string
      submitForReview?: boolean
    }
  ): Promise<IModuleUnderstandingRecord> {
    const project = await ProjectRepository.findById(projectId)
    if (!project) {
      throw notFoundError('PROJECT_NOT_FOUND', 'Academic project was not found.')
    }
    const team = await resolveProjectTeam(project)

    assertCanWriteOwnModuleUnderstanding({
      actor,
      targetStudentId: input.targetStudentId || actor.id,
      project,
      projectTeam: team,
    })

    const moduleKey = validateIdentifierKey(moduleKeyRaw, 'moduleKey')
    const moduleName = validateBoundedText(input.moduleName, 'moduleName', {
      required: true,
      minLength: 2,
      maxLength: 140,
    })!
    const studentExplanation = validateBoundedText(
      input.studentExplanation,
      'studentExplanation',
      { required: true, minLength: 15, maxLength: 3500 }
    )!
    const designChoicesAndEdgeCases = validateBoundedText(
      input.designChoicesAndEdgeCases,
      'designChoicesAndEdgeCases',
      { required: true, minLength: 10, maxLength: 3000 }
    )!
    const walkthroughReference = validateWalkthroughReference(input.walkthroughReference)

    const existingMine = (await ModuleUnderstandingRepository.listByProject(project.id, actor.id)).find(
      (r) => r.moduleKey === moduleKey
    )

    const nextStatus = input.submitForReview ? 'SUBMITTED' : 'DRAFT'
    const now = new Date().toISOString()

    const saved = await ModuleUnderstandingRepository.upsertByStudentModule({
      projectId: project.id,
      studentId: actor.id,
      studentName: actor.fullName || 'Student',
      moduleKey,
      moduleName,
      studentExplanation,
      designChoicesAndEdgeCases,
      walkthroughReference,
      status: nextStatus,
      facultyFeedback: existingMine?.facultyFeedback,
      facultyUnderstandingStatus: undefined,
      reviewedByFacultyId: undefined,
      reviewedByFacultyName: undefined,
      reviewedAt: undefined,
      submittedAt: input.submitForReview ? now : existingMine?.submittedAt,
    })

    await AuditLogRepository.record({
      projectId: project.id,
      action: 'MODULE_UNDERSTANDING_SUBMITTED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName || 'Student',
      previousStatus: existingMine?.status,
      newStatus: saved.status,
      notes: `Recorded own module understanding for "${saved.moduleKey}" (${saved.status}).`,
    })

    return saved
  }

  async reviewModuleUnderstanding(
    actor: AuthUser,
    projectId: string,
    recordId: string,
    input: {
      facultyUnderstandingStatus: FacultyUnderstandingAssessment
      facultyFeedback: string
    }
  ): Promise<IModuleUnderstandingRecord> {
    const project = await ProjectRepository.findById(projectId)
    if (!project) {
      throw notFoundError('PROJECT_NOT_FOUND', 'Academic project was not found.')
    }
    const team = await resolveProjectTeam(project)

    assertCanReviewModuleUnderstanding({ actor, project, projectTeam: team })

    const existing = await ModuleUnderstandingRepository.findById(recordId)
    if (!existing || existing.projectId !== project.id) {
      throw notFoundError(
        'MODULE_UNDERSTANDING_NOT_FOUND',
        'Individual module understanding record was not found.'
      )
    }

    const facultyFeedback = validateBoundedText(input.facultyFeedback, 'facultyFeedback', {
      required: true,
      minLength: 5,
      maxLength: 1500,
    })!

    const nextStatus =
      input.facultyUnderstandingStatus === 'NEEDS_FOLLOW_UP' ? 'NEEDS_CLARIFICATION' : 'REVIEWED'

    const updated = await ModuleUnderstandingRepository.update(existing.id, {
      status: nextStatus,
      facultyFeedback,
      facultyUnderstandingStatus: input.facultyUnderstandingStatus,
      reviewedByFacultyId: actor.id,
      reviewedByFacultyName: actor.fullName || actor.role,
      reviewedAt: new Date().toISOString(),
    })
    if (!updated) {
      throw notFoundError(
        'MODULE_UNDERSTANDING_NOT_FOUND',
        'Individual module understanding record was not found.'
      )
    }

    await AuditLogRepository.record({
      projectId: project.id,
      action: 'MODULE_UNDERSTANDING_REVIEWED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName || actor.role,
      previousStatus: existing.status,
      newStatus: updated.status,
      notes: `Evaluated module understanding "${existing.moduleKey}" as ${input.facultyUnderstandingStatus}.`,
    })

    await dispatchNoticeSafely({
      recipientId: existing.studentId,
      type:
        input.facultyUnderstandingStatus === 'NEEDS_FOLLOW_UP'
          ? 'SUBMISSION_CHANGES_REQUESTED'
          : 'SUBMISSION_FEEDBACK_ADDED',
      category: 'REVIEW',
      title: `Module Understanding Reviewed: ${existing.moduleName}`,
      message: `Faculty marked "${existing.moduleName}" as ${input.facultyUnderstandingStatus}.`,
      projectId: project.id,
      projectTitle: project.title,
      senderId: actor.id,
      senderName: actor.fullName || actor.role,
    })

    return updated
  }

  // ==========================================================================
  // 5. Fresh-Team Reproduction Challenge
  // ==========================================================================

  private async loadAuthorizedChallengerContext(actor: AuthUser, challengeId: string) {
    const challenge = await ReproductionChallengeRepository.findById(challengeId)
    if (!challenge) {
      throw notFoundError('CHALLENGE_NOT_FOUND', 'Reproduction Challenge was not found.')
    }
    const challengerTeam = await ProjectTeamRepository.findById(challenge.challengerTeamId)
    if (!challengerTeam) {
      throw notFoundError('CHALLENGER_TEAM_NOT_FOUND', 'Challenger team record no longer exists.')
    }
    const targetProject = await ProjectRepository.findById(challenge.targetProjectId)

    return { challenge, challengerTeam, targetProject }
  }

  private assertActiveChallengerMember(actor: AuthUser, team: IProjectTeam): void {
    if (actor.role !== 'student') {
      throw new ContinuityAccessError(
        'Only active challenger team students may perform this reproduction workflow step.',
        'CHALLENGER_STUDENT_ONLY'
      )
    }
    if (team.status === 'DISBANDED') {
      throw new ContinuityConflictError(
        'A disbanded challenger team cannot modify a reproduction challenge.',
        'CHALLENGER_TEAM_DISBANDED'
      )
    }
    const isAccepted =
      team.ownerId === actor.id ||
      team.members.some((m) => m.studentId === actor.id && m.invitationStatus === 'ACCEPTED')
    if (!isAccepted) {
      throw new ContinuityAccessError(
        'You must be an active accepted member of the challenger team.',
        'NOT_CHALLENGER_TEAM_MEMBER'
      )
    }
  }

  async listReproductionChallenges(
    actor: AuthUser,
    filters?: { needsSupervisor?: boolean; status?: string }
  ): Promise<IReproductionChallenge[]> {
    let rows: IReproductionChallenge[] = []
    if (actor.role === 'admin') {
      rows = await ReproductionChallengeRepository.listAll()
    } else if (actor.role === 'faculty') {
      rows = await ReproductionChallengeRepository.listForFaculty(actor.id)
    } else {
      const studentTeams = await ProjectTeamRepository.listForStudent(actor.id)
      const activeTeamIds = studentTeams
        .filter(
          (t) =>
            t.status !== 'DISBANDED' &&
            (t.ownerId === actor.id ||
              t.members.some((m) => m.studentId === actor.id && m.invitationStatus === 'ACCEPTED'))
        )
        .map((t) => t.id)
      rows = await ReproductionChallengeRepository.listByChallengerTeams(activeTeamIds)
    }

    if (filters?.needsSupervisor) {
      rows = rows.filter((r) => r.supervisorResolutionStatus === 'NEEDS_ADMIN_ASSIGNMENT')
    }
    if (filters?.status) {
      rows = rows.filter((r) => r.status === filters.status)
    }

    const targetProjectIds = [...new Set(rows.map((r) => r.targetProjectId).filter(Boolean))]
    const loadedProjects = await Promise.all(targetProjectIds.map((id) => ProjectRepository.findById(id)))
    const projectById = new Map(
      loadedProjects
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
        .map((p) => [p.id, p])
    )

    return rows.map((r) => scrubChallengeForViewer(r, actor, projectById.get(r.targetProjectId)))
  }

  async startReproductionChallenge(
    actor: AuthUser,
    input: { targetProjectId: string; challengerTeamId: string }
  ): Promise<IReproductionChallenge> {
    const targetProject = await ProjectRepository.findById(input.targetProjectId)
    if (!targetProject) {
      throw notFoundError('TARGET_PROJECT_NOT_FOUND', 'Target published project was not found.')
    }
    const targetTeam = await resolveProjectTeam(targetProject)
    const challengerTeam = await ProjectTeamRepository.findById(input.challengerTeamId)
    if (!challengerTeam) {
      throw notFoundError('CHALLENGER_TEAM_NOT_FOUND', 'Challenger team was not found.')
    }

    assertChallengerTeamDisjointFromTargetProject({
      actor,
      challengerTeam,
      targetProject,
      targetProjectTeam: targetTeam,
    })

    const supervisor = resolveInitialSupervisingGuide(challengerTeam, targetProject)
    const created = await ReproductionChallengeRepository.create({
      targetProjectId: targetProject.id,
      targetProjectTitle: targetProject.title,
      originalProjectGuideId: targetProject.facultyGuide?.facultyId,
      challengerTeamId: challengerTeam.id,
      challengerTeamName: challengerTeam.name,
      challengerOwnerId: challengerTeam.ownerId,
      supervisingFacultyId: supervisor.supervisingFacultyId,
      supervisingFacultyName: supervisor.supervisingFacultyName,
      supervisorResolutionStatus: supervisor.supervisorResolutionStatus,
      supervisorConflictReason: supervisor.supervisorConflictReason,
      adminAssignedSupervisor: supervisor.adminAssignedSupervisor,
      status: 'IN_PROGRESS',
      reproductionOutcome: 'NOT_EVALUATED',
      modificationOutcome: 'NOT_PROPOSED',
      steps: [],
      technicalBlockers: [],
      contextNotes: [],
    })

    await AuditLogRepository.record({
      projectId: targetProject.id,
      action: 'REPRODUCTION_STARTED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName || actor.role,
      newStatus: created.supervisorResolutionStatus,
      notes: `Challenger team "${challengerTeam.name}" started Reproduction Challenge (${created.id}).`,
    })

    if (created.supervisingFacultyId) {
      await dispatchNoticeSafely({
        recipientId: created.supervisingFacultyId,
        type: 'FINAL_REVIEW_REQUESTED',
        category: 'REVIEW',
        title: `Reproduction Challenge Assigned: ${targetProject.title}`,
        message: `Team "${challengerTeam.name}" initiated a Fresh-Team Reproduction Challenge under your supervision.`,
        projectId: targetProject.id,
        projectTitle: targetProject.title,
        senderId: actor.id,
        senderName: actor.fullName || actor.role,
      })
    }

    return scrubChallengeForViewer(created, actor, targetProject)
  }

  async getReproductionChallenge(
    actor: AuthUser,
    challengeId: string
  ): Promise<{ challenge: IReproductionChallenge; report: IHonestReproductionReport }> {
    const { challenge, challengerTeam, targetProject } = await this.loadAuthorizedChallengerContext(
      actor,
      challengeId
    )

    const isAdmin = actor.role === 'admin'
    const isFacultyReviewerOrOrig =
      actor.role === 'faculty' &&
      (challenge.supervisingFacultyId === actor.id ||
        challenge.originalProjectGuideId === actor.id ||
        targetProject?.facultyGuide?.facultyId === actor.id)
    const isChallengerMember =
      actor.role === 'student' &&
      challengerTeam.status !== 'DISBANDED' &&
      (challengerTeam.ownerId === actor.id ||
        challengerTeam.members.some(
          (m) => m.studentId === actor.id && m.invitationStatus === 'ACCEPTED'
        ))

    if (!isAdmin && !isFacultyReviewerOrOrig && !isChallengerMember) {
      throw new ContinuityAccessError(
        'You do not have permission to inspect this Reproduction Challenge.',
        'CHALLENGE_ACCESS_FORBIDDEN'
      )
    }

    const safeChallenge = scrubChallengeForViewer(challenge, actor, targetProject)
    const report = computeHonestReproductionReport(safeChallenge)
    return { challenge: safeChallenge, report }
  }

  async recordReproductionStep(
    actor: AuthUser,
    challengeId: string,
    input: {
      stepKey: string
      category: ReproductionStepCategory
      title: string
      outcome: ReproductionStepOutcome
      evidenceSummary: string
      blockerNote?: string
      evidenceUrl?: string
    }
  ): Promise<{ challenge: IReproductionChallenge; report: IHonestReproductionReport }> {
    const { challenge, challengerTeam, targetProject } = await this.loadAuthorizedChallengerContext(
      actor,
      challengeId
    )
    this.assertActiveChallengerMember(actor, challengerTeam)

    if (ACTIVE_CHALLENGE_LOCKED_STATUSES.has(challenge.status)) {
      throw new ContinuityConflictError(
        `Cannot modify steps while Reproduction Challenge is "${challenge.status}".`,
        'CHALLENGE_LOCKED_FOR_STEP_EDITS'
      )
    }

    if (
      input.category === 'APPROVED_MODIFICATION' &&
      challenge.proposedModification?.approvalStatus !== 'APPROVED' &&
      input.outcome === 'PASS'
    ) {
      throw new ContinuityConflictError(
        'Cannot record APPROVED_MODIFICATION as PASS until a supervising reviewer approves the modification proposal.',
        'MODIFICATION_APPROVAL_REQUIRED'
      )
    }

    const stepKey = validateIdentifierKey(input.stepKey, 'stepKey')
    const title = validateBoundedText(input.title, 'title', {
      required: true,
      minLength: 3,
      maxLength: 160,
    })!
    const evidenceSummary = validateBoundedText(input.evidenceSummary, 'evidenceSummary', {
      required: true,
      minLength: 5,
      maxLength: 1500,
    })!
    const blockerNote = validateBoundedText(input.blockerNote, 'blockerNote', {
      required: false,
      maxLength: 600,
    })
    const verifiedUrl = validateSafeExternalReferenceUrl(input.evidenceUrl, 'evidenceUrl')

    const nextStep: IReproductionStepEntry = {
      stepKey,
      category: input.category,
      title,
      outcome: input.outcome,
      evidenceSummary: verifiedUrl ? `${evidenceSummary} [Evidence URL: ${verifiedUrl}]` : evidenceSummary,
      ...(blockerNote ? { blockerNote } : {}),
      recordedByUserId: actor.id,
      recordedAt: new Date().toISOString(),
    }

    const existingSteps = challenge.steps || []
    const idx = existingSteps.findIndex((s) => s.stepKey === stepKey)
    const nextSteps = [...existingSteps]
    if (idx >= 0) {
      nextSteps[idx] = nextStep
    } else {
      nextSteps.push(nextStep)
    }

    const report = computeHonestReproductionReport({
      id: challenge.id,
      status: challenge.status,
      steps: nextSteps,
      proposedModification: challenge.proposedModification,
      technicalBlockers: challenge.technicalBlockers,
    })

    const updated = await ReproductionChallengeRepository.update(challenge.id, {
      steps: nextSteps,
      reproductionOutcome: report.reproductionOutcome,
      modificationOutcome: report.modificationOutcome,
      technicalBlockers: report.blockers,
      honestSummary: report.summaryStatement,
    })
    if (!updated) {
      throw notFoundError('CHALLENGE_NOT_FOUND', 'Reproduction Challenge was not found.')
    }

    await AuditLogRepository.record({
      projectId: challenge.targetProjectId,
      action: 'REPRODUCTION_STEP_RECORDED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName || actor.role,
      notes: `Recorded reproduction step "${stepKey}" (${input.category}: ${input.outcome}).`,
    })

    return {
      challenge: scrubChallengeForViewer(updated, actor, targetProject),
      report: computeHonestReproductionReport(updated),
    }
  }

  async proposeModification(
    actor: AuthUser,
    challengeId: string,
    input: { title: string; specification: string }
  ): Promise<IReproductionChallenge> {
    const { challenge, challengerTeam, targetProject } = await this.loadAuthorizedChallengerContext(
      actor,
      challengeId
    )
    this.assertActiveChallengerMember(actor, challengerTeam)

    if (ACTIVE_CHALLENGE_LOCKED_STATUSES.has(challenge.status)) {
      throw new ContinuityConflictError(
        `Cannot propose modification while challenge is "${challenge.status}".`,
        'CHALLENGE_LOCKED_FOR_MODIFICATION_PROPOSAL'
      )
    }

    const title = validateBoundedText(input.title, 'title', {
      required: true,
      minLength: 5,
      maxLength: 180,
    })!
    const specification = validateBoundedText(input.specification, 'specification', {
      required: true,
      minLength: 15,
      maxLength: 2500,
    })!

    const nextProposedModification = {
      title,
      specification,
      approvalStatus: 'PENDING' as const,
    }

    const report = computeHonestReproductionReport({
      id: challenge.id,
      status: 'MODIFICATION_PROPOSED',
      steps: challenge.steps,
      proposedModification: nextProposedModification,
      technicalBlockers: challenge.technicalBlockers,
    })

    const updated = await ReproductionChallengeRepository.update(challenge.id, {
      status: 'MODIFICATION_PROPOSED',
      proposedModification: nextProposedModification,
      modificationOutcome: report.modificationOutcome,
      honestSummary: report.summaryStatement,
    })
    if (!updated) {
      throw notFoundError('CHALLENGE_NOT_FOUND', 'Reproduction Challenge was not found.')
    }

    await AuditLogRepository.record({
      projectId: challenge.targetProjectId,
      action: 'REPRODUCTION_MODIFICATION_PROPOSED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName || actor.role,
      newStatus: 'MODIFICATION_PROPOSED',
      notes: `Proposed challenge modification "${title}".`,
    })

    await dispatchNoticeSafely({
      recipientId: challenge.supervisingFacultyId,
      type: 'FINAL_REVIEW_REQUESTED',
      category: 'REVIEW',
      title: `Modification Proposal Submitted (${challenge.targetProjectTitle})`,
      message: `Challenger team "${challenge.challengerTeamName}" proposed: ${title}.`,
      projectId: challenge.targetProjectId,
      projectTitle: challenge.targetProjectTitle,
      senderId: actor.id,
      senderName: actor.fullName || actor.role,
    })

    return scrubChallengeForViewer(updated, actor, targetProject)
  }

  async reviewProposedModification(
    actor: AuthUser,
    challengeId: string,
    input: { decision: 'APPROVED' | 'REJECTED'; reviewNote: string }
  ): Promise<IReproductionChallenge> {
    const { challenge, targetProject } = await this.loadAuthorizedChallengerContext(
      actor,
      challengeId
    )
    assertCanSuperviseReproductionChallenge(actor, challenge, targetProject)

    if (!challenge.proposedModification) {
      throw notFoundError(
        'MODIFICATION_PROPOSAL_NOT_FOUND',
        'No modification proposal exists on this Reproduction Challenge.'
      )
    }

    const reviewNote = validateBoundedText(input.reviewNote, 'reviewNote', {
      required: true,
      minLength: 5,
      maxLength: 1000,
    })!

    const nextMod = {
      ...challenge.proposedModification,
      approvalStatus: input.decision,
      approvedByFacultyId: actor.id,
      approvedByFacultyName: actor.fullName || actor.role,
      reviewNote,
      reviewedAt: new Date().toISOString(),
    }

    const report = computeHonestReproductionReport({
      id: challenge.id,
      status: challenge.status,
      steps: challenge.steps,
      proposedModification: nextMod,
      technicalBlockers: challenge.technicalBlockers,
    })

    const updated = await ReproductionChallengeRepository.update(challenge.id, {
      proposedModification: nextMod,
      modificationOutcome: report.modificationOutcome,
      honestSummary: report.summaryStatement,
    })
    if (!updated) {
      throw notFoundError('CHALLENGE_NOT_FOUND', 'Reproduction Challenge was not found.')
    }

    await AuditLogRepository.record({
      projectId: challenge.targetProjectId,
      action: 'REPRODUCTION_MODIFICATION_REVIEWED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName || actor.role,
      newStatus: input.decision,
      notes: `Modification proposal ${input.decision}: ${reviewNote}`,
    })

    await dispatchNoticeSafely({
      recipientId: challenge.challengerOwnerId,
      type: input.decision === 'APPROVED' ? 'SUBMISSION_APPROVED' : 'SUBMISSION_CHANGES_REQUESTED',
      category: 'REVIEW',
      title: `Modification Proposal ${input.decision}`,
      message: `Supervisor reviewed modification "${challenge.proposedModification.title}": ${reviewNote}`,
      projectId: challenge.targetProjectId,
      projectTitle: challenge.targetProjectTitle,
      senderId: actor.id,
      senderName: actor.fullName || actor.role,
    })

    return updated
  }

  async addContextNote(
    actor: AuthUser,
    challengeId: string,
    input: { note: string }
  ): Promise<IReproductionChallenge> {
    const { challenge, targetProject } = await this.loadAuthorizedChallengerContext(
      actor,
      challengeId
    )
    const roleLabel = assertCanAddReproductionContextNote(actor, challenge, targetProject)
    const note = validateBoundedText(input.note, 'note', {
      required: true,
      minLength: 5,
      maxLength: 1500,
    })!

    const nextNotes = [
      ...(challenge.contextNotes || []),
      {
        id: `ctx-${crypto.randomUUID()}`,
        authorId: actor.id,
        authorName: actor.fullName || actor.role,
        roleLabel,
        note,
        createdAt: new Date().toISOString(),
      },
    ]

    const updated = await ReproductionChallengeRepository.update(challenge.id, {
      contextNotes: nextNotes,
    })
    if (!updated) {
      throw notFoundError('CHALLENGE_NOT_FOUND', 'Reproduction Challenge was not found.')
    }

    return scrubChallengeForViewer(updated, actor, targetProject)
  }

  async submitReproductionChallenge(
    actor: AuthUser,
    challengeId: string,
    input: { technicalBlockers?: string[] }
  ): Promise<{ challenge: IReproductionChallenge; report: IHonestReproductionReport }> {
    const { challenge, challengerTeam, targetProject } = await this.loadAuthorizedChallengerContext(
      actor,
      challengeId
    )
    this.assertActiveChallengerMember(actor, challengerTeam)

    if (challenge.status === 'VERIFIED' || challenge.status === 'FAILED') {
      throw new ContinuityConflictError(
        `Reproduction Challenge is already finalized as "${challenge.status}".`,
        'CHALLENGE_ALREADY_FINALIZED'
      )
    }

    const recordedSteps = (challenge.steps || []).filter((s) => s.outcome !== 'PENDING')
    if (recordedSteps.length === 0) {
      throw new ContinuityDomainError(
        'Record at least one completed/failed reproduction step before submitting for supervision review.',
        400,
        'NO_RECORDED_REPRODUCTION_STEPS'
      )
    }

    const extraBlockers = validateBoundedStringList(input.technicalBlockers, 'technicalBlockers', {
      maxItems: 25,
      maxItemLength: 400,
    })

    const report = computeHonestReproductionReport({
      id: challenge.id,
      status: 'SUBMITTED_FOR_REVIEW',
      steps: challenge.steps,
      proposedModification: challenge.proposedModification,
      technicalBlockers: [...(challenge.technicalBlockers || []), ...extraBlockers],
    })

    const updated = await ReproductionChallengeRepository.update(challenge.id, {
      status: 'SUBMITTED_FOR_REVIEW',
      reproductionOutcome: report.reproductionOutcome,
      modificationOutcome: report.modificationOutcome,
      technicalBlockers: report.blockers,
      honestSummary: report.summaryStatement,
      submittedAt: new Date().toISOString(),
    })
    if (!updated) {
      throw notFoundError('CHALLENGE_NOT_FOUND', 'Reproduction Challenge was not found.')
    }

    await AuditLogRepository.record({
      projectId: challenge.targetProjectId,
      action: 'REPRODUCTION_SUBMITTED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName || actor.role,
      previousStatus: challenge.status,
      newStatus: 'SUBMITTED_FOR_REVIEW',
      notes: `Submitted Reproduction Challenge (${report.reproductionOutcome} / ${report.modificationOutcome}).`,
    })

    await dispatchNoticeSafely({
      recipientId: challenge.supervisingFacultyId,
      type: 'FINAL_REVIEW_REQUESTED',
      category: 'REVIEW',
      title: `Reproduction Report Submitted: ${challenge.targetProjectTitle}`,
      message: `Challenger team "${challenge.challengerTeamName}" submitted verification report for review.`,
      projectId: challenge.targetProjectId,
      projectTitle: challenge.targetProjectTitle,
      senderId: actor.id,
      senderName: actor.fullName || actor.role,
    })

    return {
      challenge: scrubChallengeForViewer(updated, actor, targetProject),
      report,
    }
  }

  async assignSupervisorByAdmin(
    actor: AuthUser,
    challengeId: string,
    input: { facultyId: string }
  ): Promise<IReproductionChallenge> {
    if (actor.role !== 'admin') {
      throw new ContinuityAccessError(
        'Only administrators may assign or resolve challenge supervisors.',
        'ADMIN_SUPERVISOR_RESOLUTION_REQUIRED'
      )
    }

    const { challenge, targetProject } = await this.loadAuthorizedChallengerContext(
      actor,
      challengeId
    )
    const assignedUser = await UserRepository.findById(input.facultyId)
    if (!assignedUser) {
      throw notFoundError('FACULTY_USER_NOT_FOUND', 'Requested supervising faculty user was not found.')
    }
    if (!assignedUser.isActive || getEffectiveApprovalStatus(assignedUser) !== 'APPROVED') {
      throw new ContinuityConflictError(
        'Selected faculty supervisor must have an active approved faculty account.',
        'FACULTY_SUPERVISOR_UNAPPROVED'
      )
    }

    const resolution = validateAdminSupervisorResolution({
      actor,
      assignedFaculty: {
        id: assignedUser.id,
        role: assignedUser.role,
        fullName: assignedUser.fullName,
      },
      targetProject,
      challenge,
    })

    const updated = await ReproductionChallengeRepository.update(challenge.id, resolution)
    if (!updated) {
      throw notFoundError('CHALLENGE_NOT_FOUND', 'Reproduction Challenge was not found.')
    }

    await AuditLogRepository.record({
      projectId: challenge.targetProjectId,
      action: 'REPRODUCTION_SUPERVISOR_ASSIGNED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName || 'Admin',
      previousStatus: challenge.supervisorResolutionStatus,
      newStatus: updated.supervisorResolutionStatus,
      notes: `Admin assigned "${assignedUser.fullName}" (${assignedUser.id}) to supervise Reproduction Challenge.`,
    })

    await dispatchNoticeSafely({
      recipientId: assignedUser.id,
      type: 'FINAL_REVIEW_REQUESTED',
      category: 'REVIEW',
      title: `Independent Supervision Assigned: ${challenge.targetProjectTitle}`,
      message: `Admin assigned you to supervise Reproduction Challenge by "${challenge.challengerTeamName}".`,
      projectId: challenge.targetProjectId,
      projectTitle: challenge.targetProjectTitle,
      senderId: actor.id,
      senderName: actor.fullName || 'Admin',
    })

    return updated
  }

  async reviewAndFinalizeReproduction(
    actor: AuthUser,
    challengeId: string,
    input: {
      decision: 'VERIFIED' | 'NEEDS_REWORK' | 'FAILED'
      reproductionOutcome?: ReproductionOutcome
      modificationOutcome?: ModificationOutcome
      honestSummary?: string
      internalSupervisorNotes?: string
    }
  ): Promise<{ challenge: IReproductionChallenge; report: IHonestReproductionReport }> {
    const { challenge, targetProject } = await this.loadAuthorizedChallengerContext(
      actor,
      challengeId
    )
    assertCanSuperviseReproductionChallenge(actor, challenge, targetProject)

    const derived = computeHonestReproductionReport(challenge)
    const nextReproductionOutcome = input.reproductionOutcome ?? derived.reproductionOutcome
    const nextModificationOutcome = input.modificationOutcome ?? derived.modificationOutcome

    validateSeparateChallengeOutcomes(
      nextReproductionOutcome,
      nextModificationOutcome,
      Boolean(challenge.proposedModification)
    )

    const honestSummary =
      validateBoundedText(input.honestSummary, 'honestSummary', {
        required: false,
        maxLength: 2000,
      }) || derived.summaryStatement

    const internalSupervisorNotes = validateBoundedText(
      input.internalSupervisorNotes,
      'internalSupervisorNotes',
      { required: false, maxLength: 1500 }
    )

    const now = new Date().toISOString()
    const isFinalized = input.decision === 'VERIFIED' || input.decision === 'FAILED'

    const updated = await ReproductionChallengeRepository.update(challenge.id, {
      status: input.decision,
      reproductionOutcome: nextReproductionOutcome,
      modificationOutcome: nextModificationOutcome,
      honestSummary,
      internalSupervisorNotes,
      verifiedByFacultyId: isFinalized ? actor.id : undefined,
      verifiedByFacultyName: isFinalized ? actor.fullName || actor.role : undefined,
      verifiedAt: isFinalized ? now : undefined,
    })
    if (!updated) {
      throw notFoundError('CHALLENGE_NOT_FOUND', 'Reproduction Challenge was not found.')
    }

    await AuditLogRepository.record({
      projectId: challenge.targetProjectId,
      action: 'REPRODUCTION_REVIEWED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName || actor.role,
      previousStatus: challenge.status,
      newStatus: updated.status,
      notes: `Supervising evaluation: ${updated.status} (Reproduction: ${updated.reproductionOutcome}, Modification: ${updated.modificationOutcome}).`,
    })

    await dispatchNoticeSafely({
      recipientId: challenge.challengerOwnerId,
      type: input.decision === 'VERIFIED' ? 'SUBMISSION_APPROVED' : 'SUBMISSION_CHANGES_REQUESTED',
      category: 'REVIEW',
      title: `Reproduction Challenge ${updated.status}`,
      message: `Reproduction: ${updated.reproductionOutcome} | Modification: ${updated.modificationOutcome}`,
      projectId: challenge.targetProjectId,
      projectTitle: challenge.targetProjectTitle,
      senderId: actor.id,
      senderName: actor.fullName || actor.role,
    })

    return {
      challenge: updated,
      report: {
        ...derived,
        workflowStatus: updated.status,
        reproductionOutcome: updated.reproductionOutcome,
        modificationOutcome: updated.modificationOutcome,
        summaryStatement: updated.honestSummary || derived.summaryStatement,
      },
    }
  }

  // ==========================================================================
  // 6. Verification Report & Public Continuity Dossier
  // ==========================================================================

  async getProjectVerificationReport(actor: AuthUser, projectId: string) {
    const { project } = await this.loadAuthorizedProjectContext(actor, projectId)

    const [evidence, readiness, traceability, decisions, passport, understandings, reproductions] =
      await Promise.all([
        ProjectEvidenceRepository.listByProject(project.id),
        ReadinessAssessmentRepository.findByProjectId(project.id),
        RequirementTraceabilityRepository.listByProject(project.id),
        EngineeringDecisionRepository.listByProject(project.id),
        KnowledgePassportRepository.findByProjectId(project.id),
        ModuleUnderstandingRepository.listByProject(
          project.id,
          actor.role === 'student' ? actor.id : undefined
        ),
        ReproductionChallengeRepository.listByTargetProject(project.id),
      ])

    const verifiedEvidenceCount = evidence.filter((e) => e.verificationStatus === 'VERIFIED').length
    const failedEvidenceCount = evidence.filter((e) => e.verificationStatus === 'FAILED').length
    const verifiedObjectivesCount = traceability.filter(
      (t) => t.facultyVerificationStatus === 'VERIFIED'
    ).length
    const verifiedDecisionsCount = decisions.filter(
      (d) => d.reviewStatus === 'FACULTY_VERIFIED'
    ).length
    const verifiedReproductions = reproductions.filter(
      (r) => r.status === 'VERIFIED' || r.status === 'FAILED'
    )

    const unresolvedReasons: string[] = []
    if (evidence.length === 0) unresolvedReasons.push('No project evidence records submitted yet.')
    if (failedEvidenceCount > 0) {
      unresolvedReasons.push(`${failedEvidenceCount} evidence record(s) failed verification.`)
    }
    if (traceability.length === 0) {
      unresolvedReasons.push('Requirement traceability matrix has no recorded objectives.')
    } else if (verifiedObjectivesCount < traceability.length) {
      unresolvedReasons.push(
        `${traceability.length - verifiedObjectivesCount} objective(s) awaiting faculty traceability verification.`
      )
    }
    if (!passport || passport.facultySignOffStatus !== 'FACULTY_VERIFIED') {
      unresolvedReasons.push(
        passport
          ? `Knowledge Passport status is ${passport.facultySignOffStatus}.`
          : 'Knowledge Passport has not been created yet.'
      )
    }

    return {
      projectId: project.id,
      projectTitle: project.title,
      publicationStatus: project.publicationStatus,
      readinessStatus: readiness?.readinessStatus || 'NOT_ASSESSED',
      evidenceSummary: {
        totalRecords: evidence.length,
        verifiedCount: verifiedEvidenceCount,
        failedCount: failedEvidenceCount,
      },
      traceabilitySummary: {
        totalObjectives: traceability.length,
        verifiedCount: verifiedObjectivesCount,
        gapCount: traceability.filter((t) => t.coverageStatus === 'GAP_IDENTIFIED').length,
      },
      decisionsSummary: {
        totalDecisions: decisions.length,
        facultyVerifiedCount: verifiedDecisionsCount,
        publicEligibleVerifiedCount: decisions.filter(
          (d) => d.reviewStatus === 'FACULTY_VERIFIED' && d.isPublicEligible
        ).length,
      },
      passportSummary: {
        exists: Boolean(passport),
        signOffStatus: passport?.facultySignOffStatus || 'NOT_CREATED',
        envVariableKeysCount: passport?.envVariableKeys.length || 0,
        knownLimitations: passport?.knownLimitations || [],
      },
      moduleUnderstandingSummary: {
        visibleRecordsCount: understandings.length,
        demonstratedCount: understandings.filter(
          (u) => u.facultyUnderstandingStatus === 'DEMONSTRATED'
        ).length,
      },
      reproductionOutcomes: verifiedReproductions.map((r) => ({
        challengeId: r.id,
        challengerTeamName: r.challengerTeamName,
        status: r.status,
        reproductionOutcome: r.reproductionOutcome,
        modificationOutcome: r.modificationOutcome,
        verifiedAt: r.verifiedAt,
        honestSummary: r.honestSummary,
      })),
      unresolvedReasons,
    }
  }

  async getPublicContinuityDossier(projectId: string): Promise<{
    dossier: ISanitizedPublicContinuityDossier
    verificationSummary: {
      verifiedEvidenceCount: number
      totalEvidenceCount: number
      readinessStatus: string
      reproductionAttemptsVerifiedCount: number
    }
  }> {
    const project = await ProjectRepository.findById(projectId)
    if (!project) {
      throw notFoundError('PROJECT_NOT_FOUND', 'Repository project was not found.')
    }

    // Strict fail-closed check: throws 403 unless PUBLISHED and verified
    assertProjectEligibleForPublicContinuity(project)

    const [passport, decisions, reproductions, evidence, readiness] = await Promise.all([
      KnowledgePassportRepository.findByProjectId(project.id),
      EngineeringDecisionRepository.listByProject(project.id),
      ReproductionChallengeRepository.listByTargetProject(project.id),
      ProjectEvidenceRepository.listByProject(project.id),
      ReadinessAssessmentRepository.findByProjectId(project.id),
    ])

    const dossier = sanitizeContinuityForPublicDossier({
      project,
      passport,
      decisions,
      reproductions,
    })

    return {
      dossier,
      verificationSummary: {
        verifiedEvidenceCount: evidence.filter((e) => e.verificationStatus === 'VERIFIED').length,
        totalEvidenceCount: evidence.length,
        readinessStatus: readiness?.readinessStatus || 'NOT_ASSESSED',
        reproductionAttemptsVerifiedCount: dossier.reproductionOutcomes.length,
      },
    }
  }
}

export const continuityService = new ContinuityService()
