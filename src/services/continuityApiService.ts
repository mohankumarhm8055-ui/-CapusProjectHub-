import { extractApiErrorMessage, getApiBaseUrl, getApiHeaders } from './sessionService'

const getContinuityBase = () => `${getApiBaseUrl()}/api/continuity`

export type ProvenanceTag =
  | 'STUDENT_SUBMITTED'
  | 'REPOSITORY_IMPORTED'
  | 'AUTOMATICALLY_CHECKED'
  | 'FACULTY_VERIFIED'
  | 'AI_SUGGESTED'

export type TraceabilityCoverageStatus =
  | 'UNLINKED'
  | 'PARTIAL'
  | 'LINKED'
  | 'FACULTY_VERIFIED'
  | 'GAP_IDENTIFIED'

export type FacultyVerificationState = 'PENDING' | 'VERIFIED' | 'NEEDS_CORRECTION'

export interface RequirementTraceabilityRecord {
  id: string
  projectId: string
  objectiveKey: string
  objectiveText: string
  targetModule?: string
  linkedTaskIds: string[]
  linkedSubmissionIds: string[]
  linkedEvidenceKeys: string[]
  testEvidenceNote?: string
  demonstrationUrl?: string
  deploymentEvidenceUrl?: string
  coverageStatus: TraceabilityCoverageStatus
  provenance: ProvenanceTag
  facultyVerificationStatus: FacultyVerificationState
  facultyReviewNote?: string
  reviewedByFacultyId?: string
  reviewedByFacultyName?: string
  reviewedAt?: string
  updatedByUserId: string
  createdAt: string
  updatedAt: string
}

export type DecisionReviewStatus = 'DRAFT' | 'SUBMITTED' | 'FACULTY_VERIFIED' | 'CHANGES_REQUESTED'

export interface EngineeringDecisionRecord {
  id: string
  projectId: string
  decisionKey: string
  title: string
  problemContext: string
  alternativesConsidered: string[]
  selectedDecision: string
  rationale: string
  tradeOffs: string
  lessonsLearned: string
  impactedModules: string[]
  provenance: ProvenanceTag
  reviewStatus: DecisionReviewStatus
  isPublicEligible: boolean
  internalFacultyNotes?: string
  reviewedByFacultyId?: string
  reviewedByFacultyName?: string
  reviewedAt?: string
  createdByUserId: string
  createdByName: string
  createdAt: string
  updatedAt: string
}

export interface PassportModuleEntry {
  moduleName: string
  responsibility: string
  dependencies: string[]
  entryPoints: string[]
}

export interface PassportRunCommand {
  label: string
  command: string
  workingDirectory?: string
}

export interface PassportVerificationCommand {
  label: string
  command: string
  expectedOutcome: string
}

export type PassportSignOffStatus = 'DRAFT' | 'READY_FOR_REVIEW' | 'FACULTY_VERIFIED' | 'CHANGES_REQUESTED'

export interface ProjectKnowledgePassportRecord {
  id: string
  projectId: string
  architectureSummary: string
  moduleInventory: PassportModuleEntry[]
  setupPrerequisites: string[]
  envVariableKeys: string[]
  runCommands: PassportRunCommand[]
  verificationCommands: PassportVerificationCommand[]
  knownLimitations: string[]
  continuationRoadmap: string[]
  sectionProvenance: {
    architecture?: ProvenanceTag
    modules?: ProvenanceTag
    reproduction?: ProvenanceTag
    limitations?: ProvenanceTag
    roadmap?: ProvenanceTag
  }
  facultySignOffStatus: PassportSignOffStatus
  internalFacultyRemarks?: string
  verifiedByFacultyId?: string
  verifiedByFacultyName?: string
  verifiedAt?: string
  lastUpdatedByUserId: string
  createdAt: string
  updatedAt: string
}

export type ModuleUnderstandingStatus = 'DRAFT' | 'SUBMITTED' | 'REVIEWED' | 'NEEDS_CLARIFICATION'
export type FacultyUnderstandingAssessment = 'DEMONSTRATED' | 'PARTIAL' | 'NEEDS_FOLLOW_UP'

export interface ModuleUnderstandingRecord {
  id: string
  projectId: string
  studentId: string
  studentName: string
  moduleKey: string
  moduleName: string
  studentExplanation: string
  designChoicesAndEdgeCases: string
  walkthroughReference?: string
  status: ModuleUnderstandingStatus
  facultyFeedback?: string
  facultyUnderstandingStatus?: FacultyUnderstandingAssessment
  reviewedByFacultyId?: string
  reviewedByFacultyName?: string
  reviewedAt?: string
  submittedAt?: string
  createdAt: string
  updatedAt: string
}

export type ReproductionOutcome =
  | 'NOT_EVALUATED'
  | 'REPRODUCED'
  | 'PARTIALLY_REPRODUCED'
  | 'FAILED_REPRODUCTION'

export type ModificationOutcome =
  | 'NOT_PROPOSED'
  | 'NOT_ATTEMPTED'
  | 'COMPLETED'
  | 'PARTIAL'
  | 'FAILED'

export type ReproductionWorkflowStatus =
  | 'IN_PROGRESS'
  | 'MODIFICATION_PROPOSED'
  | 'SUBMITTED_FOR_REVIEW'
  | 'VERIFIED'
  | 'NEEDS_REWORK'
  | 'FAILED'

export type ReproductionStepCategory =
  | 'ENVIRONMENT_SETUP'
  | 'CONFIGURATION'
  | 'APP_STARTUP'
  | 'TEST_EXECUTION'
  | 'APPROVED_MODIFICATION'

export type ReproductionStepOutcome = 'PENDING' | 'PASS' | 'BLOCKED' | 'FAIL'

export type SupervisorResolutionStatus =
  | 'CHALLENGER_GUIDE_ASSIGNED'
  | 'ADMIN_ASSIGNED'
  | 'NEEDS_ADMIN_ASSIGNMENT'

export interface ReproductionStepEntry {
  stepKey: string
  category: ReproductionStepCategory
  title: string
  outcome: ReproductionStepOutcome
  evidenceSummary: string
  blockerNote?: string
  recordedByUserId: string
  recordedAt: string
}

export interface ProposedModification {
  title: string
  specification: string
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED'
  approvedByFacultyId?: string
  approvedByFacultyName?: string
  reviewNote?: string
  reviewedAt?: string
}

export interface ReproductionContextNote {
  id: string
  authorId: string
  authorName: string
  roleLabel: 'ORIGINAL_PROJECT_GUIDE' | 'SUPERVISOR' | 'ADMIN'
  note: string
  createdAt: string
}

export interface ReproductionChallengeRecord {
  id: string
  targetProjectId: string
  targetProjectTitle: string
  originalProjectGuideId?: string
  challengerTeamId: string
  challengerTeamName: string
  challengerOwnerId: string
  supervisingFacultyId?: string
  supervisingFacultyName?: string
  supervisorResolutionStatus: SupervisorResolutionStatus
  supervisorConflictReason?: string
  adminAssignedSupervisor: boolean
  status: ReproductionWorkflowStatus
  reproductionOutcome: ReproductionOutcome
  modificationOutcome: ModificationOutcome
  steps: ReproductionStepEntry[]
  proposedModification?: ProposedModification
  technicalBlockers: string[]
  contextNotes: ReproductionContextNote[]
  honestSummary?: string
  internalSupervisorNotes?: string
  verifiedByFacultyId?: string
  verifiedByFacultyName?: string
  verifiedAt?: string
  submittedAt?: string
  createdAt: string
  updatedAt: string
}

export interface HonestReproductionReport {
  challengeId: string
  workflowStatus: ReproductionWorkflowStatus
  reproductionOutcome: ReproductionOutcome
  modificationOutcome: ModificationOutcome
  coreStepsRecorded: number
  coreStepsPassed: number
  coreStepsFailedOrBlocked: number
  modificationApproved: boolean
  modificationStepOutcome?: ReproductionStepOutcome
  blockers: string[]
  summaryStatement: string
}

export interface ProjectVerificationReport {
  projectId: string
  projectTitle: string
  publicationStatus?: string
  readinessStatus: string
  evidenceSummary: {
    totalRecords: number
    verifiedCount: number
    failedCount: number
  }
  traceabilitySummary: {
    totalObjectives: number
    verifiedCount: number
    gapCount: number
  }
  decisionsSummary: {
    totalDecisions: number
    facultyVerifiedCount: number
    publicEligibleVerifiedCount: number
  }
  passportSummary: {
    exists: boolean
    signOffStatus: string
    envVariableKeysCount: number
    knownLimitations: string[]
  }
  moduleUnderstandingSummary: {
    visibleRecordsCount: number
    demonstratedCount: number
  }
  reproductionOutcomes: Array<{
    challengeId: string
    challengerTeamName: string
    status: ReproductionWorkflowStatus
    reproductionOutcome: ReproductionOutcome
    modificationOutcome: ModificationOutcome
    verifiedAt?: string
    honestSummary?: string
  }>
  unresolvedReasons: string[]
}

export interface SanitizedPublicContinuityDossier {
  projectId: string
  passportAvailable: boolean
  passport?: {
    architectureSummary: string
    moduleInventory: PassportModuleEntry[]
    setupPrerequisites: string[]
    envVariableKeys: string[]
    runCommands: PassportRunCommand[]
    verificationCommands: PassportVerificationCommand[]
    knownLimitations: string[]
    continuationRoadmap: string[]
    sectionProvenance: ProjectKnowledgePassportRecord['sectionProvenance']
    verifiedAt?: string
  }
  verifiedDecisions: Array<{
    decisionKey: string
    title: string
    problemContext: string
    alternativesConsidered: string[]
    selectedDecision: string
    rationale: string
    tradeOffs: string
    lessonsLearned: string
    impactedModules: string[]
    provenance: ProvenanceTag
    verifiedAt?: string
  }>
  reproductionOutcomes: Array<{
    challengerTeamName: string
    status: ReproductionWorkflowStatus
    reproductionOutcome: ReproductionOutcome
    modificationOutcome: ModificationOutcome
    technicalBlockers: string[]
    honestSummary?: string
    verifiedAt?: string
  }>
}

export interface PublicContinuityEnvelope {
  dossier: SanitizedPublicContinuityDossier
  verificationSummary: {
    verifiedEvidenceCount: number
    totalEvidenceCount: number
    readinessStatus: string
    reproductionAttemptsVerifiedCount: number
  }
}

async function parseContinuityResponse<T>(res: Response, fallback: string): Promise<T> {
  const json = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(extractApiErrorMessage(json, res.status, fallback))
  }
  return (json.data !== undefined ? json.data : json) as T
}

/**
 * Validates that an environment variable key contains only uppercase identifier names
 * and never credential values, URLs, or key-value assignments.
 */
export function validateEnvKeyNameClient(rawKey: string): string | null {
  const candidate = rawKey.trim()
  if (!candidate) return 'Environment variable name cannot be empty.'
  const lower = candidate.toLowerCase()
  if (
    candidate.includes('=') ||
    /\s/.test(candidate) ||
    lower.includes('://') ||
    lower.startsWith('http:') ||
    lower.startsWith('https:') ||
    candidate.startsWith('eyJ') ||
    lower.startsWith('sk-') ||
    lower.startsWith('ghp_')
  ) {
    return `Store environment variable key names only (rejecting secret/assignment "${candidate.slice(0, 24)}").`
  }
  if (!/^[A-Z][A-Z0-9_]{1,63}$/.test(candidate)) {
    return `Key "${candidate}" must use uppercase letters, digits, and underscores (2-64 chars, e.g. MONGODB_URI).`
  }
  return null
}

export const continuityApiService = {
  // Public Sanitized Dossier (strictly published & verified projects only)
  async getPublicContinuityDossier(projectId: string): Promise<PublicContinuityEnvelope> {
    const res = await fetch(`${getContinuityBase()}/public/projects/${encodeURIComponent(projectId)}`, {
      headers: { Accept: 'application/json' },
    })
    return parseContinuityResponse<PublicContinuityEnvelope>(
      res,
      'Public continuity dossier is unavailable for this project.'
    )
  },

  // Unified Verification Report
  async getVerificationReport(projectId: string): Promise<ProjectVerificationReport> {
    const res = await fetch(
      `${getContinuityBase()}/projects/${encodeURIComponent(projectId)}/verification-report`,
      { headers: getApiHeaders() }
    )
    return parseContinuityResponse<ProjectVerificationReport>(
      res,
      'Failed to load project verification report.'
    )
  },

  // 1. Requirement Traceability
  async listTraceability(projectId: string): Promise<RequirementTraceabilityRecord[]> {
    const res = await fetch(
      `${getContinuityBase()}/projects/${encodeURIComponent(projectId)}/traceability`,
      { headers: getApiHeaders() }
    )
    return parseContinuityResponse<RequirementTraceabilityRecord[]>(
      res,
      'Failed to load requirement traceability matrix.'
    )
  },

  async createTraceability(
    projectId: string,
    payload: {
      objectiveKey: string
      objectiveText: string
      targetModule?: string
      linkedTaskIds?: string[]
      linkedSubmissionIds?: string[]
      linkedEvidenceKeys?: string[]
      testEvidenceNote?: string
      demonstrationUrl?: string
      deploymentEvidenceUrl?: string
    }
  ): Promise<RequirementTraceabilityRecord> {
    const res = await fetch(
      `${getContinuityBase()}/projects/${encodeURIComponent(projectId)}/traceability`,
      {
        method: 'POST',
        headers: getApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      }
    )
    return parseContinuityResponse<RequirementTraceabilityRecord>(
      res,
      'Failed to create traceability objective.'
    )
  },

  async upsertTraceability(
    projectId: string,
    objectiveKey: string,
    payload: {
      objectiveText: string
      targetModule?: string
      linkedTaskIds?: string[]
      linkedSubmissionIds?: string[]
      linkedEvidenceKeys?: string[]
      testEvidenceNote?: string
      demonstrationUrl?: string
      deploymentEvidenceUrl?: string
    }
  ): Promise<RequirementTraceabilityRecord> {
    const res = await fetch(
      `${getContinuityBase()}/projects/${encodeURIComponent(projectId)}/traceability/${encodeURIComponent(objectiveKey)}`,
      {
        method: 'PUT',
        headers: getApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      }
    )
    return parseContinuityResponse<RequirementTraceabilityRecord>(
      res,
      'Failed to update traceability objective.'
    )
  },

  async reviewTraceability(
    projectId: string,
    objectiveKey: string,
    payload: { status: 'VERIFIED' | 'NEEDS_CORRECTION'; note: string }
  ): Promise<RequirementTraceabilityRecord> {
    const res = await fetch(
      `${getContinuityBase()}/projects/${encodeURIComponent(projectId)}/traceability/${encodeURIComponent(objectiveKey)}/review`,
      {
        method: 'POST',
        headers: getApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      }
    )
    return parseContinuityResponse<RequirementTraceabilityRecord>(
      res,
      'Failed to submit traceability verification.'
    )
  },

  // 2. Engineering Decision Records (ADRs)
  async listDecisions(
    projectId: string,
    filters?: { search?: string; reviewStatus?: DecisionReviewStatus }
  ): Promise<EngineeringDecisionRecord[]> {
    const params = new URLSearchParams()
    if (filters?.search?.trim()) params.set('search', filters.search.trim())
    if (filters?.reviewStatus) params.set('reviewStatus', filters.reviewStatus)
    const qs = params.toString() ? `?${params.toString()}` : ''
    const res = await fetch(
      `${getContinuityBase()}/projects/${encodeURIComponent(projectId)}/decisions${qs}`,
      { headers: getApiHeaders() }
    )
    return parseContinuityResponse<EngineeringDecisionRecord[]>(
      res,
      'Failed to load engineering decisions.'
    )
  },

  async createDecision(
    projectId: string,
    payload: {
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
    }
  ): Promise<EngineeringDecisionRecord> {
    const res = await fetch(
      `${getContinuityBase()}/projects/${encodeURIComponent(projectId)}/decisions`,
      {
        method: 'POST',
        headers: getApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      }
    )
    return parseContinuityResponse<EngineeringDecisionRecord>(
      res,
      'Failed to create engineering decision.'
    )
  },

  async updateDecision(
    projectId: string,
    decisionId: string,
    payload: {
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
  ): Promise<EngineeringDecisionRecord> {
    const res = await fetch(
      `${getContinuityBase()}/projects/${encodeURIComponent(projectId)}/decisions/${encodeURIComponent(decisionId)}`,
      {
        method: 'PATCH',
        headers: getApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      }
    )
    return parseContinuityResponse<EngineeringDecisionRecord>(
      res,
      'Failed to update engineering decision.'
    )
  },

  async reviewDecision(
    projectId: string,
    decisionId: string,
    payload: {
      decision: 'FACULTY_VERIFIED' | 'CHANGES_REQUESTED'
      isPublicEligible?: boolean
      internalFacultyNotes?: string
    }
  ): Promise<EngineeringDecisionRecord> {
    const res = await fetch(
      `${getContinuityBase()}/projects/${encodeURIComponent(projectId)}/decisions/${encodeURIComponent(decisionId)}/review`,
      {
        method: 'POST',
        headers: getApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      }
    )
    return parseContinuityResponse<EngineeringDecisionRecord>(
      res,
      'Failed to review engineering decision.'
    )
  },

  // 3. Project Knowledge Passport
  async getPassport(projectId: string): Promise<ProjectKnowledgePassportRecord | null> {
    const res = await fetch(
      `${getContinuityBase()}/projects/${encodeURIComponent(projectId)}/passport`,
      { headers: getApiHeaders() }
    )
    return parseContinuityResponse<ProjectKnowledgePassportRecord | null>(
      res,
      'Failed to load Project Knowledge Passport.'
    )
  },

  async upsertPassport(
    projectId: string,
    payload: {
      architectureSummary: string
      moduleInventory?: PassportModuleEntry[]
      setupPrerequisites?: string[]
      envVariableKeys?: string[]
      runCommands?: PassportRunCommand[]
      verificationCommands?: PassportVerificationCommand[]
      knownLimitations?: string[]
      continuationRoadmap?: string[]
      sectionProvenance?: ProjectKnowledgePassportRecord['sectionProvenance']
      submitForReview?: boolean
    }
  ): Promise<ProjectKnowledgePassportRecord> {
    const res = await fetch(
      `${getContinuityBase()}/projects/${encodeURIComponent(projectId)}/passport`,
      {
        method: 'PUT',
        headers: getApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      }
    )
    return parseContinuityResponse<ProjectKnowledgePassportRecord>(
      res,
      'Failed to save Project Knowledge Passport.'
    )
  },

  async reviewPassport(
    projectId: string,
    payload: {
      decision: 'FACULTY_VERIFIED' | 'CHANGES_REQUESTED'
      internalFacultyRemarks?: string
    }
  ): Promise<ProjectKnowledgePassportRecord> {
    const res = await fetch(
      `${getContinuityBase()}/projects/${encodeURIComponent(projectId)}/passport/review`,
      {
        method: 'POST',
        headers: getApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      }
    )
    return parseContinuityResponse<ProjectKnowledgePassportRecord>(
      res,
      'Failed to review Project Knowledge Passport.'
    )
  },

  // 4. Individual Module Understanding
  async listModuleUnderstanding(projectId: string): Promise<ModuleUnderstandingRecord[]> {
    const res = await fetch(
      `${getContinuityBase()}/projects/${encodeURIComponent(projectId)}/understanding`,
      { headers: getApiHeaders() }
    )
    return parseContinuityResponse<ModuleUnderstandingRecord[]>(
      res,
      'Failed to load module understanding records.'
    )
  },

  async upsertOwnModuleUnderstanding(
    projectId: string,
    moduleKey: string,
    payload: {
      moduleName: string
      studentExplanation: string
      designChoicesAndEdgeCases: string
      walkthroughReference?: string
      submitForReview?: boolean
    }
  ): Promise<ModuleUnderstandingRecord> {
    const res = await fetch(
      `${getContinuityBase()}/projects/${encodeURIComponent(projectId)}/understanding/${encodeURIComponent(moduleKey)}`,
      {
        method: 'PUT',
        headers: getApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      }
    )
    return parseContinuityResponse<ModuleUnderstandingRecord>(
      res,
      'Failed to save your module understanding.'
    )
  },

  async reviewModuleUnderstanding(
    projectId: string,
    recordId: string,
    payload: {
      facultyUnderstandingStatus: FacultyUnderstandingAssessment
      facultyFeedback: string
    }
  ): Promise<ModuleUnderstandingRecord> {
    const res = await fetch(
      `${getContinuityBase()}/projects/${encodeURIComponent(projectId)}/understanding/${encodeURIComponent(recordId)}/review`,
      {
        method: 'POST',
        headers: getApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      }
    )
    return parseContinuityResponse<ModuleUnderstandingRecord>(
      res,
      'Failed to review module understanding record.'
    )
  },

  // 5. Fresh-Team Reproduction Challenges
  async listReproductions(filters?: {
    needsSupervisor?: boolean
    status?: string
  }): Promise<ReproductionChallengeRecord[]> {
    const params = new URLSearchParams()
    if (filters?.needsSupervisor) params.set('needsSupervisor', 'true')
    if (filters?.status) params.set('status', filters.status)
    const qs = params.toString() ? `?${params.toString()}` : ''
    const res = await fetch(`${getContinuityBase()}/reproductions${qs}`, {
      headers: getApiHeaders(),
    })
    return parseContinuityResponse<ReproductionChallengeRecord[]>(
      res,
      'Failed to load reproduction challenges.'
    )
  },

  async startReproduction(payload: {
    targetProjectId: string
    challengerTeamId: string
  }): Promise<ReproductionChallengeRecord> {
    const res = await fetch(`${getContinuityBase()}/reproductions`, {
      method: 'POST',
      headers: getApiHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    })
    return parseContinuityResponse<ReproductionChallengeRecord>(
      res,
      'Failed to start Fresh-Team Reproduction Challenge.'
    )
  },

  async getReproductionById(
    challengeId: string
  ): Promise<{ challenge: ReproductionChallengeRecord; report: HonestReproductionReport }> {
    const res = await fetch(
      `${getContinuityBase()}/reproductions/${encodeURIComponent(challengeId)}`,
      { headers: getApiHeaders() }
    )
    return parseContinuityResponse<{
      challenge: ReproductionChallengeRecord
      report: HonestReproductionReport
    }>(res, 'Failed to load reproduction challenge details.')
  },

  async recordReproductionStep(
    challengeId: string,
    payload: {
      stepKey: string
      category: ReproductionStepCategory
      title: string
      outcome: ReproductionStepOutcome
      evidenceSummary: string
      blockerNote?: string
      evidenceUrl?: string
    }
  ): Promise<{ challenge: ReproductionChallengeRecord; report: HonestReproductionReport }> {
    const res = await fetch(
      `${getContinuityBase()}/reproductions/${encodeURIComponent(challengeId)}/steps`,
      {
        method: 'POST',
        headers: getApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      }
    )
    return parseContinuityResponse<{
      challenge: ReproductionChallengeRecord
      report: HonestReproductionReport
    }>(res, 'Failed to save reproduction step.')
  },

  async proposeModification(
    challengeId: string,
    payload: { title: string; specification: string }
  ): Promise<ReproductionChallengeRecord> {
    const res = await fetch(
      `${getContinuityBase()}/reproductions/${encodeURIComponent(challengeId)}/modification-proposal`,
      {
        method: 'POST',
        headers: getApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      }
    )
    return parseContinuityResponse<ReproductionChallengeRecord>(
      res,
      'Failed to propose scope modification.'
    )
  },

  async reviewProposedModification(
    challengeId: string,
    payload: { decision: 'APPROVED' | 'REJECTED'; reviewNote: string }
  ): Promise<ReproductionChallengeRecord> {
    const res = await fetch(
      `${getContinuityBase()}/reproductions/${encodeURIComponent(challengeId)}/modification-review`,
      {
        method: 'POST',
        headers: getApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      }
    )
    return parseContinuityResponse<ReproductionChallengeRecord>(
      res,
      'Failed to review modification proposal.'
    )
  },

  async addContextNote(
    challengeId: string,
    payload: { note: string }
  ): Promise<ReproductionChallengeRecord> {
    const res = await fetch(
      `${getContinuityBase()}/reproductions/${encodeURIComponent(challengeId)}/context-notes`,
      {
        method: 'POST',
        headers: getApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      }
    )
    return parseContinuityResponse<ReproductionChallengeRecord>(
      res,
      'Failed to add technical context note.'
    )
  },

  async submitReproduction(
    challengeId: string,
    payload?: { technicalBlockers?: string[] }
  ): Promise<{ challenge: ReproductionChallengeRecord; report: HonestReproductionReport }> {
    const res = await fetch(
      `${getContinuityBase()}/reproductions/${encodeURIComponent(challengeId)}/submit`,
      {
        method: 'POST',
        headers: getApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload || {}),
      }
    )
    return parseContinuityResponse<{
      challenge: ReproductionChallengeRecord
      report: HonestReproductionReport
    }>(res, 'Failed to submit reproduction challenge for review.')
  },

  async assignSupervisor(
    challengeId: string,
    payload: { facultyId: string }
  ): Promise<ReproductionChallengeRecord> {
    const res = await fetch(
      `${getContinuityBase()}/reproductions/${encodeURIComponent(challengeId)}/assign-supervisor`,
      {
        method: 'POST',
        headers: getApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      }
    )
    return parseContinuityResponse<ReproductionChallengeRecord>(
      res,
      'Failed to assign independent supervisor.'
    )
  },

  async reviewReproduction(
    challengeId: string,
    payload: {
      decision: 'VERIFIED' | 'NEEDS_REWORK' | 'FAILED'
      reproductionOutcome?: ReproductionOutcome
      modificationOutcome?: ModificationOutcome
      honestSummary?: string
      internalSupervisorNotes?: string
    }
  ): Promise<{ challenge: ReproductionChallengeRecord; report: HonestReproductionReport }> {
    const res = await fetch(
      `${getContinuityBase()}/reproductions/${encodeURIComponent(challengeId)}/review`,
      {
        method: 'POST',
        headers: getApiHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      }
    )
    return parseContinuityResponse<{
      challenge: ReproductionChallengeRecord
      report: HonestReproductionReport
    }>(res, 'Failed to submit reproduction verification review.')
  },
}
