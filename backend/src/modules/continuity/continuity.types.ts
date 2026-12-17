/**
 * Domain types for the CampusProjectHub Project Continuity & Verification Engine (Phase 1).
 * Models traceability, engineering decisions (ADRs), knowledge passports,
 * individual module understanding, and fresh-team reproduction challenges.
 */

export type ProvenanceTag =
  | 'STUDENT_SUBMITTED'
  | 'REPOSITORY_IMPORTED'
  | 'AUTOMATICALLY_CHECKED'
  | 'FACULTY_VERIFIED'
  | 'AI_SUGGESTED';

export type TraceabilityCoverageStatus =
  | 'UNLINKED'
  | 'PARTIAL'
  | 'LINKED'
  | 'FACULTY_VERIFIED'
  | 'GAP_IDENTIFIED';

export type FacultyVerificationState = 'PENDING' | 'VERIFIED' | 'NEEDS_CORRECTION';

export interface IRequirementTraceabilityRecord {
  id: string;
  projectId: string;
  objectiveKey: string;
  objectiveText: string;
  targetModule?: string;
  linkedTaskIds: string[];
  linkedSubmissionIds: string[];
  linkedEvidenceKeys: string[];
  testEvidenceNote?: string;
  demonstrationUrl?: string;
  deploymentEvidenceUrl?: string;
  coverageStatus: TraceabilityCoverageStatus;
  provenance: ProvenanceTag;
  facultyVerificationStatus: FacultyVerificationState;
  facultyReviewNote?: string;
  reviewedByFacultyId?: string;
  reviewedByFacultyName?: string;
  reviewedAt?: string;
  updatedByUserId: string;
  createdAt: string;
  updatedAt: string;
}

export type DecisionReviewStatus = 'DRAFT' | 'SUBMITTED' | 'FACULTY_VERIFIED' | 'CHANGES_REQUESTED';

export interface IEngineeringDecision {
  id: string;
  projectId: string;
  decisionKey: string;
  title: string;
  problemContext: string;
  alternativesConsidered: string[];
  selectedDecision: string;
  rationale: string;
  tradeOffs: string;
  lessonsLearned: string;
  impactedModules: string[];
  provenance: ProvenanceTag;
  reviewStatus: DecisionReviewStatus;
  isPublicEligible: boolean;
  /** Internal supervision remark; stripped from all public/unprivileged views. */
  internalFacultyNotes?: string;
  reviewedByFacultyId?: string;
  reviewedByFacultyName?: string;
  reviewedAt?: string;
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface IPassportModuleEntry {
  moduleName: string;
  responsibility: string;
  dependencies: string[];
  entryPoints: string[];
}

export interface IPassportRunCommand {
  label: string;
  /** Documentation command only; never executed automatically on the server. */
  command: string;
  workingDirectory?: string;
}

export interface IPassportVerificationCommand {
  label: string;
  command: string;
  expectedOutcome: string;
}

export type PassportSignOffStatus = 'DRAFT' | 'READY_FOR_REVIEW' | 'FACULTY_VERIFIED' | 'CHANGES_REQUESTED';

export interface IProjectKnowledgePassport {
  id: string;
  projectId: string;
  architectureSummary: string;
  moduleInventory: IPassportModuleEntry[];
  setupPrerequisites: string[];
  /** Uppercase environment variable identifier names only; values/secrets are strictly forbidden. */
  envVariableKeys: string[];
  runCommands: IPassportRunCommand[];
  verificationCommands: IPassportVerificationCommand[];
  knownLimitations: string[];
  continuationRoadmap: string[];
  sectionProvenance: {
    architecture?: ProvenanceTag;
    modules?: ProvenanceTag;
    reproduction?: ProvenanceTag;
    limitations?: ProvenanceTag;
    roadmap?: ProvenanceTag;
  };
  facultySignOffStatus: PassportSignOffStatus;
  /** Internal review remark; stripped from public dossiers. */
  internalFacultyRemarks?: string;
  verifiedByFacultyId?: string;
  verifiedByFacultyName?: string;
  verifiedAt?: string;
  lastUpdatedByUserId: string;
  createdAt: string;
  updatedAt: string;
}

export type ModuleUnderstandingStatus = 'DRAFT' | 'SUBMITTED' | 'REVIEWED' | 'NEEDS_CLARIFICATION';
export type FacultyUnderstandingAssessment = 'DEMONSTRATED' | 'PARTIAL' | 'NEEDS_FOLLOW_UP';

export interface IModuleUnderstandingRecord {
  id: string;
  projectId: string;
  studentId: string;
  studentName: string;
  moduleKey: string;
  moduleName: string;
  studentExplanation: string;
  designChoicesAndEdgeCases: string;
  walkthroughReference?: string;
  status: ModuleUnderstandingStatus;
  facultyFeedback?: string;
  facultyUnderstandingStatus?: FacultyUnderstandingAssessment;
  reviewedByFacultyId?: string;
  reviewedByFacultyName?: string;
  reviewedAt?: string;
  submittedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type ReproductionOutcome =
  | 'NOT_EVALUATED'
  | 'REPRODUCED'
  | 'PARTIALLY_REPRODUCED'
  | 'FAILED_REPRODUCTION';

export type ModificationOutcome =
  | 'NOT_PROPOSED'
  | 'NOT_ATTEMPTED'
  | 'COMPLETED'
  | 'PARTIAL'
  | 'FAILED';

export type ReproductionWorkflowStatus =
  | 'IN_PROGRESS'
  | 'MODIFICATION_PROPOSED'
  | 'SUBMITTED_FOR_REVIEW'
  | 'VERIFIED'
  | 'NEEDS_REWORK'
  | 'FAILED';

export type ReproductionStepCategory =
  | 'ENVIRONMENT_SETUP'
  | 'CONFIGURATION'
  | 'APP_STARTUP'
  | 'TEST_EXECUTION'
  | 'APPROVED_MODIFICATION';

export type ReproductionStepOutcome = 'PENDING' | 'PASS' | 'BLOCKED' | 'FAIL';

export type SupervisorResolutionStatus =
  | 'CHALLENGER_GUIDE_ASSIGNED'
  | 'ADMIN_ASSIGNED'
  | 'NEEDS_ADMIN_ASSIGNMENT';

export interface IReproductionStepEntry {
  stepKey: string;
  category: ReproductionStepCategory;
  title: string;
  outcome: ReproductionStepOutcome;
  evidenceSummary: string;
  blockerNote?: string;
  recordedByUserId: string;
  recordedAt: string;
}

export interface IProposedModification {
  title: string;
  specification: string;
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
  approvedByFacultyId?: string;
  approvedByFacultyName?: string;
  reviewNote?: string;
  reviewedAt?: string;
}

export interface IReproductionContextNote {
  id: string;
  authorId: string;
  authorName: string;
  roleLabel: 'ORIGINAL_PROJECT_GUIDE' | 'SUPERVISOR' | 'ADMIN';
  note: string;
  createdAt: string;
}

export interface IReproductionChallenge {
  id: string;
  targetProjectId: string;
  targetProjectTitle: string;
  originalProjectGuideId?: string;
  challengerTeamId: string;
  challengerTeamName: string;
  challengerOwnerId: string;
  supervisingFacultyId?: string;
  supervisingFacultyName?: string;
  supervisorResolutionStatus: SupervisorResolutionStatus;
  supervisorConflictReason?: string;
  adminAssignedSupervisor: boolean;
  status: ReproductionWorkflowStatus;
  reproductionOutcome: ReproductionOutcome;
  modificationOutcome: ModificationOutcome;
  steps: IReproductionStepEntry[];
  proposedModification?: IProposedModification;
  technicalBlockers: string[];
  contextNotes: IReproductionContextNote[];
  honestSummary?: string;
  /** Internal supervisor remark; stripped from public dossiers. */
  internalSupervisorNotes?: string;
  verifiedByFacultyId?: string;
  verifiedByFacultyName?: string;
  verifiedAt?: string;
  submittedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface IHonestReproductionReport {
  challengeId: string;
  workflowStatus: ReproductionWorkflowStatus;
  reproductionOutcome: ReproductionOutcome;
  modificationOutcome: ModificationOutcome;
  coreStepsRecorded: number;
  coreStepsPassed: number;
  coreStepsFailedOrBlocked: number;
  modificationApproved: boolean;
  modificationStepOutcome?: ReproductionStepOutcome;
  blockers: string[];
  summaryStatement: string;
}

export interface ISanitizedPublicDecision {
  decisionKey: string;
  title: string;
  problemContext: string;
  alternativesConsidered: string[];
  selectedDecision: string;
  rationale: string;
  tradeOffs: string;
  lessonsLearned: string;
  impactedModules: string[];
  provenance: ProvenanceTag;
  verifiedAt?: string;
}

export interface ISanitizedPublicReproductionOutcome {
  challengerTeamName: string;
  status: ReproductionWorkflowStatus;
  reproductionOutcome: ReproductionOutcome;
  modificationOutcome: ModificationOutcome;
  technicalBlockers: string[];
  honestSummary?: string;
  verifiedAt?: string;
}

export interface ISanitizedPublicContinuityDossier {
  projectId: string;
  passportAvailable: boolean;
  passport?: {
    architectureSummary: string;
    moduleInventory: IPassportModuleEntry[];
    setupPrerequisites: string[];
    envVariableKeys: string[];
    runCommands: IPassportRunCommand[];
    verificationCommands: IPassportVerificationCommand[];
    knownLimitations: string[];
    continuationRoadmap: string[];
    sectionProvenance: IProjectKnowledgePassport['sectionProvenance'];
    verifiedAt?: string;
  };
  verifiedDecisions: ISanitizedPublicDecision[];
  reproductionOutcomes: ISanitizedPublicReproductionOutcome[];
}
