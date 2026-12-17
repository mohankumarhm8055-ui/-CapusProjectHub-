import type { AuthUser } from '../../middleware/auth.middleware.js'
import { isValidAssignedFacultyId } from '../proposals/proposal.model.js'
import type { IProject } from '../repository/project.model.js'
import type { IProjectTeam } from '../teams/team.types.js'
import type {
  IEngineeringDecision,
  IProjectKnowledgePassport,
  IReproductionChallenge,
  ISanitizedPublicContinuityDossier,
  SupervisorResolutionStatus,
} from './continuity.types.js'
import {
  ContinuityAccessError,
  ContinuityConflictError,
  validateEnvVariableKeys,
} from './continuity.validators.js'

/**
 * Checks whether a repository project meets strict public verification criteria:
 * PUBLISHED plus either historical verification or faculty approval.
 */
export function isProjectEligibleForPublicContinuity(project?: IProject | null): boolean {
  if (!project) return false
  if (project.publicationStatus !== 'PUBLISHED') return false
  if (project.verificationStatus === 'VERIFIED_HISTORICAL') return true
  return project.verificationStatus === 'FACULTY_APPROVED' && project.reviewStatus === 'APPROVED'
}

/**
 * Throws 403 unless the target project is publicly published and verified.
 */
export function assertProjectEligibleForPublicContinuity(project?: IProject | null): void {
  if (!isProjectEligibleForPublicContinuity(project)) {
    throw new ContinuityAccessError(
      'Public continuity dossiers and reproduction challenges are restricted to published, verified projects.',
      'PROJECT_NOT_PUBLISHED_FOR_CONTINUITY'
    )
  }
}

/**
 * Extracts active participant user IDs for a project or team safely without reading PII fields.
 */
export function collectProjectParticipantIds(project: IProject, projectTeam?: IProjectTeam | null): Set<string> {
  const ids = new Set<string>()
  if (project.uploadedBy) ids.add(project.uploadedBy.trim())

  if (Array.isArray(project.teamMembers)) {
    for (const member of project.teamMembers) {
      if (member && typeof member === 'object') {
        const record = member as unknown as Record<string, unknown>
        if (typeof record.studentId === 'string' && record.studentId.trim()) {
          ids.add(record.studentId.trim())
        }
      }
    }
  }

  if (projectTeam) {
    if (projectTeam.ownerId) ids.add(projectTeam.ownerId.trim())
    for (const member of projectTeam.members || []) {
      if (member.studentId && member.invitationStatus === 'ACCEPTED') {
        ids.add(member.studentId.trim())
      }
    }
  }

  return ids
}

/**
 * Checks if a user is an authorized accepted member/owner of the project or its canonical team.
 */
export function isAcceptedProjectMember(
  userId: string,
  project: IProject,
  projectTeam?: IProjectTeam | null
): boolean {
  const normalized = userId.trim()
  if (!normalized) return false
  if (projectTeam && projectTeam.status === 'DISBANDED') {
    return project.uploadedBy === normalized
  }
  return collectProjectParticipantIds(project, projectTeam).has(normalized)
}

/**
 * Checks if a faculty user holds a genuine, non-placeholder guide assignment on the project or its team.
 */
export function isAuthorizedProjectFaculty(
  facultyUserId: string,
  project: IProject,
  projectTeam?: IProjectTeam | null
): boolean {
  const normalized = facultyUserId.trim()
  if (!isValidAssignedFacultyId(normalized)) return false

  const projectGuideId = project.facultyGuide?.facultyId
  if (isValidAssignedFacultyId(projectGuideId) && projectGuideId!.trim() === normalized) {
    return true
  }

  const teamGuideId = projectTeam?.facultyGuideId
  if (isValidAssignedFacultyId(teamGuideId) && teamGuideId!.trim() === normalized) {
    return true
  }

  return false
}

/**
 * Enforces strict separation between challenger team and target project team/guide:
 * a team cannot attempt reproduction on its own project or any project overlapping its members.
 */
export function assertChallengerTeamDisjointFromTargetProject(params: {
  actor: AuthUser
  challengerTeam: IProjectTeam
  targetProject: IProject
  targetProjectTeam?: IProjectTeam | null
}): void {
  const { actor, challengerTeam, targetProject, targetProjectTeam } = params

  assertProjectEligibleForPublicContinuity(targetProject)

  if (actor.role !== 'student') {
    throw new ContinuityAccessError(
      'Only an authorized student challenger team may initiate a Reproduction Challenge.',
      'CHALLENGER_STUDENT_ROLE_REQUIRED'
    )
  }

  if (challengerTeam.status === 'DISBANDED') {
    throw new ContinuityConflictError(
      'A disbanded team cannot initiate a Reproduction Challenge.',
      'CHALLENGER_TEAM_DISBANDED'
    )
  }

  const challengerParticipantIds = new Set<string>()
  if (challengerTeam.ownerId) challengerParticipantIds.add(challengerTeam.ownerId.trim())
  for (const member of challengerTeam.members || []) {
    if (member.studentId && member.invitationStatus === 'ACCEPTED') {
      challengerParticipantIds.add(member.studentId.trim())
    }
  }

  if (!challengerParticipantIds.has(actor.id.trim())) {
    throw new ContinuityAccessError(
      'You must be an active accepted member of the challenger team to start or update this challenge.',
      'NOT_CHALLENGER_TEAM_MEMBER'
    )
  }

  if (targetProject.teamId && targetProject.teamId === challengerTeam.id) {
    throw new ContinuityConflictError(
      'Self-reproduction blocked: challenger team matches target project team.',
      'SELF_REPRODUCTION_TEAM_MATCH'
    )
  }

  const targetParticipantIds = collectProjectParticipantIds(targetProject, targetProjectTeam)
  for (const id of challengerParticipantIds) {
    if (targetParticipantIds.has(id)) {
      throw new ContinuityConflictError(
        'Self-reproduction blocked: challenger team shares a member or owner with the target project.',
        'CHALLENGER_TARGET_MEMBER_OVERLAP'
      )
    }
  }

  const originalGuideId = targetProject.facultyGuide?.facultyId?.trim()
  if (originalGuideId && originalGuideId === actor.id.trim()) {
    throw new ContinuityConflictError(
      'Target project guide cannot initiate a student reproduction challenge on their own supervised project.',
      'TARGET_GUIDE_CHALLENGE_FORBIDDEN'
    )
  }
}

export interface IResolvedChallengeSupervisor {
  supervisingFacultyId?: string
  supervisingFacultyName?: string
  supervisorResolutionStatus: SupervisorResolutionStatus
  supervisorConflictReason?: string
  adminAssignedSupervisor: boolean
}

/**
 * Resolves initial supervision for a Fresh-Team Reproduction Challenge:
 * - Defaults to challenger team's assigned faculty guide when valid and distinct from original guide.
 * - Flags NEEDS_ADMIN_ASSIGNMENT when unavailable or conflicting with the original project guide,
 *   ensuring the original project guide can never automatically approve the independent challenge.
 */
export function resolveInitialSupervisingGuide(
  challengerTeam: IProjectTeam,
  targetProject: IProject
): IResolvedChallengeSupervisor {
  const originalGuideId = isValidAssignedFacultyId(targetProject.facultyGuide?.facultyId)
    ? targetProject.facultyGuide!.facultyId!.trim()
    : undefined

  const challengerGuideId = isValidAssignedFacultyId(challengerTeam.facultyGuideId)
    ? challengerTeam.facultyGuideId!.trim()
    : undefined

  if (!challengerGuideId) {
    return {
      supervisingFacultyId: undefined,
      supervisingFacultyName: undefined,
      supervisorResolutionStatus: 'NEEDS_ADMIN_ASSIGNMENT',
      supervisorConflictReason: 'Challenger team does not have a valid assigned faculty guide.',
      adminAssignedSupervisor: false,
    }
  }

  if (originalGuideId && challengerGuideId === originalGuideId) {
    return {
      supervisingFacultyId: undefined,
      supervisingFacultyName: undefined,
      supervisorResolutionStatus: 'NEEDS_ADMIN_ASSIGNMENT',
      supervisorConflictReason:
        'Challenger team faculty guide is also the original project guide. Admin must assign an independent supervising faculty reviewer.',
      adminAssignedSupervisor: false,
    }
  }

  return {
    supervisingFacultyId: challengerGuideId,
    supervisingFacultyName: challengerTeam.facultyGuideName,
    supervisorResolutionStatus: 'CHALLENGER_GUIDE_ASSIGNED',
    adminAssignedSupervisor: false,
  }
}

/**
 * Validates Admin-initiated resolution of unavailable or conflicting challenge supervisors.
 */
export function validateAdminSupervisorResolution(params: {
  actor: AuthUser
  assignedFaculty: { id: string; role: string; fullName?: string }
  targetProject?: IProject | null
  challenge: IReproductionChallenge
}): IResolvedChallengeSupervisor {
  const { actor, assignedFaculty, targetProject, challenge } = params

  if (actor.role !== 'admin') {
    throw new ContinuityAccessError(
      'Only an administrator may resolve or reassign Reproduction Challenge supervision.',
      'ADMIN_SUPERVISOR_RESOLUTION_REQUIRED'
    )
  }

  if (assignedFaculty.role !== 'faculty' && assignedFaculty.role !== 'admin') {
    throw new ContinuityAccessError(
      'Assigned challenge supervisor must be a faculty or admin account.',
      'INVALID_SUPERVISOR_ROLE'
    )
  }

  if (!isValidAssignedFacultyId(assignedFaculty.id)) {
    throw new ContinuityConflictError(
      'Placeholder faculty IDs cannot be assigned as challenge supervisors.',
      'PLACEHOLDER_SUPERVISOR_REJECTED'
    )
  }

  const originalGuideId = isValidAssignedFacultyId(
    targetProject?.facultyGuide?.facultyId || challenge.originalProjectGuideId
  )
    ? (targetProject?.facultyGuide?.facultyId || challenge.originalProjectGuideId)!.trim()
    : undefined

  if (originalGuideId && assignedFaculty.id.trim() === originalGuideId) {
    throw new ContinuityConflictError(
      'Cannot assign the original project guide to supervise an independent reproduction challenge. Select an independent faculty member.',
      'CONFLICTING_ORIGINAL_GUIDE_ASSIGNMENT'
    )
  }

  return {
    supervisingFacultyId: assignedFaculty.id.trim(),
    supervisingFacultyName: assignedFaculty.fullName,
    supervisorResolutionStatus: 'ADMIN_ASSIGNED',
    supervisorConflictReason: undefined,
    adminAssignedSupervisor: true,
  }
}

/**
 * Enforces supervision authority (modification approval, final verification, outcome decisions):
 * - Admins are authorized.
 * - Faculty are authorized ONLY if they match supervisingFacultyId AND are NOT the original guide.
 * - Original project guide cannot approve even if legacy data caused an overlap.
 */
export function assertCanSuperviseReproductionChallenge(
  actor: AuthUser,
  challenge: IReproductionChallenge,
  targetProject?: IProject | null
): void {
  if (actor.role === 'admin') return

  if (actor.role !== 'faculty') {
    throw new ContinuityAccessError(
      'Only the assigned independent faculty supervisor or an administrator may approve or verify reproduction outcomes.',
      'SUPERVISOR_ROLE_REQUIRED'
    )
  }

  const originalGuideId = isValidAssignedFacultyId(
    targetProject?.facultyGuide?.facultyId || challenge.originalProjectGuideId
  )
    ? (targetProject?.facultyGuide?.facultyId || challenge.originalProjectGuideId)!.trim()
    : undefined

  if (originalGuideId && actor.id.trim() === originalGuideId) {
    throw new ContinuityAccessError(
      'Original project guides may provide technical context notes but cannot approve or verify an independent reproduction challenge.',
      'ORIGINAL_GUIDE_APPROVAL_FORBIDDEN'
    )
  }

  if (
    challenge.supervisorResolutionStatus === 'NEEDS_ADMIN_ASSIGNMENT' ||
    !isValidAssignedFacultyId(challenge.supervisingFacultyId)
  ) {
    throw new ContinuityConflictError(
      'Challenge supervisor assignment is pending administrative resolution.',
      'SUPERVISOR_UNASSIGNED_OR_CONFLICTED'
    )
  }

  if (challenge.supervisingFacultyId!.trim() !== actor.id.trim()) {
    throw new ContinuityAccessError(
      'Only the assigned supervising faculty guide may review this reproduction challenge.',
      'NOT_ASSIGNED_CHALLENGE_SUPERVISOR'
    )
  }
}

/**
 * Authorizes posting technical context notes on a reproduction challenge:
 * permits Admin, assigned challenger supervisor, OR original project guide (read/context only).
 */
export function assertCanAddReproductionContextNote(
  actor: AuthUser,
  challenge: IReproductionChallenge,
  targetProject?: IProject | null
): 'ADMIN' | 'SUPERVISOR' | 'ORIGINAL_PROJECT_GUIDE' {
  if (actor.role === 'admin') return 'ADMIN'

  if (actor.role !== 'faculty') {
    throw new ContinuityAccessError(
      'Only authorized faculty or administrators may post reproduction context notes.',
      'CONTEXT_NOTE_FACULTY_ONLY'
    )
  }

  const originalGuideId = isValidAssignedFacultyId(
    targetProject?.facultyGuide?.facultyId || challenge.originalProjectGuideId
  )
    ? (targetProject?.facultyGuide?.facultyId || challenge.originalProjectGuideId)!.trim()
    : undefined

  if (originalGuideId && actor.id.trim() === originalGuideId) {
    return 'ORIGINAL_PROJECT_GUIDE'
  }

  if (
    isValidAssignedFacultyId(challenge.supervisingFacultyId) &&
    challenge.supervisingFacultyId!.trim() === actor.id.trim()
  ) {
    return 'SUPERVISOR'
  }

  throw new ContinuityAccessError(
    'You are not assigned to supervise this challenge or the target project.',
    'CONTEXT_NOTE_FORBIDDEN'
  )
}

/**
 * Enforces that Individual Module Understanding explanations are written ONLY by the owning student
 * (faculty and admins review via feedback fields, never authoring explanations on a student's behalf).
 */
export function assertCanWriteOwnModuleUnderstanding(params: {
  actor: AuthUser
  targetStudentId: string
  project: IProject
  projectTeam?: IProjectTeam | null
}): void {
  const { actor, targetStudentId, project, projectTeam } = params

  if (actor.role !== 'student') {
    throw new ContinuityAccessError(
      'Only the owning student may author or update their Individual Module Understanding record.',
      'STUDENT_OWNERSHIP_REQUIRED'
    )
  }

  if (actor.id.trim() !== targetStudentId.trim()) {
    throw new ContinuityAccessError(
      'Students may only author their own Individual Module Understanding records.',
      'CANNOT_WRITE_OTHER_STUDENT_UNDERSTANDING'
    )
  }

  if (!isAcceptedProjectMember(actor.id, project, projectTeam)) {
    throw new ContinuityAccessError(
      'You must be an accepted member or owner of this project to record module understanding.',
      'NOT_PROJECT_MEMBER'
    )
  }
}

/**
 * Enforces faculty/admin authorization to review Individual Module Understanding records.
 */
export function assertCanReviewModuleUnderstanding(params: {
  actor: AuthUser
  project: IProject
  projectTeam?: IProjectTeam | null
}): void {
  const { actor, project, projectTeam } = params
  if (actor.role === 'admin') return
  if (actor.role === 'faculty' && isAuthorizedProjectFaculty(actor.id, project, projectTeam)) {
    return
  }

  throw new ContinuityAccessError(
    'Only the project faculty guide or an administrator may review module understanding.',
    'MODULE_UNDERSTANDING_REVIEW_FORBIDDEN'
  )
}

/**
 * Builds a strictly sanitized public continuity dossier for published projects:
 * - Returns an empty dossier when target project is unpublished or unverified.
 * - Includes ONLY faculty-verified public Engineering Decisions & Knowledge Passport.
 * - Includes ONLY verified Fresh-Team Reproduction outcomes (separate reproduction vs modification results).
 * - Strips student emails, USNs, personal user IDs, internal faculty/supervisor notes, private files,
 *   and all Individual Module Understanding records.
 */
export function sanitizeContinuityForPublicDossier(params: {
  project: IProject
  passport?: IProjectKnowledgePassport | null
  decisions?: IEngineeringDecision[]
  reproductions?: IReproductionChallenge[]
}): ISanitizedPublicContinuityDossier {
  const { project, passport, decisions = [], reproductions = [] } = params

  if (!isProjectEligibleForPublicContinuity(project)) {
    return {
      projectId: project.id,
      passportAvailable: false,
      verifiedDecisions: [],
      reproductionOutcomes: [],
    }
  }

  let sanitizedPassport: ISanitizedPublicContinuityDossier['passport']
  if (passport && passport.projectId === project.id && passport.facultySignOffStatus === 'FACULTY_VERIFIED') {
    let safeEnvKeys: string[] = []
    try {
      safeEnvKeys = validateEnvVariableKeys(passport.envVariableKeys || [])
    } catch {
      safeEnvKeys = []
    }

    sanitizedPassport = {
      architectureSummary: passport.architectureSummary,
      moduleInventory: (passport.moduleInventory || []).map((m) => ({
        moduleName: m.moduleName,
        responsibility: m.responsibility,
        dependencies: [...(m.dependencies || [])],
        entryPoints: [...(m.entryPoints || [])],
      })),
      setupPrerequisites: [...(passport.setupPrerequisites || [])],
      envVariableKeys: safeEnvKeys,
      runCommands: (passport.runCommands || []).map((c) => ({
        label: c.label,
        command: c.command,
        ...(c.workingDirectory ? { workingDirectory: c.workingDirectory } : {}),
      })),
      verificationCommands: (passport.verificationCommands || []).map((c) => ({
        label: c.label,
        command: c.command,
        expectedOutcome: c.expectedOutcome,
      })),
      knownLimitations: [...(passport.knownLimitations || [])],
      continuationRoadmap: [...(passport.continuationRoadmap || [])],
      sectionProvenance: { ...(passport.sectionProvenance || {}) },
      ...(passport.verifiedAt ? { verifiedAt: passport.verifiedAt } : {}),
    }
  }

  const verifiedDecisions = decisions
    .filter(
      (d) =>
        d.projectId === project.id &&
        d.reviewStatus === 'FACULTY_VERIFIED' &&
        d.isPublicEligible === true
    )
    .map((d) => ({
      decisionKey: d.decisionKey,
      title: d.title,
      problemContext: d.problemContext,
      alternativesConsidered: [...(d.alternativesConsidered || [])],
      selectedDecision: d.selectedDecision,
      rationale: d.rationale,
      tradeOffs: d.tradeOffs,
      lessonsLearned: d.lessonsLearned,
      impactedModules: [...(d.impactedModules || [])],
      provenance: d.provenance,
      ...(d.reviewedAt ? { verifiedAt: d.reviewedAt } : {}),
    }))

  const reproductionOutcomes = reproductions
    .filter(
      (r) =>
        r.targetProjectId === project.id &&
        (r.status === 'VERIFIED' || r.status === 'FAILED') &&
        Boolean(r.verifiedAt)
    )
    .map((r) => ({
      challengerTeamName: r.challengerTeamName,
      status: r.status,
      reproductionOutcome: r.reproductionOutcome,
      modificationOutcome: r.modificationOutcome,
      technicalBlockers: [...(r.technicalBlockers || [])],
      ...(r.honestSummary ? { honestSummary: r.honestSummary } : {}),
      ...(r.verifiedAt ? { verifiedAt: r.verifiedAt } : {}),
    }))

  return {
    projectId: project.id,
    passportAvailable: Boolean(sanitizedPassport),
    ...(sanitizedPassport ? { passport: sanitizedPassport } : {}),
    verifiedDecisions,
    reproductionOutcomes,
  }
}
