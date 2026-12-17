import { Router } from 'express'
import { authenticate } from '../../middleware/auth.middleware.js'
import { workspaceController } from './workspace.controller.js'

const router = Router()

router.use(authenticate)

router.get('/dashboard', (req, res, next) => workspaceController.getDashboard(req, res, next))
router.get('/my-projects', (req, res, next) => workspaceController.listMyProjects(req, res, next))
router.get('/:projectId', (req, res, next) => workspaceController.getWorkspace(req, res, next))

router.post('/:projectId/tasks', (req, res, next) => workspaceController.createTask(req, res, next))
router.patch('/:projectId/tasks/:taskId', (req, res, next) =>
  workspaceController.updateTask(req, res, next)
)
router.post('/:projectId/tasks/:taskId/comments', (req, res, next) =>
  workspaceController.addTaskComment(req, res, next)
)

router.post('/:projectId/milestones/configure', (req, res, next) =>
  workspaceController.configureMilestones(req, res, next)
)

router.post('/:projectId/discussions', (req, res, next) =>
  workspaceController.createDiscussion(req, res, next)
)
router.post('/:projectId/discussions/:threadId/replies', (req, res, next) =>
  workspaceController.replyToDiscussion(req, res, next)
)
router.post('/:projectId/discussions/:threadId/read', (req, res, next) =>
  workspaceController.markDiscussionRead(req, res, next)
)

router.post('/:projectId/ai-mentor', (req, res, next) =>
  workspaceController.askAIMentor(req, res, next)
)
router.patch('/:projectId/development-links', (req, res, next) =>
  workspaceController.updateDevelopmentLinks(req, res, next)
)

export default router
