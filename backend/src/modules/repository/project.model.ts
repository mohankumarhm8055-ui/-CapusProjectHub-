import mongoose, { Schema, Document } from 'mongoose'
import { isMongoConnected, assertPersistenceAvailable } from '../../config/db.js'

export type SourceType = 'ADMIN_IMPORTED_HISTORICAL' | 'STUDENT_SUBMISSION'

export type ReviewStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'CHANGES_REQUESTED'
  | 'APPROVED'
  | 'REJECTED'

export type VerificationStatus =
  | 'PENDING_VERIFICATION'
  | 'VERIFIED_HISTORICAL'
  | 'FACULTY_APPROVED'

export type RepositoryPublicationStatus =
  | 'NOT_PUBLISHED'
  | 'PUBLISHED'
  | 'UNPUBLISHED'
  | 'ARCHIVED'

export interface IProjectModule {
  name: string
  description: string
  features?: string[]
}

export interface ITechnologyItem {
  name: string
  category?: string
}

export interface ITeamMember {
  studentId?: string
  name: string
  role?: string
  department?: string
  email?: string
  isLeader?: boolean
  isAvailableForMentoring?: boolean
}

export interface IFacultyGuide {
  facultyId?: string
  name: string
  designation?: string
  department?: string
  officialEmail?: string
}

export interface IScreenshot {
  url: string
  caption?: string
}

export interface IReportDocument {
  title: string
  fileUrl: string
  fileType?: string
  verified?: boolean
  extractedText?: string
}

export interface IChangeRequest {
  requestedAt: Date
  requestedBy: string
  notes: string
}

export interface IRepositoryCommentReply {
  id: string
  userId: string
  userName: string
  userRole?: string
  content: string
  likesBy: string[]
  createdAt: Date
  updatedAt?: Date
}

export interface IRepositoryComment {
  id: string
  userId: string
  userName: string
  userRole?: string
  content: string
  likesBy: string[]
  replies: IRepositoryCommentReply[]
  createdAt: Date
  updatedAt?: Date
}

export type AcademicProjectStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'CHANGES_REQUESTED'
  | 'APPROVED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'REJECTED'

export type AcademicProjectType = 'MINI_PROJECT' | 'MAJOR_PROJECT'

export type RepositoryVisibility = 'PUBLIC' | 'AUTHENTICATED_ONLY'
export type ProjectOriginType = 'ADMIN_PUBLISHED' | 'HISTORICAL_ARCHIVE' | 'STUDENT_SUBMISSION'
export type LicenseVerificationStatus = 'VERIFIED' | 'UNVERIFIED_FLAGGED_FOR_REVIEW'
export type ExternalDemoStatus = 'AVAILABLE' | 'UNAVAILABLE'

export interface IExternalAttribution {
  isExternal: boolean
  originalAuthor: string
  originalAuthorHandle?: string
  sourcePlatform?: string
  sourceRepositoryName?: string
  licenseName?: string
  licenseStatus: LicenseVerificationStatus
  licenseNotes?: string
  attributionNotice?: string
  liveDemoStatus?: ExternalDemoStatus
  liveDemoNotes?: string
}

export interface IProject {
  id: string
  title: string
  subtitle?: string
  slug: string
  abstract: string
  projectType?: AcademicProjectType
  displayType?: string
  deploymentStatus?: string
  originType?: ProjectOriginType
  visibility?: RepositoryVisibility
  externalAttribution?: IExternalAttribution
  domain?: string
  expectedOutcomes?: string[]
  proposalId?: string
  academicStatus?: AcademicProjectStatus
  introduction?: string
  problemStatement: string
  objectives: string[]
  existingSystem?: string
  proposedSystem?: string
  solution?: string
  proposedSolution?: string
  scope?: string
  category?: string
  features: string[]
  modules: IProjectModule[]
  architecture?: {
    description?: string
    diagramUrl?: string
  }
  technologyStack: ITechnologyItem[]
  methodology?: string
  limitations?: string[]
  challenges?: string[]
  learningOutcomes?: string[]
  futureEnhancements?: string[]
  references?: string[]
  academicYear: string
  batch?: string
  semester?: string
  department: string
  collegeId: string
  teamId?: string
  teamMembers: ITeamMember[]
  facultyGuide: IFacultyGuide
  screenshots: IScreenshot[]
  reportDocuments: IReportDocument[]
  demoUrl?: string
  backendDeploymentUrl?: string
  githubUrl?: string
  documentationUrl?: string
  videoUrl?: string
  likedBy?: string[]
  bookmarkedBy?: string[]
  comments?: IRepositoryComment[]
  sourceType: SourceType
  reviewStatus: ReviewStatus
  verificationStatus: VerificationStatus
  publicationStatus?: RepositoryPublicationStatus
  sourceScheduleId?: string
  publishedBy?: string
  publishedAt?: Date
  unpublishedReason?: string
  publishedAssetFileIds?: string[]
  uploadedBy: string
  approvedBy?: string
  approvedAt?: Date
  rejectionReason?: string
  changeRequests?: IChangeRequest[]
  embedding?: number[]
  createdAt: Date
  updatedAt: Date
}

export interface ProjectDocument extends Document, Omit<IProject, 'id'> {
  _id: mongoose.Types.ObjectId
}

const ProjectSchema = new Schema<ProjectDocument>(
  {
    title: { type: String, required: true, trim: true, index: true },
    subtitle: { type: String, trim: true },
    slug: { type: String, required: true, trim: true, index: true },
    abstract: { type: String, required: true, trim: true },
    introduction: { type: String, trim: true },
    problemStatement: { type: String, required: true, trim: true },
    objectives: [{ type: String, trim: true }],
    existingSystem: { type: String, trim: true },
    proposedSystem: { type: String, trim: true },
    solution: { type: String, trim: true },
    proposedSolution: { type: String, trim: true },
    scope: { type: String, trim: true },
    category: { type: String, trim: true, index: true },
    projectType: { type: String, enum: ['MINI_PROJECT', 'MAJOR_PROJECT'], index: true },
    displayType: { type: String, trim: true },
    deploymentStatus: { type: String, trim: true },
    originType: {
      type: String,
      enum: ['ADMIN_PUBLISHED', 'HISTORICAL_ARCHIVE', 'STUDENT_SUBMISSION'],
      index: true,
    },
    visibility: {
      type: String,
      enum: ['PUBLIC', 'AUTHENTICATED_ONLY'],
      default: 'PUBLIC',
      index: true,
    },
    externalAttribution: {
      isExternal: { type: Boolean },
      originalAuthor: { type: String, trim: true },
      originalAuthorHandle: { type: String, trim: true },
      sourcePlatform: { type: String, trim: true },
      sourceRepositoryName: { type: String, trim: true },
      licenseName: { type: String, trim: true },
      licenseStatus: {
        type: String,
        enum: ['VERIFIED', 'UNVERIFIED_FLAGGED_FOR_REVIEW'],
      },
      licenseNotes: { type: String, trim: true },
      attributionNotice: { type: String, trim: true },
      liveDemoStatus: {
        type: String,
        enum: ['AVAILABLE', 'UNAVAILABLE'],
      },
      liveDemoNotes: { type: String, trim: true },
    },
    domain: { type: String, trim: true },
    expectedOutcomes: [{ type: String, trim: true }],
    proposalId: { type: String, index: true },
    academicStatus: {
      type: String,
      enum: ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'IN_PROGRESS', 'COMPLETED', 'REJECTED'],
      index: true,
    },
    features: [{ type: String, trim: true }],
    modules: [
      {
        name: { type: String, required: true },
        description: { type: String, required: true },
        features: [{ type: String }],
      },
    ],
    architecture: {
      description: { type: String },
      diagramUrl: { type: String },
    },
    technologyStack: [
      {
        name: { type: String, required: true },
        category: { type: String },
      },
    ],
    methodology: { type: String },
    limitations: [{ type: String }],
    challenges: [{ type: String }],
    learningOutcomes: [{ type: String }],
    futureEnhancements: [{ type: String }],
    references: [{ type: String }],
    academicYear: { type: String, required: true, index: true },
    batch: { type: String },
    semester: { type: String },
    department: { type: String, required: true, index: true },
    collegeId: { type: String, required: true, index: true, default: 'rvce-main' },
    teamId: { type: String },
    teamMembers: [
      {
        studentId: { type: String },
        name: { type: String, required: true },
        role: { type: String },
        department: { type: String },
        email: { type: String },
        isLeader: { type: Boolean, default: false },
        isAvailableForMentoring: { type: Boolean, default: false },
      },
    ],
    facultyGuide: {
      facultyId: { type: String, index: true },
      name: { type: String, required: true },
      designation: { type: String },
      department: { type: String },
      officialEmail: { type: String },
    },
    screenshots: [
      {
        url: { type: String, required: true },
        caption: { type: String },
      },
    ],
    reportDocuments: [
      {
        title: { type: String, required: true },
        fileUrl: { type: String, required: true },
        fileType: { type: String },
        verified: { type: Boolean, default: false },
        extractedText: { type: String },
      },
    ],
    demoUrl: { type: String },
    backendDeploymentUrl: { type: String },
    githubUrl: { type: String },
    documentationUrl: { type: String },
    videoUrl: { type: String },
    likedBy: { type: [String], default: [] },
    bookmarkedBy: { type: [String], default: [] },
    comments: { type: [Schema.Types.Mixed] as any, default: [] },
    sourceType: {
      type: String,
      enum: ['ADMIN_IMPORTED_HISTORICAL', 'STUDENT_SUBMISSION'],
      required: true,
      index: true,
    },
    reviewStatus: {
      type: String,
      enum: ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'REJECTED'],
      required: true,
      default: 'DRAFT',
      index: true,
    },
    verificationStatus: {
      type: String,
      enum: ['PENDING_VERIFICATION', 'VERIFIED_HISTORICAL', 'FACULTY_APPROVED'],
      required: true,
      default: 'PENDING_VERIFICATION',
      index: true,
    },
    publicationStatus: {
      type: String,
      enum: ['NOT_PUBLISHED', 'PUBLISHED', 'UNPUBLISHED', 'ARCHIVED'],
      index: true,
    },
    sourceScheduleId: { type: String, index: true },
    publishedBy: { type: String },
    publishedAt: { type: Date },
    unpublishedReason: { type: String },
    publishedAssetFileIds: [{ type: String }],
    uploadedBy: { type: String, required: true },
    approvedBy: { type: String },
    approvedAt: { type: Date },
    rejectionReason: { type: String },
    changeRequests: [
      {
        requestedAt: { type: Date, default: Date.now },
        requestedBy: { type: String, required: true },
        notes: { type: String, required: true },
      },
    ],
    embedding: [{ type: Number }],
  },
  {
    timestamps: true,
  }
)

// Compound and text indexes for fast search
ProjectSchema.index({ collegeId: 1, department: 1, academicYear: 1 })
ProjectSchema.index({ reviewStatus: 1, verificationStatus: 1 })
ProjectSchema.index(
  {
    title: 'text',
    abstract: 'text',
    problemStatement: 'text',
    features: 'text',
    'modules.name': 'text',
    'modules.description': 'text',
    'technologyStack.name': 'text',
  },
  {
    weights: {
      title: 10,
      features: 5,
      problemStatement: 4,
      abstract: 3,
      'technologyStack.name': 2,
    },
    name: 'ProjectTextIndex',
  }
)

export const MongoProjectModel = mongoose.model<ProjectDocument>('Project', ProjectSchema)

// In-Memory Repository Store
class InMemoryProjectStore {
  private items = new Map<string, IProject>()

  async create(data: Omit<IProject, 'id' | 'createdAt' | 'updatedAt'>): Promise<IProject> {
    const id = `proj-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`
    const now = new Date()
    const isAlreadyVerifiedPublic =
      data.sourceType === 'ADMIN_IMPORTED_HISTORICAL' ||
      data.verificationStatus === 'VERIFIED_HISTORICAL' ||
      (data.verificationStatus === 'FACULTY_APPROVED' && data.reviewStatus === 'APPROVED')
    const normalizedData =
      data.publicationStatus === undefined && !isAlreadyVerifiedPublic
        ? { ...data, publicationStatus: 'NOT_PUBLISHED' as const }
        : data
    const proj: IProject = {
      ...normalizedData,
      id,
      createdAt: now,
      updatedAt: now,
    }
    this.items.set(id, proj)
    return proj
  }

  async findById(id: string): Promise<IProject | null> {
    return this.items.get(id) || null
  }

  async find(filter: (p: IProject) => boolean): Promise<IProject[]> {
    return Array.from(this.items.values()).filter(filter)
  }

  async update(id: string, updates: Partial<IProject>): Promise<IProject | null> {
    const item = this.items.get(id)
    if (!item) return null
    const updated: IProject = {
      ...item,
      ...updates,
      updatedAt: new Date(),
    }
    this.items.set(id, updated)
    return updated
  }

  async delete(id: string): Promise<boolean> {
    return this.items.delete(id)
  }

  async count(): Promise<number> {
    return this.items.size
  }

  async clear(): Promise<void> {
    this.items.clear()
  }
}

export const inMemoryProjectStore = new InMemoryProjectStore()

export function mapProjectDoc(doc: any): IProject {
  return {
    id: doc._id ? doc._id.toString() : doc.id,
    title: doc.title,
    subtitle: doc.subtitle,
    slug: doc.slug,
    abstract: doc.abstract,
    introduction: doc.introduction,
    problemStatement: doc.problemStatement,
    objectives: doc.objectives || [],
    existingSystem: doc.existingSystem,
    proposedSystem: doc.proposedSystem,
    solution: doc.solution,
    proposedSolution: doc.proposedSolution || doc.solution || doc.proposedSystem,
    scope: doc.scope,
    category: doc.category,
    projectType: doc.projectType,
    displayType: doc.displayType,
    deploymentStatus: doc.deploymentStatus,
    originType: doc.originType,
    visibility: doc.visibility,
    externalAttribution:
      doc.externalAttribution && doc.externalAttribution.isExternal
        ? {
            isExternal: true,
            originalAuthor: doc.externalAttribution.originalAuthor,
            originalAuthorHandle: doc.externalAttribution.originalAuthorHandle,
            sourcePlatform: doc.externalAttribution.sourcePlatform,
            sourceRepositoryName: doc.externalAttribution.sourceRepositoryName,
            licenseName: doc.externalAttribution.licenseName,
            licenseStatus: doc.externalAttribution.licenseStatus || 'UNVERIFIED_FLAGGED_FOR_REVIEW',
            licenseNotes: doc.externalAttribution.licenseNotes,
            attributionNotice: doc.externalAttribution.attributionNotice,
            liveDemoStatus: doc.externalAttribution.liveDemoStatus,
            liveDemoNotes: doc.externalAttribution.liveDemoNotes,
          }
        : undefined,
    domain: doc.domain,
    expectedOutcomes: doc.expectedOutcomes || [],
    proposalId: doc.proposalId,
    academicStatus: doc.academicStatus,
    features: doc.features || [],
    modules: doc.modules || [],
    architecture: doc.architecture,
    technologyStack: doc.technologyStack || [],
    methodology: doc.methodology,
    limitations: doc.limitations || [],
    challenges: doc.challenges || [],
    learningOutcomes: doc.learningOutcomes || [],
    futureEnhancements: doc.futureEnhancements || [],
    references: doc.references || [],
    academicYear: doc.academicYear,
    batch: doc.batch,
    semester: doc.semester,
    department: doc.department,
    collegeId: doc.collegeId,
    teamId: doc.teamId,
    teamMembers: doc.teamMembers || [],
    facultyGuide: doc.facultyGuide,
    screenshots: doc.screenshots || [],
    reportDocuments: doc.reportDocuments || [],
    demoUrl: doc.demoUrl,
    backendDeploymentUrl: doc.backendDeploymentUrl,
    githubUrl: doc.githubUrl,
    documentationUrl: doc.documentationUrl,
    videoUrl: doc.videoUrl,
    likedBy: doc.likedBy || [],
    bookmarkedBy: doc.bookmarkedBy || [],
    comments: doc.comments || [],
    sourceType: doc.sourceType,
    reviewStatus: doc.reviewStatus,
    verificationStatus: doc.verificationStatus,
    publicationStatus: doc.publicationStatus,
    sourceScheduleId: doc.sourceScheduleId,
    publishedBy: doc.publishedBy,
    publishedAt: doc.publishedAt,
    unpublishedReason: doc.unpublishedReason,
    publishedAssetFileIds: doc.publishedAssetFileIds || [],
    uploadedBy: doc.uploadedBy,
    approvedBy: doc.approvedBy,
    approvedAt: doc.approvedAt,
    rejectionReason: doc.rejectionReason,
    changeRequests: doc.changeRequests,
    embedding: doc.embedding,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  }
}

export const ProjectRepository = {
  async create(data: Omit<IProject, 'id' | 'createdAt' | 'updatedAt'>): Promise<IProject> {
    const isAlreadyVerifiedPublic =
      data.sourceType === 'ADMIN_IMPORTED_HISTORICAL' ||
      data.verificationStatus === 'VERIFIED_HISTORICAL' ||
      (data.verificationStatus === 'FACULTY_APPROVED' && data.reviewStatus === 'APPROVED')
    const normalizedData =
      data.publicationStatus === undefined && !isAlreadyVerifiedPublic
        ? { ...data, publicationStatus: 'NOT_PUBLISHED' as const }
        : data
    if (isMongoConnected()) {
      const doc = await MongoProjectModel.create(normalizedData)
      return mapProjectDoc(doc)
    }
    assertPersistenceAvailable('project repository')
    return inMemoryProjectStore.create(normalizedData)
  },

  async findById(id: string): Promise<IProject | null> {
    if (isMongoConnected()) {
      if (!mongoose.Types.ObjectId.isValid(id)) return null
      const doc = await MongoProjectModel.findById(id)
      if (!doc) return null
      return mapProjectDoc(doc)
    }
    assertPersistenceAvailable('project repository')
    return inMemoryProjectStore.findById(id)
  },

  async update(id: string, updates: Partial<IProject>): Promise<IProject | null> {
    if (isMongoConnected()) {
      if (!mongoose.Types.ObjectId.isValid(id)) return null
      const $set: Record<string, any> = { updatedAt: new Date() }
      const $unset: Record<string, 1> = {}
      for (const [k, v] of Object.entries(updates)) {
        if (k === 'id' || k === '_id') continue
        if (v === undefined) {
          $unset[k] = 1
        } else {
          $set[k] = v
        }
      }
      const updateOps: any = { $set }
      if (Object.keys($unset).length > 0) {
        updateOps.$unset = $unset
      }
      const doc = await MongoProjectModel.findByIdAndUpdate(id, updateOps, { new: true })
      if (!doc) return null
      return mapProjectDoc(doc)
    }
    assertPersistenceAvailable('project repository')
    return inMemoryProjectStore.update(id, updates)
  },

  async delete(id: string): Promise<boolean> {
    if (isMongoConnected()) {
      if (!mongoose.Types.ObjectId.isValid(id)) return false
      const res = await MongoProjectModel.findByIdAndDelete(id)
      return !!res
    }
    assertPersistenceAvailable('project repository')
    return inMemoryProjectStore.delete(id)
  },

  async getAllAccessible(
    collegeId?: string,
    options?: { includeRestrictedVisibility?: boolean }
  ): Promise<IProject[]> {
    const includeRestrictedVisibility = options?.includeRestrictedVisibility === true
    if (isMongoConnected()) {
      const filter: any = {
        publicationStatus: { $nin: ['NOT_PUBLISHED', 'UNPUBLISHED', 'ARCHIVED'] },
        $or: [
          { verificationStatus: 'VERIFIED_HISTORICAL' },
          { verificationStatus: 'FACULTY_APPROVED', reviewStatus: 'APPROVED' },
          { publicationStatus: 'PUBLISHED', reviewStatus: { $nin: ['DRAFT', 'REJECTED'] } },
        ],
      }
      if (!includeRestrictedVisibility) {
        filter.visibility = { $ne: 'AUTHENTICATED_ONLY' }
      }
      if (collegeId) filter.collegeId = collegeId
      const docs = await MongoProjectModel.find(filter).sort({ createdAt: -1 })
      return docs.map(mapProjectDoc)
    }
    assertPersistenceAvailable('project repository')
    return inMemoryProjectStore.find((p) => {
      const blocked =
        p.publicationStatus === 'NOT_PUBLISHED' ||
        p.publicationStatus === 'UNPUBLISHED' ||
        p.publicationStatus === 'ARCHIVED'
      const blockedByVisibility = !includeRestrictedVisibility && p.visibility === 'AUTHENTICATED_ONLY'
      const verified =
        !blocked &&
        !blockedByVisibility &&
        (p.verificationStatus === 'VERIFIED_HISTORICAL' ||
          (p.verificationStatus === 'FACULTY_APPROVED' && p.reviewStatus === 'APPROVED') ||
          (p.publicationStatus === 'PUBLISHED' &&
            p.reviewStatus !== 'DRAFT' &&
            p.reviewStatus !== 'REJECTED'))
      return verified && (!collegeId || p.collegeId === collegeId)
    })
  },

  async listAllForAdmin(collegeId?: string): Promise<IProject[]> {
    if (isMongoConnected()) {
      const filter: any = {}
      if (collegeId) filter.collegeId = collegeId
      const docs = await MongoProjectModel.find(filter).sort({ updatedAt: -1, createdAt: -1 })
      return docs.map(mapProjectDoc)
    }
    assertPersistenceAvailable('project repository')
    const all = await inMemoryProjectStore.find((p) => !collegeId || p.collegeId === collegeId)
    return all.sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime())
  },

  async listBookmarked(userId: string, collegeId?: string): Promise<IProject[]> {
    const all = await this.getAllAccessible(collegeId, { includeRestrictedVisibility: true })
    return all.filter((p) => (p.bookmarkedBy || []).includes(userId))
  },

  async listSchedulableDrafts(collegeId?: string): Promise<IProject[]> {
    const isEligible = (p: IProject): boolean => {
      if (p.sourceType === 'ADMIN_IMPORTED_HISTORICAL') return false
      if (p.verificationStatus === 'VERIFIED_HISTORICAL') return false
      if (p.publicationStatus === 'PUBLISHED' || p.publicationStatus === 'ARCHIVED') return false
      if (
        p.verificationStatus === 'FACULTY_APPROVED' &&
        p.reviewStatus === 'APPROVED' &&
        p.publicationStatus !== 'NOT_PUBLISHED' &&
        p.publicationStatus !== 'UNPUBLISHED'
      ) {
        return false
      }
      return true
    }

    if (isMongoConnected()) {
      const filter: any = {
        sourceType: { $ne: 'ADMIN_IMPORTED_HISTORICAL' },
        verificationStatus: { $ne: 'VERIFIED_HISTORICAL' },
        publicationStatus: { $nin: ['PUBLISHED', 'ARCHIVED'] },
      }
      if (collegeId) filter.collegeId = collegeId
      const docs = await MongoProjectModel.find(filter).sort({ createdAt: -1 })
      return docs.map(mapProjectDoc).filter(isEligible)
    }
    assertPersistenceAvailable('project repository')
    return inMemoryProjectStore.find((p) => isEligible(p) && (!collegeId || p.collegeId === collegeId))
  },

  async listStudentProjects(studentId: string): Promise<IProject[]> {
    if (isMongoConnected()) {
      const docs = await MongoProjectModel.find({
        sourceType: 'STUDENT_SUBMISSION',
        $or: [{ uploadedBy: studentId }, { 'teamMembers.studentId': studentId }],
      }).sort({ updatedAt: -1 })
      return docs.map(mapProjectDoc)
    }
    assertPersistenceAvailable('project repository')
    return inMemoryProjectStore.find(
      (p) =>
        p.sourceType === 'STUDENT_SUBMISSION' &&
        (p.uploadedBy === studentId || p.teamMembers.some((m) => m.studentId === studentId))
    )
  },

  async listAllRegistrations(): Promise<IProject[]> {
    if (isMongoConnected()) {
      const docs = await MongoProjectModel.find({
        sourceType: 'STUDENT_SUBMISSION',
      }).sort({ updatedAt: -1 })
      return docs.map(mapProjectDoc)
    }
    assertPersistenceAvailable('project repository')
    return inMemoryProjectStore.find((p) => p.sourceType === 'STUDENT_SUBMISSION')
  },

  async findByTitleExact(title: string): Promise<IProject | null> {
    if (isMongoConnected()) {
      const doc = await MongoProjectModel.findOne({
        title: { $regex: new RegExp(`^${title.trim().replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')}$`, 'i') },
      })
      if (!doc) return null
      return mapProjectDoc(doc)
    }
    assertPersistenceAvailable('project repository')
    const target = title.trim().toLowerCase()
    const matches = await inMemoryProjectStore.find((p: IProject) => p.title.trim().toLowerCase() === target)
    return matches[0] || null
  },
}
