import { extractApiErrorMessage, getApiBaseUrl, getApiHeaders } from './sessionService'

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

export interface ProjectEvidenceRecord {
  id: string
  projectId: string
  category: EvidenceCategory
  evidenceKey: string
  title: string
  submittedValue?: string
  fileReference?: {
    fileId?: string
    fileName?: string
    mimeType?: string
    sizeBytes?: number
    sourceKind?: 'ACTIVITY_SUBMISSION' | 'WEEKLY_REPORT' | 'FINAL_LIFECYCLE' | 'EXTERNAL_LINK'
    revisionNumber?: number
  }
  submittingUserId: string
  submittingUserName: string
  verificationStatus: EvidenceVerificationStatus
  verificationMethod: VerificationMethod
  verificationTimestamp?: string
  expiresAt?: string
  verificationDetails: {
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
  reviewerInfo?: {
    reviewerId: string
    reviewerName: string
    reviewerRole: 'faculty' | 'admin'
    reviewedAt: string
    decision: 'VERIFIED' | 'NEEDS_REVIEW' | 'FAILED'
    notes: string
  }
  isApplicable: boolean
  applicabilityNote?: string
  createdAt: string
  updatedAt: string
}

export interface VerificationAttemptRecord {
  id: string
  projectId: string
  evidenceRecordId: string
  evidenceKey: string
  evidenceType: EvidenceCategory
  submittedValueOrFileRef: string
  verificationMethod: VerificationMethod
  verificationTimestamp: string
  verificationStatus: EvidenceVerificationStatus
  verificationDetails: {
    summary: string
    httpStatus?: number
    finalUrl?: string
    responseTimeMs?: number
    errorCode?: string
  }
  submittingUserId: string
  submittingUserName: string
  ssrfBlockedReason?: string
}

export interface IntelligenceFindingItem {
  findingId: string
  title: string
  description: string
  reason: string
  category: 'COMPLETENESS' | 'CONSISTENCY' | 'EVIDENCE' | 'MILESTONE' | 'REVIEW'
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'INFO'
  relatedLifecycleStage:
    | 'PROPOSAL'
    | 'TEAM'
    | 'PLANNING'
    | 'EXECUTION'
    | 'MILESTONES'
    | 'WEEKLY_REPORTS'
    | 'DEPLOYMENT'
    | 'FINAL_SUBMISSION'
  supportingEvidence: string[]
  recommendedAction: string
  verificationStatus: EvidenceVerificationStatus
}

export interface StageComparisonItem {
  dimension: string
  label: string
  status: 'ALIGNED' | 'DRIFT_DETECTED' | 'MISSING_EVIDENCE' | 'NOT_APPLICABLE'
  leftStageLabel: string
  rightStageLabel: string
  summary: string
  discrepancies: string[]
}

export interface ProjectIntelligenceSnapshot {
  id: string
  projectId: string
  findings: IntelligenceFindingItem[]
  stageComparisons: StageComparisonItem[]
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
  analyzedAt: string
}

export type ReadinessStatus =
  | 'NOT_READY'
  | 'IN_PROGRESS'
  | 'NEEDS_REVIEW'
  | 'READY_FOR_FACULTY_REVIEW'
  | 'FACULTY_APPROVED'

export interface ReadinessRequirementItem {
  key: string
  label: string
  category: string
  status: 'PASSED' | 'MISSING' | 'FAILED' | 'NEEDS_REVIEW' | 'NOT_APPLICABLE'
  detail: string
  supportingEvidence: string[]
  recommendedAction?: string
}

export interface ProjectReadinessAssessment {
  id: string
  projectId: string
  readinessStatus: ReadinessStatus
  explanation: string
  completedRequirements: ReadinessRequirementItem[]
  missingRequirements: ReadinessRequirementItem[]
  failedVerifications: ReadinessRequirementItem[]
  facultyReviewRequired: ReadinessRequirementItem[]
  allCriteria: ReadinessRequirementItem[]
  assessedAt: string
  facultyApprovedByName?: string
  facultyApprovedAt?: string
  facultyApprovalNote?: string
}

export interface ProjectIntelligenceBundle {
  evidenceRecords: ProjectEvidenceRecord[]
  verificationAttempts: VerificationAttemptRecord[]
  intelligence: ProjectIntelligenceSnapshot
  readiness: ProjectReadinessAssessment
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers: {
      ...getApiHeaders(),
      ...(init?.headers || {}),
    },
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok || !json?.success) {
    throw new Error(extractApiErrorMessage(json, res.status, 'Intelligence request failed'))
  }
  return json.data as T
}

export const intelligenceApiService = {
  getBundle(projectId: string, includeAi = false): Promise<ProjectIntelligenceBundle> {
    return requestJson<ProjectIntelligenceBundle>(
      `/api/intelligence/projects/${encodeURIComponent(projectId)}?includeAi=${includeAi}`
    )
  },

  analyze(projectId: string, includeAiSummary = false): Promise<ProjectIntelligenceBundle> {
    return requestJson<ProjectIntelligenceBundle>(
      `/api/intelligence/projects/${encodeURIComponent(projectId)}/analyze`,
      {
        method: 'POST',
        body: JSON.stringify({ includeAiSummary }),
      }
    )
  },

  submitAndVerifyEvidence(
    projectId: string,
    payload: {
      category: EvidenceCategory
      evidenceKey?: string
      title?: string
      submittedValue?: string
      isApplicable?: boolean
      applicabilityNote?: string
      runVerification?: boolean
    }
  ): Promise<{ record: ProjectEvidenceRecord; bundle: ProjectIntelligenceBundle }> {
    return requestJson<{ record: ProjectEvidenceRecord; bundle: ProjectIntelligenceBundle }>(
      `/api/intelligence/projects/${encodeURIComponent(projectId)}/evidence`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    )
  },

  verifyRecord(
    projectId: string,
    evidenceId: string
  ): Promise<{ record: ProjectEvidenceRecord; bundle: ProjectIntelligenceBundle }> {
    return requestJson<{ record: ProjectEvidenceRecord; bundle: ProjectIntelligenceBundle }>(
      `/api/intelligence/projects/${encodeURIComponent(projectId)}/evidence/${encodeURIComponent(evidenceId)}/verify`,
      { method: 'POST', body: JSON.stringify({}) }
    )
  },

  manualReviewRecord(
    projectId: string,
    evidenceId: string,
    payload: { decision: 'VERIFIED' | 'NEEDS_REVIEW' | 'FAILED'; notes: string }
  ): Promise<{ record: ProjectEvidenceRecord; bundle: ProjectIntelligenceBundle }> {
    return requestJson<{ record: ProjectEvidenceRecord; bundle: ProjectIntelligenceBundle }>(
      `/api/intelligence/projects/${encodeURIComponent(projectId)}/evidence/${encodeURIComponent(evidenceId)}/review`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    )
  },

  recordReadinessDecision(
    projectId: string,
    payload: { decision: 'APPROVE' | 'REVOKE'; note: string }
  ): Promise<ProjectIntelligenceBundle> {
    return requestJson<ProjectIntelligenceBundle>(
      `/api/intelligence/projects/${encodeURIComponent(projectId)}/readiness/decision`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    )
  },
}
