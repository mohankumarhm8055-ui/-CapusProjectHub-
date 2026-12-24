import { Router } from 'express'
import { RepositoryController, adminImageUploadMiddleware } from './repository.controller.js'
import { authenticate, requireRole } from '../../middleware/auth.middleware.js'
import { aiRateLimiter } from '../../middleware/rateLimit.js'

const router = Router()

// Public read-only repository discovery (strictly verified / published PUBLIC records only, PII masked)
router.get('/public/search', RepositoryController.publicSearchProjects)
router.get('/public/projects', RepositoryController.publicSearchProjects)
router.get('/public/projects/:id', RepositoryController.publicGetProjectById)
router.get('/public/assets/:projectId/:fileId', RepositoryController.downloadPublicAsset)

// Authenticated Search, Engagement, Submissions & Comparison endpoints
router.use(authenticate)

// Controlled authenticated asset streaming (supports AUTHENTICATED_ONLY published projects and Admin inspection)
router.get('/assets/:projectId/:fileId', RepositoryController.downloadAuthenticatedAsset)

// Search, Bookmarks & Inspection
router.get('/search', RepositoryController.searchProjects)
router.get('/projects', RepositoryController.searchProjects)
router.get('/bookmarks', RepositoryController.listBookmarks)
router.get('/projects/:id', RepositoryController.getProjectById)

// Repository community persistence (Likes, Bookmarks & Discussion Comments)
router.post('/projects/:id/like', RepositoryController.toggleLike)
router.post('/projects/:id/bookmark', RepositoryController.toggleBookmark)
router.post('/projects/:id/comments', RepositoryController.addComment)
router.patch('/projects/:id/comments/:commentId', RepositoryController.editComment)
router.delete('/projects/:id/comments/:commentId', RepositoryController.deleteComment)
router.post('/projects/:id/comments/:commentId/like', RepositoryController.toggleCommentLike)

// AI Idea Comparison against repository
router.post('/compare', aiRateLimiter, RepositoryController.compareIdea)

// Admin ingestion & verification
router.post('/admin/import', requireRole('admin'), RepositoryController.ingestHistorical)
router.post('/admin/ingest', requireRole('admin'), RepositoryController.ingestHistorical)
router.post('/admin/import/csv', requireRole('admin'), RepositoryController.importCsv)
router.post('/admin/import/batch', requireRole('admin'), RepositoryController.importBatch)
router.post('/admin/verify/:id', requireRole('admin'), RepositoryController.verifyHistorical)

// Admin Project Creation, Publishing & Lifecycle Management System
router.get('/admin/assets/:fileId', requireRole('admin'), RepositoryController.downloadAdminAsset)
router.post('/admin/assets/image', requireRole('admin'), adminImageUploadMiddleware, RepositoryController.uploadAdminThumbnail)
router.get('/admin/projects', requireRole('admin'), RepositoryController.adminListProjects)
router.get('/admin/projects/:id', requireRole('admin'), RepositoryController.adminGetProject)
router.post('/admin/projects', requireRole('admin'), RepositoryController.adminCreateProject)
router.put('/admin/projects/:id', requireRole('admin'), RepositoryController.adminUpdateProject)
router.post('/admin/projects/:id/publish', requireRole('admin'), RepositoryController.adminPublishProject)
router.post('/admin/projects/:id/unpublish', requireRole('admin'), RepositoryController.adminUnpublishProject)
router.post('/admin/projects/:id/archive', requireRole('admin'), RepositoryController.adminArchiveProject)

// Student submission workflow
router.post('/submissions/draft', RepositoryController.createStudentDraft)
router.post('/student/draft', RepositoryController.createStudentDraft)
router.put('/submissions/:id', RepositoryController.updateStudentSubmission)
router.patch('/submissions/:id', RepositoryController.updateStudentSubmission)
router.put('/student/edit/:id', RepositoryController.updateStudentSubmission)
router.post('/submissions/:id/submit', RepositoryController.submitForReview)
router.post('/student/submit/:id', RepositoryController.submitForReview)

// Faculty review workflow
router.post('/submissions/:id/review', requireRole('faculty', 'admin'), RepositoryController.reviewSubmission)
router.post('/faculty/review/:id', requireRole('faculty', 'admin'), RepositoryController.reviewSubmission)

// Audit trail
router.get('/audit/:projectId', RepositoryController.getAuditTrail)

export default router
