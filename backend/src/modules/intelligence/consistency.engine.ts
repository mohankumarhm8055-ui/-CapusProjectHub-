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
  IProjectIntelligenceFinding,
  IStageComparisonItem,
} from './intelligence.types.js'

const STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'into',
  'using',
  'based',
  'system',
  'project',
  'application',
  'platform',
  'will',
  'have',
  'their',
  'within',
  'about',
  'build',
  'create',
  'develop',
  'enable',
  'provide',
])

const BACKEND_TECH_KEYWORDS = [
  'express',
  'node',
  'nodejs',
  'node.js',
  'nest',
  'nestjs',
  'fastify',
  'django',
  'flask',
  'fastapi',
  'spring',
  'springboot',
  'laravel',
  'rails',
  'mongodb',
  'postgres',
  'postgresql',
  'mysql',
  'sqlite',
  'prisma',
  'mongoose',
  'graphql',
  'rest',
  'api',
  'go',
  'golang',
  'rust',
]

function tokenize(text: string): Set<string> {
  const words = (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9.+#-]+/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w))
  return new Set(words)
}

function tokenOverlapRatio(aText: string, bText: string): number {
  const a = tokenize(aText)
  const b = tokenize(bText)
  if (a.size === 0 || b.size === 0) return 0
  let hits = 0
  for (const token of a) {
    if (b.has(token)) hits++
  }
  return hits / Math.min(a.size, b.size)
}

export interface ConsistencyEngineInput {
  project: IProject
  proposal: IProposal | null
  team: IProjectTeam | null
  schedule: IProjectSchedule | null
  tasks: IProjectTask[]
  submissions: IActivitySubmission[]
  weeklyReports: IWeeklyProgressReport[]
  finalLifecycle: IFinalProjectLifecycle | null
  evidenceRecords: IProjectEvidenceRecord[]
}

export interface ConsistencyEngineOutput {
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
}

function findEvidence(
  records: IProjectEvidenceRecord[],
  key: string
): IProjectEvidenceRecord | undefined {
  return records.find((r) => r.evidenceKey === key)
}

function effectiveStatus(ev?: IProjectEvidenceRecord): EvidenceVerificationStatus {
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

export function analyzeProjectConsistency(input: ConsistencyEngineInput): ConsistencyEngineOutput {
  const {
    project,
    proposal,
    schedule,
    tasks,
    submissions,
    weeklyReports,
    finalLifecycle,
    evidenceRecords,
  } = input

  const findings: IProjectIntelligenceFinding[] = []
  const stageComparisons: IStageComparisonItem[] = []

  const latestFinal =
    finalLifecycle?.finalSubmissionRevisions?.[finalLifecycle.finalSubmissionRevisions.length - 1] ||
    finalLifecycle?.draftSubmission ||
    null
  const finalMeta = latestFinal?.metadata

  // ------------------------------------------------------------------
  // 1. Approved Proposal Title vs Active Project & Final Repository Title
  // ------------------------------------------------------------------
  const approvedTitle = (proposal?.projectTitle || project.title || '').trim()
  const finalTitle = (finalMeta?.title || '').trim()

  if (!finalTitle) {
    stageComparisons.push({
      dimension: 'TITLE_ALIGNMENT',
      label: 'Proposal Title vs Final Submission Title',
      status: 'MISSING_EVIDENCE',
      leftStageLabel: 'Approved Proposal / Registration',
      rightStageLabel: 'Final Completion Package',
      summary: `Approved title "${approvedTitle}" is awaiting final submission metadata.`,
      discrepancies: [],
    })
  } else {
    const overlap = tokenOverlapRatio(approvedTitle, finalTitle)
    const exactMatch = approvedTitle.toLowerCase() === finalTitle.toLowerCase()
    if (!exactMatch && overlap < 0.6) {
      findings.push({
        findingId: 'consistency_title_mismatch',
        title: 'Final submission title diverges from approved project title',
        description: `The final completion title ("${finalTitle}") shares low lexical overlap with the approved proposal title ("${approvedTitle}").`,
        reason: `Cross-stage title overlap is ${Math.round(overlap * 100)}%, indicating an unapproved title change or repository metadata mismatch.`,
        category: 'CONSISTENCY',
        severity: 'HIGH',
        relatedLifecycleStage: 'FINAL_SUBMISSION',
        supportingEvidence: [
          `Approved Title: "${approvedTitle}"`,
          `Final Metadata Title: "${finalTitle}"`,
        ],
        recommendedAction:
          'Align the final submission title with the faculty-approved proposal title or document the title revision with your guide before publication.',
        verificationStatus: 'NEEDS_REVIEW',
      })
      stageComparisons.push({
        dimension: 'TITLE_ALIGNMENT',
        label: 'Proposal Title vs Final Submission Title',
        status: 'DRIFT_DETECTED',
        leftStageLabel: approvedTitle,
        rightStageLabel: finalTitle,
        summary: 'Approved proposal title and final submission title differ significantly.',
        discrepancies: [`"${approvedTitle}" ≠ "${finalTitle}"`],
      })
    } else {
      stageComparisons.push({
        dimension: 'TITLE_ALIGNMENT',
        label: 'Proposal Title vs Final Submission Title',
        status: 'ALIGNED',
        leftStageLabel: approvedTitle,
        rightStageLabel: finalTitle,
        summary: exactMatch
          ? `Titles match cleanly ("${approvedTitle}").`
          : `Final title closely matches approved title ("${approvedTitle}").`,
        discrepancies: [],
      })
    }
  }

  // ------------------------------------------------------------------
  // 2. Approved Objectives vs Documented Modules & Workspace Tasks
  // ------------------------------------------------------------------
  const approvedObjectives = (project.objectives || []).filter((o) => o.trim().length > 0)
  const documentedModules =
    finalMeta?.modules && finalMeta.modules.length > 0
      ? finalMeta.modules
      : project.modules || []
  const moduleAndTaskCorpus = [
    ...documentedModules.map((m) => `${m.name} ${m.description}`),
    ...tasks.map((t) => `${t.title} ${t.description}`),
  ].join(' ')

  if (approvedObjectives.length === 0) {
    findings.push({
      findingId: 'missing_project_objectives',
      title: 'Project objectives are not documented',
      description: 'No explicit project objectives are recorded on the active project registration.',
      reason: 'Cross-stage verification requires measurable project objectives to verify implementation coverage.',
      category: 'COMPLETENESS',
      severity: 'HIGH',
      relatedLifecycleStage: 'PROPOSAL',
      supportingEvidence: ['Project.objectives array is empty'],
      recommendedAction: 'Update the project registration with 2–5 concrete objectives.',
      verificationStatus: 'NOT_SUBMITTED',
    })
    stageComparisons.push({
      dimension: 'OBJECTIVES_VS_MODULES',
      label: 'Approved Objectives vs Implemented Modules',
      status: 'MISSING_EVIDENCE',
      leftStageLabel: '0 objectives',
      rightStageLabel: `${documentedModules.length} module(s)`,
      summary: 'Approved project objectives are missing.',
      discrepancies: [],
    })
  } else if (documentedModules.length === 0 && tasks.length === 0) {
    findings.push({
      findingId: 'missing_modules_and_tasks_for_objectives',
      title: 'Approved objectives lack mapped implementation modules or tasks',
      description: `${approvedObjectives.length} approved objective(s) exist, but neither implementation modules nor development tasks have been recorded yet.`,
      reason: 'Without workspace tasks or documented modules, progress toward approved objectives cannot be traced.',
      category: 'COMPLETENESS',
      severity: 'HIGH',
      relatedLifecycleStage: 'EXECUTION',
      supportingEvidence: [
        `${approvedObjectives.length} project objective(s)`,
        '0 documented modules, 0 workspace tasks',
      ],
      recommendedAction: 'Break down each approved objective into tracked workspace tasks and documented architecture modules.',
      verificationStatus: 'NOT_SUBMITTED',
    })
    stageComparisons.push({
      dimension: 'OBJECTIVES_VS_MODULES',
      label: 'Approved Objectives vs Implemented Modules',
      status: 'MISSING_EVIDENCE',
      leftStageLabel: `${approvedObjectives.length} approved objective(s)`,
      rightStageLabel: '0 modules / 0 tasks',
      summary: 'Implementation modules and workspace tasks have not yet been recorded against approved objectives.',
      discrepancies: approvedObjectives,
    })
  } else {
    const uncoveredObjectives = approvedObjectives.filter(
      (obj) => tokenOverlapRatio(obj, moduleAndTaskCorpus) < 0.25
    )
    if (uncoveredObjectives.length > 0) {
      findings.push({
        findingId: 'consistency_objectives_uncovered',
        title: 'Some approved objectives lack clear module or task coverage',
        description: `${uncoveredObjectives.length} of ${approvedObjectives.length} approved objectives are not clearly reflected in documented modules or workspace tasks.`,
        reason: 'Token analysis comparing approved objective statements against recorded module descriptions and workspace tasks found uncovered goals.',
        category: 'CONSISTENCY',
        severity: 'MEDIUM',
        relatedLifecycleStage: 'EXECUTION',
        supportingEvidence: uncoveredObjectives.map((o) => `Uncovered objective: "${o}"`),
        recommendedAction:
          'Add workspace tasks or final module descriptions demonstrating how each listed objective was implemented.',
        verificationStatus: 'NEEDS_REVIEW',
      })
      stageComparisons.push({
        dimension: 'OBJECTIVES_VS_MODULES',
        label: 'Approved Objectives vs Implemented Modules',
        status: 'DRIFT_DETECTED',
        leftStageLabel: `${approvedObjectives.length} objectives`,
        rightStageLabel: `${documentedModules.length} modules, ${tasks.length} tasks`,
        summary: `${uncoveredObjectives.length} objective(s) need clearer module or task mapping.`,
        discrepancies: uncoveredObjectives,
      })
    } else {
      stageComparisons.push({
        dimension: 'OBJECTIVES_VS_MODULES',
        label: 'Approved Objectives vs Implemented Modules',
        status: 'ALIGNED',
        leftStageLabel: `${approvedObjectives.length} objectives`,
        rightStageLabel: `${documentedModules.length} modules, ${tasks.length} tasks`,
        summary: 'All approved objectives have corresponding module or task activity.',
        discrepancies: [],
      })
    }
  }

  // ------------------------------------------------------------------
  // 3. Proposed Technology Stack vs Development & GitHub Evidence
  // ------------------------------------------------------------------
  const proposedTech = (project.technologyStack || []).map((t) => t.name.trim()).filter(Boolean)
  const finalTech = (finalMeta?.technologyStack || []).map((t) => t.name.trim()).filter(Boolean)
  const githubEv = findEvidence(evidenceRecords, 'github_repo')
  const frontendEv = findEvidence(evidenceRecords, 'frontend_app')
  const backendEv = findEvidence(evidenceRecords, 'backend_service')

  const proposedRequiresBackend = proposedTech.some((name) =>
    BACKEND_TECH_KEYWORDS.some((kw) => name.toLowerCase().includes(kw))
  )

  const techDiscrepancies: string[] = []
  if (proposedTech.length > 0 && finalTech.length > 0) {
    const finalLower = new Set(finalTech.map((t) => t.toLowerCase()))
    const omittedFromFinal = proposedTech.filter((t) => !finalLower.has(t.toLowerCase()))
    if (omittedFromFinal.length > 0) {
      techDiscrepancies.push(`Proposed tech omitted in final stack: ${omittedFromFinal.join(', ')}`)
    }
  }

  const ghLang = String(githubEv?.verificationDetails?.metadata?.primaryLanguage || '').trim()
  if (ghLang && proposedTech.length > 0) {
    const proposedCorpus = proposedTech.join(' ').toLowerCase()
    const compatMatch =
      proposedCorpus.includes(ghLang.toLowerCase()) ||
      (ghLang.toLowerCase() === 'typescript' &&
        (proposedCorpus.includes('react') || proposedCorpus.includes('node') || proposedCorpus.includes('javascript'))) ||
      (ghLang.toLowerCase() === 'javascript' &&
        (proposedCorpus.includes('react') || proposedCorpus.includes('node')))
    if (!compatMatch) {
      techDiscrepancies.push(
        `GitHub primary language (${ghLang}) does not match declared project stack (${proposedTech.join(', ')})`
      )
    }
  }

  if (techDiscrepancies.length > 0) {
    findings.push({
      findingId: 'consistency_tech_stack_drift',
      title: 'Technology stack differs between proposal, GitHub metadata, and final records',
      description: 'The declared technology stack does not fully match external repository language metadata or final submission metadata.',
      reason: techDiscrepancies.join('; '),
      category: 'CONSISTENCY',
      severity: 'MEDIUM',
      relatedLifecycleStage: 'DEPLOYMENT',
      supportingEvidence: techDiscrepancies,
      recommendedAction:
        'Update final project metadata to reflect the actual stack implemented or confirm multi-repo architecture with your faculty guide.',
      verificationStatus: 'NEEDS_REVIEW',
    })
    stageComparisons.push({
      dimension: 'TECH_STACK_ALIGNMENT',
      label: 'Proposed Stack vs Repository & Final Stack',
      status: 'DRIFT_DETECTED',
      leftStageLabel: proposedTech.join(', ') || 'None specified',
      rightStageLabel: finalTech.join(', ') || ghLang || 'Awaiting final metadata',
      summary: techDiscrepancies.join('; '),
      discrepancies: techDiscrepancies,
    })
  } else if (proposedTech.length === 0) {
    stageComparisons.push({
      dimension: 'TECH_STACK_ALIGNMENT',
      label: 'Proposed Stack vs Repository & Final Stack',
      status: 'MISSING_EVIDENCE',
      leftStageLabel: 'No technologies specified',
      rightStageLabel: finalTech.join(', ') || ghLang || 'None',
      summary: 'Declare approved project technologies so stack consistency can be checked.',
      discrepancies: [],
    })
  } else {
    stageComparisons.push({
      dimension: 'TECH_STACK_ALIGNMENT',
      label: 'Proposed Stack vs Repository & Final Stack',
      status: 'ALIGNED',
      leftStageLabel: proposedTech.join(', '),
      rightStageLabel: finalTech.join(', ') || ghLang || 'Consistent with registration',
      summary: 'Proposed technology stack is consistent with available repository and final metadata.',
      discrepancies: [],
    })
  }

  // ------------------------------------------------------------------
  // 4. Completed Milestones vs Official Activity Submissions
  // ------------------------------------------------------------------
  if (!schedule) {
    findings.push({
      findingId: 'missing_academic_schedule',
      title: 'Official academic schedule has not been initialized',
      description: 'Project milestones and submission cutoffs are unavailable until the faculty guide initializes a schedule.',
      reason: 'No ProjectSchedule is linked to this project.',
      category: 'MILESTONE',
      severity: 'HIGH',
      relatedLifecycleStage: 'PLANNING',
      supportingEvidence: ['Project.sourceScheduleId is null'],
      recommendedAction:
        project.academicStatus === 'APPROVED'
          ? 'Faculty guide or administrator should initialize and publish the Project Schedule.'
          : 'Complete faculty proposal approval before initializing the official schedule.',
      verificationStatus: 'NOT_SUBMITTED',
    })
    stageComparisons.push({
      dimension: 'MILESTONES_VS_SUBMISSIONS',
      label: 'Scheduled Milestones vs Activity Submissions',
      status: 'MISSING_EVIDENCE',
      leftStageLabel: 'No schedule',
      rightStageLabel: '0 submissions',
      summary: 'Academic schedule has not been initialized.',
      discrepancies: [],
    })
  } else {
    const todayIso = new Date().toISOString().slice(0, 10)
    const mandatoryActs = schedule.activities.filter((a) => a.isMandatory)
    const milestoneDiscrepancies: string[] = []

    for (const act of mandatoryActs) {
      const sub = submissions.find((s) => s.activityId === act.activityId)
      const isMarkedCompleteOnSchedule =
        act.facultyReviewStatus === 'APPROVED' || act.activityStatus === 'COMPLETED'
      const subApproved = sub?.status === 'APPROVED'

      if (!sub && act.deadline < todayIso) {
        milestoneDiscrepancies.push(
          `Mandatory Stage #${act.sequenceNumber} "${act.title}" passed deadline (${act.deadline}) with no submission.`
        )
      } else if (!sub) {
        milestoneDiscrepancies.push(
          `Mandatory Stage #${act.sequenceNumber} "${act.title}" (due ${act.deadline}) has no uploaded activity evidence.`
        )
      } else if (sub.status === 'CHANGES_REQUESTED' || sub.status === 'REJECTED') {
        milestoneDiscrepancies.push(
          `Mandatory Stage #${act.sequenceNumber} "${act.title}" submission status is ${sub.status.replace(/_/g, ' ')}.`
        )
      } else if (!subApproved && !isMarkedCompleteOnSchedule) {
        milestoneDiscrepancies.push(
          `Mandatory Stage #${act.sequenceNumber} "${act.title}" submission (${sub.status}) is awaiting faculty approval.`
        )
      } else if (isMarkedCompleteOnSchedule && !sub) {
        milestoneDiscrepancies.push(
          `Stage #${act.sequenceNumber} "${act.title}" is marked complete without an attached ActivitySubmission artifact.`
        )
      }
    }

    if (milestoneDiscrepancies.length > 0) {
      const hasOpenChangesOrMissingOverdue = submissions.some(
        (s) => s.status === 'CHANGES_REQUESTED' || s.status === 'REJECTED'
      ) || mandatoryActs.some((a) => !submissions.find((s) => s.activityId === a.activityId) && a.deadline < todayIso)
      findings.push({
        findingId: 'missing_or_pending_milestone_evidence',
        title: 'Mandatory milestone submissions require action or faculty approval',
        description: milestoneDiscrepancies.join(' '),
        reason: 'Comparing ProjectSchedule mandatory activities against ActivitySubmission approvals identified gaps.',
        category: 'MILESTONE',
        severity: hasOpenChangesOrMissingOverdue ? 'HIGH' : 'MEDIUM',
        relatedLifecycleStage: 'MILESTONES',
        supportingEvidence: milestoneDiscrepancies,
        recommendedAction:
          'Upload required activity evidence in Activity Submissions or complete pending faculty reviews before final submission.',
        verificationStatus: hasOpenChangesOrMissingOverdue ? 'FAILED' : 'PENDING',
      })
      stageComparisons.push({
        dimension: 'MILESTONES_VS_SUBMISSIONS',
        label: 'Scheduled Milestones vs Activity Submissions',
        status: 'MISSING_EVIDENCE',
        leftStageLabel: `${mandatoryActs.length} mandatory stage(s)`,
        rightStageLabel: `${submissions.filter((s) => s.status === 'APPROVED').length} approved submission(s)`,
        summary: `${milestoneDiscrepancies.length} mandatory milestone item(s) pending or missing evidence.`,
        discrepancies: milestoneDiscrepancies,
      })
    } else {
      stageComparisons.push({
        dimension: 'MILESTONES_VS_SUBMISSIONS',
        label: 'Scheduled Milestones vs Activity Submissions',
        status: 'ALIGNED',
        leftStageLabel: `${mandatoryActs.length} mandatory stage(s)`,
        rightStageLabel: `${submissions.filter((s) => s.status === 'APPROVED').length} approved submission(s)`,
        summary: 'Every mandatory scheduled milestone has verified and approved activity evidence.',
        discrepancies: [],
      })
    }
  }

  // ------------------------------------------------------------------
  // 5. Weekly Reports vs Recorded Task Updates
  // ------------------------------------------------------------------
  const submittedWeeks = weeklyReports.filter((r) =>
    ['SUBMITTED', 'UNDER_REVIEW', 'FINALIZED'].includes(r.status)
  )
  const clarifiedWeeks = weeklyReports.filter((r) => r.status === 'CLARIFICATION_REQUESTED')
  const activeOrDoneTasks = tasks.filter((t) =>
    ['IN_PROGRESS', 'IN_REVIEW', 'COMPLETED'].includes(t.status)
  )

  if (clarifiedWeeks.length > 0) {
    findings.push({
      findingId: 'weekly_report_clarification_open',
      title: 'Weekly progress report has unresolved guide clarification request',
      description: `Week ${clarifiedWeeks.map((w) => w.weekNumber).join(', ')} requires student clarification before final completion.`,
      reason: 'WeeklyReport status is CLARIFICATION_REQUESTED.',
      category: 'REVIEW',
      severity: 'HIGH',
      relatedLifecycleStage: 'WEEKLY_REPORTS',
      supportingEvidence: clarifiedWeeks.map((w) => `Week ${w.weekNumber}: CLARIFICATION_REQUESTED`),
      recommendedAction: 'Open Weekly Reports, respond to guide feedback, and resubmit the affected week.',
      verificationStatus: 'NEEDS_REVIEW',
    })
  }

  if (submittedWeeks.length > 0 && tasks.length === 0) {
    findings.push({
      findingId: 'consistency_weekly_without_tasks',
      title: 'Weekly progress reports submitted without tracked workspace tasks',
      description: `${submittedWeeks.length} weekly report(s) have been submitted, but 0 development tasks exist in the project workspace.`,
      reason: 'Cross-checking WeeklyProgressReport entries against ProjectTask records shows zero task-level decomposition supporting the weekly narrative.',
      category: 'CONSISTENCY',
      severity: 'MEDIUM',
      relatedLifecycleStage: 'WEEKLY_REPORTS',
      supportingEvidence: [
        `${submittedWeeks.length} submitted weekly report(s)`,
        '0 workspace tasks recorded',
      ],
      recommendedAction: 'Create and update team tasks matching work reported in weekly updates.',
      verificationStatus: 'NEEDS_REVIEW',
    })
    stageComparisons.push({
      dimension: 'WEEKLY_REPORTS_VS_TASKS',
      label: 'Weekly Progress Reports vs Recorded Task Updates',
      status: 'DRIFT_DETECTED',
      leftStageLabel: `${submittedWeeks.length} submitted weekly report(s)`,
      rightStageLabel: '0 workspace tasks',
      summary: 'Weekly progress claims lack supporting task breakdown records.',
      discrepancies: ['0 tasks exist to corroborate weekly progress entries.'],
    })
  } else if (submittedWeeks.length > 0 && activeOrDoneTasks.length === 0) {
    findings.push({
      findingId: 'consistency_weekly_no_task_progress',
      title: 'Weekly progress reports exist while all workspace tasks remain unstarted',
      description: `${submittedWeeks.length} weekly report(s) were submitted, yet none of the ${tasks.length} workspace task(s) are IN_PROGRESS, IN_REVIEW, or COMPLETED.`,
      reason: 'Task board state has not moved alongside weekly reported progress.',
      category: 'CONSISTENCY',
      severity: 'MEDIUM',
      relatedLifecycleStage: 'WEEKLY_REPORTS',
      supportingEvidence: [
        `${submittedWeeks.length} submitted weekly report(s)`,
        `${tasks.length} task(s), 0 progressed beyond TODO/BACKLOG`,
      ],
      recommendedAction: 'Update workspace task statuses and acceptance criteria to reflect actual implementation.',
      verificationStatus: 'NEEDS_REVIEW',
    })
    stageComparisons.push({
      dimension: 'WEEKLY_REPORTS_VS_TASKS',
      label: 'Weekly Progress Reports vs Recorded Task Updates',
      status: 'DRIFT_DETECTED',
      leftStageLabel: `${submittedWeeks.length} submitted report(s)`,
      rightStageLabel: `0/${tasks.length} tasks started`,
      summary: 'Task statuses have not progressed alongside submitted weekly reports.',
      discrepancies: [`All ${tasks.length} tasks remain BACKLOG/TODO/BLOCKED.`],
    })
  } else if (schedule?.status === 'PUBLISHED' && submittedWeeks.length === 0) {
    findings.push({
      findingId: 'missing_weekly_reports',
      title: 'No weekly progress reports submitted yet',
      description: 'The academic schedule is published, but no shared weekly progress reports have been submitted.',
      reason: 'Weekly progress reporting is required for continuous monitoring and final completion eligibility.',
      category: 'COMPLETENESS',
      severity: 'HIGH',
      relatedLifecycleStage: 'WEEKLY_REPORTS',
      supportingEvidence: ['0 weekly reports in SUBMITTED/UNDER_REVIEW/FINALIZED status'],
      recommendedAction: 'Submit the current period report under Weekly Reports with team member contributions.',
      verificationStatus: 'NOT_SUBMITTED',
    })
    stageComparisons.push({
      dimension: 'WEEKLY_REPORTS_VS_TASKS',
      label: 'Weekly Progress Reports vs Recorded Task Updates',
      status: 'MISSING_EVIDENCE',
      leftStageLabel: '0 submitted weekly reports',
      rightStageLabel: `${activeOrDoneTasks.length}/${tasks.length} tasks active/done`,
      summary: 'Weekly progress reporting has not yet begun on the published schedule.',
      discrepancies: [],
    })
  } else {
    stageComparisons.push({
      dimension: 'WEEKLY_REPORTS_VS_TASKS',
      label: 'Weekly Progress Reports vs Recorded Task Updates',
      status: clarifiedWeeks.length > 0 ? 'DRIFT_DETECTED' : 'ALIGNED',
      leftStageLabel: `${submittedWeeks.length} weekly report(s)`,
      rightStageLabel: `${activeOrDoneTasks.length}/${tasks.length} tasks active/done`,
      summary:
        clarifiedWeeks.length > 0
          ? 'Weekly report clarification requested by guide.'
          : 'Weekly progress reporting is consistent with recorded workspace task updates.',
      discrepancies: clarifiedWeeks.map((w) => `Week ${w.weekNumber} clarification requested`),
    })
  }

  // ------------------------------------------------------------------
  // 6. Final Completion Information vs Approved Scope
  // ------------------------------------------------------------------
  const approvedScopeText = `${project.problemStatement || ''} ${project.scope || ''} ${project.abstract || ''}`.trim()
  if (!finalMeta) {
    findings.push({
      findingId: 'missing_final_submission_package',
      title: 'Final completion deliverables and metadata not yet drafted',
      description: 'No final submission draft or revision has been saved yet under Final Completion.',
      reason: 'Final project documentation and deliverables have not been compiled.',
      category: 'COMPLETENESS',
      severity: 'INFO',
      relatedLifecycleStage: 'FINAL_SUBMISSION',
      supportingEvidence: [`FinalLifecycle status: ${finalLifecycle?.status || 'NOT_STARTED'}`],
      recommendedAction: 'Prepare final report PDF, finalized abstract, implemented modules, and live URLs when ready.',
      verificationStatus: 'NOT_SUBMITTED',
    })
    stageComparisons.push({
      dimension: 'SCOPE_VS_FINAL_INFO',
      label: 'Approved Scope vs Final Completion Package',
      status: 'MISSING_EVIDENCE',
      leftStageLabel: 'Approved Scope & Problem Statement',
      rightStageLabel: 'No final package saved',
      summary: 'Final completion submission has not been saved yet.',
      discrepancies: [],
    })
  } else {
    const finalNarrative = `${finalMeta.abstract || ''} ${finalMeta.problemStatement || ''} ${finalMeta.proposedSolution || ''}`.trim()
    const scopeOverlap = tokenOverlapRatio(approvedScopeText, finalNarrative)
    if (finalNarrative.length >= 20 && approvedScopeText.length >= 20 && scopeOverlap < 0.25) {
      findings.push({
        findingId: 'consistency_scope_vs_final_drift',
        title: 'Final completion summary diverges from approved proposal scope',
        description: 'Key problem statement and proposed solution concepts in Final Completion show low overlap with the approved registration scope.',
        reason: `Cross-stage scope concept overlap measured ${Math.round(scopeOverlap * 100)}%.`,
        category: 'CONSISTENCY',
        severity: 'HIGH',
        relatedLifecycleStage: 'FINAL_SUBMISSION',
        supportingEvidence: [
          `Registration scope length: ${approvedScopeText.length} chars`,
          `Final summary overlap: ${Math.round(scopeOverlap * 100)}%`,
        ],
        recommendedAction: 'Verify that final deliverables address the approved problem statement or record guide sign-off on scope evolution.',
        verificationStatus: 'NEEDS_REVIEW',
      })
      stageComparisons.push({
        dimension: 'SCOPE_VS_FINAL_INFO',
        label: 'Approved Scope vs Final Completion Package',
        status: 'DRIFT_DETECTED',
        leftStageLabel: 'Approved Scope',
        rightStageLabel: 'Final Package',
        summary: 'Final problem/solution summary diverged significantly from approved registration scope.',
        discrepancies: [`Scope overlap ${Math.round(scopeOverlap * 100)}% < 25% expected baseline.`],
      })
    } else {
      stageComparisons.push({
        dimension: 'SCOPE_VS_FINAL_INFO',
        label: 'Approved Scope vs Final Completion Package',
        status: 'ALIGNED',
        leftStageLabel: 'Approved Scope',
        rightStageLabel: 'Final Package',
        summary: 'Final completion narrative aligns cleanly with the approved project scope.',
        discrepancies: [],
      })
    }
  }

  // ------------------------------------------------------------------
  // 7. Source Code, Deployment & Deliverable Evidence Completeness
  // ------------------------------------------------------------------
  const deploymentDiscrepancies: string[] = []
  const ghStatus = effectiveStatus(githubEv)
  const feStatus = effectiveStatus(frontendEv)
  const beStatus = effectiveStatus(backendEv)

  const checkUrlEvidenceFinding = (
    ev: IProjectEvidenceRecord | undefined,
    status: EvidenceVerificationStatus,
    params: {
      missingId: string
      missingTitle: string
      missingReason: string
      missingAction: string
      missingSeverity?: IProjectIntelligenceFinding['severity']
      failedPrefix: string
    }
  ) => {
    if (!ev || status === 'NOT_SUBMITTED') {
      findings.push({
        findingId: params.missingId,
        title: params.missingTitle,
        description: params.missingReason,
        reason: params.missingReason,
        category: 'EVIDENCE',
        severity: params.missingSeverity || 'HIGH',
        relatedLifecycleStage: 'DEPLOYMENT',
        supportingEvidence: [`Evidence "${ev?.evidenceKey || params.missingId}": NOT_SUBMITTED`],
        recommendedAction: params.missingAction,
        verificationStatus: 'NOT_SUBMITTED',
      })
      deploymentDiscrepancies.push(params.missingTitle)
      return
    }
    if (!ev.isApplicable) return

    if (status === 'FAILED' || status === 'EXPIRED') {
      findings.push({
        findingId: `${params.missingId}_${status.toLowerCase()}`,
        title: `${params.failedPrefix} (${status === 'EXPIRED' ? 'verification expired' : 'verification failed'})`,
        description: ev.verificationDetails.summary,
        reason: ev.verificationDetails.summary,
        category: 'EVIDENCE',
        severity: 'CRITICAL',
        relatedLifecycleStage: 'DEPLOYMENT',
        supportingEvidence: [
          `Submitted value: ${ev.submittedValue || 'N/A'}`,
          `Verification status: ${status}`,
        ],
        recommendedAction:
          status === 'EXPIRED'
            ? 'Re-run automated verification so the evidence timestamp is current.'
            : 'Fix the broken or inaccessible URL, confirm it passes security validation, and re-verify.',
        verificationStatus: status,
      })
      deploymentDiscrepancies.push(`${params.failedPrefix}: ${status}`)
    } else if (status === 'NEEDS_REVIEW') {
      findings.push({
        findingId: `${params.missingId}_needs_review`,
        title: `${params.failedPrefix} requires manual faculty verification`,
        description: ev.verificationDetails.summary,
        reason: ev.verificationDetails.summary,
        category: 'REVIEW',
        severity: 'MEDIUM',
        relatedLifecycleStage: 'DEPLOYMENT',
        supportingEvidence: [
          `Submitted value: ${ev.submittedValue || 'N/A'}`,
          `Verification status: NEEDS_REVIEW`,
        ],
        recommendedAction: 'Assigned faculty guide should inspect the URL/repository manually and record verification feedback.',
        verificationStatus: 'NEEDS_REVIEW',
      })
    } else if (status === 'PENDING') {
      findings.push({
        findingId: `${params.missingId}_pending`,
        title: `${params.failedPrefix} awaiting verification run`,
        description: 'URL is stored, but external verification has not yet been executed.',
        reason: 'Syntactic URL entry exists without a completed probe or guide review.',
        category: 'EVIDENCE',
        severity: 'MEDIUM',
        relatedLifecycleStage: 'DEPLOYMENT',
        supportingEvidence: [`Submitted URL: ${ev.submittedValue || 'N/A'}`],
        recommendedAction: 'Run evidence verification inside the Project Workspace Evidence panel.',
        verificationStatus: 'PENDING',
      })
    }
  }

  checkUrlEvidenceFinding(githubEv, ghStatus, {
    missingId: 'missing_github_evidence',
    missingTitle: 'GitHub repository evidence missing',
    missingReason: 'No source code GitHub repository URL has been submitted for this project.',
    missingAction: 'Submit the GitHub repository URL in Workspace -> Evidence Verification and run verification.',
    failedPrefix: 'GitHub repository evidence',
  })

  checkUrlEvidenceFinding(frontendEv, feStatus, {
    missingId: 'missing_frontend_evidence',
    missingTitle: 'Frontend deployment evidence missing',
    missingReason: 'No live frontend application deployment URL has been submitted.',
    missingAction: 'Submit the deployed frontend URL (e.g. Netlify / Vercel) and run HTTP reachability verification.',
    failedPrefix: 'Frontend deployment evidence',
  })

  // Special cross-stage consistency rule for Backend Deployment
  const hasFrontendSubmitted = Boolean(frontendEv?.submittedValue) || Boolean(project.demoUrl)
  if (backendEv && !backendEv.isApplicable) {
    if (!backendEv.reviewerInfo) {
      findings.push({
        findingId: 'backend_exemption_needs_review',
        title: 'Backend exemption documented — guide confirmation recommended',
        description: `Student marked separate backend deployment as not applicable (${backendEv.applicabilityNote || 'No rationale recorded'}).`,
        reason: 'Guide verification confirms whether static/serverless architecture matches approved project scope.',
        category: 'REVIEW',
        severity: 'INFO',
        relatedLifecycleStage: 'DEPLOYMENT',
        supportingEvidence: [`Rationale: ${backendEv.applicabilityNote || 'None provided'}`],
        recommendedAction: 'Faculty guide should review the non-backend rationale before final approval.',
        verificationStatus: 'NEEDS_REVIEW',
      })
    }
  } else if (!backendEv || beStatus === 'NOT_SUBMITTED') {
    if (hasFrontendSubmitted || proposedRequiresBackend) {
      findings.push({
        findingId: 'missing_backend_deployment',
        title: 'Backend deployment evidence missing',
        description: hasFrontendSubmitted
          ? 'The project has a frontend deployment URL, but no backend deployment URL has been submitted.'
          : 'Approved technology stack indicates server/database components, but no backend deployment URL has been submitted.',
        reason: hasFrontendSubmitted
          ? 'The project has a frontend deployment URL, but no backend deployment URL has been submitted.'
          : `Proposed technologies (${proposedTech.join(', ')}) include backend/database keywords without a deployed backend URL.`,
        category: 'EVIDENCE',
        severity: 'HIGH',
        relatedLifecycleStage: 'DEPLOYMENT',
        supportingEvidence: [
          hasFrontendSubmitted
            ? `Frontend URL: ${frontendEv?.submittedValue || project.demoUrl}`
            : `Backend-related stack: ${proposedTech.join(', ')}`,
          'Backend deployment URL: NOT_SUBMITTED',
        ],
        recommendedAction:
          'Submit and verify the backend deployment URL or document why the project does not require a separately deployed backend.',
        verificationStatus: 'NOT_SUBMITTED',
      })
      deploymentDiscrepancies.push('Backend deployment URL missing')
    }
  } else {
    checkUrlEvidenceFinding(backendEv, beStatus, {
      missingId: 'missing_backend_deployment',
      missingTitle: 'Backend deployment evidence missing',
      missingReason: 'No backend deployment URL has been submitted.',
      missingAction: 'Submit and verify the backend API URL.',
      failedPrefix: 'Backend deployment evidence',
    })
  }

  // Documentation & Visual Evidence sync checks
  const docEv = findEvidence(evidenceRecords, 'final_report')
  const docStatus = effectiveStatus(docEv)
  if (!docEv || docStatus === 'NOT_SUBMITTED') {
    findings.push({
      findingId: 'missing_documentation_evidence',
      title: 'Documentation / Final Report evidence missing',
      description: 'No Final Project Report or verified milestone PDF documentation has been uploaded yet.',
      reason: 'Formal project documentation is required for faculty evaluation and repository archival.',
      category: 'EVIDENCE',
      severity: 'MEDIUM',
      relatedLifecycleStage: 'FINAL_SUBMISSION',
      supportingEvidence: ['Final report / documentation artifact: NOT_SUBMITTED'],
      recommendedAction: 'Upload your Final Project Report PDF in Final Completion or attach project documentation files.',
      verificationStatus: 'NOT_SUBMITTED',
    })
  }

  const visEv = findEvidence(evidenceRecords, 'screenshots')
  const visStatus = effectiveStatus(visEv)
  if (!visEv || visStatus === 'NOT_SUBMITTED') {
    findings.push({
      findingId: 'missing_visual_evidence',
      title: 'Visual application screenshots missing',
      description: 'No application screenshots or UI demonstration captures are attached yet.',
      reason: 'Visual evidence aids faculty walkthroughs and repository presentation, though it does not independently verify functionality.',
      category: 'EVIDENCE',
      severity: 'INFO',
      relatedLifecycleStage: 'FINAL_SUBMISSION',
      supportingEvidence: ['Visual screenshot artifacts: NOT_SUBMITTED'],
      recommendedAction: 'Upload key application screenshots under Final Completion deliverables.',
      verificationStatus: 'NOT_SUBMITTED',
    })
  }

  stageComparisons.push({
    dimension: 'DEPLOYMENT_LINKS_COMPLETENESS',
    label: 'Source Code & Deployment Verification Consistency',
    status:
      deploymentDiscrepancies.length > 0
        ? 'MISSING_EVIDENCE'
        : ghStatus === 'FAILED' || feStatus === 'FAILED' || beStatus === 'FAILED'
        ? 'DRIFT_DETECTED'
        : 'ALIGNED',
    leftStageLabel: 'Required Development Evidence',
    rightStageLabel: `${[ghStatus, feStatus, backendEv?.isApplicable === false ? 'NOT_APPLICABLE' : beStatus].join(' / ')}`,
    summary:
      deploymentDiscrepancies.length > 0
        ? deploymentDiscrepancies.join('; ')
        : 'Source code and deployment evidence align with applicable project architecture.',
    discrepancies: deploymentDiscrepancies,
  })

  const applicableRecords = evidenceRecords.filter((e) => e.isApplicable)
  const verifiedEvidenceCount = applicableRecords.filter(
    (e) => effectiveStatus(e) === 'VERIFIED'
  ).length

  return {
    findings,
    stageComparisons,
    summaryStats: {
      criticalCount: findings.filter((f) => f.severity === 'CRITICAL').length,
      highCount: findings.filter((f) => f.severity === 'HIGH').length,
      mediumCount: findings.filter((f) => f.severity === 'MEDIUM').length,
      infoCount: findings.filter((f) => f.severity === 'INFO').length,
      verifiedEvidenceCount,
      applicableEvidenceCount: applicableRecords.length,
    },
  }
}
