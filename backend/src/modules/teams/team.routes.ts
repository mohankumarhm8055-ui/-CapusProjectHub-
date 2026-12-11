import { Router } from 'express'
import { authenticate } from '../../middleware/auth.middleware.js'
import { TeamController } from './team.controller.js'

const router = Router()

router.use(authenticate)

router.get('/my', TeamController.listMyTeams)
router.post('/', TeamController.createTeam)
router.get('/:teamId', TeamController.getTeamById)
router.post('/:teamId/invite', TeamController.inviteMember)
router.post('/:teamId/respond', TeamController.respondInvitation)
router.delete('/:teamId/members/:studentId', TeamController.removeMember)

export default router
