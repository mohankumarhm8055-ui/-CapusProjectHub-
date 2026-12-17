import { Router } from 'express'
import { authenticate, requireRole } from '../../middleware/auth.middleware.js'
import { ContinuityController } from './continuity.controller.js'

const router = Router()

// Public read-only sanitized continuity dossier (strictly published & verified projects only)
router.get('/public/projects/:projectId', ContinuityController.getPublicContinuityDossier)

// Require authentication for all workspace continuity and reproduction workflow endpoints
router.use(authenticate)

// Project-level Verification Report (reuses evidence intelligence + continuity status)
router.get('/projects/:projectId/verification-report', ContinuityController.getVerificationReport)

// Requirement Traceability Matrix
router.get('/projects/:projectId/traceability', ContinuityController.listTraceability)
router.post('/projects/:projectId/traceability', ContinuityController.createTraceability)
router.put('/projects/:projectId/traceability/:objectiveKey', ContinuityController.upsertTraceability)
router.post(
  '/projects/:projectId/traceability/:objectiveKey/review',
  requireRole('faculty', 'admin'),
  ContinuityController.reviewTraceability
)

// Engineering Decision Records (ADRs)
router.get('/projects/:projectId/decisions', ContinuityController.listDecisions)
router.post('/projects/:projectId/decisions', ContinuityController.createDecision)
router.patch('/projects/:projectId/decisions/:decisionId', ContinuityController.updateDecision)
router.post(
  '/projects/:projectId/decisions/:decisionId/review',
  requireRole('faculty', 'admin'),
  ContinuityController.reviewDecision
)

// Project Knowledge Passport
router.get('/projects/:projectId/passport', ContinuityController.getPassport)
router.put('/projects/:projectId/passport', ContinuityController.upsertPassport)
router.post(
  '/projects/:projectId/passport/review',
  requireRole('faculty', 'admin'),
  ContinuityController.reviewPassport
)

// Individual Module Understanding (private student explanations + faculty/admin evaluation)
router.get('/projects/:projectId/understanding', ContinuityController.listModuleUnderstanding)
router.put(
  '/projects/:projectId/understanding/:moduleKey',
  ContinuityController.upsertOwnModuleUnderstanding
)
router.post(
  '/projects/:projectId/understanding/:recordId/review',
  requireRole('faculty', 'admin'),
  ContinuityController.reviewModuleUnderstanding
)

// Fresh-Team Reproduction Challenge Workflow
router.get('/reproductions', ContinuityController.listReproductions)
router.post('/reproductions', ContinuityController.startReproduction)
router.get('/reproductions/:challengeId', ContinuityController.getReproductionById)
router.post('/reproductions/:challengeId/steps', ContinuityController.recordReproductionStep)
router.post(
  '/reproductions/:challengeId/modification-proposal',
  ContinuityController.proposeModification
)
router.post(
  '/reproductions/:challengeId/modification-review',
  requireRole('faculty', 'admin'),
  ContinuityController.reviewProposedModification
)
router.post(
  '/reproductions/:challengeId/context-notes',
  requireRole('faculty', 'admin'),
  ContinuityController.addContextNote
)
router.post('/reproductions/:challengeId/submit', ContinuityController.submitReproduction)
router.post(
  '/reproductions/:challengeId/assign-supervisor',
  requireRole('admin'),
  ContinuityController.assignSupervisor
)
router.post(
  '/reproductions/:challengeId/review',
  requireRole('faculty', 'admin'),
  ContinuityController.reviewReproduction
)

export default router
