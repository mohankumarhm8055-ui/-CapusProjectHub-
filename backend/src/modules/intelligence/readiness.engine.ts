import type { IActivitySubmission } from '../activity-submissions/submission.types.js'
import type { IFinalProjectLifecycle } from '../final-lifecycle/lifecycle.types.js'
import type { IProposal } from '../proposals/proposal.model.js'
import type { IProject } from '../repository/project.model.js'
import type { IProjectSchedule } from '../schedules/schedule.types.js'
import type { IProjectTeam } from '../teams/team.types.js'
import type { IWeeklyProgressReport } from '../weekly-reports/weeklyReport.types.js'
import type { IProjectTask } from '../workspace/workspace.types.js'
import type {
  EvidenceVerificationStatus,
  IProjectEvidenceRecord,
  IProjectReadinessAssessment,
  IReadinessRequirementItem,
  ReadinessStatus,
} from './intelligence.types.js'

export interface ReadinessEvaluationInput {
  project: IProject
  proposal: IProposal | null
  team: IProjectTeam | null
  schedule: IProjectSchedule | null
  tasks: IProjectTask[]
  submissions: IActivitySubmission[]
  weeklyReports: IWeeklyProgressReport[]
  finalLifecycle: IFinalProjectLifecycle | null
  evidenceRecords: IProjectEvidenceRecord[]
  existingReadiness?: IProjectReadinessAssessment | null
}

export interface ReadinessEvaluationOutput {
  readinessStatus: ReadinessStatus
  explanation: string
  completedRequirements: IReadinessRequirementItem[]
  missingRequirements: IReadinessRequirementItem[]
  failedVerifications: IReadinessRequirementItem[]
  facultyReviewRequired: IReadinessRequirementItem[]
  allCriteria: IReadinessRequirementItem[]
}

function getEffectiveStatus(ev?: IProjectEvidenceRecord): EvidenceVerificationStatus {
  if (!ev) return 'NOT_SUBMITTED'
  if (
    ev.verificationStatus === 'VERIFIED' &&
    ev.expiresAt &&
    new Date(ev.expiresAt).getTime() < Date.now()
  ) {
    return 'EXPIRED'
  }
  return ev.verificationStatus
}

function mapEvidenceToRequirement(params: {
  key: string
  label: string
  category: IReadinessRequirementItem['category']
  evidence?: IProjectEvidenceRecord
  required?: boolean
  missingAction: string
}): IReadinessRequirementItem {
  const { key, label, category, evidence, required = true, missingAction } = params
  if (evidence && !evidence.isApplicable) {
    if (evidence.reviewerInfo?.decision === 'VERIFIED') {
      return {
        key,
        label,
        category,
        status: 'NOT_APPLICABLE',
        detail: `Marked non-applicable and confirmed by ${evidence.reviewerInfo.reviewerName}: ${evidence.applicabilityNote || 'Not required for project architecture.'}`,
        supportingEvidence: [`Note: ${evidence.applicabilityNote || 'N/A'}`],
      }
    }
    return {
      key,
      label,
      category,
      status: 'NEEDS_REVIEW',
      detail: `Marked non-applicable (${evidence.applicabilityNote || 'rationale provided'}). Awaiting faculty guide confirmation.`,
      supportingEvidence: [`Student rationale: ${evidence.applicabilityNote || 'None'}`],
      recommendedAction: 'Assigned faculty guide should confirm that this component is optional for the approved scope.',
    }
  }

  const st = getEffectiveStatus(evidence)
  if (!evidence || st === 'NOT_SUBMITTED') {
    return {
      key,
      label,
      category,
      status: required ? 'MISSING' : 'NOT_APPLICABLE',
      detail: required
        ? `${label} has not been submitted yet.`
        : `${label} is optional and not submitted.`,
      supportingEvidence: ['Status: NOT_SUBMITTED'],
      recommendedAction: required ? missingAction : undefined,
    }
  }

  if (st === 'VERIFIED') {
    return {
      key,
      label,
      category,
      status: 'PASSED',
      detail: evidence.verificationDetails.summary,
      supportingEvidence: [
        evidence.submittedValue || evidence.fileReference?.fileName || evidence.evidenceKey,
        `Verified via ${evidence.verificationMethod}`,
      ],
    }
  }

  if (st === 'FAILED' || st === 'EXPIRED') {
    return {
      key,
      label,
      category,
      status: 'FAILED',
      detail:
        st === 'EXPIRED'
          ? `Verification expired (${evidence.verificationDetails.summary}). Re-verify URL availability.`
          : evidence.verificationDetails.summary,
      supportingEvidence: [
        evidence.submittedValue || evidence.fileReference?.fileName || evidence.evidenceKey,
        `Status: ${st}`,
      ],
      recommendedAction:
        st === 'EXPIRED'
          ? 'Re-run automated verification to confirm current accessibility.'
          : 'Fix the invalid or unreachable target and re-verify before submitting for final review.',
    }
  }

  // PENDING or NEEDS_REVIEW
  return {
    key,
    label,
    category,
    status: st === 'PENDING' ? 'MISSING' : 'NEEDS_REVIEW',
    detail:
      st === 'PENDING'
        ? `${label} was submitted (${evidence.submittedValue || evidence.fileReference?.fileName || 'record'}) and has not yet completed verification.`
        : evidence.verificationDetails.summary,
    supportingEvidence: [
      evidence.submittedValue || evidence.fileReference?.fileName || evidence.evidenceKey,
      `Status: ${st}`,
    ],
    recommendedAction:
      st === 'PENDING'
        ? 'Trigger verification in Evidence Verification.'
        : 'Assigned faculty guide must review and mark this item manually.',
  }
}

export function evaluateProjectReadiness(
  input: ReadinessEvaluationInput
): ReadinessEvaluationOutput {
  const {
    project,
    proposal,
    team,
    schedule,
    tasks,
    submissions,
    weeklyReports,
    finalLifecycle,
    evidenceRecords,
    existingReadiness,
  } = input

  const criteria: IReadinessRequirementItem[] = []

  // 1. Proposal Approval
  const proposalApproved = ['APPROVED', 'IN_PROGRESS', 'COMPLETED'].includes(
    project.academicStatus || ''
  )
  const proposalRejectedOrChanges = ['REJECTED', 'CHANGES_REQUESTED'].includes(
    project.academicStatus || ''
  )
  criteria.push({
    key: 'proposal_approval',
    label: 'Faculty Proposal Approval',
    category: 'PROPOSAL',
    status: proposalApproved
      ? 'PASSED'
      : proposalRejectedOrChanges
      ? 'FAILED'
      : 'MISSING',
    detail: proposalApproved
      ? `Approved by assigned guide (${project.facultyGuide?.name || 'Faculty Guide'}).`
      : `Current project academic status: ${project.academicStatus || 'DRAFT'}.`,
    supportingEvidence: [
      `Project.academicStatus: ${project.academicStatus || 'DRAFT'}`,
      `Proposal status: ${proposal?.submission?.status || 'NONE'}`,
    ],
    recommendedAction: proposalApproved
      ? undefined
      : 'Submit proposal and complete faculty guide approval.',
  })

  // 2. Team Readiness
  const acceptedCount = team
    ? team.members.filter((m) => m.invitationStatus === 'ACCEPTED').length
    : project.teamMembers.length
  const teamOk = acceptedCount >= 1
  criteria.push({
    key: 'team_membership',
    label: 'Canonical Project Team',
    category: 'TEAM',
    status: teamOk ? 'PASSED' : 'MISSING',
    detail: `${acceptedCount} active team member(s) recorded.`,
    supportingEvidence: [`Accepted members: ${acceptedCount}`],
    recommendedAction: teamOk ? undefined : 'Ensure at least one active project member/owner exists.',
  })

  // 3. Required Milestones & Official Activity Submissions
  if (!schedule) {
    criteria.push({
      key: 'required_milestones',
      label: 'Scheduled Milestones & Activity Evidence',
      category: 'MILESTONES',
      status: 'MISSING',
      detail: 'Academic schedule has not been initialized yet.',
      supportingEvidence: ['ProjectSchedule: missing'],
      recommendedAction: 'Faculty guide must initialize and publish the official Project Schedule.',
    })
  } else {
    const mandatoryActs = schedule.activities.filter((a) => a.isMandatory)
    const approvedMandatory = mandatoryActs.filter((a) => {
      const sub = submissions.find((s) => s.activityId === a.activityId)
      return sub?.status === 'APPROVED' || a.facultyReviewStatus === 'APPROVED'
    })
    const openChanges = submissions.filter(
      (s) => s.status === 'CHANGES_REQUESTED' || s.status === 'REJECTED'
    )
    const allMandatoryDone =
      mandatoryActs.length > 0
        ? approvedMandatory.length === mandatoryActs.length && openChanges.length === 0
        : openChanges.length === 0

    criteria.push({
      key: 'required_milestones',
      label: 'Required Milestones Approved',
      category: 'MILESTONES',
      status:
        openChanges.length > 0
          ? 'FAILED'
          : allMandatoryDone
          ? 'PASSED'
          : 'MISSING',
      detail:
        openChanges.length > 0
          ? `${openChanges.length} activity submission(s) have Changes Requested or Rejected status.`
          : `${approvedMandatory.length}/${mandatoryActs.length} mandatory scheduled milestone(s) approved.`,
      supportingEvidence: [
        `Schedule: ${schedule.templateName} (${schedule.status})`,
        `Mandatory approved: ${approvedMandatory.length}/${mandatoryActs.length}`,
      ],
      recommendedAction: allMandatoryDone
        ? undefined
        : 'Complete and get faculty approval for all mandatory scheduled milestone activities.',
    })
  }

  // 4. Task Completion Records
  const completedTasks = tasks.filter((t) => t.status === 'COMPLETED').length
  const blockedTasks = tasks.filter((t) => t.status === 'BLOCKED').length
  const unfinishedTasks = tasks.filter((t) => t.status !== 'COMPLETED').length

  criteria.push({
    key: 'task_execution',
    label: 'Development Task Records',
    category: 'TASKS',
    status:
      blockedTasks > 0
        ? 'FAILED'
        : tasks.length === 0 || completedTasks === 0
        ? 'MISSING'
        : unfinishedTasks > 0
        ? 'NEEDS_REVIEW'
        : 'PASSED',
    detail:
      tasks.length === 0
        ? 'No development tasks created in Project Workspace.'
        : `${completedTasks}/${tasks.length} tasks completed (${blockedTasks} blocked).`,
    supportingEvidence: [
      `Total tasks: ${tasks.length}`,
      `Completed: ${completedTasks}, Blocked: ${blockedTasks}`,
    ],
    recommendedAction:
      blockedTasks > 0
        ? 'Resolve blocked tasks before requesting final sign-off.'
        : tasks.length === 0 || completedTasks === 0
        ? 'Track and complete core development tasks in Project Workspace.'
        : unfinishedTasks > 0
        ? 'Confirm whether remaining open tasks can be closed or deferred before final review.'
        : undefined,
  })

  // 5. Weekly Progress Reports & Reviews
  const submittedWeeks = weeklyReports.filter((r) =>
    ['SUBMITTED', 'UNDER_REVIEW', 'FINALIZED'].includes(r.status)
  )
  const clarifiedWeeks = weeklyReports.filter((r) => r.status === 'CLARIFICATION_REQUESTED')

  criteria.push({
    key: 'weekly_reports',
    label: 'Weekly Progress Reporting',
    category: 'WEEKLY_REPORTS',
    status:
      clarifiedWeeks.length > 0
        ? 'FAILED'
        : submittedWeeks.length > 0
        ? 'PASSED'
        : 'MISSING',
    detail:
      clarifiedWeeks.length > 0
        ? `${clarifiedWeeks.length} weekly report(s) have open guide clarifications.`
        : `${submittedWeeks.length} weekly progress report(s) submitted.`,
    supportingEvidence: [`Submitted weeks: ${submittedWeeks.length}`],
    recommendedAction:
      clarifiedWeeks.length > 0
        ? 'Address guide clarifications in Weekly Reports.'
        : submittedWeeks.length > 0
        ? undefined
        : 'Submit at least one weekly progress report.',
  })

  // 6. GitHub Evidence
  const githubEv = evidenceRecords.find((e) => e.evidenceKey === 'github_repo')
  criteria.push(
    mapEvidenceToRequirement({
      key: 'github_evidence',
      label: 'GitHub Source Code Evidence',
      category: 'GITHUB',
      evidence: githubEv,
      required: true,
      missingAction: 'Submit and verify the GitHub repository URL.',
    })
  )

  // 7. Frontend Deployment Evidence
  const frontendEv = evidenceRecords.find((e) => e.evidenceKey === 'frontend_app')
  criteria.push(
    mapEvidenceToRequirement({
      key: 'frontend_evidence',
      label: 'Frontend Deployment Evidence',
      category: 'FRONTEND',
      evidence: frontendEv,
      required: true,
      missingAction: 'Submit and verify the deployed frontend URL.',
    })
  )

  // 8. Backend Deployment Evidence (when applicable)
  const backendEv = evidenceRecords.find((e) => e.evidenceKey === 'backend_service')
  const backendTechPresent = project.technologyStack.some((t) =>
    /express|node|django|flask|fastapi|spring|mongo|postgres|mysql|api/i.test(t.name)
  )
  criteria.push(
    mapEvidenceToRequirement({
      key: 'backend_evidence',
      label: 'Backend Deployment / API Health Evidence',
      category: 'BACKEND',
      evidence: backendEv,
      required: Boolean(frontendEv?.submittedValue || project.demoUrl || backendTechPresent || !backendEv || backendEv.isApplicable),
      missingAction:
        'Submit and verify the backend deployment URL (or mark as Not Applicable with a clear architectural justification).',
    })
  )

  // 9. Documentation Evidence
  const docEv = evidenceRecords.find((e) => e.evidenceKey === 'final_report')
  criteria.push(
    mapEvidenceToRequirement({
      key: 'documentation_evidence',
      label: 'Documentation & Final Report Evidence',
      category: 'DOCUMENTATION',
      evidence: docEv,
      required: true,
      missingAction: 'Upload the Final Project Report or verified project documentation PDF.',
    })
  )

  // 10. Visual Evidence (advisory / guide check)
  const visualEv = evidenceRecords.find((e) => e.evidenceKey === 'screenshots')
  criteria.push(
    mapEvidenceToRequirement({
      key: 'visual_evidence',
      label: 'Visual / Application Screenshots',
      category: 'VISUAL',
      evidence: visualEv,
      required: false,
      missingAction: 'Attach application screenshots if required by department rubric.',
    })
  )

  // 11. Final Submission & Outstanding Corrections
  const lcStatus = finalLifecycle?.status || 'NOT_READY'
  const isFinalApproved = ['COMPLETION_APPROVED', 'PUBLICATION_DRAFT', 'PUBLISHED'].includes(
    lcStatus
  )
  const isFinalSubmitted = lcStatus === 'FINAL_REVIEW_PENDING'
  const isCorrections = lcStatus === 'CORRECTIONS_REQUIRED'

  criteria.push({
    key: 'final_submission',
    label: 'Final Completion Package & Sign-Off',
    category: 'FINAL_SUBMISSION',
    status: isFinalApproved
      ? 'PASSED'
      : isFinalSubmitted
      ? 'NEEDS_REVIEW'
      : isCorrections
      ? 'FAILED'
      : 'MISSING',
    detail: isFinalApproved
      ? `Final completion approved by faculty (${lcStatus.replace(/_/g, ' ')}).`
      : isFinalSubmitted
      ? 'Final submission is submitted and awaiting faculty guide decision.'
      : isCorrections
      ? 'Faculty guide requested corrections on final deliverables.'
      : 'Final completion package has not yet been submitted for review.',
    supportingEvidence: [`FinalLifecycle.status: ${lcStatus}`],
    recommendedAction: isFinalApproved
      ? undefined
      : isFinalSubmitted
      ? 'Assigned faculty guide reviews final submission in Final Reviews.'
      : 'Submit all final deliverables and metadata on the Final Submission page.',
  })

  const completedRequirements = criteria.filter(
    (c) => c.status === 'PASSED' || c.status === 'NOT_APPLICABLE'
  )
  const missingRequirements = criteria.filter((c) => c.status === 'MISSING')
  const failedVerifications = criteria.filter((c) => c.status === 'FAILED')
  const facultyReviewRequired = criteria.filter((c) => c.status === 'NEEDS_REVIEW')

  let readinessStatus: ReadinessStatus
  let explanation: string

  // Faculty retains final approval authority
  const hasExplicitFacultyReadinessSignoff =
    Boolean(existingReadiness?.facultyApprovedAt) &&
    failedVerifications.length === 0 &&
    missingRequirements.filter((m) => m.key !== 'final_submission').length === 0

  if (isFinalApproved || hasExplicitFacultyReadinessSignoff) {
    readinessStatus = 'FACULTY_APPROVED'
    explanation = isFinalApproved
      ? `Verified as FACULTY_APPROVED: mandatory milestones, evidence checks, and final completion have been approved by faculty.`
      : `Marked FACULTY_APPROVED by ${existingReadiness?.facultyApprovedByName || 'assigned faculty guide'}.`
  } else if (!proposalApproved || !schedule || failedVerifications.length > 0) {
    readinessStatus = 'NOT_READY'
    const reasons: string[] = []
    if (!proposalApproved) reasons.push(`proposal status is ${project.academicStatus || 'DRAFT'}`)
    if (!schedule) reasons.push('official academic schedule is not initialized')
    if (failedVerifications.length > 0) {
      reasons.push(
        `${failedVerifications.length} verification/review blocker(s): ${failedVerifications.map((f) => f.label).join(', ')}`
      )
    }
    explanation = `Project is NOT_READY because ${reasons.join('; ')}.`
  } else {
    // Distinguish student deliverables before final submission sign-off
    const nonFinalMissing = missingRequirements.filter((m) => m.key !== 'final_submission')
    const nonFinalReviewItems = facultyReviewRequired.filter((r) => r.key !== 'final_submission')
    if (nonFinalMissing.length > 0) {
      readinessStatus = 'IN_PROGRESS'
      explanation = `Project is IN_PROGRESS: ${nonFinalMissing.length} required execution or evidence item(s) still missing (${nonFinalMissing.map((m) => m.label).join(', ')}).`
    } else if (nonFinalReviewItems.length > 0) {
      readinessStatus = 'NEEDS_REVIEW'
      explanation = `All core evidence is recorded, with ${nonFinalReviewItems.length} item(s) requiring manual faculty guide review (${nonFinalReviewItems.map((r) => r.label).join(', ')}).`
    } else {
      readinessStatus = 'READY_FOR_FACULTY_REVIEW'
      explanation =
        'All tracked milestones, weekly reports, development evidence, and documentation checks have passed. Ready for final faculty review and approval.'
    }
  }

  return {
    readinessStatus,
    explanation,
    completedRequirements,
    missingRequirements,
    failedVerifications,
    facultyReviewRequired,
    allCriteria: criteria,
  }
}
