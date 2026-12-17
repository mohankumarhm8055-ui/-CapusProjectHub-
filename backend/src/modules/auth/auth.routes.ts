import { Router } from 'express'
import { authController } from './auth.controller.js'
import { authenticate, requireRole } from '../../middleware/auth.middleware.js'
import { authRateLimiter } from '../../middleware/rateLimit.js'

const router = Router()

router.get('/onboarding-config', authController.onboardingConfig)
router.post('/faculty-invitations/validate', authRateLimiter, authController.validateInvitation)
router.post('/faculty/register', authRateLimiter, authController.registerFaculty)
router.post('/faculty/request-access', authRateLimiter, authController.requestFacultyAccess)

router.post('/register', authRateLimiter, authController.register)
router.post('/login', authRateLimiter, authController.login)
router.post('/bootstrap-admin', authRateLimiter, authController.bootstrapAdmin)

router.post('/logout', authenticate, authController.logout)
router.get('/me', authenticate, authController.me)
router.get('/profile', authenticate, authController.getProfile)
router.put('/profile', authenticate, authController.updateProfile)

router.get('/admin/users', authenticate, requireRole('admin'), authController.adminListUsers)
router.post('/admin/users', authenticate, requireRole('admin'), authController.adminProvisionUser)
router.patch(
  '/admin/users/:userId/status',
  authenticate,
  requireRole('admin'),
  authController.adminUpdateUserStatus
)

router.get(
  '/admin/faculty-invitations',
  authenticate,
  requireRole('admin'),
  authController.adminListInvitations
)
router.post(
  '/admin/faculty-invitations',
  authenticate,
  requireRole('admin'),
  authController.adminCreateInvitation
)
router.post(
  '/admin/faculty-invitations/:invitationId/revoke',
  authenticate,
  requireRole('admin'),
  authController.adminRevokeInvitation
)
router.get(
  '/admin/faculty-requests',
  authenticate,
  requireRole('admin'),
  authController.adminListFacultyRequests
)
router.post(
  '/admin/faculty-requests/:userId/decision',
  authenticate,
  requireRole('admin'),
  authController.adminReviewFacultyRequest
)

export default router
