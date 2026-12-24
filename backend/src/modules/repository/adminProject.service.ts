import crypto from 'node:crypto'
import type { AuthUser } from '../../middleware/auth.middleware.js'
import {
  persistAdminProjectImage,
  readPrivateEvidenceFile,
  type ValidatedUploadInput,
} from '../activity-submissions/evidence.storage.js'
import { ActivitySubmissionRepository } from '../activity-submissions/submission.model.js'
import { AuditLogRepository } from './auditLog.model.js'
import {
  ProjectRepository,
  type ExternalDemoStatus,
  type IExternalAttribution,
  type IProject,
  type ITechnologyItem,
  type LicenseVerificationStatus,
  type RepositoryPublicationStatus,
  type RepositoryVisibility,
} from './project.model.js'
import { repositorySearchService } from './repository.search.service.js'

function httpError(statusCode: number, code: string, message: string) {
  return Object.assign(new Error(message), { statusCode, code })
}

function sanitizeText(value: string | undefined): string {
  if (!value) return ''
  return value.replace(/[<>]/g, '').replace(/\u0000/g, '').trim()
}

function cleanStringList(items: unknown, maxLen = 24): string[] {
  if (!Array.isArray(items)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of items) {
    const clean = sanitizeText(typeof item === 'string' ? item : String(item ?? ''))
    if (!clean) continue
    const key = clean.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(clean)
    if (out.length >= maxLen) break
  }
  return out
}

function validateOptionalHttpUrl(url: string | undefined, fieldLabel: string): string | undefined {
  if (!url || !url.trim()) return undefined
  const trimmed = url.trim()
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw httpError(400, 'INVALID_URL', `Invalid ${fieldLabel} URL: "${trimmed}". Provide a valid http:// or https:// URL.`)
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw httpError(400, 'UNSAFE_URL', `${fieldLabel} URL must start with http:// or https://.`)
  }
  return parsed.toString()
}

function toBaseSlug(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
  return base || `project-${Date.now()}`
}

export interface AdminExternalAttributionInput {
  isExternal?: boolean
  originalAuthor?: string
  originalAuthorHandle?: string
  sourcePlatform?: string
  sourceRepositoryName?: string
  licenseName?: string
  licenseStatus?: LicenseVerificationStatus
  licenseNotes?: string
  attributionNotice?: string
  liveDemoStatus?: ExternalDemoStatus
  liveDemoNotes?: string
}

export interface AdminProjectPayloadInput {
  title: string
  shortDescription: string
  detailedDescription: string
  problemStatement?: string
  category: string
  technologies: string[]
  programmingLanguages: string[]
  objectives: string[]
  features: string[]
  outcomes: string[]
  githubUrl?: string
  liveUrl?: string
  academicYear: string
  department: string
  visibility: RepositoryVisibility
  statusAction?: 'DRAFT' | 'PUBLISHED'
  thumbnailFileId?: string
  removeThumbnail?: boolean
  mentorName?: string
  contributors?: string[]
  displayType?: string
  externalAttribution?: AdminExternalAttributionInput
  idempotencyKey?: string
}

function buildExternalAttribution(
  raw: AdminExternalAttributionInput | undefined,
  githubUrl: string | undefined,
  demoUrl: string | undefined
): IExternalAttribution | undefined {
  if (!raw || !raw.isExternal) return undefined

  const originalAuthor = sanitizeText(raw.originalAuthor)
  if (originalAuthor.length < 2) {
    throw httpError(
      400,
      'CREATOR_REQUIRED',
      'Original creator or maintainer name is required for external open-source projects.'
    )
  }

  const cleanHandle = sanitizeText(raw.originalAuthorHandle) || undefined
  const sourcePlatform = sanitizeText(raw.sourcePlatform) || (githubUrl ? 'GitHub' : 'Open-Source Repository')
  let sourceRepositoryName = sanitizeText(raw.sourceRepositoryName) || undefined
  if (!sourceRepositoryName && githubUrl) {
    try {
      const u = new URL(githubUrl)
      if (u.hostname.toLowerCase().includes('github.com')) {
        sourceRepositoryName = u.pathname.replace(/^\/+|\/+$/g, '') || undefined
      }
    } catch {
      // ignore parse fallback
    }
  }

  const cleanLicenseName = sanitizeText(raw.licenseName) || undefined
  const isVerifiedLicense = raw.licenseStatus === 'VERIFIED' && Boolean(cleanLicenseName)
  const licenseStatus: LicenseVerificationStatus = isVerifiedLicense
    ? 'VERIFIED'
    : 'UNVERIFIED_FLAGGED_FOR_REVIEW'

  const licenseNotes =
    sanitizeText(raw.licenseNotes) ||
    (isVerifiedLicense
      ? `Verified upstream ${cleanLicenseName} in source repository; preserve original copyright and license terms.`
      : 'Flagged for license review: no standard SPDX open-source license file was verified in the source repository. Do not assume unrestricted reuse without contacting the original creator.')

  const attributionNotice =
    sanitizeText(raw.attributionNotice) ||
    `External open-source project originally created by ${originalAuthor}${
      cleanHandle ? ` (${cleanHandle})` : ''
    }. Curated into CampusProjectHub for academic study and discovery; not developed by CampusProjectHub.`

  const liveDemoStatus: ExternalDemoStatus | undefined = demoUrl
    ? 'AVAILABLE'
    : raw.liveDemoStatus === 'UNAVAILABLE' || sanitizeText(raw.liveDemoNotes)
    ? 'UNAVAILABLE'
    : undefined

  const liveDemoNotes =
    sanitizeText(raw.liveDemoNotes) ||
    (demoUrl
      ? 'External interactive demo verified accessible during curation.'
      : liveDemoStatus === 'UNAVAILABLE'
      ? 'Live demo omitted because the upstream deployment was unavailable or non-functional during verification.'
      : undefined)

  return {
    isExternal: true,
    originalAuthor,
    originalAuthorHandle: cleanHandle,
    sourcePlatform,
    sourceRepositoryName,
    licenseName: cleanLicenseName || 'Unverified / Flagged for Review',
    licenseStatus,
    licenseNotes,
    attributionNotice,
    liveDemoStatus,
    liveDemoNotes,
  }
}

export function deriveAdminProjectStatus(
  project: IProject
): 'DRAFT' | 'PUBLISHED' | 'UNPUBLISHED' | 'ARCHIVED' {
  if (project.publicationStatus === 'ARCHIVED') return 'ARCHIVED'
  if (project.publicationStatus === 'UNPUBLISHED') return 'UNPUBLISHED'
  if (project.publicationStatus === 'NOT_PUBLISHED') return 'DRAFT'
  if (
    project.publicationStatus === 'PUBLISHED' ||
    project.verificationStatus === 'VERIFIED_HISTORICAL' ||
    (project.verificationStatus === 'FACULTY_APPROVED' && project.reviewStatus === 'APPROVED')
  ) {
    return 'PUBLISHED'
  }
  return 'DRAFT'
}

function buildAssetUrlForVisibility(
  projectId: string,
  fileId: string,
  visibility: RepositoryVisibility,
  isPublished: boolean
): string {
  if (!isPublished) {
    return `/api/repository/admin/assets/${fileId}`
  }
  return visibility === 'AUTHENTICATED_ONLY'
    ? `/api/repository/assets/${projectId}/${fileId}`
    : `/api/repository/public/assets/${projectId}/${fileId}`
}

function buildTechnologyStack(
  programmingLanguages: string[],
  technologies: string[]
): ITechnologyItem[] {
  const out: ITechnologyItem[] = []
  const seen = new Set<string>()

  for (const lang of cleanStringList(programmingLanguages, 20)) {
    const key = lang.toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      out.push({ name: lang, category: 'Programming Languages' })
    }
  }
  for (const tech of cleanStringList(technologies, 30)) {
    const key = tech.toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      out.push({ name: tech, category: 'Technologies & Tools' })
    }
  }
  return out
}

export class AdminProjectService {
  private inFlightCreatesByKey = new Map<string, Promise<any>>()
  private recentCreatesByKey = new Map<string, { projectId: string; expiresAt: number }>()
  private inFlightTitleLocks = new Map<string, Promise<unknown>>()

  private assertAdmin(actor: AuthUser) {
    if (!actor || actor.role !== 'admin') {
      throw httpError(403, 'FORBIDDEN', 'Administrator privileges are required for this operation.')
    }
  }

  async uploadThumbnailImage(actor: AuthUser, file: ValidatedUploadInput) {
    this.assertAdmin(actor)
    const meta = await persistAdminProjectImage({
      adminId: actor.id,
      adminName: actor.fullName || 'Institutional Administrator',
      file,
    })

    await ActivitySubmissionRepository.registerFileRecords([
      {
        fileId: meta.fileId,
        storageKey: meta.storageKey,
        projectId: 'pending-admin-project',
        scheduleId: 'admin-repository',
        activityId: 'admin-repository',
        submissionId: `admin-img-${crypto.randomUUID().slice(0, 8)}`,
        revisionNumber: 1,
        sourceKind: 'ADMIN_REPOSITORY_ASSET',
        submissionScope: 'TEAM_SHARED',
        originalName: meta.originalName,
        mimeType: meta.mimeType,
        sizeBytes: meta.sizeBytes,
        sha256: meta.sha256,
        evidenceCategory: meta.evidenceCategory,
        uploadedByStudentId: actor.id,
        uploadedAt: meta.uploadedAt,
      },
    ])

    return {
      fileId: meta.fileId,
      originalName: meta.originalName,
      mimeType: meta.mimeType,
      sizeBytes: meta.sizeBytes,
      previewUrl: `/api/repository/admin/assets/${meta.fileId}`,
    }
  }

  async listProjects(
    actor: AuthUser,
    filters: {
      search?: string
      status?: string
      category?: string
      origin?: string
    }
  ) {
    this.assertAdmin(actor)
    const all = await ProjectRepository.listAllForAdmin('rvce-main')

    const statusCounts = {
      total: all.length,
      published: 0,
      draft: 0,
      unpublished: 0,
      archived: 0,
    }

    for (const p of all) {
      const s = deriveAdminProjectStatus(p)
      if (s === 'PUBLISHED') statusCounts.published++
      else if (s === 'DRAFT') statusCounts.draft++
      else if (s === 'UNPUBLISHED') statusCounts.unpublished++
      else if (s === 'ARCHIVED') statusCounts.archived++
    }

    const q = (filters.search || '').trim().toLowerCase()
    const targetStatus = (filters.status || 'ALL').toUpperCase()
    const targetCategory = (filters.category || 'ALL').trim().toLowerCase()
    const targetOrigin = (filters.origin || 'ALL').toUpperCase()

    const filtered = all.filter((p) => {
      const s = deriveAdminProjectStatus(p)
      if (targetStatus !== 'ALL' && s !== targetStatus) return false
      if (targetCategory !== 'all' && (p.category || '').toLowerCase() !== targetCategory) {
        return false
      }
      if (targetOrigin === 'EXTERNAL_OPEN_SOURCE') {
        if (!p.externalAttribution?.isExternal) return false
      } else if (targetOrigin !== 'ALL') {
        const effOrigin =
          p.originType ||
          (p.sourceType === 'STUDENT_SUBMISSION' ? 'STUDENT_SUBMISSION' : 'HISTORICAL_ARCHIVE')
        if (effOrigin !== targetOrigin) return false
      }
      if (q) {
        const corpus = [
          p.title,
          p.subtitle || '',
          p.abstract || '',
          p.department,
          p.category || '',
          p.academicYear,
          p.externalAttribution?.originalAuthor || '',
          p.externalAttribution?.originalAuthorHandle || '',
          p.externalAttribution?.licenseName || '',
          ...(p.technologyStack || []).map((t) => t.name),
        ]
          .join(' ')
          .toLowerCase()
        if (!corpus.includes(q)) return false
      }
      return true
    })

    return {
      counts: statusCounts,
      projects: filtered.map((p) => ({
        ...p,
        adminStatus: deriveAdminProjectStatus(p),
        technologies: p.technologyStack.map((t) => t.name),
      })),
    }
  }

  async getProjectById(actor: AuthUser, projectId: string) {
    this.assertAdmin(actor)
    const project = await ProjectRepository.findById(projectId)
    if (!project) {
      throw httpError(404, 'PROJECT_NOT_FOUND', 'Project record was not found.')
    }
    return {
      ...project,
      adminStatus: deriveAdminProjectStatus(project),
      technologies: project.technologyStack.map((t) => t.name),
    }
  }

  async createProject(actor: AuthUser, rawInput: AdminProjectPayloadInput) {
    this.assertAdmin(actor)

    const title = sanitizeText(rawInput.title)
    if (title.length < 3) {
      throw httpError(400, 'INVALID_TITLE', 'Project title must be at least 3 characters.')
    }

    const cleanKey = sanitizeText(rawInput.idempotencyKey)
    const idemCacheKey = cleanKey ? `${actor.id}:${cleanKey}` : ''
    if (idemCacheKey) {
      const inFlight = this.inFlightCreatesByKey.get(idemCacheKey)
      if (inFlight) {
        return inFlight
      }
      const cached = this.recentCreatesByKey.get(idemCacheKey)
      if (cached) {
        if (cached.expiresAt > Date.now()) {
          const existingRecord = await ProjectRepository.findById(cached.projectId)
          if (existingRecord && existingRecord.title.trim().toLowerCase() === title.toLowerCase()) {
            return {
              ...existingRecord,
              adminStatus: deriveAdminProjectStatus(existingRecord),
              technologies: existingRecord.technologyStack.map((t) => t.name),
            }
          }
        }
        this.recentCreatesByKey.delete(idemCacheKey)
      }
    }

    const titleKey = title.toLowerCase()
    const priorTitleWork = this.inFlightTitleLocks.get(titleKey)
    const runCreate = async () => {
      if (priorTitleWork) {
        await priorTitleWork.catch(() => {})
      }

      const existingDup = await ProjectRepository.findByTitleExact(title)
      if (existingDup) {
        throw httpError(
          409,
          'DUPLICATE_PROJECT',
          `A project titled "${title}" already exists in the repository (${existingDup.academicYear}, ${existingDup.department}).`
        )
      }

      return this.executeCreateProject(actor, title, rawInput)
    }

    const workPromise = runCreate()
    this.inFlightTitleLocks.set(titleKey, workPromise)
    if (idemCacheKey) {
      this.inFlightCreatesByKey.set(idemCacheKey, workPromise)
    }

    try {
      const created = await workPromise
      if (idemCacheKey && created?.id) {
        if (this.recentCreatesByKey.size > 200) {
          const now = Date.now()
          for (const [k, v] of this.recentCreatesByKey.entries()) {
            if (v.expiresAt <= now) this.recentCreatesByKey.delete(k)
          }
        }
        this.recentCreatesByKey.set(idemCacheKey, {
          projectId: created.id,
          expiresAt: Date.now() + 5 * 60 * 1000,
        })
      }
      return created
    } finally {
      if (this.inFlightTitleLocks.get(titleKey) === workPromise) {
        this.inFlightTitleLocks.delete(titleKey)
      }
      if (idemCacheKey && this.inFlightCreatesByKey.get(idemCacheKey) === workPromise) {
        this.inFlightCreatesByKey.delete(idemCacheKey)
      }
    }
  }

  private async executeCreateProject(
    actor: AuthUser,
    title: string,
    rawInput: AdminProjectPayloadInput
  ) {

    const shortDesc = sanitizeText(rawInput.shortDescription)
    if (shortDesc.length < 10) {
      throw httpError(400, 'INVALID_SHORT_DESCRIPTION', 'Short description must be at least 10 characters.')
    }
    const detailedDesc = sanitizeText(rawInput.detailedDescription)
    if (detailedDesc.length < 20) {
      throw httpError(400, 'INVALID_DESCRIPTION', 'Detailed description must be at least 20 characters.')
    }

    const githubUrl = validateOptionalHttpUrl(rawInput.githubUrl, 'GitHub repository')
    const demoUrl = validateOptionalHttpUrl(rawInput.liveUrl, 'Live deployment')
    const externalAttribution = buildExternalAttribution(
      rawInput.externalAttribution,
      githubUrl,
      demoUrl
    )
    const objectives = cleanStringList(rawInput.objectives)
    const features = cleanStringList(rawInput.features)
    const outcomes = cleanStringList(rawInput.outcomes)
    const techStack = buildTechnologyStack(rawInput.programmingLanguages, rawInput.technologies)
    const visibility: RepositoryVisibility =
      rawInput.visibility === 'AUTHENTICATED_ONLY' ? 'AUTHENTICATED_ONLY' : 'PUBLIC'
    const isPublish = rawInput.statusAction === 'PUBLISHED'
    const publicationStatus: RepositoryPublicationStatus = isPublish ? 'PUBLISHED' : 'NOT_PUBLISHED'
    const category = sanitizeText(rawInput.category) || 'Web Development'
    const department = sanitizeText(rawInput.department) || 'Computer Science & Engineering'
    const academicYear = sanitizeText(rawInput.academicYear) || '2026–27'
    const displayType = sanitizeText(rawInput.displayType) || undefined
    const mentorName =
      sanitizeText(rawInput.mentorName) ||
      (externalAttribution
        ? `${externalAttribution.originalAuthor} (Original Creator)`
        : actor.fullName || 'Institutional Faculty')
    const contributors = cleanStringList(rawInput.contributors)

    let validatedFileRecordId: string | undefined
    if (rawInput.thumbnailFileId && rawInput.thumbnailFileId.trim()) {
      const rec = await ActivitySubmissionRepository.findFileRecordByFileId(
        rawInput.thumbnailFileId.trim()
      )
      if (!rec || rec.sourceKind !== 'ADMIN_REPOSITORY_ASSET') {
        throw httpError(400, 'INVALID_IMAGE_ASSET', 'Uploaded thumbnail image reference is invalid or expired.')
      }
      validatedFileRecordId = rec.fileId
    }

    const slug = `${toBaseSlug(title)}-${crypto.randomUUID().slice(0, 5)}`
    const now = new Date()

    const embedding = repositorySearchService.generateVectorEmbedding(
      [
        title,
        shortDesc,
        detailedDesc,
        category,
        department,
        ...objectives,
        ...features,
        ...outcomes,
        externalAttribution?.originalAuthor || '',
        externalAttribution?.sourceRepositoryName || '',
        ...techStack.map((t) => t.name),
      ].join(' ')
    )

    const project = await ProjectRepository.create({
      title,
      subtitle: shortDesc,
      slug,
      abstract: detailedDesc,
      problemStatement:
        sanitizeText(rawInput.problemStatement) || shortDesc || detailedDesc.slice(0, 260),
      proposedSystem: shortDesc,
      solution: detailedDesc,
      objectives,
      features,
      expectedOutcomes: outcomes,
      learningOutcomes: outcomes,
      modules: [],
      category,
      projectType: 'MAJOR_PROJECT',
      displayType: displayType || (externalAttribution ? 'External / Open-Source' : undefined),
      deploymentStatus: demoUrl ? 'Deployed' : undefined,
      originType: 'ADMIN_PUBLISHED',
      visibility,
      externalAttribution,
      technologyStack: techStack,
      academicYear,
      department,
      collegeId: 'rvce-main',
      teamMembers:
        contributors.length > 0
          ? contributors.map((name, idx) => ({
              name,
              role: externalAttribution
                ? idx === 0
                  ? 'Original Creator'
                  : 'Contributor'
                : idx === 0
                ? 'Project Contributor'
                : 'Team Member',
              department: externalAttribution ? externalAttribution.sourcePlatform || 'GitHub Open-Source' : department,
              isLeader: idx === 0,
            }))
          : externalAttribution
          ? [
              {
                name: externalAttribution.originalAuthor,
                role: 'Original Creator',
                department: externalAttribution.sourcePlatform || 'GitHub Open-Source',
                isLeader: true,
              },
            ]
          : [
              {
                name: actor.fullName || 'Department Project Team',
                role: 'Institutional Publisher',
                department,
                isLeader: true,
              },
            ],
      facultyGuide: externalAttribution
        ? {
            name: actor.fullName || 'Repository Administrator',
            designation: 'Curated External Reference',
            department: externalAttribution.sourcePlatform || 'Open-Source Curation',
          }
        : {
            name: mentorName,
            designation: 'Project Mentor',
            department,
          },
      screenshots: [],
      reportDocuments: [],
      githubUrl,
      demoUrl,
      sourceType: 'ADMIN_IMPORTED_HISTORICAL',
      reviewStatus: isPublish ? 'APPROVED' : 'DRAFT',
      verificationStatus: 'VERIFIED_HISTORICAL',
      publicationStatus,
      publishedBy: isPublish ? actor.id : undefined,
      publishedAt: isPublish ? now : undefined,
      publishedAssetFileIds: validatedFileRecordId ? [validatedFileRecordId] : [],
      uploadedBy: actor.id,
      approvedBy: isPublish ? actor.id : undefined,
      approvedAt: isPublish ? now : undefined,
      embedding,
    })

    if (validatedFileRecordId) {
      await ActivitySubmissionRepository.attachFileRecordToProject(validatedFileRecordId, project.id)
      const assetUrl = buildAssetUrlForVisibility(project.id, validatedFileRecordId, visibility, isPublish)
      const withThumb = await ProjectRepository.update(project.id, {
        screenshots: [{ url: assetUrl, caption: `${title} — Project Thumbnail` }],
      })
      if (withThumb) {
        Object.assign(project, withThumb)
      }
    }

    await AuditLogRepository.record({
      projectId: project.id,
      action: isPublish ? 'PROJECT_PUBLISHED' : 'PUBLICATION_DRAFT_SAVED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName,
      newStatus: isPublish ? 'PUBLISHED' : 'DRAFT',
      notes: isPublish
        ? `Administrator created and published "${project.title}" to the student repository.`
        : `Administrator saved repository draft "${project.title}".`,
    })

    return {
      ...project,
      adminStatus: deriveAdminProjectStatus(project),
      technologies: project.technologyStack.map((t) => t.name),
    }
  }

  async updateProject(actor: AuthUser, projectId: string, rawInput: AdminProjectPayloadInput) {
    this.assertAdmin(actor)
    const existing = await ProjectRepository.findById(projectId)
    if (!existing) {
      throw httpError(404, 'PROJECT_NOT_FOUND', 'Project record was not found.')
    }

    const title = sanitizeText(rawInput.title)
    if (title.length < 3) {
      throw httpError(400, 'INVALID_TITLE', 'Project title must be at least 3 characters.')
    }

    const dup = await ProjectRepository.findByTitleExact(title)
    if (dup && dup.id !== existing.id) {
      throw httpError(
        409,
        'DUPLICATE_PROJECT',
        `Another project titled "${title}" already exists in the repository.`
      )
    }

    const shortDesc = sanitizeText(rawInput.shortDescription)
    if (shortDesc.length < 10) {
      throw httpError(400, 'INVALID_SHORT_DESCRIPTION', 'Short description must be at least 10 characters.')
    }
    const detailedDesc = sanitizeText(rawInput.detailedDescription)
    if (detailedDesc.length < 20) {
      throw httpError(400, 'INVALID_DESCRIPTION', 'Detailed description must be at least 20 characters.')
    }

    const githubUrl = validateOptionalHttpUrl(rawInput.githubUrl, 'GitHub repository')
    const demoUrl = validateOptionalHttpUrl(rawInput.liveUrl, 'Live deployment')
    const externalAttribution =
      rawInput.externalAttribution !== undefined
        ? buildExternalAttribution(rawInput.externalAttribution, githubUrl, demoUrl)
        : existing.externalAttribution
        ? buildExternalAttribution(existing.externalAttribution, githubUrl, demoUrl)
        : undefined
    const objectives = cleanStringList(rawInput.objectives)
    const features = cleanStringList(rawInput.features)
    const outcomes = cleanStringList(rawInput.outcomes)
    const techStack = buildTechnologyStack(rawInput.programmingLanguages, rawInput.technologies)
    const visibility: RepositoryVisibility =
      rawInput.visibility === 'AUTHENTICATED_ONLY' ? 'AUTHENTICATED_ONLY' : 'PUBLIC'

    const currentStatus = deriveAdminProjectStatus(existing)
    const nextIsPublished =
      rawInput.statusAction === 'PUBLISHED'
        ? true
        : rawInput.statusAction === 'DRAFT'
        ? false
        : currentStatus === 'PUBLISHED'

    const nextPublicationStatus: RepositoryPublicationStatus =
      rawInput.statusAction === 'PUBLISHED'
        ? 'PUBLISHED'
        : rawInput.statusAction === 'DRAFT'
        ? 'NOT_PUBLISHED'
        : existing.publicationStatus || (currentStatus === 'PUBLISHED' ? 'PUBLISHED' : 'NOT_PUBLISHED')

    const category = sanitizeText(rawInput.category) || existing.category || 'Web Development'
    const department = sanitizeText(rawInput.department) || existing.department
    const academicYear = sanitizeText(rawInput.academicYear) || existing.academicYear
    const displayType =
      rawInput.displayType !== undefined
        ? sanitizeText(rawInput.displayType) || undefined
        : existing.displayType
    const mentorName =
      sanitizeText(rawInput.mentorName) ||
      (externalAttribution
        ? `${externalAttribution.originalAuthor} (Original Creator)`
        : existing.facultyGuide?.name || 'Institutional Faculty')
    const contributors = cleanStringList(rawInput.contributors)

    let screenshots = existing.screenshots || []
    let publishedAssetFileIds = existing.publishedAssetFileIds || []

    if (rawInput.removeThumbnail) {
      screenshots = []
      publishedAssetFileIds = []
    } else if (rawInput.thumbnailFileId && rawInput.thumbnailFileId.trim()) {
      const nextFileId = rawInput.thumbnailFileId.trim()
      const rec = await ActivitySubmissionRepository.findFileRecordByFileId(nextFileId)
      if (!rec || rec.sourceKind !== 'ADMIN_REPOSITORY_ASSET') {
        throw httpError(400, 'INVALID_IMAGE_ASSET', 'Uploaded thumbnail image reference is invalid.')
      }
      await ActivitySubmissionRepository.attachFileRecordToProject(nextFileId, existing.id)
      const assetUrl = buildAssetUrlForVisibility(existing.id, nextFileId, visibility, nextIsPublished)
      screenshots = [{ url: assetUrl, caption: `${title} — Project Thumbnail` }]
      publishedAssetFileIds = [nextFileId]
    } else if (publishedAssetFileIds.length > 0 && screenshots.length > 0) {
      const fileId = publishedAssetFileIds[0]
      const updatedUrl = buildAssetUrlForVisibility(existing.id, fileId, visibility, nextIsPublished)
      screenshots = [{ ...screenshots[0], url: updatedUrl, caption: `${title} — Project Thumbnail` }]
    }

    const embedding = repositorySearchService.generateVectorEmbedding(
      [
        title,
        shortDesc,
        detailedDesc,
        category,
        department,
        ...objectives,
        ...features,
        ...outcomes,
        externalAttribution?.originalAuthor || '',
        externalAttribution?.sourceRepositoryName || '',
        ...techStack.map((t) => t.name),
      ].join(' ')
    )

    const now = new Date()
    const updated = await ProjectRepository.update(existing.id, {
      title,
      subtitle: shortDesc,
      abstract: detailedDesc,
      problemStatement:
        sanitizeText(rawInput.problemStatement) || shortDesc || existing.problemStatement,
      proposedSystem: shortDesc,
      solution: detailedDesc,
      objectives,
      features,
      expectedOutcomes: outcomes,
      learningOutcomes: outcomes,
      category,
      displayType,
      deploymentStatus: demoUrl ? 'Deployed' : undefined,
      visibility,
      externalAttribution,
      technologyStack: techStack,
      academicYear,
      department,
      githubUrl,
      demoUrl,
      screenshots,
      publishedAssetFileIds,
      facultyGuide: externalAttribution
        ? {
            ...(existing.facultyGuide || {}),
            name: sanitizeText(rawInput.mentorName) || actor.fullName || 'Repository Administrator',
            designation: 'Curated External Reference',
            department: externalAttribution.sourcePlatform || 'Open-Source Curation',
          }
        : {
            ...(existing.facultyGuide || {}),
            name: mentorName,
            department,
          },
      ...(contributors.length > 0
        ? {
            teamMembers: contributors.map((name, idx) => ({
              name,
              role: externalAttribution
                ? idx === 0
                  ? 'Original Creator'
                  : 'Contributor'
                : idx === 0
                ? 'Project Contributor'
                : 'Team Member',
              department: externalAttribution ? externalAttribution.sourcePlatform || 'GitHub Open-Source' : department,
              isLeader: idx === 0,
            })),
          }
        : externalAttribution
        ? {
            teamMembers: [
              {
                name: externalAttribution.originalAuthor,
                role: 'Original Creator',
                department: externalAttribution.sourcePlatform || 'GitHub Open-Source',
                isLeader: true,
              },
            ],
          }
        : existing.originType === 'ADMIN_PUBLISHED'
        ? {
            teamMembers: [
              {
                name: actor.fullName || 'Department Project Team',
                role: 'Institutional Publisher',
                department,
                isLeader: true,
              },
            ],
          }
        : {}),
      publicationStatus: nextPublicationStatus,
      reviewStatus: nextIsPublished ? 'APPROVED' : existing.reviewStatus,
      publishedBy: nextIsPublished ? existing.publishedBy || actor.id : existing.publishedBy,
      publishedAt: nextIsPublished ? existing.publishedAt || now : existing.publishedAt,
      unpublishedReason: nextIsPublished ? undefined : existing.unpublishedReason,
      embedding,
    })

    if (!updated) {
      throw httpError(500, 'UPDATE_FAILED', 'Failed to save project updates.')
    }

    await AuditLogRepository.record({
      projectId: updated.id,
      action: rawInput.statusAction === 'PUBLISHED' && currentStatus !== 'PUBLISHED' ? 'PROJECT_PUBLISHED' : 'ADMIN_PROJECT_UPDATED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName,
      previousStatus: currentStatus,
      newStatus: deriveAdminProjectStatus(updated),
      notes: `Administrator updated repository project "${updated.title}".`,
    })

    return {
      ...updated,
      adminStatus: deriveAdminProjectStatus(updated),
      technologies: updated.technologyStack.map((t) => t.name),
    }
  }

  async changePublicationState(
    actor: AuthUser,
    projectId: string,
    mode: 'PUBLISH' | 'UNPUBLISH' | 'ARCHIVE',
    reason?: string
  ) {
    this.assertAdmin(actor)
    const existing = await ProjectRepository.findById(projectId)
    if (!existing) {
      throw httpError(404, 'PROJECT_NOT_FOUND', 'Project record was not found.')
    }

    const previousStatus = deriveAdminProjectStatus(existing)
    const now = new Date()

    if (mode === 'PUBLISH') {
      const visibility: RepositoryVisibility =
        existing.visibility === 'AUTHENTICATED_ONLY' ? 'AUTHENTICATED_ONLY' : 'PUBLIC'
      let screenshots = existing.screenshots || []
      if (existing.publishedAssetFileIds && existing.publishedAssetFileIds.length > 0) {
        const fileId = existing.publishedAssetFileIds[0]
        const pubAssetUrl = buildAssetUrlForVisibility(existing.id, fileId, visibility, true)
        screenshots = [
          {
            url: pubAssetUrl,
            caption: screenshots[0]?.caption || `${existing.title} — Project Thumbnail`,
          },
          ...screenshots.slice(1),
        ]
      }

      const updated = await ProjectRepository.update(existing.id, {
        publicationStatus: 'PUBLISHED',
        reviewStatus: 'APPROVED',
        verificationStatus: existing.verificationStatus === 'PENDING_VERIFICATION' ? 'VERIFIED_HISTORICAL' : existing.verificationStatus,
        publishedBy: actor.id,
        publishedAt: now,
        approvedBy: existing.approvedBy || actor.id,
        approvedAt: existing.approvedAt || now,
        unpublishedReason: undefined,
        screenshots,
      })
      if (!updated) throw httpError(500, 'UPDATE_FAILED', 'Failed to publish project.')

      await AuditLogRepository.record({
        projectId: updated.id,
        action: 'PROJECT_PUBLISHED',
        actorId: actor.id,
        actorRole: actor.role,
        actorName: actor.fullName,
        previousStatus,
        newStatus: 'PUBLISHED',
        notes: reason?.trim() || `Administrator published "${updated.title}" to the student repository.`,
      })

      return {
        ...updated,
        adminStatus: deriveAdminProjectStatus(updated),
        technologies: updated.technologyStack.map((t) => t.name),
      }
    }

    const cleanReason = sanitizeText(reason)
    if (cleanReason.length < 4) {
      throw httpError(400, 'REASON_REQUIRED', 'Provide a brief reason (at least 4 characters).')
    }

    const nextPubStatus: RepositoryPublicationStatus = mode === 'ARCHIVE' ? 'ARCHIVED' : 'UNPUBLISHED'
    let screenshots = existing.screenshots || []
    if (existing.publishedAssetFileIds && existing.publishedAssetFileIds.length > 0) {
      const fileId = existing.publishedAssetFileIds[0]
      screenshots = [
        {
          url: `/api/repository/admin/assets/${fileId}`,
          caption: screenshots[0]?.caption || `${existing.title} — Project Thumbnail`,
        },
        ...screenshots.slice(1),
      ]
    }

    const updated = await ProjectRepository.update(existing.id, {
      publicationStatus: nextPubStatus,
      unpublishedReason: cleanReason,
      screenshots,
    })
    if (!updated) throw httpError(500, 'UPDATE_FAILED', 'Failed to update project visibility.')

    await AuditLogRepository.record({
      projectId: updated.id,
      action: mode === 'ARCHIVE' ? 'PROJECT_ARCHIVED' : 'PROJECT_UNPUBLISHED',
      actorId: actor.id,
      actorRole: actor.role,
      actorName: actor.fullName,
      previousStatus,
      newStatus: deriveAdminProjectStatus(updated),
      notes: cleanReason,
    })

    return {
      ...updated,
      adminStatus: deriveAdminProjectStatus(updated),
      technologies: updated.technologyStack.map((t) => t.name),
    }
  }

  async readAdminPreviewAsset(actor: AuthUser, fileId: string) {
    this.assertAdmin(actor)
    const record = await ActivitySubmissionRepository.findFileRecordByFileId(fileId)
    if (!record || record.sourceKind !== 'ADMIN_REPOSITORY_ASSET') {
      throw httpError(404, 'ASSET_NOT_FOUND', 'Requested repository image asset was not found.')
    }
    const buffer = await readPrivateEvidenceFile(record.storageKey)
    return { record, buffer }
  }

  async readRepositoryAsset(
    projectId: string,
    fileId: string,
    actor?: AuthUser | null
  ) {
    const project = await ProjectRepository.findById(projectId)
    if (!project) {
      throw httpError(404, 'PROJECT_NOT_FOUND', 'Project record was not found.')
    }

    const status = deriveAdminProjectStatus(project)
    const isAdmin = actor?.role === 'admin'

    if (!isAdmin) {
      if (status !== 'PUBLISHED') {
        throw httpError(403, 'FORBIDDEN', 'Asset is accessible only while the project is actively published.')
      }
      if (project.visibility === 'AUTHENTICATED_ONLY' && !actor) {
        throw httpError(401, 'UNAUTHORIZED', 'Authentication is required to access this campus repository image.')
      }
    }

    if (!project.publishedAssetFileIds || !project.publishedAssetFileIds.includes(fileId)) {
      throw httpError(403, 'FORBIDDEN', 'Requested image asset is not authorized for this project.')
    }

    const record = await ActivitySubmissionRepository.findFileRecordByFileId(fileId)
    if (!record) {
      throw httpError(404, 'ASSET_NOT_FOUND', 'Repository image file could not be found.')
    }
    const buffer = await readPrivateEvidenceFile(record.storageKey)
    return { record, buffer }
  }
}

export const adminProjectService = new AdminProjectService()
