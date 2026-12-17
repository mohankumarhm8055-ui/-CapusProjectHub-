import type { NextFunction, Request, Response } from 'express'
import { z } from 'zod'
import { projectIntelligenceService } from './intelligence.service.js'

const SubmitEvidenceSchema = z.object({
  category: z.enum([
    'SOURCE_CODE',
    'FRONTEND_DEPLOYMENT',
    'BACKEND_DEPLOYMENT',
    'DOCUMENTATION',
    'VISUAL',
  ]),
  evidenceKey: z.string().trim().min(2).max(60).optional(),
  title: z.string().trim().min(2).max(160).optional(),
  submittedValue: z.string().trim().max(600).optional(),
  isApplicable: z.boolean().optional(),
  applicabilityNote: z.string().trim().max(400).optional(),
  runVerification: z.boolean().optional(),
})

const ManualReviewSchema = z.object({
  decision: z.enum(['VERIFIED', 'NEEDS_REVIEW', 'FAILED']),
  notes: z.string().trim().min(5, 'Provide clear review remarks (at least 5 characters).').max(1500),
})

const ReadinessDecisionSchema = z.object({
  decision: z.enum(['APPROVE', 'REVOKE']),
  note: z.string().trim().min(5, 'Provide a clear evaluation note (at least 5 characters).').max(1500),
})

export const ProjectIntelligenceController = {
  async getProjectIntelligence(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const includeAiSummary = req.query.includeAi === 'true'
      const data = await projectIntelligenceService.getIntelligenceBundle(
        req.user!,
        String(req.params.projectId),
        { includeAiSummary }
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async analyzeProjectIntelligence(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const includeAiSummary = Boolean(req.body?.includeAiSummary)
      const data = await projectIntelligenceService.getIntelligenceBundle(
        req.user!,
        String(req.params.projectId),
        { includeAiSummary }
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async submitEvidence(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = SubmitEvidenceSchema.parse(req.body)
      const data = await projectIntelligenceService.submitEvidence(
        req.user!,
        String(req.params.projectId),
        parsed
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async verifyEvidence(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await projectIntelligenceService.verifyEvidenceById(
        req.user!,
        String(req.params.projectId),
        String(req.params.evidenceId)
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async manualReviewEvidence(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = ManualReviewSchema.parse(req.body)
      const data = await projectIntelligenceService.reviewEvidenceManually(
        req.user!,
        String(req.params.projectId),
        String(req.params.evidenceId),
        parsed
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  async assessReadinessDecision(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = ReadinessDecisionSchema.parse(req.body)
      const data = await projectIntelligenceService.recordFacultyReadinessDecision(
        req.user!,
        String(req.params.projectId),
        parsed
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },
}
