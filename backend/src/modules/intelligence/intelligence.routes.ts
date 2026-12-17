import { Router } from 'express'
import { authenticate, requireRole } from '../../middleware/auth.middleware.js'
import { verificationRateLimiter } from '../../middleware/rateLimit.js'
import { ProjectIntelligenceController } from './intelligence.controller.js'

const router = Router()

router.use(authenticate)

// Project Intelligence, Cross-Stage Findings & Deterministic Readiness Bundle
router.get('/projects/:projectId', ProjectIntelligenceController.getProjectIntelligence)
router.post('/projects/:projectId/analyze', ProjectIntelligenceController.analyzeProjectIntelligence)

// Evidence Submission & Automated SSRF-Safe Verification (rate-limited for external HTTP probes)
router.post(
  '/projects/:projectId/evidence',
  verificationRateLimiter,
  ProjectIntelligenceController.submitEvidence
)
router.post(
  '/projects/:projectId/evidence/:evidenceId/verify',
  verificationRateLimiter,
  ProjectIntelligenceController.verifyEvidence
)

// Manual Faculty / Admin Review & Readiness Decision
router.post(
  '/projects/:projectId/evidence/:evidenceId/review',
  requireRole('faculty', 'admin'),
  ProjectIntelligenceController.manualReviewEvidence
)
router.post(
  '/projects/:projectId/readiness/decision',
  requireRole('faculty', 'admin'),
  ProjectIntelligenceController.assessReadinessDecision
)

export default router
