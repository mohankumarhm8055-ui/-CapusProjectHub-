export type EvidenceCategory =
  | 'SOURCE_CODE'
  | 'FRONTEND_DEPLOYMENT'
  | 'BACKEND_DEPLOYMENT'
  | 'DOCUMENTATION'
  | 'VISUAL'

export type EvidenceVerificationStatus =
  | 'NOT_SUBMITTED'
  | 'PENDING'
  | 'VERIFIED'
  | 'NEEDS_REVIEW'
  | 'FAILED'
  | 'EXPIRED'

export type VerificationMethod =
  | 'NONE'
  | 'SYNTACTIC_URL'
  | 'GITHUB_API_INSPECTION'
  | 'HTTP_LIVE_PROBE'
  | 'HTTP_HEALTH_PROBE'
  | 'ARTIFACT_RECORD_CHECK'
  | 'FACULTY_MANUAL_REVIEW'

export interface IEvidenceFileReference {
  fileId?: string
  fileName?: string
  mimeType?: string
  sizeBytes?: number
  sourceKind?: 'ACTIVITY_SUBMISSION' | 'WEEKLY_REPORT' | 'FINAL_LIFECYCLE' | 'EXTERNAL_LINK'
  revisionNumber?: number
}

export interface IVerificationDetails {
  summary: string
  syntacticValid?: boolean
  externalAttempted?: boolean
  httpStatus?: number
  finalUrl?: string
  responseTimeMs?: number
  contentType?: string
  metadata?: Record<string, unknown>
  disclaimers?: string[]
  errorCode?: string
}

export interface IEvidenceReviewerInfo {
  reviewerId: string
  reviewerName: string
  reviewerRole: 'faculty' | 'admin'
  reviewedAt: Date
  decision: 'VERIFIED' | 'NEEDS_REVIEW' | 'FAILED'
  notes: string
}

export interface IProjectEvidenceRecord {
  id: string
  projectId: string
  category: EvidenceCategory
  evidenceKey: string
  title: string
  submittedValue?: string
  fileReference?: IEvidenceFileReference
  submittingUserId: string
  submittingUserName: string
  verificationStatus: EvidenceVerificationStatus
  verificationMethod: VerificationMethod
  verificationTimestamp?: Date
  expiresAt?: Date
  verificationDetails: IVerificationDetails
  reviewerInfo?: IEvidenceReviewerInfo
  isApplicable: boolean
  applicabilityNote?: string
  createdAt: Date
  updatedAt: Date
}

export interface IEvidenceVerificationAttempt {
  id: string
  projectId: string
  evidenceRecordId: string
  evidenceKey: string
  evidenceType: EvidenceCategory
  submittedValueOrFileRef: string
  verificationMethod: VerificationMethod
  verificationTimestamp: Date
  verificationStatus: EvidenceVerificationStatus
  verificationDetails: IVerificationDetails
  submittingUserId: string
  submittingUserName: string
  reviewerInfo?: IEvidenceReviewerInfo
  ssrfBlockedReason?: string
}

export type FindingCategory =
  | 'COMPLETENESS'
  | 'CONSISTENCY'
  | 'EVIDENCE'
  | 'MILESTONE'
  | 'REVIEW'

export type FindingSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'INFO'

export type LifecycleStageRef =
  | 'PROPOSAL'
  | 'TEAM'
  | 'PLANNING'
  | 'EXECUTION'
  | 'MILESTONES'
  | 'WEEKLY_REPORTS'
  | 'DEPLOYMENT'
  | 'FINAL_SUBMISSION'

export interface IProjectIntelligenceFinding {
  findingId: string
  title: string
  description: string
  reason: string
  category: FindingCategory
  severity: FindingSeverity
  relatedLifecycleStage: LifecycleStageRef
  supportingEvidence: string[]
  recommendedAction: string
  verificationStatus: EvidenceVerificationStatus
}

export interface IStageComparisonItem {
  dimension:
    | 'TITLE_ALIGNMENT'
    | 'OBJECTIVES_VS_MODULES'
    | 'TECH_STACK_ALIGNMENT'
    | 'MILESTONES_VS_SUBMISSIONS'
    | 'WEEKLY_REPORTS_VS_TASKS'
    | 'SCOPE_VS_FINAL_INFO'
    | 'DEPLOYMENT_LINKS_COMPLETENESS'
  label: string
  status: 'ALIGNED' | 'DRIFT_DETECTED' | 'MISSING_EVIDENCE' | 'NOT_APPLICABLE'
  leftStageLabel: string
  rightStageLabel: string
  summary: string
  discrepancies: string[]
}

export interface IProjectIntelligenceSnapshot {
  id: string
  projectId: string
  findings: IProjectIntelligenceFinding[]
  stageComparisons: IStageComparisonItem[]
  summaryStats: {
    criticalCount: number
    highCount: number
    mediumCount: number
    infoCount: number
    verifiedEvidenceCount: number
    applicableEvidenceCount: number
  }
  aiSummary?: {
    enabled: boolean
    providerMode: 'LIVE' | 'DETERMINISTIC_FALLBACK'
    isFallback: boolean
    advisoryNote: string
  }
  analyzedByUserId: string
  analyzedAt: Date
  createdAt: Date
  updatedAt: Date
}

export type ReadinessStatus =
  | 'NOT_READY'
  | 'IN_PROGRESS'
  | 'NEEDS_REVIEW'
  | 'READY_FOR_FACULTY_REVIEW'
  | 'FACULTY_APPROVED'

export interface IReadinessRequirementItem {
  key: string
  label: string
  category:
    | 'PROPOSAL'
    | 'TEAM'
    | 'MILESTONES'
    | 'TASKS'
    | 'WEEKLY_REPORTS'
    | 'REVIEWS'
    | 'GITHUB'
    | 'FRONTEND'
    | 'BACKEND'
    | 'DOCUMENTATION'
    | 'VISUAL'
    | 'FINAL_SUBMISSION'
  status: 'PASSED' | 'MISSING' | 'FAILED' | 'NEEDS_REVIEW' | 'NOT_APPLICABLE'
  detail: string
  supportingEvidence: string[]
  recommendedAction?: string
}

export interface IProjectReadinessAssessment {
  id: string
  projectId: string
  readinessStatus: ReadinessStatus
  explanation: string
  completedRequirements: IReadinessRequirementItem[]
  missingRequirements: IReadinessRequirementItem[]
  failedVerifications: IReadinessRequirementItem[]
  facultyReviewRequired: IReadinessRequirementItem[]
  allCriteria: IReadinessRequirementItem[]
  assessedByUserId: string
  assessedAt: Date
  facultyApprovedById?: string
  facultyApprovedByName?: string
  facultyApprovedAt?: Date
  facultyApprovalNote?: string
  createdAt: Date
  updatedAt: Date
}
