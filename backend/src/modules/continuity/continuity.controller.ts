import type { NextFunction, Request, Response } from 'express'
import { z } from 'zod'
import { continuityService } from './continuity.service.js'
import type { DecisionReviewStatus, ProvenanceTag } from './continuity.types.js'

const PROVENANCE_ENUM = z.enum([
  'STUDENT_SUBMITTED',
  'REPOSITORY_IMPORTED',
  'AUTOMATICALLY_CHECKED',
  'FACULTY_VERIFIED',
  'AI_SUGGESTED',
])

const TraceabilitySaveBodySchema = z.object({
  objectiveKey: z.string().trim().min(2).max(80).optional(),
  objectiveText: z.string().trim().min(5).max(500),
  targetModule: z.string().trim().max(120).optional(),
  linkedTaskIds: z.array(z.string().trim().max(80)).max(40).optional(),
  linkedSubmissionIds: z.array(z.string().trim().max(80)).max(30).optional(),
  linkedEvidenceKeys: z.array(z.string().trim().max(80)).max(30).optional(),
  testEvidenceNote: z.string().trim().max(1200).optional(),
  demonstrationUrl: z.string().trim().max(600).optional(),
  deploymentEvidenceUrl: z.string().trim().max(600).optional(),
})

const TraceabilityReviewBodySchema = z.object({
  status: z.enum(['VERIFIED', 'NEEDS_CORRECTION']),
  note: z.string().trim().min(5).max(1000),
})

const DecisionCreateBodySchema = z.object({
  decisionKey: z.string().trim().min(2).max(80),
  title: z.string().trim().min(4).max(180),
  problemContext: z.string().trim().min(8).max(2000),
  alternativesConsidered: z.array(z.string().trim().max(240)).max(15).optional(),
  selectedDecision: z.string().trim().min(5).max(1500),
  rationale: z.string().trim().min(5).max(2000),
  tradeOffs: z.string().trim().min(3).max(1500),
  lessonsLearned: z.string().trim().max(1500).optional(),
  impactedModules: z.array(z.string().trim().max(120)).max(20).optional(),
  submitForReview: z.boolean().optional(),
  provenance: PROVENANCE_ENUM.optional(),
})

const DecisionUpdateBodySchema = z.object({
  title: z.string().trim().min(4).max(180).optional(),
  problemContext: z.string().trim().min(8).max(2000).optional(),
  alternativesConsidered: z.array(z.string().trim().max(240)).max(15).optional(),
  selectedDecision: z.string().trim().min(5).max(1500).optional(),
  rationale: z.string().trim().min(5).max(2000).optional(),
  tradeOffs: z.string().trim().min(3).max(1500).optional(),
  lessonsLearned: z.string().trim().max(1500).optional(),
  impactedModules: z.array(z.string().trim().max(120)).max(20).optional(),
  submitForReview: z.boolean().optional(),
})

const DecisionReviewBodySchema = z.object({
  decision: z.enum(['FACULTY_VERIFIED', 'CHANGES_REQUESTED']),
  isPublicEligible: z.boolean().optional(),
  internalFacultyNotes: z.string().trim().max(1500).optional(),
})

const PassportUpsertBodySchema = z.object({
  architectureSummary: z.string().trim().min(10).max(3500),
  moduleInventory: z
    .array(
      z.object({
        moduleName: z.string().trim().min(1).max(120),
        responsibility: z.string().trim().min(1).max(600),
        dependencies: z.array(z.string().trim().max(100)).max(20).default([]),
        entryPoints: z.array(z.string().trim().max(180)).max(20).default([]),
      })
    )
    .max(30)
    .optional(),
  setupPrerequisites: z.array(z.string().trim().max(240)).max(30).optional(),
  envVariableKeys: z.array(z.string()).max(60).optional(),
  runCommands: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(120),
        command: z.string().trim().min(1).max(400),
        workingDirectory: z.string().trim().max(160).optional(),
      })
    )
    .max(20)
    .optional(),
  verificationCommands: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(120),
        command: z.string().trim().min(1).max(400),
        expectedOutcome: z.string().trim().min(1).max(300),
      })
    )
    .max(20)
    .optional(),
  knownLimitations: z.array(z.string().trim().max(400)).max(30).optional(),
  continuationRoadmap: z.array(z.string().trim().max(400)).max(30).optional(),
  sectionProvenance: z
    .object({
      architecture: PROVENANCE_ENUM.optional(),
      modules: PROVENANCE_ENUM.optional(),
      reproduction: PROVENANCE_ENUM.optional(),
      limitations: PROVENANCE_ENUM.optional(),
      roadmap: PROVENANCE_ENUM.optional(),
    })
    .optional(),
  submitForReview: z.boolean().optional(),
})

const PassportReviewBodySchema = z.object({
  decision: z.enum(['FACULTY_VERIFIED', 'CHANGES_REQUESTED']),
  internalFacultyRemarks: z.string().trim().max(1500).optional(),
})

const UnderstandingUpsertBodySchema = z.object({
  targetStudentId: z.string().trim().max(120).optional(),
  moduleName: z.string().trim().min(2).max(140),
  studentExplanation: z.string().trim().min(15).max(3500),
  designChoicesAndEdgeCases: z.string().trim().min(10).max(3000),
  walkthroughReference: z.string().trim().max(500).optional(),
  submitForReview: z.boolean().optional(),
})

const UnderstandingReviewBodySchema = z.object({
  facultyUnderstandingStatus: z.enum(['DEMONSTRATED', 'PARTIAL', 'NEEDS_FOLLOW_UP']),
  facultyFeedback: z.string().trim().min(5).max(1500),
})

const StartReproductionBodySchema = z.object({
  targetProjectId: z.string().trim().min(1).max(120),
  challengerTeamId: z.string().trim().min(1).max(120),
})

const RecordStepBodySchema = z.object({
  stepKey: z.string().trim().min(2).max(80),
  category: z.enum([
    'ENVIRONMENT_SETUP',
    'CONFIGURATION',
    'APP_STARTUP',
    'TEST_EXECUTION',
    'APPROVED_MODIFICATION',
  ]),
  title: z.string().trim().min(3).max(160),
  outcome: z.enum(['PENDING', 'PASS', 'BLOCKED', 'FAIL']),
  evidenceSummary: z.string().trim().min(5).max(1500),
  blockerNote: z.string().trim().max(600).optional(),
  evidenceUrl: z.string().trim().max(600).optional(),
})

const ModificationProposalBodySchema = z.object({
  title: z.string().trim().min(5).max(180),
  specification: z.string().trim().min(15).max(2500),
})

const ModificationReviewBodySchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  reviewNote: z.string().trim().min(5).max(1000),
})

const ContextNoteBodySchema = z.object({
  note: z.string().trim().min(5).max(1500),
})

const SubmitReproductionBodySchema = z.object({
  technicalBlockers: z.array(z.string().trim().max(400)).max(25).optional(),
})

const AssignSupervisorBodySchema = z.object({
  facultyId: z.string().trim().min(1).max(120),
})

const ReviewReproductionBodySchema = z.object({
  decision: z.enum(['VERIFIED', 'NEEDS_REWORK', 'FAILED']),
  reproductionOutcome: z
    .enum(['NOT_EVALUATED', 'REPRODUCED', 'PARTIALLY_REPRODUCED', 'FAILED_REPRODUCTION'])
    .optional(),
  modificationOutcome: z
    .enum(['NOT_PROPOSED', 'NOT_ATTEMPTED', 'COMPLETED', 'PARTIAL', 'FAILED'])
    .optional(),
  honestSummary: z.string().trim().max(2000).optional(),
  internalSupervisorNotes: z.string().trim().max(1500).optional(),
})

export const ContinuityController = {
  async getPublicContinuityDossier(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await continuityService.getPublicContinuityDossier(String(req.params.projectId))
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async getVerificationReport(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await continuityService.getProjectVerificationReport(
        req.user!,
        String(req.params.projectId)
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async listTraceability(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await continuityService.listTraceability(
        req.user!,
        String(req.params.projectId)
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async createTraceability(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = TraceabilitySaveBodySchema.extend({
        objectiveKey: z.string().trim().min(2).max(80),
      }).parse(req.body)
      const data = await continuityService.saveTraceability(
        req.user!,
        String(req.params.projectId),
        parsed,
        'CREATE'
      )
      res.status(201).json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async upsertTraceability(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = TraceabilitySaveBodySchema.parse(req.body)
      const data = await continuityService.saveTraceability(
        req.user!,
        String(req.params.projectId),
        {
          ...parsed,
          objectiveKey: String(req.params.objectiveKey),
        },
        'UPSERT'
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async reviewTraceability(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = TraceabilityReviewBodySchema.parse(req.body)
      const data = await continuityService.reviewTraceability(
        req.user!,
        String(req.params.projectId),
        String(req.params.objectiveKey),
        parsed
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async listDecisions(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : undefined
      const rawStatus =
        typeof req.query.reviewStatus === 'string' ? req.query.reviewStatus : undefined
      const validStatuses: DecisionReviewStatus[] = [
        'DRAFT',
        'SUBMITTED',
        'FACULTY_VERIFIED',
        'CHANGES_REQUESTED',
      ]
      const reviewStatus =
        rawStatus && validStatuses.includes(rawStatus as DecisionReviewStatus)
          ? (rawStatus as DecisionReviewStatus)
          : undefined

      const data = await continuityService.listDecisions(
        req.user!,
        String(req.params.projectId),
        { search, reviewStatus }
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async createDecision(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = DecisionCreateBodySchema.parse(req.body)
      const data = await continuityService.createDecision(
        req.user!,
        String(req.params.projectId),
        {
          ...parsed,
          provenance: parsed.provenance as ProvenanceTag | undefined,
        }
      )
      res.status(201).json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async updateDecision(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = DecisionUpdateBodySchema.parse(req.body)
      const data = await continuityService.updateDecision(
        req.user!,
        String(req.params.projectId),
        String(req.params.decisionId),
        parsed
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async reviewDecision(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = DecisionReviewBodySchema.parse(req.body)
      const data = await continuityService.reviewDecision(
        req.user!,
        String(req.params.projectId),
        String(req.params.decisionId),
        parsed
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async getPassport(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await continuityService.getPassport(req.user!, String(req.params.projectId))
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async upsertPassport(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = PassportUpsertBodySchema.parse(req.body)
      const data = await continuityService.upsertPassport(
        req.user!,
        String(req.params.projectId),
        parsed
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async reviewPassport(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = PassportReviewBodySchema.parse(req.body)
      const data = await continuityService.reviewPassport(
        req.user!,
        String(req.params.projectId),
        parsed
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async listModuleUnderstanding(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await continuityService.listModuleUnderstanding(
        req.user!,
        String(req.params.projectId)
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async upsertOwnModuleUnderstanding(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const parsed = UnderstandingUpsertBodySchema.parse(req.body)
      const data = await continuityService.upsertOwnModuleUnderstanding(
        req.user!,
        String(req.params.projectId),
        String(req.params.moduleKey),
        parsed
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async reviewModuleUnderstanding(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const parsed = UnderstandingReviewBodySchema.parse(req.body)
      const data = await continuityService.reviewModuleUnderstanding(
        req.user!,
        String(req.params.projectId),
        String(req.params.recordId),
        parsed
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async listReproductions(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const needsSupervisor = req.query.needsSupervisor === 'true'
      const status = typeof req.query.status === 'string' ? req.query.status : undefined
      const data = await continuityService.listReproductionChallenges(req.user!, {
        needsSupervisor,
        status,
      })
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async startReproduction(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = StartReproductionBodySchema.parse(req.body)
      const data = await continuityService.startReproductionChallenge(req.user!, parsed)
      res.status(201).json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async getReproductionById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await continuityService.getReproductionChallenge(
        req.user!,
        String(req.params.challengeId)
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async recordReproductionStep(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = RecordStepBodySchema.parse(req.body)
      const data = await continuityService.recordReproductionStep(
        req.user!,
        String(req.params.challengeId),
        parsed
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async proposeModification(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = ModificationProposalBodySchema.parse(req.body)
      const data = await continuityService.proposeModification(
        req.user!,
        String(req.params.challengeId),
        parsed
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async reviewProposedModification(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const parsed = ModificationReviewBodySchema.parse(req.body)
      const data = await continuityService.reviewProposedModification(
        req.user!,
        String(req.params.challengeId),
        parsed
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async addContextNote(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = ContextNoteBodySchema.parse(req.body)
      const data = await continuityService.addContextNote(
        req.user!,
        String(req.params.challengeId),
        parsed
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async submitReproduction(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = SubmitReproductionBodySchema.parse(req.body || {})
      const data = await continuityService.submitReproductionChallenge(
        req.user!,
        String(req.params.challengeId),
        parsed
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async assignSupervisor(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = AssignSupervisorBodySchema.parse(req.body)
      const data = await continuityService.assignSupervisorByAdmin(
        req.user!,
        String(req.params.challengeId),
        parsed
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async reviewReproduction(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = ReviewReproductionBodySchema.parse(req.body)
      const data = await continuityService.reviewAndFinalizeReproduction(
        req.user!,
        String(req.params.challengeId),
        parsed
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },
}
