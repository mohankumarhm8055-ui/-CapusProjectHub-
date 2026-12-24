import { getApiBaseUrl, getApiHeaders, getAuthToken } from './sessionService'

const getBase = () => `${getApiBaseUrl()}/api/repository`

export type LicenseVerificationStatus = 'VERIFIED' | 'UNVERIFIED_FLAGGED_FOR_REVIEW'

export interface ExternalProjectAttribution {
  isExternal: boolean
  originalAuthor: string
  originalAuthorHandle?: string
  sourcePlatform?: string
  sourceRepositoryName?: string
  licenseName?: string
  licenseStatus: LicenseVerificationStatus
  licenseNotes?: string
  attributionNotice?: string
  liveDemoStatus?: 'AVAILABLE' | 'UNAVAILABLE'
  liveDemoNotes?: string
}

export interface RepositoryProject {
  id: string
  title: string
  subtitle?: string
  displayType?: string
  slug: string
  category?: string
  abstract: string
  problemStatement: string
  objectives?: string[]
  solution?: string
  proposedSolution?: string
  features: string[]
  modules?: Array<{ name: string; description: string; features?: string[] }>
  architecture?: { description?: string; diagramUrl?: string }
  technologyStack: Array<{ name: string; category?: string }>
  technologies?: string[]
  academicYear: string
  semester?: string
  department: string
  collegeId: string
  teamMembers: Array<{
    studentId?: string
    name: string
    role?: string
    department?: string
    isLeader?: boolean
    isAvailableForMentoring?: boolean
  }>
  facultyGuide: { name: string; designation?: string; department?: string; officialEmail?: string }
  screenshots?: Array<{ url: string; caption?: string }>
  reportDocuments?: Array<{ title: string; fileUrl: string; fileType?: string; verified?: boolean }>
  demoUrl?: string
  backendDeploymentUrl?: string
  githubUrl?: string
  documentationUrl?: string
  videoUrl?: string
  likesCount?: number
  bookmarksCount?: number
  commentsCount?: number
  isLiked?: boolean
  isBookmarked?: boolean
  comments?: Array<{
    id: string
    projectId: string
    userId: string
    userName: string
    userRole?: string
    content: string
    likesCount: number
    isLiked?: boolean
    createdAt: string
    updatedAt?: string
    replies?: Array<{
      id: string
      projectId: string
      parentCommentId?: string
      userId: string
      userName: string
      userRole?: string
      content: string
      likesCount: number
      isLiked?: boolean
      createdAt: string
      updatedAt?: string
    }>
  }>
  challenges?: string[]
  learningOutcomes?: string[]
  futureEnhancements?: string[]
  references?: string[]
  sourceType: 'ADMIN_IMPORTED_HISTORICAL' | 'STUDENT_SUBMISSION'
  originType?: 'ADMIN_PUBLISHED' | 'HISTORICAL_ARCHIVE' | 'STUDENT_SUBMISSION'
  visibility?: 'PUBLIC' | 'AUTHENTICATED_ONLY'
  externalAttribution?: ExternalProjectAttribution
  reviewStatus: 'DRAFT' | 'SUBMITTED' | 'UNDER_REVIEW' | 'CHANGES_REQUESTED' | 'APPROVED' | 'REJECTED'
  workflowStatus?: string
  verificationStatus: 'PENDING_VERIFICATION' | 'VERIFIED_HISTORICAL' | 'FACULTY_APPROVED'
  publicationStatus?: 'NOT_PUBLISHED' | 'PENDING_VERIFICATION' | 'PUBLISHED' | 'UNPUBLISHED' | 'ARCHIVED'
  publishedAssetFileIds?: string[]
  publishedAt?: string
  unpublishedReason?: string
  expectedOutcomes?: string[]
  rejectionReason?: string
  createdAt?: string
}

export type AdminProjectStatus = 'DRAFT' | 'PUBLISHED' | 'UNPUBLISHED' | 'ARCHIVED'

export interface AdminProjectRecord extends RepositoryProject {
  adminStatus: AdminProjectStatus
}

export interface AdminProjectsListResponse {
  counts: {
    total: number
    published: number
    draft: number
    unpublished: number
    archived: number
  }
  projects: AdminProjectRecord[]
}

export interface AdminProjectWritePayload {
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
  visibility: 'PUBLIC' | 'AUTHENTICATED_ONLY'
  statusAction?: 'DRAFT' | 'PUBLISHED'
  thumbnailFileId?: string
  removeThumbnail?: boolean
  mentorName?: string
  contributors?: string[]
  displayType?: string
  externalAttribution?: Partial<ExternalProjectAttribution>
  idempotencyKey?: string
}

export interface AdminUploadedAsset {
  fileId: string
  originalName: string
  mimeType: string
  sizeBytes: number
  previewUrl: string
}

export interface IdeaComparisonAnalysis {
  problemAddressed: string
  documentedSolution: string
  documentedFeatures: string[]
  technologiesUsed: string[]
  similaritiesWithIdea: string[]
  differencesWithIdea: string[]
  missingOrUnknownInformation: string[]
  improvementOpportunities: string[]
}

export interface IdeaMatchResult {
  classification: string
  overlapConfidence: number
  documentedFeatures: string[]
  pedagogicalCritique: string
  matchedProject: RepositoryProject
  matchedDimensions: {
    titleSimilarity: number
    conceptSimilarity: number
    matchingFeatures: string[]
    matchingTechnologies: string[]
  }
  sourceAttribution: {
    sourceType: string
    verificationStatus: string
    confirmedFromDocumentation: boolean
    missingDetails: string[]
  }
  analysis?: IdeaComparisonAnalysis
}

export interface IdeaComparisonResponse {
  proposedTitle: string
  summary: string
  matches: IdeaMatchResult[]
}

class RepositoryService {
  private getHeaders(): HeadersInit {
    return getApiHeaders()
  }

  async searchProjects(filters: {
    query?: string
    department?: string
    academicYear?: string
    technology?: string
    category?: string
    sourceType?: string
    verificationStatus?: string
    page?: number
    limit?: number
    naturalLanguage?: boolean
    sortBy?: 'latest' | 'mostLiked' | 'mostDiscussed'
    bookmarkedOnly?: boolean
    signal?: AbortSignal
  }): Promise<{
    projects: RepositoryProject[]
    totalCount: number
    currentPage: number
    totalPages: number
  }> {
    const params = new URLSearchParams()
    if (filters.query) params.append('query', filters.query)
    if (filters.department && filters.department !== 'All') params.append('department', filters.department)
    if (filters.academicYear && filters.academicYear !== 'All') params.append('academicYear', filters.academicYear)
    if (filters.technology && filters.technology !== 'All') params.append('technology', filters.technology)
    if (filters.category && filters.category !== 'All') params.append('category', filters.category)
    if (filters.sourceType && filters.sourceType !== 'All') params.append('sourceType', filters.sourceType)
    if (filters.verificationStatus && filters.verificationStatus !== 'All') params.append('verificationStatus', filters.verificationStatus)
    if (filters.page) params.append('page', String(filters.page))
    if (filters.limit) params.append('limit', String(filters.limit))
    if (filters.naturalLanguage) params.append('naturalLanguage', 'true')
    if (filters.sortBy) params.append('sortBy', filters.sortBy)
    if (filters.bookmarkedOnly) params.append('bookmarkedOnly', 'true')

    const isAuthed = Boolean(getAuthToken())
    const endpoint = isAuthed ? `${getBase()}/search` : `${getBase()}/public/search`
    const res = await fetch(`${endpoint}?${params.toString()}`, {
      headers: this.getHeaders(),
      signal: filters.signal,
    })
    if (!res.ok) {
      if (isAuthed && res.status === 401) {
        const pubRes = await fetch(`${getBase()}/public/search?${params.toString()}`, {
          signal: filters.signal,
        })
        if (pubRes.ok) {
          const pubJson = await parseJsonResponse<any>(pubRes, 'Public repository search')
          return {
            projects: pubJson.data || [],
            totalCount: pubJson.totalCount ?? (pubJson.data ? pubJson.data.length : 0),
            currentPage: pubJson.currentPage ?? 1,
            totalPages: pubJson.totalPages ?? 1,
          }
        }
        const pubErrJson = await parseJsonResponse<any>(pubRes, 'Public repository search')
        throw new Error(
          pubErrJson?.error?.message || `Failed to search repository projects (${pubRes.status})`
        )
      }
      const errJson = await parseJsonResponse<any>(res, 'Repository search')
      throw new Error(
        errJson?.error?.message || `Failed to search repository projects (${res.status})`
      )
    }
    const json = await parseJsonResponse<any>(res, 'Repository search')
    return {
      projects: json.data || [],
      totalCount: json.totalCount ?? (json.data ? json.data.length : 0),
      currentPage: json.currentPage ?? 1,
      totalPages: json.totalPages ?? 1,
    }
  }

  async getProjectById(id: string): Promise<RepositoryProject> {
    const isAuthed = Boolean(getAuthToken())
    const endpoint = isAuthed ? `${getBase()}/projects/${id}` : `${getBase()}/public/projects/${id}`
    const res = await fetch(endpoint, {
      headers: this.getHeaders(),
    })
    if (!res.ok) {
      if (isAuthed && res.status === 401) {
        const pubRes = await fetch(`${getBase()}/public/projects/${id}`)
        if (pubRes.ok) {
          const pubJson = await parseJsonResponse<any>(pubRes, 'Public project details')
          return pubJson.data
        }
        const pubErrJson = await parseJsonResponse<any>(pubRes, 'Public project details')
        throw new Error(
          pubErrJson?.error?.message || `Project not found or inaccessible (${pubRes.status})`
        )
      }
      const errJson = await parseJsonResponse<any>(res, 'Project details')
      throw new Error(errJson?.error?.message || `Project not found or inaccessible (${res.status})`)
    }
    const json = await parseJsonResponse<any>(res, 'Project details')
    return json.data
  }

  async compareIdea(data: {
    title: string
    description: string
    technologies?: string[]
  }): Promise<IdeaComparisonResponse> {
    const res = await fetch(`${getBase()}/compare`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(data),
    })
    if (!res.ok) {
      throw new Error(`Idea comparison failed (${res.status})`)
    }
    const json = await res.json()
    return json.data
  }

  async createStudentDraft(data: {
    title: string
    abstract: string
    problemStatement: string
    department: string
    academicYear: string
    technologyStack?: string[]
    objectives?: string[]
    features?: string[]
  }): Promise<RepositoryProject> {
    const res = await fetch(`${getBase()}/submissions/draft`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(data),
    })
    if (!res.ok) {
      throw new Error(`Failed to create draft (${res.status})`)
    }
    const json = await res.json()
    return json.data
  }

  async updateStudentSubmission(id: string, updates: any): Promise<RepositoryProject> {
    const res = await fetch(`${getBase()}/submissions/${id}`, {
      method: 'PUT',
      headers: this.getHeaders(),
      body: JSON.stringify(updates),
    })
    if (!res.ok) {
      throw new Error(`Failed to update submission (${res.status})`)
    }
    const json = await res.json()
    return json.data
  }

  async submitForReview(id: string): Promise<RepositoryProject> {
    const res = await fetch(`${getBase()}/submissions/${id}/submit`, {
      method: 'POST',
      headers: this.getHeaders(),
    })
    if (!res.ok) {
      throw new Error(`Failed to submit project (${res.status})`)
    }
    const json = await res.json()
    return json.data
  }

  async importCsv(csvContent: string): Promise<any> {
    const res = await fetch(`${getBase()}/admin/import/csv`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ csv: csvContent }),
    })
    const json = await res.json()
    return json
  }

  async uploadAdminThumbnail(file: File): Promise<AdminUploadedAsset> {
    const formData = new FormData()
    formData.append('image', file)
    const res = await fetch(`${getBase()}/admin/assets/image`, {
      method: 'POST',
      headers: getApiHeaders({}, false),
      body: formData,
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new Error(json?.error?.message || `Failed to upload image (${res.status})`)
    }
    return json.data
  }

  async adminListProjects(filters?: {
    search?: string
    status?: string
    category?: string
    origin?: string
  }): Promise<AdminProjectsListResponse> {
    const params = new URLSearchParams()
    if (filters?.search?.trim()) params.append('search', filters.search.trim())
    if (filters?.status && filters.status !== 'ALL') params.append('status', filters.status)
    if (filters?.category && filters.category !== 'ALL') params.append('category', filters.category)
    if (filters?.origin && filters.origin !== 'ALL') params.append('origin', filters.origin)

    const qs = params.toString()
    const res = await fetch(`${getBase()}/admin/projects${qs ? `?${qs}` : ''}`, {
      headers: this.getHeaders(),
    })
    const json = await parseJsonResponse<any>(res, 'Load admin repository projects')
    if (!res.ok) {
      throw new Error(json?.error?.message || `Failed to load admin repository projects (${res.status})`)
    }
    return json.data
  }

  async adminGetProject(projectId: string): Promise<AdminProjectRecord> {
    const res = await fetch(`${getBase()}/admin/projects/${projectId}`, {
      headers: this.getHeaders(),
    })
    const json = await parseJsonResponse<any>(res, 'Fetch admin project details')
    if (!res.ok) {
      throw new Error(json?.error?.message || `Failed to fetch project details (${res.status})`)
    }
    return json.data
  }

  async adminCreateProject(payload: AdminProjectWritePayload): Promise<AdminProjectRecord> {
    const res = await fetch(`${getBase()}/admin/projects`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(payload),
    })
    const json = await parseJsonResponse<any>(res, 'Create admin project')
    if (!res.ok) {
      throw new Error(json?.error?.message || `Failed to create project (${res.status})`)
    }
    return json.data
  }

  async adminUpdateProject(
    projectId: string,
    payload: AdminProjectWritePayload
  ): Promise<AdminProjectRecord> {
    const res = await fetch(`${getBase()}/admin/projects/${projectId}`, {
      method: 'PUT',
      headers: this.getHeaders(),
      body: JSON.stringify(payload),
    })
    const json = await parseJsonResponse<any>(res, 'Update admin project')
    if (!res.ok) {
      throw new Error(json?.error?.message || `Failed to update project (${res.status})`)
    }
    return json.data
  }

  async adminPublishProject(projectId: string, reason?: string): Promise<AdminProjectRecord> {
    const res = await fetch(`${getBase()}/admin/projects/${projectId}/publish`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ reason }),
    })
    const json = await parseJsonResponse<any>(res, 'Publish admin project')
    if (!res.ok) {
      throw new Error(json?.error?.message || `Failed to publish project (${res.status})`)
    }
    return json.data
  }

  async adminUnpublishProject(projectId: string, reason: string): Promise<AdminProjectRecord> {
    const res = await fetch(`${getBase()}/admin/projects/${projectId}/unpublish`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ reason }),
    })
    const json = await parseJsonResponse<any>(res, 'Unpublish admin project')
    if (!res.ok) {
      throw new Error(json?.error?.message || `Failed to unpublish project (${res.status})`)
    }
    return json.data
  }

  async adminArchiveProject(projectId: string, reason: string): Promise<AdminProjectRecord> {
    const res = await fetch(`${getBase()}/admin/projects/${projectId}/archive`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ reason }),
    })
    const json = await parseJsonResponse<any>(res, 'Archive admin project')
    if (!res.ok) {
      throw new Error(json?.error?.message || `Failed to archive project (${res.status})`)
    }
    return json.data
  }

  async toggleLike(projectId: string): Promise<{
    likesCount: number
    bookmarksCount: number
    commentsCount: number
    isLiked: boolean
    isBookmarked: boolean
  }> {
    const res = await fetch(`${getBase()}/projects/${projectId}/like`, {
      method: 'POST',
      headers: this.getHeaders(),
    })
    const json = await parseJsonResponse<any>(res, 'Update project like')
    if (!res.ok) {
      throw new Error(json?.error?.message || `Failed to update like (${res.status})`)
    }
    return json.data
  }

  async toggleBookmark(projectId: string): Promise<{
    likesCount: number
    bookmarksCount: number
    commentsCount: number
    isLiked: boolean
    isBookmarked: boolean
  }> {
    const res = await fetch(`${getBase()}/projects/${projectId}/bookmark`, {
      method: 'POST',
      headers: this.getHeaders(),
    })
    const json = await parseJsonResponse<any>(res, 'Update project bookmark')
    if (!res.ok) {
      throw new Error(json?.error?.message || `Failed to update bookmark (${res.status})`)
    }
    return json.data
  }

  async addComment(
    projectId: string,
    content: string,
    parentCommentId?: string
  ): Promise<{
    likesCount: number
    bookmarksCount: number
    commentsCount: number
    isLiked: boolean
    isBookmarked: boolean
    comments: NonNullable<RepositoryProject['comments']>
  }> {
    const res = await fetch(`${getBase()}/projects/${projectId}/comments`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ content, parentCommentId }),
    })
    const json = await parseJsonResponse<any>(res, 'Post comment')
    if (!res.ok) {
      throw new Error(json?.error?.message || `Failed to post comment (${res.status})`)
    }
    return json.data
  }

  async editComment(
    projectId: string,
    commentId: string,
    content: string
  ): Promise<{
    likesCount: number
    bookmarksCount: number
    commentsCount: number
    isLiked: boolean
    isBookmarked: boolean
    comments: NonNullable<RepositoryProject['comments']>
  }> {
    const res = await fetch(`${getBase()}/projects/${projectId}/comments/${commentId}`, {
      method: 'PATCH',
      headers: this.getHeaders(),
      body: JSON.stringify({ content }),
    })
    const json = await parseJsonResponse<any>(res, 'Edit comment')
    if (!res.ok) {
      throw new Error(json?.error?.message || `Failed to edit comment (${res.status})`)
    }
    return json.data
  }

  async deleteComment(
    projectId: string,
    commentId: string
  ): Promise<{
    likesCount: number
    bookmarksCount: number
    commentsCount: number
    isLiked: boolean
    isBookmarked: boolean
    comments: NonNullable<RepositoryProject['comments']>
  }> {
    const res = await fetch(`${getBase()}/projects/${projectId}/comments/${commentId}`, {
      method: 'DELETE',
      headers: this.getHeaders(),
    })
    const json = await parseJsonResponse<any>(res, 'Delete comment')
    if (!res.ok) {
      throw new Error(json?.error?.message || `Failed to delete comment (${res.status})`)
    }
    return json.data
  }

  async toggleCommentLike(
    projectId: string,
    commentId: string
  ): Promise<{
    likesCount: number
    bookmarksCount: number
    commentsCount: number
    isLiked: boolean
    isBookmarked: boolean
    comments: NonNullable<RepositoryProject['comments']>
  }> {
    const res = await fetch(`${getBase()}/projects/${projectId}/comments/${commentId}/like`, {
      method: 'POST',
      headers: this.getHeaders(),
    })
    const json = await parseJsonResponse<any>(res, 'Toggle comment like')
    if (!res.ok) {
      throw new Error(json?.error?.message || `Failed to toggle comment like (${res.status})`)
    }
    return json.data
  }
}

/**
 * Validates HTTP response content-type and ensures HTML error/SPA fallback pages fail cleanly
 * with an actionable message instead of triggering raw `Unexpected token '<'` JSON parse crashes.
 */
async function parseJsonResponse<T = any>(res: Response, actionLabel: string): Promise<T> {
  const contentType = (res.headers.get('content-type') || '').toLowerCase()
  const isJsonContentType =
    contentType.includes('application/json') || contentType.includes('+json')
  const isHtmlContentType =
    contentType.includes('text/html') || contentType.includes('application/xhtml+xml')

  if (
    isHtmlContentType ||
    (contentType && !isJsonContentType && !contentType.startsWith('text/plain'))
  ) {
    throw new Error(
      `${actionLabel}: backend returned ${contentType || 'non-JSON'} (HTTP ${res.status}) instead of JSON. Verify VITE_API_BASE_URL and API proxy routing.`
    )
  }

  const rawText = await res.text()
  const trimmed = rawText.trimStart()

  if (trimmed.startsWith('<')) {
    throw new Error(
      `${actionLabel}: backend returned HTML instead of JSON (HTTP ${res.status}). Verify VITE_API_BASE_URL and API proxy routing.`
    )
  }

  if (!trimmed) {
    if (!res.ok) {
      return {} as T
    }
    throw new Error(`${actionLabel}: backend returned an empty response (HTTP ${res.status}).`)
  }

  try {
    return JSON.parse(rawText) as T
  } catch {
    if (!res.ok && contentType && !isJsonContentType) {
      return {} as T
    }
    throw new Error(
      `${actionLabel}: invalid JSON payload from server (HTTP ${res.status}, content-type: ${contentType || 'unspecified'}).`
    )
  }
}

export const repositoryService = new RepositoryService()
