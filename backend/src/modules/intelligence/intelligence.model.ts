import mongoose, { Schema, Document } from 'mongoose'
import { isMongoConnected, assertPersistenceAvailable } from '../../config/db.js'
import type {
  IEvidenceVerificationAttempt,
  IProjectEvidenceRecord,
  IProjectIntelligenceSnapshot,
  IProjectReadinessAssessment,
} from './intelligence.types.js'

const EVIDENCE_STATUSES = [
  'NOT_SUBMITTED',
  'PENDING',
  'VERIFIED',
  'NEEDS_REVIEW',
  'FAILED',
  'EXPIRED',
] as const

const EVIDENCE_CATEGORIES = [
  'SOURCE_CODE',
  'FRONTEND_DEPLOYMENT',
  'BACKEND_DEPLOYMENT',
  'DOCUMENTATION',
  'VISUAL',
] as const

const VERIFICATION_METHODS = [
  'NONE',
  'SYNTACTIC_URL',
  'GITHUB_API_INSPECTION',
  'HTTP_LIVE_PROBE',
  'HTTP_HEALTH_PROBE',
  'ARTIFACT_RECORD_CHECK',
  'FACULTY_MANUAL_REVIEW',
] as const

export interface ProjectEvidenceDocument
  extends Document,
    Omit<IProjectEvidenceRecord, 'id'> {
  _id: mongoose.Types.ObjectId
}

const ProjectEvidenceSchema = new Schema<ProjectEvidenceDocument>(
  {
    projectId: { type: String, required: true, index: true },
    category: { type: String, enum: EVIDENCE_CATEGORIES, required: true, index: true },
    evidenceKey: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    submittedValue: { type: String, trim: true },
    fileReference: { type: Schema.Types.Mixed },
    submittingUserId: { type: String, required: true },
    submittingUserName: { type: String, required: true },
    verificationStatus: {
      type: String,
      enum: EVIDENCE_STATUSES,
      default: 'NOT_SUBMITTED',
      index: true,
    },
    verificationMethod: {
      type: String,
      enum: VERIFICATION_METHODS,
      default: 'NONE',
    },
    verificationTimestamp: { type: Date },
    expiresAt: { type: Date },
    verificationDetails: {
      type: Schema.Types.Mixed,
      default: { summary: 'No verification executed yet.' },
    },
    reviewerInfo: { type: Schema.Types.Mixed },
    isApplicable: { type: Boolean, default: true },
    applicabilityNote: { type: String, trim: true },
  },
  { timestamps: true }
)

ProjectEvidenceSchema.index({ projectId: 1, category: 1, evidenceKey: 1 }, { unique: true })
ProjectEvidenceSchema.index({ projectId: 1, updatedAt: -1 })

export const MongoProjectEvidenceModel =
  mongoose.models.ProjectEvidenceRecord ||
  mongoose.model<ProjectEvidenceDocument>('ProjectEvidenceRecord', ProjectEvidenceSchema)

export interface VerificationAttemptDocument
  extends Document,
    Omit<IEvidenceVerificationAttempt, 'id'> {
  _id: mongoose.Types.ObjectId
}

const VerificationAttemptSchema = new Schema<VerificationAttemptDocument>(
  {
    projectId: { type: String, required: true, index: true },
    evidenceRecordId: { type: String, required: true, index: true },
    evidenceKey: { type: String, required: true },
    evidenceType: { type: String, enum: EVIDENCE_CATEGORIES, required: true },
    submittedValueOrFileRef: { type: String, required: true },
    verificationMethod: { type: String, enum: VERIFICATION_METHODS, required: true },
    verificationTimestamp: { type: Date, required: true, default: Date.now },
    verificationStatus: { type: String, enum: EVIDENCE_STATUSES, required: true },
    verificationDetails: { type: Schema.Types.Mixed, required: true },
    submittingUserId: { type: String, required: true },
    submittingUserName: { type: String, required: true },
    reviewerInfo: { type: Schema.Types.Mixed },
    ssrfBlockedReason: { type: String },
  },
  { timestamps: false }
)

VerificationAttemptSchema.index({ projectId: 1, verificationTimestamp: -1 })
VerificationAttemptSchema.index({ evidenceRecordId: 1, verificationTimestamp: -1 })

export const MongoVerificationAttemptModel =
  mongoose.models.EvidenceVerificationAttempt ||
  mongoose.model<VerificationAttemptDocument>(
    'EvidenceVerificationAttempt',
    VerificationAttemptSchema
  )

export interface IntelligenceSnapshotDocument
  extends Document,
    Omit<IProjectIntelligenceSnapshot, 'id'> {
  _id: mongoose.Types.ObjectId
}

const IntelligenceSnapshotSchema = new Schema<IntelligenceSnapshotDocument>(
  {
    projectId: { type: String, required: true, unique: true, index: true },
    findings: { type: [Schema.Types.Mixed] as any, default: [] },
    stageComparisons: { type: [Schema.Types.Mixed] as any, default: [] },
    summaryStats: { type: Schema.Types.Mixed, required: true },
    aiSummary: { type: Schema.Types.Mixed },
    analyzedByUserId: { type: String, required: true },
    analyzedAt: { type: Date, required: true, default: Date.now },
  },
  { timestamps: true }
)

export const MongoIntelligenceSnapshotModel =
  mongoose.models.ProjectIntelligenceSnapshot ||
  mongoose.model<IntelligenceSnapshotDocument>(
    'ProjectIntelligenceSnapshot',
    IntelligenceSnapshotSchema
  )

export interface ReadinessAssessmentDocument
  extends Document,
    Omit<IProjectReadinessAssessment, 'id'> {
  _id: mongoose.Types.ObjectId
}

const ReadinessAssessmentSchema = new Schema<ReadinessAssessmentDocument>(
  {
    projectId: { type: String, required: true, unique: true, index: true },
    readinessStatus: {
      type: String,
      enum: [
        'NOT_READY',
        'IN_PROGRESS',
        'NEEDS_REVIEW',
        'READY_FOR_FACULTY_REVIEW',
        'FACULTY_APPROVED',
      ],
      required: true,
      index: true,
    },
    explanation: { type: String, required: true },
    completedRequirements: { type: [Schema.Types.Mixed] as any, default: [] },
    missingRequirements: { type: [Schema.Types.Mixed] as any, default: [] },
    failedVerifications: { type: [Schema.Types.Mixed] as any, default: [] },
    facultyReviewRequired: { type: [Schema.Types.Mixed] as any, default: [] },
    allCriteria: { type: [Schema.Types.Mixed] as any, default: [] },
    assessedByUserId: { type: String, required: true },
    assessedAt: { type: Date, required: true, default: Date.now },
    facultyApprovedById: { type: String },
    facultyApprovedByName: { type: String },
    facultyApprovedAt: { type: Date },
    facultyApprovalNote: { type: String },
  },
  { timestamps: true }
)

export const MongoReadinessAssessmentModel =
  mongoose.models.ProjectReadinessAssessment ||
  mongoose.model<ReadinessAssessmentDocument>(
    'ProjectReadinessAssessment',
    ReadinessAssessmentSchema
  )

function toPlain<T>(doc: Document): T & { id: string } {
  const plain =
    typeof (doc as unknown as { toObject?: () => Record<string, any> }).toObject === 'function'
      ? (doc as unknown as { toObject: () => Record<string, any> }).toObject()
      : (doc as unknown as Record<string, any>)
  const { _id, __v, ...rest } = plain
  return {
    ...(rest as T),
    id: String(_id || doc._id),
  }
}

function buildMongoUpdateOp(payload: Record<string, any>): Record<string, any> {
  const $set: Record<string, any> = {}
  const $unset: Record<string, 1> = {}
  for (const [key, value] of Object.entries(payload)) {
    if (value === undefined) {
      $unset[key] = 1
    } else {
      $set[key] = value
    }
  }
  const op: Record<string, any> = {}
  if (Object.keys($set).length > 0) op.$set = $set
  if (Object.keys($unset).length > 0) op.$unset = $unset
  return op
}

export const inMemoryEvidenceStore: IProjectEvidenceRecord[] = []
export const inMemoryVerificationAttemptStore: IEvidenceVerificationAttempt[] = []
export const inMemoryIntelligenceSnapshotStore: IProjectIntelligenceSnapshot[] = []
export const inMemoryReadinessStore: IProjectReadinessAssessment[] = []

export const ProjectEvidenceRepository = {
  async listByProject(projectId: string): Promise<IProjectEvidenceRecord[]> {
    if (isMongoConnected()) {
      const docs = await MongoProjectEvidenceModel.find({ projectId }).sort({ category: 1, evidenceKey: 1 })
      return docs.map((d) => toPlain<IProjectEvidenceRecord>(d))
    }
    assertPersistenceAvailable('project evidence records')
    return inMemoryEvidenceStore
      .filter((r) => r.projectId === projectId)
      .sort((a, b) => a.category.localeCompare(b.category) || a.evidenceKey.localeCompare(b.evidenceKey))
  },

  async findById(id: string): Promise<IProjectEvidenceRecord | null> {
    if (isMongoConnected()) {
      if (!mongoose.Types.ObjectId.isValid(id)) return null
      const doc = await MongoProjectEvidenceModel.findById(id)
      return doc ? toPlain<IProjectEvidenceRecord>(doc) : null
    }
    assertPersistenceAvailable('project evidence records')
    return inMemoryEvidenceStore.find((r) => r.id === id) || null
  },

  async findByKey(
    projectId: string,
    category: IProjectEvidenceRecord['category'],
    evidenceKey: string
  ): Promise<IProjectEvidenceRecord | null> {
    if (isMongoConnected()) {
      const doc = await MongoProjectEvidenceModel.findOne({ projectId, category, evidenceKey })
      return doc ? toPlain<IProjectEvidenceRecord>(doc) : null
    }
    assertPersistenceAvailable('project evidence records')
    return (
      inMemoryEvidenceStore.find(
        (r) => r.projectId === projectId && r.category === category && r.evidenceKey === evidenceKey
      ) || null
    )
  },

  async upsertByKey(
    data: Omit<IProjectEvidenceRecord, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<IProjectEvidenceRecord> {
    if (isMongoConnected()) {
      const doc = await MongoProjectEvidenceModel.findOneAndUpdate(
        {
          projectId: data.projectId,
          category: data.category,
          evidenceKey: data.evidenceKey,
        },
        buildMongoUpdateOp(data),
        { upsert: true, new: true, setDefaultsOnInsert: true }
      )
      return toPlain<IProjectEvidenceRecord>(doc!)
    }
    assertPersistenceAvailable('project evidence records')
    const now = new Date()
    const idx = inMemoryEvidenceStore.findIndex(
      (r) =>
        r.projectId === data.projectId &&
        r.category === data.category &&
        r.evidenceKey === data.evidenceKey
    )
    if (idx !== -1) {
      inMemoryEvidenceStore[idx] = {
        ...inMemoryEvidenceStore[idx],
        ...data,
        updatedAt: now,
      }
      return inMemoryEvidenceStore[idx]
    }
    const created: IProjectEvidenceRecord = {
      ...data,
      id: `evd-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: now,
      updatedAt: now,
    }
    inMemoryEvidenceStore.push(created)
    return created
  },

  async updateById(
    id: string,
    updates: Partial<Omit<IProjectEvidenceRecord, 'id' | 'projectId'>>
  ): Promise<IProjectEvidenceRecord | null> {
    if (isMongoConnected()) {
      if (!mongoose.Types.ObjectId.isValid(id)) return null
      const doc = await MongoProjectEvidenceModel.findByIdAndUpdate(
        id,
        buildMongoUpdateOp(updates),
        { new: true }
      )
      return doc ? toPlain<IProjectEvidenceRecord>(doc) : null
    }
    assertPersistenceAvailable('project evidence records')
    const idx = inMemoryEvidenceStore.findIndex((r) => r.id === id)
    if (idx === -1) return null
    inMemoryEvidenceStore[idx] = {
      ...inMemoryEvidenceStore[idx],
      ...updates,
      updatedAt: new Date(),
    }
    return inMemoryEvidenceStore[idx]
  },
}

export const VerificationAttemptRepository = {
  async record(
    entry: Omit<IEvidenceVerificationAttempt, 'id'>
  ): Promise<IEvidenceVerificationAttempt> {
    if (isMongoConnected()) {
      const doc = await MongoVerificationAttemptModel.create(entry)
      return toPlain<IEvidenceVerificationAttempt>(doc)
    }
    assertPersistenceAvailable('verification attempt history')
    const created: IEvidenceVerificationAttempt = {
      ...entry,
      id: `vat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    }
    inMemoryVerificationAttemptStore.push(created)
    return created
  },

  async listByProject(projectId: string, limit = 40): Promise<IEvidenceVerificationAttempt[]> {
    if (isMongoConnected()) {
      const docs = await MongoVerificationAttemptModel.find({ projectId })
        .sort({ verificationTimestamp: -1 })
        .limit(limit)
      return docs.map((d) => toPlain<IEvidenceVerificationAttempt>(d))
    }
    assertPersistenceAvailable('verification attempt history')
    return inMemoryVerificationAttemptStore
      .filter((a) => a.projectId === projectId)
      .sort((a, b) => b.verificationTimestamp.getTime() - a.verificationTimestamp.getTime())
      .slice(0, limit)
  },
}

export const IntelligenceSnapshotRepository = {
  async findByProjectId(projectId: string): Promise<IProjectIntelligenceSnapshot | null> {
    if (isMongoConnected()) {
      const doc = await MongoIntelligenceSnapshotModel.findOne({ projectId })
      return doc ? toPlain<IProjectIntelligenceSnapshot>(doc) : null
    }
    assertPersistenceAvailable('project intelligence snapshots')
    return inMemoryIntelligenceSnapshotStore.find((s) => s.projectId === projectId) || null
  },

  async upsert(
    data: Omit<IProjectIntelligenceSnapshot, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<IProjectIntelligenceSnapshot> {
    if (isMongoConnected()) {
      const doc = await MongoIntelligenceSnapshotModel.findOneAndUpdate(
        { projectId: data.projectId },
        buildMongoUpdateOp(data),
        { upsert: true, new: true, setDefaultsOnInsert: true }
      )
      return toPlain<IProjectIntelligenceSnapshot>(doc!)
    }
    assertPersistenceAvailable('project intelligence snapshots')
    const now = new Date()
    const idx = inMemoryIntelligenceSnapshotStore.findIndex((s) => s.projectId === data.projectId)
    if (idx !== -1) {
      inMemoryIntelligenceSnapshotStore[idx] = {
        ...inMemoryIntelligenceSnapshotStore[idx],
        ...data,
        updatedAt: now,
      }
      return inMemoryIntelligenceSnapshotStore[idx]
    }
    const created: IProjectIntelligenceSnapshot = {
      ...data,
      id: `isnap-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: now,
      updatedAt: now,
    }
    inMemoryIntelligenceSnapshotStore.push(created)
    return created
  },
}

export const ReadinessAssessmentRepository = {
  async findByProjectId(projectId: string): Promise<IProjectReadinessAssessment | null> {
    if (isMongoConnected()) {
      const doc = await MongoReadinessAssessmentModel.findOne({ projectId })
      return doc ? toPlain<IProjectReadinessAssessment>(doc) : null
    }
    assertPersistenceAvailable('project readiness assessments')
    return inMemoryReadinessStore.find((r) => r.projectId === projectId) || null
  },

  async upsert(
    data: Omit<IProjectReadinessAssessment, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<IProjectReadinessAssessment> {
    if (isMongoConnected()) {
      const doc = await MongoReadinessAssessmentModel.findOneAndUpdate(
        { projectId: data.projectId },
        buildMongoUpdateOp(data),
        { upsert: true, new: true, setDefaultsOnInsert: true }
      )
      return toPlain<IProjectReadinessAssessment>(doc!)
    }
    assertPersistenceAvailable('project readiness assessments')
    const now = new Date()
    const idx = inMemoryReadinessStore.findIndex((r) => r.projectId === data.projectId)
    if (idx !== -1) {
      inMemoryReadinessStore[idx] = {
        ...inMemoryReadinessStore[idx],
        ...data,
        updatedAt: now,
      }
      return inMemoryReadinessStore[idx]
    }
    const created: IProjectReadinessAssessment = {
      ...data,
      id: `rdn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: now,
      updatedAt: now,
    }
    inMemoryReadinessStore.push(created)
    return created
  },
}
