import { Router } from 'express'
import { authenticate, requireRole } from '../../middleware/auth.middleware.js'
import { RegistrationController } from './registration.controller.js'

const router = Router()

router.use(authenticate)

router.get('/guides', RegistrationController.listGuides)
router.get('/my', RegistrationController.listMyRegistrations)
router.get('/faculty', requireRole('faculty', 'admin'), RegistrationController.listFacultyRegistrations)
router.get('/admin/overview', requireRole('admin'), RegistrationController.getAdminOverview)

router.post('/', RegistrationController.create)
router.get('/:projectId', RegistrationController.getDetail)
router.put('/:projectId', RegistrationController.update)
router.post('/:projectId/submit', RegistrationController.submit)
router.post('/:projectId/review', requireRole('faculty', 'admin'), RegistrationController.review)
router.post('/:projectId/assign-guide', requireRole('faculty', 'admin'), RegistrationController.assignGuide)
router.post(
  '/:projectId/initialize-schedule',
  requireRole('faculty', 'admin'),
  RegistrationController.initializeSchedule
)

export default router
