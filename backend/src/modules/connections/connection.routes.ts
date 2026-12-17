import { Router } from 'express'
import { connectionController } from './connection.controller.js'
import { authenticate } from '../../middleware/auth.middleware.js'

const router = Router()

// All connection routes require authentication
router.use(authenticate)

// 1. Profile & Mentor Directory Management
router.get('/mentors', (req, res, next) => connectionController.listMentors(req, res, next))
router.get('/profile/me', (req, res, next) => connectionController.getMyProfile(req, res, next))
router.patch('/profile/me', (req, res, next) => connectionController.updateMyProfile(req, res, next))
router.get('/profile/:studentId', (req, res, next) => connectionController.getPublicProfile(req, res, next))

// 2. Notifications
router.get('/notifications', (req, res, next) => connectionController.getNotifications(req, res, next))
router.patch('/notifications/read-all', (req, res, next) =>
  connectionController.markAllNotificationsRead(req, res, next)
)
router.patch('/notifications/:notifId/read', (req, res, next) =>
  connectionController.markNotificationRead(req, res, next)
)

// 3. Requests Lifecycle
router.post('/requests', (req, res, next) => connectionController.createRequest(req, res, next))
router.get('/requests', (req, res, next) => connectionController.listRequests(req, res, next))
router.get('/:id', (req, res, next) => connectionController.getConnection(req, res, next))
router.patch('/:id/accept', (req, res, next) => connectionController.acceptRequest(req, res, next))
router.patch('/:id/decline', (req, res, next) => connectionController.declineRequest(req, res, next))
router.patch('/:id/cancel', (req, res, next) => connectionController.cancelRequest(req, res, next))
router.patch('/:id/block', (req, res, next) => connectionController.blockConnection(req, res, next))

// 4. Secure Messaging Channel
router.get('/:id/messages', (req, res, next) => connectionController.getMessages(req, res, next))
router.post('/:id/messages', (req, res, next) => connectionController.sendMessage(req, res, next))
router.patch('/:id/messages/read', (req, res, next) =>
  connectionController.markMessagesRead(req, res, next)
)

export default router
