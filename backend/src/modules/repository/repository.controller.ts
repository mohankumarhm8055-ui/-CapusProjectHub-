import { Request, Response, NextFunction } from 'express'
import multer from 'multer'
import { z } from 'zod'
import { repositorySearchService } from './repository.search.service.js'
import { repositoryIngestionService } from './repository.ingestion.service.js'
import { repositorySubmissionService } from './repository.submission.service.js'
import { adminProjectService } from './adminProject.service.js'
import { MAX_ADMIN_IMAGE_BYTES } from '../activity-submissions/evidence.storage.js'
import { ProjectRepository, VerificationStatus, ITeamMember, IProject } from './project.model.js'
import { AuditLogRepository } from './auditLog.model.js'
import { connectionService } from '../connections/connection.service.js'
import { isValidAssignedFacultyId } from '../proposals/proposal.model.js'
import { ProjectScheduleRepository } from '../schedules/schedule.model.js'

const adminImageMulter = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_ADMIN_IMAGE_BYTES,
    files: 1,
  },
})

export const adminImageUploadMiddleware = (req: Request, res: Response, next: NextFunction): void => {
  adminImageMulter.single('image')(req, res, (err: any) => {
    if (!err) {
      next()
      return
    }
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      res.status(400).json({
        success: false,
        error: { code: 'FILE_TOO_LARGE', message: 'Thumbnail image exceeds the 5 MB upload size limit.' },
      })
      return
    }
    res.status(400).json({
      success: false,
      error: { code: 'UPLOAD_ERROR', message: err?.message || 'Invalid image upload request.' },
    })
  })
}

function isProjectPubliclyVerified(project: IProject, allowAuthenticatedOnly = false): boolean {
  const isBlockedByPublication =
    project.publicationStatus === 'NOT_PUBLISHED' ||
    project.publicationStatus === 'UNPUBLISHED' ||
    project.publicationStatus === 'ARCHIVED'

  const isBlockedByVisibility =
    !allowAuthenticatedOnly && project.visibility === 'AUTHENTICATED_ONLY'

  return (
    !isBlockedByPublication &&
    !isBlockedByVisibility &&
    (project.verificationStatus === 'VERIFIED_HISTORICAL' ||
      (project.verificationStatus === 'FACULTY_APPROVED' && project.reviewStatus === 'APPROVED') ||
      (project.publicationStatus === 'PUBLISHED' &&
        project.reviewStatus !== 'DRAFT' &&
        project.reviewStatus !== 'REJECTED'))
  )
}

async function isAssignedRepositoryGuide(facultyUserId: string, project: IProject): Promise<boolean> {
  if (!isValidAssignedFacultyId(facultyUserId)) return false
  const guideFacultyId = project.facultyGuide?.facultyId?.trim()
  if (isValidAssignedFacultyId(guideFacultyId) && guideFacultyId === facultyUserId) {
    return true
  }
  if (project.sourceScheduleId) {
    const schedule = await ProjectScheduleRepository.findById(project.sourceScheduleId)
    if (
      schedule &&
      (schedule.facultyGuideId === facultyUserId || schedule.createdByFacultyId === facultyUserId)
    ) {
      return true
    }
  }
  return false
}

async function sanitizeTeamMembersForPublic(members: ITeamMember[], requesterId?: string) {
  return Promise.all(
    (members || []).map(async (m) => {
      const derivedStudentId =
        m.studentId ||
        (m.name ? `senior-${m.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}` : undefined)
      let isAvailable = m.isAvailableForMentoring === true
      if (derivedStudentId) {
        try {
          const prof = await connectionService.getProfile(derivedStudentId, requesterId)
          if (prof) {
            isAvailable = prof.isAvailableForMentoring === true
          }
        } catch {
          // Keep stored availability flag on lookup error
        }
      }
      return {
        studentId: derivedStudentId,
        name: m.name,
        role: m.role,
        department: m.department,
        isLeader: m.isLeader,
        isAvailableForMentoring: isAvailable,
        // email and phone are strictly omitted for zero-leakage privacy
      }
    })
  )
}

const commentBodySchema = z.object({
  content: z
    .string()
    .trim()
    .min(2, 'Comment must be at least 2 characters.')
    .max(2000, 'Comment cannot exceed 2000 characters.'),
  parentCommentId: z.string().trim().min(1).optional(),
})

const commentEditSchema = z.object({
  content: z
    .string()
    .trim()
    .min(2, 'Comment must be at least 2 characters.')
    .max(2000, 'Comment cannot exceed 2000 characters.'),
})

function formatPublicComments(project: IProject, requesterId?: string) {
  return (project.comments || []).map((c) => ({
    id: c.id,
    projectId: project.id,
    userId: c.userId,
    userName: c.userName,
    userRole: c.userRole,
    content: c.content,
    likesCount: (c.likesBy || []).length,
    isLiked: Boolean(requesterId && (c.likesBy || []).includes(requesterId)),
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    replies: (c.replies || []).map((r) => ({
      id: r.id,
      projectId: project.id,
      parentCommentId: c.id,
      userId: r.userId,
      userName: r.userName,
      userRole: r.userRole,
      content: r.content,
      likesCount: (r.likesBy || []).length,
      isLiked: Boolean(requesterId && (r.likesBy || []).includes(requesterId)),
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    })),
  }))
}

function buildSocialSummary(project: IProject, requesterId?: string) {
  const likesCount = (project.likedBy || []).length
  const bookmarksCount = (project.bookmarkedBy || []).length
  const commentsCount = (project.comments || []).reduce(
    (sum, c) => sum + 1 + (c.replies?.length || 0),
    0
  )
  return {
    likesCount,
    bookmarksCount,
    commentsCount,
    isLiked: Boolean(requesterId && (project.likedBy || []).includes(requesterId)),
    isBookmarked: Boolean(requesterId && (project.bookmarkedBy || []).includes(requesterId)),
  }
}

async function authorizeAccessibleProject(req: Request, res: Response, projectId: string): Promise<IProject | null> {
  const project = await ProjectRepository.findById(projectId)
  if (!project) {
    res.status(404).json({ success: false, error: { message: 'Project not found' } })
    return null
  }
  const isVerified = isProjectPubliclyVerified(project, true)
  const isOwner = req.user?.id === project.uploadedBy
  const isAdmin = req.user?.role === 'admin'
  const isFacultyAuthorized =
    req.user?.role === 'faculty' &&
    project.reviewStatus !== 'DRAFT' &&
    (await isAssignedRepositoryGuide(req.user.id, project))

  if (!isVerified && !isOwner && !isAdmin && !isFacultyAuthorized) {
    res.status(403).json({
      success: false,
      error: { message: 'This project record is not publicly published or is restricted.' },
    })
    return null
  }
  return project
}

// Validation schemas
const compareIdeaSchema = z.object({
  title: z.string().trim().min(3, 'Title is required for comparison'),
  description: z.string().trim().min(10, 'Description must be at least 10 characters'),
  technologies: z.array(z.string()).optional().default([]),
  collegeId: z.string().optional().default('rvce-main'),
})

const adminProjectBodySchema = z.object({
  title: z.string().trim().min(3, 'Project title must be at least 3 characters.').max(200),
  shortDescription: z.string().trim().min(10, 'Short description must be at least 10 characters.').max(400),
  detailedDescription: z.string().trim().min(20, 'Detailed description must be at least 20 characters.').max(10000),
  problemStatement: z.string().trim().max(4000).optional(),
  category: z.string().trim().min(2, 'Project category is required.').max(120),
  technologies: z.array(z.string()).optional().default([]),
  programmingLanguages: z.array(z.string()).optional().default([]),
  objectives: z.array(z.string()).optional().default([]),
  features: z.array(z.string()).optional().default([]),
  outcomes: z.array(z.string()).optional().default([]),
  githubUrl: z.string().trim().max(500).optional(),
  liveUrl: z.string().trim().max(500).optional(),
  academicYear: z.string().trim().min(4, 'Academic year is required.').max(30),
  department: z.string().trim().min(2, 'Department is required.').max(150),
  visibility: z.enum(['PUBLIC', 'AUTHENTICATED_ONLY']).optional().default('PUBLIC'),
  statusAction: z.enum(['DRAFT', 'PUBLISHED']).optional(),
  thumbnailFileId: z.string().trim().max(120).optional(),
  removeThumbnail: z.boolean().optional(),
  mentorName: z.string().trim().max(150).optional(),
  contributors: z.array(z.string()).optional().default([]),
  displayType: z.string().trim().max(80).optional(),
  externalAttribution: z
    .object({
      isExternal: z.boolean().optional().default(true),
      originalAuthor: z.string().trim().max(150).optional(),
      originalAuthorHandle: z.string().trim().max(100).optional(),
      sourcePlatform: z.string().trim().max(60).optional(),
      sourceRepositoryName: z.string().trim().max(180).optional(),
      licenseName: z.string().trim().max(120).optional(),
      licenseStatus: z.enum(['VERIFIED', 'UNVERIFIED_FLAGGED_FOR_REVIEW']).optional(),
      licenseNotes: z.string().trim().max(500).optional(),
      attributionNotice: z.string().trim().max(500).optional(),
      liveDemoStatus: z.enum(['AVAILABLE', 'UNAVAILABLE']).optional(),
      liveDemoNotes: z.string().trim().max(500).optional(),
    })
    .optional(),
  idempotencyKey: z.string().trim().max(120).optional(),
})

const adminReasonSchema = z.object({
  reason: z.string().trim().min(4, 'Provide a brief audit reason (at least 4 characters).').max(500),
})

export const RepositoryController = {
  /**
   * GET /api/repository/public/search & /api/repository/public/projects
   * Strictly returns genuinely published or verified historical projects with zero PII.
   */
  async publicSearchProjects(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const {
        query,
        department,
        academicYear,
        technology,
        category,
        sourceType,
        verificationStatus,
        collegeId,
        page,
        limit,
        naturalLanguage,
        sortBy,
      } = req.query

      const validSort =
        sortBy === 'mostLiked' || sortBy === 'mostDiscussed' ? sortBy : 'latest'

      const result = await repositorySearchService.searchProjectsPaginated({
        query: query ? String(query) : undefined,
        department: department ? String(department) : undefined,
        academicYear: academicYear ? String(academicYear) : undefined,
        technology: technology ? String(technology) : undefined,
        category: category ? String(category) : undefined,
        sourceType: sourceType ? String(sourceType) : undefined,
        verificationStatus: verificationStatus ? String(verificationStatus) : undefined,
        collegeId: collegeId ? String(collegeId) : 'rvce-main',
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
        naturalLanguage: naturalLanguage === 'true',
        sortBy: validSort,
        includeRestrictedVisibility: false,
      })

      const sanitized = await Promise.all(
        result.projects.map(async (p) => ({
          ...p,
          ...buildSocialSummary(p, undefined),
          likedBy: undefined,
          bookmarkedBy: undefined,
          comments: undefined,
          workflowStatus: p.reviewStatus,
          technologies: p.technologyStack.map((t) => t.name),
          teamMembers: await sanitizeTeamMembersForPublic(p.teamMembers, undefined),
          facultyGuide: p.facultyGuide
            ? {
                name: p.facultyGuide.name,
                designation: p.facultyGuide.designation,
                department: p.facultyGuide.department,
              }
            : p.facultyGuide,
          rejectionReason: undefined,
          changeRequests: undefined,
          unpublishedReason: undefined,
          publishedAssetFileIds: undefined,
        }))
      )

      res.json({
        success: true,
        count: sanitized.length,
        totalCount: result.totalCount,
        currentPage: result.currentPage,
        totalPages: result.totalPages,
        hasMore: result.hasMore,
        data: sanitized,
      })
    } catch (err) {
      next(err)
    }
  },

  /**
   * GET /api/repository/public/projects/:id
   * Read-only public inspection restricted strictly to published/verified projects.
   */
  async publicGetProjectById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const projectId = String(req.params.id)
      const project = await ProjectRepository.findById(projectId)
      if (!project) {
        res.status(404).json({ success: false, error: { message: 'Project not found' } })
        return
      }
      if (!isProjectPubliclyVerified(project, false)) {
        res.status(403).json({
          success: false,
          error: { message: 'This project record is not publicly published or is restricted.' },
        })
        return
      }

      res.json({
        success: true,
        data: {
          ...project,
          ...buildSocialSummary(project, undefined),
          likedBy: undefined,
          bookmarkedBy: undefined,
          comments: formatPublicComments(project, undefined),
          workflowStatus: project.reviewStatus,
          technologies: project.technologyStack.map((t) => t.name),
          teamMembers: await sanitizeTeamMembersForPublic(project.teamMembers, undefined),
          facultyGuide: project.facultyGuide
            ? {
                name: project.facultyGuide.name,
                designation: project.facultyGuide.designation,
                department: project.facultyGuide.department,
              }
            : project.facultyGuide,
          rejectionReason: undefined,
          changeRequests: undefined,
          unpublishedReason: undefined,
          publishedAssetFileIds: undefined,
        },
      })
    } catch (err) {
      next(err)
    }
  },

  /**
   * GET /api/repository/search & /api/repository/projects
   */
  async searchProjects(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const {
        query,
        department,
        academicYear,
        technology,
        category,
        sourceType,
        verificationStatus,
        collegeId,
        page,
        limit,
        naturalLanguage,
        sortBy,
        bookmarkedOnly,
      } = req.query

      const validSort =
        sortBy === 'mostLiked' || sortBy === 'mostDiscussed' ? sortBy : 'latest'

      const result = await repositorySearchService.searchProjectsPaginated({
        query: query ? String(query) : undefined,
        department: department ? String(department) : undefined,
        academicYear: academicYear ? String(academicYear) : undefined,
        technology: technology ? String(technology) : undefined,
        category: category ? String(category) : undefined,
        sourceType: sourceType ? String(sourceType) : undefined,
        verificationStatus: verificationStatus ? String(verificationStatus) : undefined,
        collegeId: collegeId ? String(collegeId) : 'rvce-main',
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
        naturalLanguage: naturalLanguage === 'true',
        sortBy: validSort,
        bookmarkedByUserId: bookmarkedOnly === 'true' ? req.user?.id : undefined,
        includeRestrictedVisibility: true,
      })

      // Mask private contact details & internal review metadata for public callers
      const sanitized = await Promise.all(
        result.projects.map(async (p) => ({
          ...p,
          ...buildSocialSummary(p, req.user?.id),
          likedBy: undefined,
          bookmarkedBy: undefined,
          comments: undefined,
          workflowStatus: p.reviewStatus,
          technologies: p.technologyStack.map((t) => t.name),
          teamMembers: await sanitizeTeamMembersForPublic(p.teamMembers, req.user?.id),
          facultyGuide: p.facultyGuide
            ? {
                name: p.facultyGuide.name,
                designation: p.facultyGuide.designation,
                department: p.facultyGuide.department,
              }
            : p.facultyGuide,
          rejectionReason: undefined,
          changeRequests: undefined,
          unpublishedReason: undefined,
          publishedAssetFileIds: undefined,
        }))
      )

      res.json({
        success: true,
        count: sanitized.length,
        totalCount: result.totalCount,
        currentPage: result.currentPage,
        totalPages: result.totalPages,
        hasMore: result.hasMore,
        data: sanitized,
      })
    } catch (err) {
      next(err)
    }
  },

  /**
   * GET /api/repository/projects/:id
   */
  async getProjectById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const projectId = String(req.params.id)
      const project = await ProjectRepository.findById(projectId)
      if (!project) {
        res.status(404).json({ success: false, error: { message: 'Project not found' } })
        return
      }

      // Check if project is authorized for viewing (must be verified + not unpublished/archived/draft-only)
      const isVerified = isProjectPubliclyVerified(project, true)

      const isOwner = req.user?.id === project.uploadedBy
      const isAdmin = req.user?.role === 'admin'
      const isFacultyAuthorized =
        req.user?.role === 'faculty' &&
        project.reviewStatus !== 'DRAFT' &&
        (await isAssignedRepositoryGuide(req.user.id, project))

      if (!isVerified && !isOwner && !isAdmin && !isFacultyAuthorized) {
        res.status(403).json({
          success: false,
          error: { message: 'This project record is not publicly published or is restricted.' },
        })
        return
      }

      res.json({
        success: true,
        data: {
          ...project,
          ...buildSocialSummary(project, req.user?.id),
          likedBy: undefined,
          bookmarkedBy: undefined,
          comments: formatPublicComments(project, req.user?.id),
          workflowStatus: project.reviewStatus,
          technologies: project.technologyStack.map((t) => t.name),
          teamMembers: await sanitizeTeamMembersForPublic(project.teamMembers, req.user?.id),
          facultyGuide: project.facultyGuide
            ? {
                name: project.facultyGuide.name,
                designation: project.facultyGuide.designation,
                department: project.facultyGuide.department,
              }
            : project.facultyGuide,
          rejectionReason: isOwner || isAdmin || isFacultyAuthorized ? project.rejectionReason : undefined,
          changeRequests: isOwner || isAdmin || isFacultyAuthorized ? project.changeRequests : undefined,
          unpublishedReason: isOwner || isAdmin || isFacultyAuthorized ? project.unpublishedReason : undefined,
          publishedAssetFileIds: undefined,
        },
      })
    } catch (err) {
      next(err)
    }
  },

  /**
   * POST /api/repository/compare
   * AI Idea Comparison against Repository
   */
  async compareIdea(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = compareIdeaSchema.parse(req.body)

      const matches = await repositorySearchService.compareStudentIdea(
        parsed.title,
        parsed.description,
        parsed.technologies,
        parsed.collegeId,
        { includeRestrictedVisibility: true }
      )

      const topMatch = matches[0]
      const hasCloseOverlap = matches.length > 0 && topMatch.score >= 0.55

      let summary = 'Unique Concept'
      if (matches.length > 0) {
        if (topMatch.classification === 'EXACT_OR_NEAR_EXACT_TITLE') {
          summary = 'Exact or Near-Exact Title Match'
        } else if (topMatch.classification === 'SIMILAR_PROJECT_CONCEPT') {
          summary = 'Substantial Concept Overlap'
        } else if (topMatch.classification === 'SIMILAR_FEATURE_SET') {
          summary = 'Feature Overlap Detected'
        } else if (topMatch.classification === 'RELATED_TECHNOLOGY_ONLY') {
          summary = 'Unique Concept with Shared Technology Stack'
        }
      }

      res.json({
        success: true,
        proposedTitle: parsed.title,
        matchCount: matches.length,
        hasCloseMatch: hasCloseOverlap,
        data: {
          proposedTitle: parsed.title,
          summary,
          matches: await Promise.all(
            matches.map(async (m) => ({
              classification: m.classification,
              overlapConfidence: m.score,
              documentedFeatures: m.project.features,
              pedagogicalCritique: m.academicCritique,
              matchedProject: {
                ...m.project,
                technologies: m.project.technologyStack.map((t) => t.name),
                teamMembers: await sanitizeTeamMembersForPublic(m.project.teamMembers, req.user?.id),
                rejectionReason: undefined,
              },
              matchedDimensions: m.matchedDimensions,
              sourceAttribution: m.sourceAttribution,
              analysis: m.analysis,
            }))
          ),
        },
      })
    } catch (err) {
      next(err)
    }
  },

  /**
   * POST /api/repository/admin/import & /api/repository/admin/ingest
   */
  async ingestHistorical(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (req.user?.role !== 'admin') {
        res.status(403).json({
          success: false,
          error: { message: 'Forbidden: Historical archive ingestion requires administrator privileges' },
        })
        return
      }
      const adminId = req.user.id
      const payload = req.body.project || req.body
      const allowDuplicate = req.body.allowDuplicate ?? false

      const title = String(payload.title || '').trim()
      if (!title) {
        res.status(400).json({ success: false, error: { message: 'Project title is required' } })
        return
      }

      // Check duplicate detection
      const existing = await ProjectRepository.findByTitleExact(title)
      if (existing && !allowDuplicate) {
        res.status(409).json({
          success: false,
          duplicateWarning: true,
          error: {
            message: `A project with the title "${title}" already exists in the repository (${existing.academicYear}, ${existing.department}).`,
          },
        })
        return
      }

      const techItems = Array.isArray(payload.technologies)
        ? payload.technologies.map((t: string) => ({ name: t }))
        : Array.isArray(payload.technologyStack)
        ? payload.technologyStack
        : []

      const project = await repositoryIngestionService.ingestHistoricalProject(adminId, {
        title,
        slug: title.toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-'),
        abstract: payload.abstract || 'Academic project archive record.',
        problemStatement: payload.problemStatement || payload.abstract || 'Problem formulation not archived.',
        objectives: payload.objectives || [],
        features: payload.features || [],
        modules: payload.modules || [],
        technologyStack: techItems,
        academicYear: payload.academicYear || '2023-2024',
        department: payload.department || 'Computer Science and Engineering',
        collegeId: payload.collegeId || 'rvce-main',
        facultyGuide: payload.facultyGuide || { name: payload.mentorFacultyName || 'Assigned Faculty' },
        teamMembers: (payload.teamMembers || []).map((m: any) => ({
          name: m.fullName || m.name || 'Student Researcher',
          role: m.role || 'Team Member',
          department: payload.department,
          email: m.contactEmail,
        })),
        screenshots: [],
        reportDocuments: [],
        reviewStatus: 'APPROVED',
        verificationStatus: 'PENDING_VERIFICATION',
        uploadedBy: adminId,
      })

      res.status(201).json({
        success: true,
        data: {
          ...project,
          workflowStatus: project.reviewStatus,
          technologies: project.technologyStack.map((t) => t.name),
        },
      })
    } catch (err) {
      next(err)
    }
  },

  /**
   * POST /api/repository/admin/verify/:id
   */
  async verifyHistorical(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (req.user?.role !== 'admin') {
        res.status(403).json({
          success: false,
          error: { message: 'Forbidden: Historical verification requires administrator privileges' },
        })
        return
      }
      const adminId = req.user.id
      const projectId = String(req.params.id)
      const notes = req.body.notes || req.body.verificationNotes || 'Verified historical entry'
      const targetStatus: VerificationStatus = req.body.verificationStatus || 'VERIFIED_HISTORICAL'

      const project = await repositoryIngestionService.verifyHistoricalRecord(adminId, projectId, notes, targetStatus)

      res.json({
        success: true,
        message: 'Project marked as verified historical record',
        data: {
          ...project,
          workflowStatus: project.reviewStatus,
          technologies: project.technologyStack.map((t) => t.name),
        },
      })
    } catch (err) {
      next(err)
    }
  },

  /**
   * POST /api/repository/submissions/draft & /api/repository/student/draft
   */
  async createStudentDraft(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const studentId = req.user?.id || 'student-user'
      const payload = req.body

      const techStack: string[] = Array.isArray(payload.technologies)
        ? payload.technologies
        : Array.isArray(payload.technologyStack)
        ? payload.technologyStack
        : []

      const project = await repositorySubmissionService.createDraft(studentId, {
        title: payload.title,
        abstract: payload.abstract,
        problemStatement: payload.problemStatement || payload.abstract,
        department: payload.department || 'Computer Science and Engineering',
        academicYear: payload.academicYear || '2024-2025',
        semester: payload.semester || '7th Semester',
        collegeId: payload.collegeId || 'rvce-main',
        technologyStack: techStack,
        objectives: payload.objectives || [],
        features: payload.features || [],
        facultyId: payload.facultyId || payload.facultyGuideId,
        facultyGuideName: payload.facultyGuideName || payload.mentorFacultyName,
      })

      res.status(201).json({
        success: true,
        data: {
          ...project,
          workflowStatus: project.reviewStatus,
          technologies: project.technologyStack.map((t) => t.name),
        },
      })
    } catch (err) {
      next(err)
    }
  },

  /**
   * POST /api/repository/submissions/:id/submit & /api/repository/student/submit/:id
   */
  async submitForReview(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const studentId = req.user?.id || 'student-user'
      const projectId = String(req.params.id)

      const project = await repositorySubmissionService.submitToFaculty(projectId, studentId)

      res.json({
        success: true,
        message: 'Project submitted to faculty review committee',
        data: {
          ...project,
          workflowStatus: project.reviewStatus,
          technologies: project.technologyStack.map((t) => t.name),
        },
      })
    } catch (err) {
      next(err)
    }
  },

  /**
   * POST /api/repository/submissions/:id/review & /api/repository/faculty/review/:id
   */
  async reviewSubmission(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (req.user?.role !== 'faculty' && req.user?.role !== 'admin') {
        res.status(403).json({
          success: false,
          error: { message: 'Forbidden: Only authorized faculty or admin reviewers can review submissions' },
        })
        return
      }
      const facultyId = req.user?.id || ''
      const projectId = String(req.params.id)
      const decision = req.body.decision
      const notes = req.body.notes || req.body.reviewComments || 'Faculty review decision'

      const existingProject = await ProjectRepository.findById(projectId)
      if (!existingProject) {
        res.status(404).json({ success: false, error: { message: 'Project not found' } })
        return
      }

      if (
        req.user?.role === 'faculty' &&
        !(await isAssignedRepositoryGuide(facultyId, existingProject))
      ) {
        res.status(403).json({
          success: false,
          error: {
            message: 'Forbidden: Only the assigned faculty supervisor or an administrator can review this submission',
          },
        })
        return
      }

      if (!['APPROVE', 'REJECT', 'REQUEST_CHANGES'].includes(decision)) {
        res.status(400).json({ success: false, error: { message: 'Invalid faculty decision' } })
        return
      }

      const project = await repositorySubmissionService.reviewSubmission(
        projectId,
        facultyId,
        decision,
        notes
      )

      res.json({
        success: true,
        message: `Project submission ${decision.toLowerCase()}ed successfully`,
        data: {
          ...project,
          workflowStatus: project.reviewStatus,
          technologies: project.technologyStack.map((t) => t.name),
        },
      })
    } catch (err) {
      next(err)
    }
  },

  /**
   * PUT & PATCH /api/repository/submissions/:id
   * Student edits an existing draft or submission under review
   */
  async updateStudentSubmission(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const studentId = req.user?.id || 'student-user'
      const projectId = String(req.params.id)
      const updates = req.body

      const project = await repositorySubmissionService.updateSubmission(projectId, studentId, updates)

      res.json({
        success: true,
        message: 'Project submission updated successfully',
        data: {
          ...project,
          workflowStatus: project.reviewStatus,
          technologies: project.technologyStack.map((t) => t.name),
        },
      })
    } catch (err: any) {
      if (err.message?.includes('Forbidden')) {
        res.status(403).json({ success: false, error: { message: err.message } })
        return
      }
      next(err)
    }
  },

  /**
   * POST /api/repository/admin/import/csv
   * Admin bulk CSV import with validation & duplicate detection
   */
  async importCsv(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (req.user?.role !== 'admin') {
        res.status(403).json({
          success: false,
          error: { message: 'Forbidden: Bulk CSV import requires administrator privileges' },
        })
        return
      }
      const adminId = req.user.id
      const csvContent = req.body.csv || req.body.content || ''
      const autoIngestValid = req.body.autoIngest ?? true

      if (!csvContent || typeof csvContent !== 'string') {
        res.status(400).json({ success: false, error: { message: 'CSV text content is required' } })
        return
      }

      const summary = await repositoryIngestionService.parseAndValidateCsv(csvContent)

      let ingestedCount = 0
      if (autoIngestValid && summary.validRecords.length > 0) {
        const ingestRes = await repositoryIngestionService.ingestBulk(adminId, summary.validRecords)
        ingestedCount = ingestRes.ingestedCount
      }

      res.status(summary.invalidCount > 0 && summary.validCount === 0 ? 400 : 200).json({
        success: summary.validCount > 0,
        summary: {
          totalRows: summary.totalRows,
          validCount: summary.validCount,
          invalidCount: summary.invalidCount,
          duplicateCount: summary.duplicateCount,
          ingestedCount,
        },
        invalidRecords: summary.invalidRecords,
        duplicateRecords: summary.duplicateRecords,
      })
    } catch (err) {
      next(err)
    }
  },

  /**
   * POST /api/repository/admin/import/batch
   * Admin batch JSON import
   */
  async importBatch(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (req.user?.role !== 'admin') {
        res.status(403).json({
          success: false,
          error: { message: 'Forbidden: Batch import requires administrator privileges' },
        })
        return
      }
      const adminId = req.user.id
      const items = req.body.items || req.body.projects || []

      if (!Array.isArray(items) || items.length === 0) {
        res.status(400).json({ success: false, error: { message: 'Items array is required for batch import' } })
        return
      }

      const validation = await repositoryIngestionService.validateBulkMetadata(items)
      const validItems = items.filter((_, idx) => !validation[idx]?.isDuplicateRisk)

      const ingestResult = await repositoryIngestionService.ingestBulk(adminId, validItems)

      res.json({
        success: true,
        summary: {
          totalSubmitted: items.length,
          ingestedCount: ingestResult.ingestedCount,
          duplicateCount: validation.filter((v) => v.isDuplicateRisk).length,
        },
        validation,
      })
    } catch (err) {
      next(err)
    }
  },

  /**
   * GET /api/repository/audit/:projectId
   */
  async getAuditTrail(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const projectId = String(req.params.projectId)
      const project = await ProjectRepository.findById(projectId)
      const isAdmin = req.user?.role === 'admin'
      if (!project) {
        if (!isAdmin) {
          res.status(404).json({
            success: false,
            error: {
              message: 'Project not found',
            },
          })
          return
        }
      } else {
        const isOwner = req.user?.id === project.uploadedBy
        const isAssignedGuide = Boolean(
          req.user?.role === 'faculty' &&
            (isProjectPubliclyVerified(project) ||
              (project.reviewStatus !== 'DRAFT' && (await isAssignedRepositoryGuide(req.user.id, project))))
        )
        if (!isOwner && !isAdmin && !isAssignedGuide) {
          res.status(403).json({
            success: false,
            error: {
              message: 'Forbidden: Audit trail access restricted to project owner, assigned supervisor, or admin',
            },
          })
          return
        }
      }
      const logs = await AuditLogRepository.findByProject(projectId)

      res.json({
        success: true,
        count: logs.length,
        data: logs,
      })
    } catch (err) {
      next(err)
    }
  },

  /**
   * GET /api/repository/bookmarks
   */
  async listBookmarks(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const bookmarked = await ProjectRepository.listBookmarked(req.user!.id)
      const sanitized = await Promise.all(
        bookmarked.map(async (p) => ({
          ...p,
          ...buildSocialSummary(p, req.user?.id),
          likedBy: undefined,
          bookmarkedBy: undefined,
          comments: undefined,
          workflowStatus: p.reviewStatus,
          technologies: p.technologyStack.map((t) => t.name),
          teamMembers: await sanitizeTeamMembersForPublic(p.teamMembers, req.user?.id),
          facultyGuide: p.facultyGuide
            ? {
                name: p.facultyGuide.name,
                designation: p.facultyGuide.designation,
                department: p.facultyGuide.department,
              }
            : p.facultyGuide,
          rejectionReason: undefined,
          changeRequests: undefined,
          unpublishedReason: undefined,
          publishedAssetFileIds: undefined,
        }))
      )
      res.json({ success: true, count: sanitized.length, data: sanitized })
    } catch (err) {
      next(err)
    }
  },

  /**
   * POST /api/repository/projects/:id/like
   */
  async toggleLike(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const project = await authorizeAccessibleProject(req, res, String(req.params.id))
      if (!project) return

      const actorId = req.user!.id
      const currentLikes = project.likedBy || []
      const alreadyLiked = currentLikes.includes(actorId)
      const nextLikes = alreadyLiked
        ? currentLikes.filter((id) => id !== actorId)
        : Array.from(new Set([...currentLikes, actorId]))

      const updated = (await ProjectRepository.update(project.id, { likedBy: nextLikes })) || project
      res.json({
        success: true,
        data: buildSocialSummary(updated, actorId),
      })
    } catch (err) {
      next(err)
    }
  },

  /**
   * POST /api/repository/projects/:id/bookmark
   */
  async toggleBookmark(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const project = await authorizeAccessibleProject(req, res, String(req.params.id))
      if (!project) return

      const actorId = req.user!.id
      const currentBookmarks = project.bookmarkedBy || []
      const alreadyBookmarked = currentBookmarks.includes(actorId)
      const nextBookmarks = alreadyBookmarked
        ? currentBookmarks.filter((id) => id !== actorId)
        : Array.from(new Set([...currentBookmarks, actorId]))

      const updated =
        (await ProjectRepository.update(project.id, { bookmarkedBy: nextBookmarks })) || project
      res.json({
        success: true,
        data: buildSocialSummary(updated, actorId),
      })
    } catch (err) {
      next(err)
    }
  },

  /**
   * POST /api/repository/projects/:id/comments
   */
  async addComment(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const project = await authorizeAccessibleProject(req, res, String(req.params.id))
      if (!project) return

      const parsed = commentBodySchema.safeParse(req.body)
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          error: { message: parsed.error.issues[0]?.message || 'Invalid comment input.' },
        })
        return
      }

      const actor = req.user!
      const now = new Date()
      const existingComments = [...(project.comments || [])]

      if (parsed.data.parentCommentId) {
        const parentIdx = existingComments.findIndex(
          (c) => c.id === parsed.data.parentCommentId
        )
        if (parentIdx === -1) {
          res.status(404).json({
            success: false,
            error: { message: 'Parent comment not found.' },
          })
          return
        }
        const parent = existingComments[parentIdx]
        existingComments[parentIdx] = {
          ...parent,
          replies: [
            ...(parent.replies || []),
            {
              id: `rep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              userId: actor.id,
              userName: actor.fullName || actor.email || 'Campus User',
              userRole: actor.role,
              content: parsed.data.content,
              likesBy: [],
              createdAt: now,
            },
          ],
        }
      } else {
        existingComments.unshift({
          id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          userId: actor.id,
          userName: actor.fullName || actor.email || 'Campus User',
          userRole: actor.role,
          content: parsed.data.content,
          likesBy: [],
          replies: [],
          createdAt: now,
        })
      }

      const updated = (await ProjectRepository.update(project.id, { comments: existingComments })) || project
      res.status(201).json({
        success: true,
        data: {
          ...buildSocialSummary(updated, actor.id),
          comments: formatPublicComments(updated, actor.id),
        },
      })
    } catch (err) {
      next(err)
    }
  },

  /**
   * PATCH /api/repository/projects/:id/comments/:commentId
   */
  async editComment(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const project = await authorizeAccessibleProject(req, res, String(req.params.id))
      if (!project) return

      const parsed = commentEditSchema.safeParse(req.body)
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          error: { message: parsed.error.issues[0]?.message || 'Invalid comment content.' },
        })
        return
      }

      const commentId = String(req.params.commentId)
      const actor = req.user!
      const comments = [...(project.comments || [])]
      let found = false
      let forbidden = false

      const nextComments = comments.map((c) => {
        if (c.id === commentId) {
          found = true
          if (c.userId !== actor.id && actor.role !== 'admin') {
            forbidden = true
            return c
          }
          return { ...c, content: parsed.data.content, updatedAt: new Date() }
        }
        const replyMatch = (c.replies || []).find((r) => r.id === commentId)
        if (replyMatch) {
          found = true
          if (replyMatch.userId !== actor.id && actor.role !== 'admin') {
            forbidden = true
            return c
          }
          return {
            ...c,
            replies: (c.replies || []).map((r) =>
              r.id === commentId
                ? { ...r, content: parsed.data.content, updatedAt: new Date() }
                : r
            ),
          }
        }
        return c
      })

      if (!found) {
        res.status(404).json({ success: false, error: { message: 'Comment not found.' } })
        return
      }
      if (forbidden) {
        res.status(403).json({
          success: false,
          error: { message: 'You can only edit your own comments.' },
        })
        return
      }

      const updated = (await ProjectRepository.update(project.id, { comments: nextComments })) || project
      res.json({
        success: true,
        data: {
          ...buildSocialSummary(updated, actor.id),
          comments: formatPublicComments(updated, actor.id),
        },
      })
    } catch (err) {
      next(err)
    }
  },

  /**
   * DELETE /api/repository/projects/:id/comments/:commentId
   */
  async deleteComment(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const project = await authorizeAccessibleProject(req, res, String(req.params.id))
      if (!project) return

      const commentId = String(req.params.commentId)
      const actor = req.user!
      const comments = project.comments || []
      let found = false
      let forbidden = false

      const nextComments = comments.flatMap((c) => {
        if (c.id === commentId) {
          found = true
          if (c.userId !== actor.id && actor.role !== 'admin') {
            forbidden = true
            return [c]
          }
          return []
        }
        const replyMatch = (c.replies || []).find((r) => r.id === commentId)
        if (replyMatch) {
          found = true
          if (replyMatch.userId !== actor.id && actor.role !== 'admin') {
            forbidden = true
            return [c]
          }
          return [
            {
              ...c,
              replies: (c.replies || []).filter((r) => r.id !== commentId),
            },
          ]
        }
        return [c]
      })

      if (!found) {
        res.status(404).json({ success: false, error: { message: 'Comment not found.' } })
        return
      }
      if (forbidden) {
        res.status(403).json({
          success: false,
          error: { message: 'You can only delete your own comments.' },
        })
        return
      }

      const updated = (await ProjectRepository.update(project.id, { comments: nextComments })) || project
      res.json({
        success: true,
        data: {
          ...buildSocialSummary(updated, actor.id),
          comments: formatPublicComments(updated, actor.id),
        },
      })
    } catch (err) {
      next(err)
    }
  },

  /**
   * POST /api/repository/projects/:id/comments/:commentId/like
   */
  async toggleCommentLike(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const project = await authorizeAccessibleProject(req, res, String(req.params.id))
      if (!project) return

      const commentId = String(req.params.commentId)
      const actorId = req.user!.id
      let found = false

      const toggleIdList = (arr: string[] = []) =>
        arr.includes(actorId) ? arr.filter((id) => id !== actorId) : [...arr, actorId]

      const nextComments = (project.comments || []).map((c) => {
        if (c.id === commentId) {
          found = true
          return { ...c, likesBy: toggleIdList(c.likesBy) }
        }
        if ((c.replies || []).some((r) => r.id === commentId)) {
          found = true
          return {
            ...c,
            replies: (c.replies || []).map((r) =>
              r.id === commentId ? { ...r, likesBy: toggleIdList(r.likesBy) } : r
            ),
          }
        }
        return c
      })

      if (!found) {
        res.status(404).json({ success: false, error: { message: 'Comment not found.' } })
        return
      }

      const updated = (await ProjectRepository.update(project.id, { comments: nextComments })) || project
      res.json({
        success: true,
        data: {
          ...buildSocialSummary(updated, actorId),
          comments: formatPublicComments(updated, actorId),
        },
      })
    } catch (err) {
      next(err)
    }
  },

  /**
   * POST /api/repository/admin/assets/image
   */
  async uploadAdminThumbnail(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const file = req.file
      if (!file) {
        res.status(400).json({
          success: false,
          error: { code: 'IMAGE_REQUIRED', message: 'Select a PNG, JPG, JPEG, or WEBP thumbnail image to upload.' },
        })
        return
      }
      const data = await adminProjectService.uploadThumbnailImage(req.user!, {
        originalName: file.originalname,
        declaredMimeType: file.mimetype,
        buffer: file.buffer,
      })
      res.status(201).json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  /**
   * GET /api/repository/admin/projects
   */
  async adminListProjects(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await adminProjectService.listProjects(req.user!, {
        search: req.query.search ? String(req.query.search) : undefined,
        status: req.query.status ? String(req.query.status) : undefined,
        category: req.query.category ? String(req.query.category) : undefined,
        origin: req.query.origin ? String(req.query.origin) : undefined,
      })
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  /**
   * GET /api/repository/admin/projects/:id
   */
  async adminGetProject(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await adminProjectService.getProjectById(req.user!, String(req.params.id))
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  /**
   * POST /api/repository/admin/projects
   */
  async adminCreateProject(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = adminProjectBodySchema.parse(req.body)
      const data = await adminProjectService.createProject(req.user!, parsed)
      res.status(201).json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  /**
   * PUT /api/repository/admin/projects/:id
   */
  async adminUpdateProject(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = adminProjectBodySchema.parse(req.body)
      const data = await adminProjectService.updateProject(req.user!, String(req.params.id), parsed)
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  /**
   * POST /api/repository/admin/projects/:id/publish
   */
  async adminPublishProject(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined
      const data = await adminProjectService.changePublicationState(
        req.user!,
        String(req.params.id),
        'PUBLISH',
        reason
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  /**
   * POST /api/repository/admin/projects/:id/unpublish
   */
  async adminUnpublishProject(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = adminReasonSchema.parse(req.body || {})
      const data = await adminProjectService.changePublicationState(
        req.user!,
        String(req.params.id),
        'UNPUBLISH',
        parsed.reason
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  /**
   * POST /api/repository/admin/projects/:id/archive
   */
  async adminArchiveProject(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = adminReasonSchema.parse(req.body || {})
      const data = await adminProjectService.changePublicationState(
        req.user!,
        String(req.params.id),
        'ARCHIVE',
        parsed.reason
      )
      res.json({ success: true, data })
    } catch (err) {
      next(err)
    }
  },

  /**
   * GET /api/repository/admin/assets/:fileId
   */
  async downloadAdminAsset(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { record, buffer } = await adminProjectService.readAdminPreviewAsset(
        req.user!,
        String(req.params.fileId)
      )
      res.setHeader('Content-Type', record.mimeType)
      res.setHeader('Content-Length', String(buffer.length))
      res.setHeader('Content-Disposition', `inline; filename="${record.originalName.replace(/"/g, '')}"`)
      res.setHeader('Cache-Control', 'private, no-store')
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.send(buffer)
    } catch (err) {
      next(err)
    }
  },

  /**
   * GET /api/repository/assets/:projectId/:fileId
   */
  async downloadAuthenticatedAsset(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { record, buffer } = await adminProjectService.readRepositoryAsset(
        String(req.params.projectId),
        String(req.params.fileId),
        req.user!
      )
      res.setHeader('Content-Type', record.mimeType)
      res.setHeader('Content-Length', String(buffer.length))
      res.setHeader('Content-Disposition', `inline; filename="${record.originalName.replace(/"/g, '')}"`)
      res.setHeader('Cache-Control', 'private, max-age=120')
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.send(buffer)
    } catch (err) {
      next(err)
    }
  },

  /**
   * GET /api/repository/public/assets/:projectId/:fileId
   */
  async downloadPublicAsset(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { record, buffer } = await adminProjectService.readRepositoryAsset(
        String(req.params.projectId),
        String(req.params.fileId),
        null
      )
      res.setHeader('Content-Type', record.mimeType)
      res.setHeader('Content-Length', String(buffer.length))
      res.setHeader('Content-Disposition', `inline; filename="${record.originalName.replace(/"/g, '')}"`)
      res.setHeader('Cache-Control', 'public, max-age=300')
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin')
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.send(buffer)
    } catch (err) {
      next(err)
    }
  },
}
