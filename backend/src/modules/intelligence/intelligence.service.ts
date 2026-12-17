import type { AuthUser } from '../../middleware/auth.middleware.js'
import { getAIProvider } from '../ai/ai.provider.js'
import { ActivitySubmissionRepository } from '../activity-submissions/submission.model.js'
import { FinalLifecycleRepository } from '../final-lifecycle/lifecycle.model.js'
import { academicNotificationService } from '../notifications/notification.service.js'
import { isValidAssignedFacultyId, proposalRepository } from '../proposals/proposal.model.js'
import { AuditLogRepository } from '../repository/auditLog.model.js'
import { ProjectRepository, type IProject } from '../repository/project.model.js'
import { ProjectScheduleRepository } from '../schedules/schedule.model.js'
import { ProjectTeamRepository } from '../teams/team.model.js'
import { WeeklyReportRepository } from '../weekly-reports/weeklyReport.model.js'
import { ProjectTaskRepository } from '../workspace/projectTask.model.js'
import { analyzeProjectConsistency } from './consistency.engine.js'
import {
  IntelligenceSnapshotRepository,
  ProjectEvidenceRepository,
  ReadinessAssessmentRepository,
  VerificationAttemptRepository,
} from './intelligence.model.js'
import type {
  EvidenceCategory,
  IProjectEvidenceRecord,
  IProjectIntelligenceSnapshot,
  IProjectReadinessAssessment,
  VerificationMethod,
} from './intelligence.types.js'
import { evaluateProjectReadiness } from './readiness.engine.js'
import {
  verifyBackendDeploymentUrl,
  verifyExternalDocumentUrl,
  verifyFrontendDeploymentUrl,
  verifyGitHubRepositoryUrl,
  type EvidenceProbeResult,
  type VerifierNetworkAdapter,
} from './ssrfSafeVerifier.js'

function httpError(statusCode: number, code: string, message: string) {
  return Object.assign(new Error(message), { statusCode, code })
}

function normalizeComparableUrl(raw?: string): string {
  const trimmed = (raw || '').trim()
  if (!trimmed) return ''
  try {
    return new URL(trimmed).toString().replace(/\/$/, '')
  } catch {
    return trimmed.replace(/\/$/, '')
  }
}

const VERIFICATION_TTL_MS = 7 * 24 * 60 * 60 * 1000

const CATEGORY_TO_DEFAULT_KEY: Record<EvidenceCategory, string> = {
  SOURCE_CODE: 'github_repo',
  FRONTEND_DEPLOYMENT: 'frontend_app',
  BACKEND_DEPLOYMENT: 'backend_service',
  DOCUMENTATION: 'final_report',
  VISUAL: 'screenshots',
}

export class ProjectIntelligenceService {
  private networkAdapter?: VerifierNetworkAdapter

  setNetworkAdapterForTesting(adapter?: VerifierNetworkAdapter) {
    this.networkAdapter = adapter
  }

  private async loadAuthorizedContext(actor: AuthUser, projectId: string) {
    const project = await ProjectRepository.findById(projectId)
    if (!project || project.sourceType !== 'STUDENT_SUBMISSION') {
      throw httpError(404, 'PROJECT_NOT_FOUND', 'Academic project was not found.')
    }

    const team = project.teamId
      ? await ProjectTeamRepository.findById(project.teamId)
      : await ProjectTeamRepository.findByProjectId(project.id)

    if (actor.role === 'admin') {
      // Authorized
    } else if (actor.role === 'faculty') {
      const guideId = project.facultyGuide?.facultyId
      if (!isValidAssignedFacultyId(guideId) || guideId !== actor.id) {
        throw httpError(
          403,
          'FORBIDDEN',
          'You can only access project intelligence and evidence for projects assigned to you.'
        )
      }
    } else {
      const isOwner = project.uploadedBy === actor.id
      const isAcceptedMember =
        team?.members.some((m) => m.studentId === actor.id && m.invitationStatus === 'ACCEPTED') ||
        project.teamMembers.some((m) => m.studentId === actor.id)
      if (!isOwner && !isAcceptedMember) {
        throw httpError(
          403,
          'FORBIDDEN',
          'You do not have permission to access evidence or intelligence for this project.'
        )
      }
    }

    const schedule = project.sourceScheduleId
      ? await ProjectScheduleRepository.findById(project.sourceScheduleId)
      : (await ProjectScheduleRepository.listAll()).find((s) => s.projectId === project.id) || null

    const [proposal, tasks, submissions, weeklyReports, finalLifecycle] = await Promise.all([
      project.proposalId ? proposalRepository.findById(project.proposalId) : Promise.resolve(null),
      ProjectTaskRepository.listByProject(project.id),
      schedule ? ActivitySubmissionRepository.listBySchedule(schedule.id) : Promise.resolve([]),
      schedule ? WeeklyReportRepository.listBySchedule(schedule.id) : Promise.resolve([]),
      schedule ? FinalLifecycleRepository.findByScheduleId(schedule.id) : Promise.resolve(null),
    ])

    return {
      project,
      proposal,
      team,
      schedule,
      tasks,
      submissions,
      weeklyReports,
      finalLifecycle,
    }
  }

  private async runProbeForCategory(
    category: EvidenceCategory,
    url: string,
    adapter?: VerifierNetworkAdapter
  ): Promise<EvidenceProbeResult> {
    const activeAdapter = adapter || this.networkAdapter
    switch (category) {
      case 'SOURCE_CODE':
        return verifyGitHubRepositoryUrl(url, activeAdapter)
      case 'FRONTEND_DEPLOYMENT':
        return verifyFrontendDeploymentUrl(url, activeAdapter)
      case 'BACKEND_DEPLOYMENT':
        return verifyBackendDeploymentUrl(url, activeAdapter)
      case 'DOCUMENTATION':
      case 'VISUAL':
        return verifyExternalDocumentUrl(url, activeAdapter)
    }
  }

  private async syncUrlEvidenceSlot(params: {
    project: IProject
    existingMap: Map<string, IProjectEvidenceRecord>
    category: EvidenceCategory
    evidenceKey: string
    title: string
    urlValue?: string
    actor: AuthUser
  }): Promise<void> {
    const existing = params.existingMap.get(params.evidenceKey)
    const cleanUrl = (params.urlValue || '').trim()

    if (existing && !existing.isApplicable) {
      return
    }

    if (!cleanUrl) {
      if (!existing) {
        await ProjectEvidenceRepository.upsertByKey({
          projectId: params.project.id,
          category: params.category,
          evidenceKey: params.evidenceKey,
          title: params.title,
          submittedValue: undefined,
          submittingUserId: params.project.uploadedBy,
          submittingUserName: params.actor.fullName || 'Student Owner',
          verificationStatus: 'NOT_SUBMITTED',
          verificationMethod: 'NONE',
          verificationDetails: { summary: `${params.title} has not been submitted yet.` },
          isApplicable: true,
        })
      } else if (existing.submittedValue) {
        await ProjectEvidenceRepository.updateById(existing.id, {
          submittedValue: undefined,
          verificationStatus: 'NOT_SUBMITTED',
          verificationMethod: 'NONE',
          verificationTimestamp: new Date(),
          expiresAt: undefined,
          verificationDetails: { summary: `${params.title} URL was cleared.` },
        })
      }
      return
    }

    if (!existing) {
      await ProjectEvidenceRepository.upsertByKey({
        projectId: params.project.id,
        category: params.category,
        evidenceKey: params.evidenceKey,
        title: params.title,
        submittedValue: cleanUrl,
        submittingUserId: params.actor.id,
        submittingUserName: params.actor.fullName || 'Project Member',
        verificationStatus: 'PENDING',
        verificationMethod: 'SYNTACTIC_URL',
        verificationTimestamp: new Date(),
        verificationDetails: {
          summary: `${params.title} URL is recorded (${cleanUrl}) and awaiting external verification.`,
          syntacticValid: cleanUrl.startsWith('http://') || cleanUrl.startsWith('https://'),
          externalAttempted: false,
        },
        isApplicable: true,
      })
      return
    }

    // Invalidate previous VERIFIED state if submitted URL materially changed elsewhere (Workspace / Final Completion)
    if (normalizeComparableUrl(existing.submittedValue) !== normalizeComparableUrl(cleanUrl)) {
      await ProjectEvidenceRepository.updateById(existing.id, {
        submittedValue: cleanUrl,
        verificationStatus: 'PENDING',
        verificationMethod: 'SYNTACTIC_URL',
        verificationTimestamp: new Date(),
        expiresAt: undefined,
        reviewerInfo: undefined,
        verificationDetails: {
          summary: `${params.title} URL updated (${cleanUrl}); prior verification cleared pending re-check.`,
          syntacticValid: cleanUrl.startsWith('http://') || cleanUrl.startsWith('https://'),
          externalAttempted: false,
        },
      })
      return
    }

    // Expire stale external verifications deterministically
    if (
      existing.verificationStatus === 'VERIFIED' &&
      existing.expiresAt &&
      new Date(existing.expiresAt).getTime() < Date.now()
    ) {
      await ProjectEvidenceRepository.updateById(existing.id, {
        verificationStatus: 'EXPIRED',
        verificationDetails: {
          ...existing.verificationDetails,
          summary: `Verification expired after ${existing.expiresAt.toISOString().slice(0, 10)}. Re-verify endpoint reachability.`,
        },
      })
    }
  }

  private async syncDocumentAndVisualEvidence(params: {
    ctx: Awaited<ReturnType<ProjectIntelligenceService['loadAuthorizedContext']>>
    existingMap: Map<string, IProjectEvidenceRecord>
    actor: AuthUser
  }): Promise<void> {
    const { ctx, existingMap, actor } = params
    const { project, submissions, finalLifecycle } = ctx
    const latestFinal =
      finalLifecycle?.finalSubmissionRevisions?.[finalLifecycle.finalSubmissionRevisions.length - 1] ||
      finalLifecycle?.draftSubmission ||
      null

    const finalApproved = ['COMPLETION_APPROVED', 'PUBLICATION_DRAFT', 'PUBLISHED'].includes(
      finalLifecycle?.status || ''
    )

    // A. Documentation Evidence (Final Report / Approved Activity PDF / Doc URL)
    const existingDoc = existingMap.get('final_report')
    const finalReportFile = latestFinal?.finalReportFiles?.[0]
    const approvedRevisionLists = await Promise.all(
      submissions
        .filter((s) => s.status === 'APPROVED')
        .map((s) => ActivitySubmissionRepository.listRevisions(s.id))
    )
    const approvedPdfSubFile = approvedRevisionLists
      .flat()
      .flatMap((rev) => rev.evidenceFiles || [])
      .find((f) => f.mimeType === 'application/pdf' || /\.docx?$/i.test(f.originalName))

    if (existingDoc?.verificationMethod === 'FACULTY_MANUAL_REVIEW' && existingDoc.reviewerInfo) {
      // Preserve explicit manual faculty decision unless artifact changes
    } else if (finalReportFile) {
      await ProjectEvidenceRepository.upsertByKey({
        projectId: project.id,
        category: 'DOCUMENTATION',
        evidenceKey: 'final_report',
        title: 'Final Project Report & Documentation',
        submittedValue: finalReportFile.fileId,
        fileReference: {
          fileId: finalReportFile.fileId,
          fileName: finalReportFile.originalName,
          mimeType: finalReportFile.mimeType,
          sizeBytes: finalReportFile.sizeBytes,
          sourceKind: 'FINAL_LIFECYCLE',
          revisionNumber: finalLifecycle?.latestRevisionNumber,
        },
        submittingUserId: latestFinal?.submittedByStudentId || project.uploadedBy,
        submittingUserName: latestFinal?.submittedByStudentName || actor.fullName || 'Student',
        verificationStatus: finalApproved ? 'VERIFIED' : 'NEEDS_REVIEW',
        verificationMethod: 'ARTIFACT_RECORD_CHECK',
        verificationTimestamp: new Date(),
        verificationDetails: {
          summary: finalApproved
            ? `Final report "${finalReportFile.originalName}" verified via faculty completion sign-off.`
            : `Final report "${finalReportFile.originalName}" attached and awaiting faculty evaluation.`,
          metadata: {
            fileName: finalReportFile.originalName,
            mimeType: finalReportFile.mimeType,
            sizeBytes: finalReportFile.sizeBytes,
          },
        },
        isApplicable: true,
      })
    } else if (approvedPdfSubFile) {
      await ProjectEvidenceRepository.upsertByKey({
        projectId: project.id,
        category: 'DOCUMENTATION',
        evidenceKey: 'final_report',
        title: 'Final Project Report & Documentation',
        submittedValue: approvedPdfSubFile.fileId,
        fileReference: {
          fileId: approvedPdfSubFile.fileId,
          fileName: approvedPdfSubFile.originalName,
          mimeType: approvedPdfSubFile.mimeType,
          sizeBytes: approvedPdfSubFile.sizeBytes,
          sourceKind: 'ACTIVITY_SUBMISSION',
        },
        submittingUserId: approvedPdfSubFile.uploadedByStudentId || project.uploadedBy,
        submittingUserName: approvedPdfSubFile.uploadedByStudentName || 'Team',
        verificationStatus: 'NEEDS_REVIEW',
        verificationMethod: 'ARTIFACT_RECORD_CHECK',
        verificationTimestamp: new Date(),
        verificationDetails: {
          summary: `Activity milestone PDF "${approvedPdfSubFile.originalName}" recorded; upload final consolidated report in Final Submission when ready.`,
          disclaimers: ['Activity milestone documentation differs from consolidated Final Project Report.'],
        },
        isApplicable: true,
      })
    } else if (!existingDoc || !existingDoc.submittedValue?.startsWith('http')) {
      await ProjectEvidenceRepository.upsertByKey({
        projectId: project.id,
        category: 'DOCUMENTATION',
        evidenceKey: 'final_report',
        title: 'Final Project Report & Documentation',
        submittedValue: undefined,
        submittingUserId: project.uploadedBy,
        submittingUserName: actor.fullName || 'Student Owner',
        verificationStatus: 'NOT_SUBMITTED',
        verificationMethod: 'NONE',
        verificationDetails: {
          summary: 'No Final Project Report PDF/DOCX or milestone documentation attached yet.',
        },
        isApplicable: true,
      })
    }

    // Optional external documentation link
    if (project.documentationUrl) {
      await this.syncUrlEvidenceSlot({
        project,
        existingMap,
        category: 'DOCUMENTATION',
        evidenceKey: 'documentation_url',
        title: 'External Technical Documentation URL',
        urlValue: project.documentationUrl,
        actor,
      })
    }

    // B. Visual Evidence (Screenshots & Architecture Diagrams)
    const existingVis = existingMap.get('screenshots')
    const shotFile = latestFinal?.screenshotFiles?.[0] || latestFinal?.architectureDiagramFiles?.[0]
    if (existingVis?.verificationMethod === 'FACULTY_MANUAL_REVIEW' && existingVis.reviewerInfo) {
      // Preserve explicit faculty manual review
    } else if (shotFile) {
      await ProjectEvidenceRepository.upsertByKey({
        projectId: project.id,
        category: 'VISUAL',
        evidenceKey: 'screenshots',
        title: 'Application Screenshots & Architecture Visuals',
        submittedValue: shotFile.fileId,
        fileReference: {
          fileId: shotFile.fileId,
          fileName: shotFile.originalName,
          mimeType: shotFile.mimeType,
          sizeBytes: shotFile.sizeBytes,
          sourceKind: 'FINAL_LIFECYCLE',
        },
        submittingUserId: latestFinal?.submittedByStudentId || project.uploadedBy,
        submittingUserName: latestFinal?.submittedByStudentName || actor.fullName || 'Student',
        verificationStatus: finalApproved ? 'VERIFIED' : 'NEEDS_REVIEW',
        verificationMethod: 'ARTIFACT_RECORD_CHECK',
        verificationTimestamp: new Date(),
        verificationDetails: {
          summary: finalApproved
            ? `Visual artifact "${shotFile.originalName}" approved during faculty final review.`
            : `Visual artifact "${shotFile.originalName}" uploaded and awaiting guide inspection.`,
          disclaimers: [
            'Screenshots document UI appearance only and do not independently prove runtime backend functionality.',
          ],
        },
        isApplicable: true,
      })
    } else if (!existingVis) {
      await ProjectEvidenceRepository.upsertByKey({
        projectId: project.id,
        category: 'VISUAL',
        evidenceKey: 'screenshots',
        title: 'Application Screenshots & Architecture Visuals',
        submittingUserId: project.uploadedBy,
        submittingUserName: actor.fullName || 'Student Owner',
        verificationStatus: 'NOT_SUBMITTED',
        verificationMethod: 'NONE',
        verificationDetails: {
          summary: 'No application screenshots or UI previews attached yet.',
          disclaimers: [
            'Screenshots document UI appearance only and do not independently prove runtime backend functionality.',
          ],
        },
        isApplicable: false,
        applicabilityNote: 'Visual screenshots recommended for final showcase; optional during active development.',
      })
    }
  }

  private async syncAndComputeAll(
    actor: AuthUser,
    projectId: string,
    includeAiSummary = false
  ): Promise<{
    evidenceRecords: IProjectEvidenceRecord[]
    verificationAttempts: any[]
    intelligence: IProjectIntelligenceSnapshot
    readiness: IProjectReadinessAssessment
  }> {
    const ctx = await this.loadAuthorizedContext(actor, projectId)
    const initialRecords = await ProjectEvidenceRepository.listByProject(ctx.project.id)
    const existingMap = new Map(initialRecords.map((r) => [r.evidenceKey, r]))

    const latestFinalMeta =
      ctx.finalLifecycle?.finalSubmissionRevisions?.[
        ctx.finalLifecycle.finalSubmissionRevisions.length - 1
      ]?.metadata || ctx.finalLifecycle?.draftSubmission?.metadata

    await this.syncUrlEvidenceSlot({
      project: ctx.project,
      existingMap,
      category: 'SOURCE_CODE',
      evidenceKey: 'github_repo',
      title: 'GitHub Source Code Repository',
      urlValue: latestFinalMeta?.githubUrl || ctx.project.githubUrl,
      actor,
    })
    await this.syncUrlEvidenceSlot({
      project: ctx.project,
      existingMap,
      category: 'FRONTEND_DEPLOYMENT',
      evidenceKey: 'frontend_app',
      title: 'Frontend Deployment URL',
      urlValue: latestFinalMeta?.demoUrl || ctx.project.demoUrl,
      actor,
    })
    await this.syncUrlEvidenceSlot({
      project: ctx.project,
      existingMap,
      category: 'BACKEND_DEPLOYMENT',
      evidenceKey: 'backend_service',
      title: 'Backend API Deployment URL',
      urlValue: latestFinalMeta?.backendDeploymentUrl || ctx.project.backendDeploymentUrl,
      actor,
    })
    await this.syncDocumentAndVisualEvidence({ ctx, existingMap, actor })

    const evidenceRecords = await ProjectEvidenceRepository.listByProject(ctx.project.id)
    const [existingReadiness, verificationAttempts] = await Promise.all([
      ReadinessAssessmentRepository.findByProjectId(ctx.project.id),
      VerificationAttemptRepository.listByProject(ctx.project.id, 30),
    ])

    const consistency = analyzeProjectConsistency({
      ...ctx,
      evidenceRecords,
    })

    const readinessEval = evaluateProjectReadiness({
      ...ctx,
      evidenceRecords,
      existingReadiness,
    })

    let aiSummary: IProjectIntelligenceSnapshot['aiSummary'] | undefined
    if (includeAiSummary) {
      const provider = getAIProvider()
      const findingList = consistency.findings
        .slice(0, 5)
        .map((f) => `- [${f.severity}] ${f.title}: ${f.reason}`)
        .join('\n')
      if (provider.name !== 'mock') {
        const prompt = `Summarize the verified findings for "${ctx.project.title}" (Readiness: ${readinessEval.readinessStatus}) without inventing any status:\n${findingList || 'No blocking issues detected.'}`
        try {
          const res = await provider.generateResponse({
            systemPrompt:
              'Summarize project evidence findings concisely for engineering students. Never override faculty review decisions.',
            messages: [{ role: 'user', content: prompt }],
          })
          aiSummary = {
            enabled: true,
            providerMode: 'LIVE',
            isFallback: false,
            advisoryNote: res.content.slice(0, 800),
          }
        } catch {
          aiSummary = {
            enabled: true,
            providerMode: 'DETERMINISTIC_FALLBACK',
            isFallback: true,
            advisoryNote: `${readinessEval.explanation} (${consistency.findings.length} open cross-stage findings).`,
          }
        }
      } else {
        aiSummary = {
          enabled: true,
          providerMode: 'DETERMINISTIC_FALLBACK',
          isFallback: true,
          advisoryNote: `Simulated Mock AI Summary (no live LLM provider): ${readinessEval.explanation} Open cross-stage findings: ${consistency.findings.length}.`,
        }
      }
    }

    const now = new Date()
    const intelligence = await IntelligenceSnapshotRepository.upsert({
      projectId: ctx.project.id,
      findings: consistency.findings,
      stageComparisons: consistency.stageComparisons,
      summaryStats: consistency.summaryStats,
      aiSummary,
      analyzedByUserId: actor.id,
      analyzedAt: now,
    })

    const readiness = await ReadinessAssessmentRepository.upsert({
      projectId: ctx.project.id,
      readinessStatus: readinessEval.readinessStatus,
      explanation: readinessEval.explanation,
      completedRequirements: readinessEval.completedRequirements,
      missingRequirements: readinessEval.missingRequirements,
      failedVerifications: readinessEval.failedVerifications,
      facultyReviewRequired: readinessEval.facultyReviewRequired,
      allCriteria: readinessEval.allCriteria,
      assessedByUserId: actor.id,
      assessedAt: now,
      facultyApprovedById: existingReadiness?.facultyApprovedById,
      facultyApprovedByName: existingReadiness?.facultyApprovedByName,
      facultyApprovedAt: existingReadiness?.facultyApprovedAt,
      facultyApprovalNote: existingReadiness?.facultyApprovalNote,
    })

    return {
      evidenceRecords,
      verificationAttempts,
      intelligence,
      readiness,
    }
  }

  async getIntelligenceBundle(
    actor: AuthUser,
    projectId: string,
    options?: { includeAiSummary?: boolean }
  ) {
    return this.syncAndComputeAll(actor, projectId, Boolean(options?.includeAiSummary))
  }

  async submitEvidence(
    actor: AuthUser,
    projectId: string,
    input: {
      category: EvidenceCategory
      evidenceKey?: string
      title?: string
      submittedValue?: string
      isApplicable?: boolean
      applicabilityNote?: string
      runVerification?: boolean
    },
    adapter?: VerifierNetworkAdapter
  ) {
    const ctx = await this.loadAuthorizedContext(actor, projectId)
    const key = (input.evidenceKey || CATEGORY_TO_DEFAULT_KEY[input.category]).trim()
    const cleanValue = input.submittedValue?.trim() || ''

    if (input.isApplicable === false) {
      const rationale = (input.applicabilityNote || '').trim()
      if (rationale.length < 10) {
        throw httpError(
          400,
          'RATIONALE_REQUIRED',
          'Provide a clear architectural rationale (at least 10 characters) when marking evidence not applicable.'
        )
      }
      const record = await ProjectEvidenceRepository.upsertByKey({
        projectId: ctx.project.id,
        category: input.category,
        evidenceKey: key,
        title: input.title?.trim() || `${input.category.replace(/_/g, ' ')}`,
        submittedValue: undefined,
        submittingUserId: actor.id,
        submittingUserName: actor.fullName || actor.email || actor.id,
        verificationStatus: 'NEEDS_REVIEW',
        verificationMethod: 'NONE',
        verificationTimestamp: new Date(),
        verificationDetails: {
          summary: `Marked Not Applicable by ${actor.fullName || actor.role}: "${rationale}". Pending guide confirmation.`,
        },
        isApplicable: false,
        applicabilityNote: rationale,
      })

      await VerificationAttemptRepository.record({
        projectId: ctx.project.id,
        evidenceRecordId: record.id,
        evidenceKey: record.evidenceKey,
        evidenceType: record.category,
        submittedValueOrFileRef: `NOT_APPLICABLE: ${rationale}`,
        verificationMethod: 'NONE',
        verificationTimestamp: new Date(),
        verificationStatus: 'NEEDS_REVIEW',
        verificationDetails: record.verificationDetails,
        submittingUserId: actor.id,
        submittingUserName: actor.fullName || actor.id,
      })

      await AuditLogRepository.record({
        projectId: ctx.project.id,
        action: 'EVIDENCE_SUBMITTED',
        actorId: actor.id,
        actorRole: actor.role,
        actorName: actor.fullName,
        notes: `Marked ${key} as not applicable (${rationale}).`,
      })

      const bundle = await this.syncAndComputeAll(actor, ctx.project.id)
      return { record, bundle }
    }

    if (!cleanValue) {
      throw httpError(400, 'VALUE_REQUIRED', 'Submitted evidence value or URL is required.')
    }

    let verificationStatus: IProjectEvidenceRecord['verificationStatus'] = 'PENDING'
    let verificationMethod: VerificationMethod = 'SYNTACTIC_URL'
    let verificationDetails: IProjectEvidenceRecord['verificationDetails'] = {
      summary: `Submitted ${cleanValue}; automated verification pending.`,
      externalAttempted: false,
    }
    let expiresAt: Date | undefined
    let ssrfBlockedReason: string | undefined

    if (input.runVerification !== false) {
      const probe = await this.runProbeForCategory(input.category, cleanValue, adapter)
      verificationStatus = probe.status
      verificationMethod = probe.method
      verificationDetails = probe.details
      ssrfBlockedReason = probe.ssrfBlockedReason
      if (probe.status === 'VERIFIED') {
        expiresAt = new Date(Date.now() + VERIFICATION_TTL_MS)
      }
    }

    // Mirror safe primary development URLs onto Project only when not blocked for SSRF/invalid syntax
    if (!ssrfBlockedReason && verificationDetails.syntacticValid !== false) {
      const projectPatch: Partial<IProject> = {}
      if (key === 'github_repo') projectPatch.githubUrl = cleanValue
      else if (key === 'frontend_app') projectPatch.demoUrl = cleanValue
      else if (key === 'backend_service') projectPatch.backendDeploymentUrl = cleanValue
      else if (key === 'documentation_url') projectPatch.documentationUrl = cleanValue
      if (Object.keys(projectPatch).length > 0) {
        await ProjectRepository.update(ctx.project.id, projectPatch)
      }
    }

    const now = new Date()
    const record = await ProjectEvidenceRepository.upsertByKey({
      projectId: ctx.project.id,
      category: input.category,
      evidenceKey: key,
      title:
        input.title?.trim() ||
        (key === 'github_repo'
          ? 'GitHub Source Code Repository'
          : key === 'frontend_app'
          ? 'Frontend Deployment URL'
          : key === 'backend_service'
          ? 'Backend API Deployment URL'
          : 'External Documentation URL'),
      submittedValue: cleanValue,
      submittingUserId: actor.id,
      submittingUserName: actor.fullName || actor.email || actor.id,
      verificationStatus,
      verificationMethod,
      verificationTimestamp: now,
      expiresAt,
      verificationDetails,
      reviewerInfo: undefined,
      isApplicable: true,
      applicabilityNote: undefined,
    })

    await VerificationAttemptRepository.record({
      projectId: ctx.project.id,
      evidenceRecordId: record.id,
      evidenceKey: record.evidenceKey,
      evidenceType: record.category,
      submittedValueOrFileRef: cleanValue,
      verificationMethod,
      verificationTimestamp: now,
      verificationStatus,
      verificationDetails,
      submittingUserId: actor.id,
      submittingUserName: actor.fullName || actor.email || actor.id,
      ssrfBlockedReason,
    })

    await AuditLogRepository.record({
      projectId: ctx.project.id,
      action: input.runVerification !== false ? 'EVIDENCE_VERIFIED' : 'EVIDENCE_SUBMITTED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName,
      newStatus: verificationStatus,
      notes: `${record.title} (${verificationStatus}): ${verificationDetails.summary}`,
    })

    const bundle = await this.syncAndComputeAll(actor, ctx.project.id)
    return { record, bundle }
  }

  async verifyEvidenceById(
    actor: AuthUser,
    projectId: string,
    evidenceId: string,
    adapter?: VerifierNetworkAdapter
  ) {
    const ctx = await this.loadAuthorizedContext(actor, projectId)
    const record = await ProjectEvidenceRepository.findById(evidenceId)
    if (!record || record.projectId !== ctx.project.id) {
      throw httpError(404, 'EVIDENCE_NOT_FOUND', 'Evidence record was not found for this project.')
    }
    if (!record.isApplicable) {
      throw httpError(
        409,
        'EVIDENCE_NOT_APPLICABLE',
        'Marked Not Applicable; faculty manual review confirms exemptions.'
      )
    }
    if (!record.submittedValue) {
      throw httpError(
        400,
        'EVIDENCE_NOT_SUBMITTED',
        'Submit a valid external URL before running external verification.'
      )
    }

    if (!record.submittedValue.includes('://') && record.fileReference?.fileId) {
      throw httpError(
        400,
        'FILE_EVIDENCE_MANUAL_REVIEW',
        'Uploaded files require faculty review rather than external HTTP probing.'
      )
    }

    const probe = await this.runProbeForCategory(record.category, record.submittedValue, adapter)
    const now = new Date()
    const updated = (await ProjectEvidenceRepository.updateById(record.id, {
      verificationStatus: probe.status,
      verificationMethod: probe.method,
      verificationTimestamp: now,
      expiresAt: probe.status === 'VERIFIED' ? new Date(now.getTime() + VERIFICATION_TTL_MS) : undefined,
      verificationDetails: probe.details,
    }))!

    await VerificationAttemptRepository.record({
      projectId: ctx.project.id,
      evidenceRecordId: updated.id,
      evidenceKey: updated.evidenceKey,
      evidenceType: updated.category,
      submittedValueOrFileRef: record.submittedValue,
      verificationMethod: probe.method,
      verificationTimestamp: now,
      verificationStatus: probe.status,
      verificationDetails: probe.details,
      submittingUserId: actor.id,
      submittingUserName: actor.fullName || actor.email || actor.id,
      ssrfBlockedReason: probe.ssrfBlockedReason,
    })

    await AuditLogRepository.record({
      projectId: ctx.project.id,
      action: 'EVIDENCE_VERIFIED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName,
      previousStatus: record.verificationStatus,
      newStatus: probe.status,
      notes: `Re-verified "${record.title}": ${probe.details.summary}`,
    })

    const bundle = await this.syncAndComputeAll(actor, ctx.project.id)
    return { record: updated, bundle }
  }

  async reviewEvidenceManually(
    actor: AuthUser,
    projectId: string,
    evidenceId: string,
    input: { decision: 'VERIFIED' | 'NEEDS_REVIEW' | 'FAILED'; notes: string }
  ) {
    if (actor.role !== 'faculty' && actor.role !== 'admin') {
      throw httpError(
        403,
        'FORBIDDEN',
        'Only the assigned faculty guide or an administrator can manually review evidence.'
      )
    }

    const ctx = await this.loadAuthorizedContext(actor, projectId)
    const record = await ProjectEvidenceRepository.findById(evidenceId)
    if (!record || record.projectId !== ctx.project.id) {
      throw httpError(404, 'EVIDENCE_NOT_FOUND', 'Evidence record was not found for this project.')
    }

    const cleanNotes = input.notes.trim()
    if (cleanNotes.length < 5) {
      throw httpError(
        400,
        'REVIEW_NOTES_REQUIRED',
        'Provide clear faculty review notes (at least 5 characters).'
      )
    }

    const now = new Date()
    const reviewerInfo = {
      reviewerId: actor.id,
      reviewerName: actor.fullName || actor.email || 'Faculty Guide',
      reviewerRole: actor.role as 'faculty' | 'admin',
      reviewedAt: now,
      decision: input.decision,
      notes: cleanNotes,
    }

    const updated = (await ProjectEvidenceRepository.updateById(record.id, {
      verificationStatus: input.decision,
      verificationMethod: 'FACULTY_MANUAL_REVIEW',
      verificationTimestamp: now,
      expiresAt: undefined,
      reviewerInfo,
      verificationDetails: {
        ...record.verificationDetails,
        summary: `Faculty manual review (${input.decision}) by ${reviewerInfo.reviewerName}: ${cleanNotes}`,
      },
    }))!

    await VerificationAttemptRepository.record({
      projectId: ctx.project.id,
      evidenceRecordId: updated.id,
      evidenceKey: updated.evidenceKey,
      evidenceType: updated.category,
      submittedValueOrFileRef:
        record.submittedValue || record.fileReference?.fileName || record.evidenceKey,
      verificationMethod: 'FACULTY_MANUAL_REVIEW',
      verificationTimestamp: now,
      verificationStatus: input.decision,
      verificationDetails: updated.verificationDetails,
      submittingUserId: record.submittingUserId,
      submittingUserName: record.submittingUserName,
      reviewerInfo,
    })

    await AuditLogRepository.record({
      projectId: ctx.project.id,
      action: 'EVIDENCE_REVIEWED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName,
      previousStatus: record.verificationStatus,
      newStatus: input.decision,
      notes: `Faculty reviewed "${record.title}": ${cleanNotes}`,
    })

    await academicNotificationService
      .dispatchAcademicNotification({
        recipientId: ctx.project.uploadedBy,
        type: input.decision === 'FAILED' ? 'SUBMISSION_CHANGES_REQUESTED' : 'SUBMISSION_APPROVED',
        category: 'REVIEW',
        title: `Evidence ${input.decision === 'VERIFIED' ? 'Verified' : input.decision.replace(/_/g, ' ')}: ${record.title}`,
        message: `${reviewerInfo.reviewerName} reviewed "${record.title}" (${ctx.project.title}): ${cleanNotes}`,
        actionUrl: `/workspace/${ctx.project.id}`,
        deduplicationKey: `evdrev:${record.id}:${now.getTime()}`,
        projectId: ctx.project.id,
        projectTitle: ctx.project.title,
        entityType: 'SUBMISSION',
        entityId: record.id,
        data: { senderId: actor.id, senderName: reviewerInfo.reviewerName },
      })
      .catch(() => {})

    const bundle = await this.syncAndComputeAll(actor, ctx.project.id)
    return { record: updated, bundle }
  }

  async recordFacultyReadinessDecision(
    actor: AuthUser,
    projectId: string,
    input: { decision: 'APPROVE' | 'REVOKE'; note: string }
  ) {
    if (actor.role !== 'faculty' && actor.role !== 'admin') {
      throw httpError(
        403,
        'FORBIDDEN',
        'Only the assigned faculty guide or an administrator can approve project readiness.'
      )
    }

    const cleanNote = input.note.trim()
    if (cleanNote.length < 5) {
      throw httpError(
        400,
        'NOTE_REQUIRED',
        'Provide a faculty evaluation note (at least 5 characters).'
      )
    }

    const initial = await this.syncAndComputeAll(actor, projectId)
    const now = new Date()

    if (input.decision === 'APPROVE') {
      const blockingMissing = initial.readiness.missingRequirements.filter(
        (m) => m.key !== 'final_submission'
      )
      if (initial.readiness.failedVerifications.length > 0 || blockingMissing.length > 0) {
        throw httpError(
          409,
          'READINESS_GATES_UNMET',
          `Cannot mark FACULTY_APPROVED while ${initial.readiness.failedVerifications.length} failed verification(s) and ${blockingMissing.length} missing requirement(s) remain.`
        )
      }

      await ReadinessAssessmentRepository.upsert({
        ...initial.readiness,
        readinessStatus: 'FACULTY_APPROVED',
        explanation: `Marked FACULTY_APPROVED by ${actor.fullName || actor.role}: ${cleanNote}`,
        facultyApprovedById: actor.id,
        facultyApprovedByName: actor.fullName || actor.email || 'Faculty Guide',
        facultyApprovedAt: now,
        facultyApprovalNote: cleanNote,
        assessedByUserId: actor.id,
        assessedAt: now,
      })
    } else {
      await ReadinessAssessmentRepository.upsert({
        ...initial.readiness,
        facultyApprovedById: undefined,
        facultyApprovedByName: undefined,
        facultyApprovedAt: undefined,
        facultyApprovalNote: cleanNote,
        assessedByUserId: actor.id,
        assessedAt: now,
      })
    }

    await AuditLogRepository.record({
      projectId,
      action: 'READINESS_ASSESSED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName,
      newStatus: input.decision === 'APPROVE' ? 'FACULTY_APPROVED' : 'REVOKED',
      notes: cleanNote,
    })

    return this.syncAndComputeAll(actor, projectId)
  }
}

export const projectIntelligenceService = new ProjectIntelligenceService()
