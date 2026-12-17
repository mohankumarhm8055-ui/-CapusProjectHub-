import crypto from 'node:crypto'
import mongoose, { Document, Schema } from 'mongoose'
import { assertPersistenceAvailable, isMongoConnected } from '../../config/db.js'
import type {
  IEngineeringDecision,
  IModuleUnderstandingRecord,
  IProjectKnowledgePassport,
  IReproductionChallenge,
  IRequirementTraceabilityRecord,
} from './continuity.types.js'
import {
  ContinuityConflictError,
  validateEnvVariableKeys,
  validateSeparateChallengeOutcomes,
} from './continuity.validators.js'

const ACTIVE_CHALLENGE_STATUSES = new Set([
  'IN_PROGRESS',
  'MODIFICATION_PROPOSED',
  'SUBMITTED_FOR_REVIEW',
])

function toPlain<T>(doc: unknown): T {
  const record = doc as { toObject?: () => Record<string, unknown> }
  const raw =
    typeof record?.toObject === 'function'
      ? record.toObject()
      : { ...(doc as Record<string, unknown>) }
  delete raw._id
  delete raw.__v
  return raw as T
}

function buildMongoUpdateOp(payload: Record<string, unknown>): Record<string, unknown> {
  const $set: Record<string, unknown> = {}
  const $unset: Record<string, 1> = {}

  for (const [key, value] of Object.entries(payload)) {
    if (value === undefined) {
      $unset[key] = 1
    } else {
      $set[key] = value
    }
  }

  const op: Record<string, unknown> = {}
  if (Object.keys($set).length > 0) op.$set = $set
  if (Object.keys($unset).length > 0) op.$unset = $unset
  return op
}

function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// ============================================================================
// 1. RequirementTraceabilityRecord Schema & Repository
// ============================================================================

export interface IRequirementTraceabilityDoc extends Document, Omit<IRequirementTraceabilityRecord, 'id'> {
  id: string
}

const RequirementTraceabilitySchema = new Schema<IRequirementTraceabilityDoc>(
  {
    id: { type: String, required: true, unique: true },
    projectId: { type: String, required: true },
    objectiveKey: { type: String, required: true },
    objectiveText: { type: String, required: true },
    targetModule: { type: String, required: false },
    linkedTaskIds: { type: [String], default: [] },
    linkedSubmissionIds: { type: [String], default: [] },
    linkedEvidenceKeys: { type: [String], default: [] },
    testEvidenceNote: { type: String, required: false },
    demonstrationUrl: { type: String, required: false },
    deploymentEvidenceUrl: { type: String, required: false },
    coverageStatus: {
      type: String,
      enum: ['UNLINKED', 'PARTIAL', 'LINKED', 'FACULTY_VERIFIED', 'GAP_IDENTIFIED'],
      default: 'UNLINKED',
    },
    provenance: {
      type: String,
      enum: ['STUDENT_SUBMITTED', 'REPOSITORY_IMPORTED', 'AUTOMATICALLY_CHECKED', 'FACULTY_VERIFIED', 'AI_SUGGESTED'],
      default: 'STUDENT_SUBMITTED',
    },
    facultyVerificationStatus: {
      type: String,
      enum: ['PENDING', 'VERIFIED', 'NEEDS_CORRECTION'],
      default: 'PENDING',
    },
    facultyReviewNote: { type: String, required: false },
    reviewedByFacultyId: { type: String, required: false },
    reviewedByFacultyName: { type: String, required: false },
    reviewedAt: { type: String, required: false },
    updatedByUserId: { type: String, required: true },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { timestamps: false }
)

RequirementTraceabilitySchema.index({ projectId: 1, objectiveKey: 1 }, { unique: true })
RequirementTraceabilitySchema.index({ projectId: 1, coverageStatus: 1 })

export const MongoRequirementTraceabilityModel =
  mongoose.models.RequirementTraceability ||
  mongoose.model<IRequirementTraceabilityDoc>('RequirementTraceability', RequirementTraceabilitySchema)

export const inMemoryTraceabilityStore = new Map<string, IRequirementTraceabilityRecord>()

export const RequirementTraceabilityRepository = {
  async upsertByObjectiveKey(
    input: Omit<IRequirementTraceabilityRecord, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<IRequirementTraceabilityRecord> {
    const now = new Date().toISOString()
    if (isMongoConnected()) {
      const existing = await MongoRequirementTraceabilityModel.findOne({
        projectId: input.projectId,
        objectiveKey: input.objectiveKey,
      }).exec()

      const record: IRequirementTraceabilityRecord = {
        ...input,
        id: existing ? existing.id : input.id || `tr-${crypto.randomUUID()}`,
        createdAt: existing ? existing.createdAt : now,
        updatedAt: now,
      }

      const updated = await MongoRequirementTraceabilityModel.findOneAndUpdate(
        { projectId: input.projectId, objectiveKey: input.objectiveKey },
        buildMongoUpdateOp(record as unknown as Record<string, unknown>),
        { upsert: true, new: true, runValidators: true }
      ).exec()
      return toPlain<IRequirementTraceabilityRecord>(updated)
    }

    assertPersistenceAvailable('traceability persistence')
    const existing = Array.from(inMemoryTraceabilityStore.values()).find(
      (r) => r.projectId === input.projectId && r.objectiveKey === input.objectiveKey
    )
    const saved: IRequirementTraceabilityRecord = {
      ...input,
      id: existing ? existing.id : input.id || `tr-${crypto.randomUUID()}`,
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now,
    }
    inMemoryTraceabilityStore.set(saved.id, saved)
    return { ...saved }
  },

  async findById(id: string): Promise<IRequirementTraceabilityRecord | null> {
    if (isMongoConnected()) {
      const doc = await MongoRequirementTraceabilityModel.findOne({ id }).exec()
      return doc ? toPlain<IRequirementTraceabilityRecord>(doc) : null
    }
    assertPersistenceAvailable('traceability persistence')
    const item = inMemoryTraceabilityStore.get(id)
    return item ? { ...item } : null
  },

  async listByProject(projectId: string): Promise<IRequirementTraceabilityRecord[]> {
    if (isMongoConnected()) {
      const docs = await MongoRequirementTraceabilityModel.find({ projectId })
        .sort({ createdAt: 1 })
        .exec()
      return docs.map((d) => toPlain<IRequirementTraceabilityRecord>(d))
    }
    assertPersistenceAvailable('traceability persistence')
    return Array.from(inMemoryTraceabilityStore.values())
      .filter((r) => r.projectId === projectId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  },
}

// ============================================================================
// 2. EngineeringDecision (ADR) Schema & Repository
// ============================================================================

export interface IEngineeringDecisionDoc extends Document, Omit<IEngineeringDecision, 'id'> {
  id: string
}

const EngineeringDecisionSchema = new Schema<IEngineeringDecisionDoc>(
  {
    id: { type: String, required: true, unique: true },
    projectId: { type: String, required: true },
    decisionKey: { type: String, required: true },
    title: { type: String, required: true },
    problemContext: { type: String, required: true },
    alternativesConsidered: { type: [String], default: [] },
    selectedDecision: { type: String, required: true },
    rationale: { type: String, required: true },
    tradeOffs: { type: String, required: true },
    lessonsLearned: { type: String, default: '' },
    impactedModules: { type: [String], default: [] },
    provenance: {
      type: String,
      enum: ['STUDENT_SUBMITTED', 'REPOSITORY_IMPORTED', 'AUTOMATICALLY_CHECKED', 'FACULTY_VERIFIED', 'AI_SUGGESTED'],
      default: 'STUDENT_SUBMITTED',
    },
    reviewStatus: {
      type: String,
      enum: ['DRAFT', 'SUBMITTED', 'FACULTY_VERIFIED', 'CHANGES_REQUESTED'],
      default: 'DRAFT',
    },
    isPublicEligible: { type: Boolean, default: false },
    internalFacultyNotes: { type: String, required: false },
    reviewedByFacultyId: { type: String, required: false },
    reviewedByFacultyName: { type: String, required: false },
    reviewedAt: { type: String, required: false },
    createdByUserId: { type: String, required: true },
    createdByName: { type: String, required: true },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { timestamps: false }
)

EngineeringDecisionSchema.index({ projectId: 1, decisionKey: 1 }, { unique: true })
EngineeringDecisionSchema.index({ projectId: 1, reviewStatus: 1, createdAt: -1 })
EngineeringDecisionSchema.index({
  title: 'text',
  problemContext: 'text',
  selectedDecision: 'text',
  rationale: 'text',
  tradeOffs: 'text',
  lessonsLearned: 'text',
  impactedModules: 'text',
})

export const MongoEngineeringDecisionModel =
  mongoose.models.EngineeringDecision ||
  mongoose.model<IEngineeringDecisionDoc>('EngineeringDecision', EngineeringDecisionSchema)

export const inMemoryDecisionStore = new Map<string, IEngineeringDecision>()

export const EngineeringDecisionRepository = {
  async create(
    input: Omit<IEngineeringDecision, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<IEngineeringDecision> {
    const now = new Date().toISOString()
    const record: IEngineeringDecision = {
      ...input,
      id: input.id || `adr-${crypto.randomUUID()}`,
      createdAt: now,
      updatedAt: now,
    }

    if (isMongoConnected()) {
      const existingDup = await MongoEngineeringDecisionModel.findOne({
        projectId: record.projectId,
        decisionKey: record.decisionKey,
      }).exec()
      if (existingDup) {
        throw new ContinuityConflictError(
          `Engineering decision key "${input.decisionKey}" already exists for this project.`,
          'DUPLICATE_DECISION_KEY'
        )
      }
      try {
        const doc = await MongoEngineeringDecisionModel.create(record)
        return toPlain<IEngineeringDecision>(doc)
      } catch (err) {
        const code = (err as { code?: number })?.code
        if (code === 11000) {
          throw new ContinuityConflictError(
            `Engineering decision key "${input.decisionKey}" already exists for this project.`,
            'DUPLICATE_DECISION_KEY'
          )
        }
        throw err
      }
    }

    assertPersistenceAvailable('engineering decision persistence')
    const duplicate = Array.from(inMemoryDecisionStore.values()).find(
      (d) => d.projectId === record.projectId && d.decisionKey === record.decisionKey
    )
    if (duplicate) {
      throw new ContinuityConflictError(
        `Engineering decision key "${input.decisionKey}" already exists for this project.`,
        'DUPLICATE_DECISION_KEY'
      )
    }
    inMemoryDecisionStore.set(record.id, record)
    return { ...record }
  },

  async findById(id: string): Promise<IEngineeringDecision | null> {
    if (isMongoConnected()) {
      const doc = await MongoEngineeringDecisionModel.findOne({ id }).exec()
      return doc ? toPlain<IEngineeringDecision>(doc) : null
    }
    assertPersistenceAvailable('engineering decision persistence')
    const item = inMemoryDecisionStore.get(id)
    return item ? { ...item } : null
  },

  async update(
    id: string,
    updates: Partial<IEngineeringDecision>
  ): Promise<IEngineeringDecision | null> {
    const payload = { ...updates, updatedAt: new Date().toISOString() }
    if (isMongoConnected()) {
      const updated = await MongoEngineeringDecisionModel.findOneAndUpdate(
        { id },
        buildMongoUpdateOp(payload as Record<string, unknown>),
        { new: true, runValidators: true }
      ).exec()
      return updated ? toPlain<IEngineeringDecision>(updated) : null
    }

    assertPersistenceAvailable('engineering decision persistence')
    const existing = inMemoryDecisionStore.get(id)
    if (!existing) return null
    const merged = { ...existing, ...payload }
    inMemoryDecisionStore.set(id, merged)
    return { ...merged }
  },

  async listByProject(
    projectId: string,
    options?: { search?: string; reviewStatus?: IEngineeringDecision['reviewStatus'] }
  ): Promise<IEngineeringDecision[]> {
    const queryText = options?.search?.trim()
    if (isMongoConnected()) {
      const filter: Record<string, unknown> = { projectId }
      if (options?.reviewStatus) filter.reviewStatus = options.reviewStatus
      if (queryText) {
        const pattern = new RegExp(escapeRegExp(queryText), 'i')
        filter.$or = [
          { decisionKey: pattern },
          { title: pattern },
          { problemContext: pattern },
          { selectedDecision: pattern },
          { rationale: pattern },
          { tradeOffs: pattern },
          { lessonsLearned: pattern },
          { impactedModules: pattern },
        ]
      }
      const docs = await MongoEngineeringDecisionModel.find(filter)
        .sort({ createdAt: -1 })
        .exec()
      return docs.map((d) => toPlain<IEngineeringDecision>(d))
    }

    assertPersistenceAvailable('engineering decision persistence')
    const q = queryText?.toLowerCase()
    return Array.from(inMemoryDecisionStore.values())
      .filter((d) => {
        if (d.projectId !== projectId) return false
        if (options?.reviewStatus && d.reviewStatus !== options.reviewStatus) return false
        if (q) {
          const haystack = [
            d.decisionKey,
            d.title,
            d.problemContext,
            d.selectedDecision,
            d.rationale,
            d.tradeOffs,
            d.lessonsLearned,
            ...(d.impactedModules || []),
          ]
            .join('\n')
            .toLowerCase()
          if (!haystack.includes(q)) return false
        }
        return true
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  },
}

// ============================================================================
// 3. ProjectKnowledgePassport Schema & Repository
// ============================================================================

const PassportModuleSubSchema = new Schema(
  {
    moduleName: { type: String, required: true },
    responsibility: { type: String, required: true },
    dependencies: { type: [String], default: [] },
    entryPoints: { type: [String], default: [] },
  },
  { _id: false }
)

const PassportRunCommandSubSchema = new Schema(
  {
    label: { type: String, required: true },
    command: { type: String, required: true },
    workingDirectory: { type: String, required: false },
  },
  { _id: false }
)

const PassportVerificationCommandSubSchema = new Schema(
  {
    label: { type: String, required: true },
    command: { type: String, required: true },
    expectedOutcome: { type: String, required: true },
  },
  { _id: false }
)

export interface IProjectKnowledgePassportDoc
  extends Document,
    Omit<IProjectKnowledgePassport, 'id'> {
  id: string
}

const ProjectKnowledgePassportSchema = new Schema<IProjectKnowledgePassportDoc>(
  {
    id: { type: String, required: true, unique: true },
    projectId: { type: String, required: true, unique: true },
    architectureSummary: { type: String, default: '' },
    moduleInventory: { type: [PassportModuleSubSchema], default: [] },
    setupPrerequisites: { type: [String], default: [] },
    envVariableKeys: { type: [String], default: [] },
    runCommands: { type: [PassportRunCommandSubSchema], default: [] },
    verificationCommands: { type: [PassportVerificationCommandSubSchema], default: [] },
    knownLimitations: { type: [String], default: [] },
    continuationRoadmap: { type: [String], default: [] },
    sectionProvenance: {
      type: {
        architecture: { type: String, required: false },
        modules: { type: String, required: false },
        reproduction: { type: String, required: false },
        limitations: { type: String, required: false },
        roadmap: { type: String, required: false },
      },
      default: {},
      _id: false,
    },
    facultySignOffStatus: {
      type: String,
      enum: ['DRAFT', 'READY_FOR_REVIEW', 'FACULTY_VERIFIED', 'CHANGES_REQUESTED'],
      default: 'DRAFT',
    },
    internalFacultyRemarks: { type: String, required: false },
    verifiedByFacultyId: { type: String, required: false },
    verifiedByFacultyName: { type: String, required: false },
    verifiedAt: { type: String, required: false },
    lastUpdatedByUserId: { type: String, required: true },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { timestamps: false }
)

ProjectKnowledgePassportSchema.index({ facultySignOffStatus: 1 })

export const MongoProjectKnowledgePassportModel =
  mongoose.models.ProjectKnowledgePassport ||
  mongoose.model<IProjectKnowledgePassportDoc>(
    'ProjectKnowledgePassport',
    ProjectKnowledgePassportSchema
  )

export const inMemoryPassportStore = new Map<string, IProjectKnowledgePassport>()

export const KnowledgePassportRepository = {
  async upsertByProjectId(
    input: Omit<IProjectKnowledgePassport, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<IProjectKnowledgePassport> {
    const validatedEnvKeys = validateEnvVariableKeys(input.envVariableKeys || [])
    const now = new Date().toISOString()

    if (isMongoConnected()) {
      const existing = await MongoProjectKnowledgePassportModel.findOne({
        projectId: input.projectId,
      }).exec()

      const record: IProjectKnowledgePassport = {
        ...input,
        envVariableKeys: validatedEnvKeys,
        id: existing ? existing.id : input.id || `pass-${crypto.randomUUID()}`,
        createdAt: existing ? existing.createdAt : now,
        updatedAt: now,
      }

      const updated = await MongoProjectKnowledgePassportModel.findOneAndUpdate(
        { projectId: input.projectId },
        buildMongoUpdateOp(record as unknown as Record<string, unknown>),
        { upsert: true, new: true, runValidators: true }
      ).exec()
      return toPlain<IProjectKnowledgePassport>(updated)
    }

    assertPersistenceAvailable('knowledge passport persistence')
    const existing = Array.from(inMemoryPassportStore.values()).find(
      (p) => p.projectId === input.projectId
    )
    const saved: IProjectKnowledgePassport = {
      ...input,
      envVariableKeys: validatedEnvKeys,
      id: existing ? existing.id : input.id || `pass-${crypto.randomUUID()}`,
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now,
    }
    inMemoryPassportStore.set(saved.id, saved)
    return { ...saved }
  },

  async findByProjectId(projectId: string): Promise<IProjectKnowledgePassport | null> {
    if (isMongoConnected()) {
      const doc = await MongoProjectKnowledgePassportModel.findOne({ projectId }).exec()
      return doc ? toPlain<IProjectKnowledgePassport>(doc) : null
    }
    assertPersistenceAvailable('knowledge passport persistence')
    const item = Array.from(inMemoryPassportStore.values()).find((p) => p.projectId === projectId)
    return item ? { ...item } : null
  },
}

// ============================================================================
// 4. ModuleUnderstandingRecord Schema & Repository
// ============================================================================

export interface IModuleUnderstandingDoc
  extends Document,
    Omit<IModuleUnderstandingRecord, 'id'> {
  id: string
}

const ModuleUnderstandingSchema = new Schema<IModuleUnderstandingDoc>(
  {
    id: { type: String, required: true, unique: true },
    projectId: { type: String, required: true },
    studentId: { type: String, required: true },
    studentName: { type: String, required: true },
    moduleKey: { type: String, required: true },
    moduleName: { type: String, required: true },
    studentExplanation: { type: String, required: true },
    designChoicesAndEdgeCases: { type: String, required: true },
    walkthroughReference: { type: String, required: false },
    status: {
      type: String,
      enum: ['DRAFT', 'SUBMITTED', 'REVIEWED', 'NEEDS_CLARIFICATION'],
      default: 'DRAFT',
    },
    facultyFeedback: { type: String, required: false },
    facultyUnderstandingStatus: {
      type: String,
      enum: ['DEMONSTRATED', 'PARTIAL', 'NEEDS_FOLLOW_UP'],
      required: false,
    },
    reviewedByFacultyId: { type: String, required: false },
    reviewedByFacultyName: { type: String, required: false },
    reviewedAt: { type: String, required: false },
    submittedAt: { type: String, required: false },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { timestamps: false }
)

ModuleUnderstandingSchema.index(
  { projectId: 1, studentId: 1, moduleKey: 1 },
  { unique: true }
)
ModuleUnderstandingSchema.index({ projectId: 1, status: 1 })

export const MongoModuleUnderstandingModel =
  mongoose.models.ModuleUnderstandingRecord ||
  mongoose.model<IModuleUnderstandingDoc>('ModuleUnderstandingRecord', ModuleUnderstandingSchema)

export const inMemoryUnderstandingStore = new Map<string, IModuleUnderstandingRecord>()

export const ModuleUnderstandingRepository = {
  async upsertByStudentModule(
    input: Omit<IModuleUnderstandingRecord, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<IModuleUnderstandingRecord> {
    const now = new Date().toISOString()
    if (isMongoConnected()) {
      const existing = await MongoModuleUnderstandingModel.findOne({
        projectId: input.projectId,
        studentId: input.studentId,
        moduleKey: input.moduleKey,
      }).exec()

      const record: IModuleUnderstandingRecord = {
        ...input,
        id: existing ? existing.id : input.id || `modu-${crypto.randomUUID()}`,
        createdAt: existing ? existing.createdAt : now,
        updatedAt: now,
      }

      const updated = await MongoModuleUnderstandingModel.findOneAndUpdate(
        {
          projectId: input.projectId,
          studentId: input.studentId,
          moduleKey: input.moduleKey,
        },
        buildMongoUpdateOp(record as unknown as Record<string, unknown>),
        { upsert: true, new: true, runValidators: true }
      ).exec()
      return toPlain<IModuleUnderstandingRecord>(updated)
    }

    assertPersistenceAvailable('module understanding persistence')
    const existing = Array.from(inMemoryUnderstandingStore.values()).find(
      (r) =>
        r.projectId === input.projectId &&
        r.studentId === input.studentId &&
        r.moduleKey === input.moduleKey
    )
    const saved: IModuleUnderstandingRecord = {
      ...input,
      id: existing ? existing.id : input.id || `modu-${crypto.randomUUID()}`,
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now,
    }
    inMemoryUnderstandingStore.set(saved.id, saved)
    return { ...saved }
  },

  async findById(id: string): Promise<IModuleUnderstandingRecord | null> {
    if (isMongoConnected()) {
      const doc = await MongoModuleUnderstandingModel.findOne({ id }).exec()
      return doc ? toPlain<IModuleUnderstandingRecord>(doc) : null
    }
    assertPersistenceAvailable('module understanding persistence')
    const item = inMemoryUnderstandingStore.get(id)
    return item ? { ...item } : null
  },

  async update(
    id: string,
    updates: Partial<IModuleUnderstandingRecord>
  ): Promise<IModuleUnderstandingRecord | null> {
    const payload = { ...updates, updatedAt: new Date().toISOString() }
    if (isMongoConnected()) {
      const updated = await MongoModuleUnderstandingModel.findOneAndUpdate(
        { id },
        buildMongoUpdateOp(payload as Record<string, unknown>),
        { new: true, runValidators: true }
      ).exec()
      return updated ? toPlain<IModuleUnderstandingRecord>(updated) : null
    }
    assertPersistenceAvailable('module understanding persistence')
    const existing = inMemoryUnderstandingStore.get(id)
    if (!existing) return null
    const merged = { ...existing, ...payload }
    inMemoryUnderstandingStore.set(id, merged)
    return { ...merged }
  },

  async listByProject(projectId: string, studentId?: string): Promise<IModuleUnderstandingRecord[]> {
    if (isMongoConnected()) {
      const filter: Record<string, unknown> = { projectId }
      if (studentId) filter.studentId = studentId
      const docs = await MongoModuleUnderstandingModel.find(filter)
        .sort({ createdAt: 1 })
        .exec()
      return docs.map((d) => toPlain<IModuleUnderstandingRecord>(d))
    }
    assertPersistenceAvailable('module understanding persistence')
    return Array.from(inMemoryUnderstandingStore.values())
      .filter((r) => r.projectId === projectId && (!studentId || r.studentId === studentId))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  },
}

// ============================================================================
// 5. ReproductionChallenge Schema & Repository
// ============================================================================

const ReproductionStepSubSchema = new Schema(
  {
    stepKey: { type: String, required: true },
    category: {
      type: String,
      enum: [
        'ENVIRONMENT_SETUP',
        'CONFIGURATION',
        'APP_STARTUP',
        'TEST_EXECUTION',
        'APPROVED_MODIFICATION',
      ],
      required: true,
    },
    title: { type: String, required: true },
    outcome: {
      type: String,
      enum: ['PENDING', 'PASS', 'BLOCKED', 'FAIL'],
      required: true,
    },
    evidenceSummary: { type: String, required: true },
    blockerNote: { type: String, required: false },
    recordedByUserId: { type: String, required: true },
    recordedAt: { type: String, required: true },
  },
  { _id: false }
)

const ProposedModificationSubSchema = new Schema(
  {
    title: { type: String, required: true },
    specification: { type: String, required: true },
    approvalStatus: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED'],
      default: 'PENDING',
    },
    approvedByFacultyId: { type: String, required: false },
    approvedByFacultyName: { type: String, required: false },
    reviewNote: { type: String, required: false },
    reviewedAt: { type: String, required: false },
  },
  { _id: false }
)

const ReproductionContextNoteSubSchema = new Schema(
  {
    id: { type: String, required: true },
    authorId: { type: String, required: true },
    authorName: { type: String, required: true },
    roleLabel: {
      type: String,
      enum: ['ORIGINAL_PROJECT_GUIDE', 'SUPERVISOR', 'ADMIN'],
      required: true,
    },
    note: { type: String, required: true },
    createdAt: { type: String, required: true },
  },
  { _id: false }
)

export interface IReproductionChallengeDoc
  extends Document,
    Omit<IReproductionChallenge, 'id'> {
  id: string
}

const ReproductionChallengeSchema = new Schema<IReproductionChallengeDoc>(
  {
    id: { type: String, required: true, unique: true },
    targetProjectId: { type: String, required: true },
    targetProjectTitle: { type: String, required: true },
    originalProjectGuideId: { type: String, required: false },
    challengerTeamId: { type: String, required: true },
    challengerTeamName: { type: String, required: true },
    challengerOwnerId: { type: String, required: true },
    supervisingFacultyId: { type: String, required: false },
    supervisingFacultyName: { type: String, required: false },
    supervisorResolutionStatus: {
      type: String,
      enum: ['CHALLENGER_GUIDE_ASSIGNED', 'ADMIN_ASSIGNED', 'NEEDS_ADMIN_ASSIGNMENT'],
      required: true,
    },
    supervisorConflictReason: { type: String, required: false },
    adminAssignedSupervisor: { type: Boolean, default: false },
    status: {
      type: String,
      enum: [
        'IN_PROGRESS',
        'MODIFICATION_PROPOSED',
        'SUBMITTED_FOR_REVIEW',
        'VERIFIED',
        'NEEDS_REWORK',
        'FAILED',
      ],
      default: 'IN_PROGRESS',
    },
    reproductionOutcome: {
      type: String,
      enum: ['NOT_EVALUATED', 'REPRODUCED', 'PARTIALLY_REPRODUCED', 'FAILED_REPRODUCTION'],
      default: 'NOT_EVALUATED',
    },
    modificationOutcome: {
      type: String,
      enum: ['NOT_PROPOSED', 'NOT_ATTEMPTED', 'COMPLETED', 'PARTIAL', 'FAILED'],
      default: 'NOT_PROPOSED',
    },
    steps: { type: [ReproductionStepSubSchema], default: [] },
    proposedModification: { type: ProposedModificationSubSchema, required: false },
    technicalBlockers: { type: [String], default: [] },
    contextNotes: { type: [ReproductionContextNoteSubSchema], default: [] },
    honestSummary: { type: String, required: false },
    internalSupervisorNotes: { type: String, required: false },
    verifiedByFacultyId: { type: String, required: false },
    verifiedByFacultyName: { type: String, required: false },
    verifiedAt: { type: String, required: false },
    submittedAt: { type: String, required: false },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { timestamps: false }
)

ReproductionChallengeSchema.index({ targetProjectId: 1, status: 1 })
ReproductionChallengeSchema.index({ challengerTeamId: 1, createdAt: -1 })
ReproductionChallengeSchema.index({ supervisingFacultyId: 1, supervisorResolutionStatus: 1 })
ReproductionChallengeSchema.index(
  { targetProjectId: 1, challengerTeamId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ['IN_PROGRESS', 'MODIFICATION_PROPOSED', 'SUBMITTED_FOR_REVIEW'] },
    },
  }
)

export const MongoReproductionChallengeModel =
  mongoose.models.ReproductionChallenge ||
  mongoose.model<IReproductionChallengeDoc>('ReproductionChallenge', ReproductionChallengeSchema)

export const inMemoryReproductionStore = new Map<string, IReproductionChallenge>()

export const ReproductionChallengeRepository = {
  async create(
    input: Omit<IReproductionChallenge, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<IReproductionChallenge> {
    validateSeparateChallengeOutcomes(
      input.reproductionOutcome,
      input.modificationOutcome,
      Boolean(input.proposedModification)
    )

    const now = new Date().toISOString()
    const record: IReproductionChallenge = {
      ...input,
      id: input.id || `repro-${crypto.randomUUID()}`,
      createdAt: now,
      updatedAt: now,
    }

    if (isMongoConnected()) {
      const activeConflict = await MongoReproductionChallengeModel.findOne({
        targetProjectId: record.targetProjectId,
        challengerTeamId: record.challengerTeamId,
        status: { $in: Array.from(ACTIVE_CHALLENGE_STATUSES) },
      }).exec()
      if (activeConflict) {
        throw new ContinuityConflictError(
          'This challenger team already has an active reproduction challenge for the target project.',
          'ACTIVE_REPRODUCTION_CHALLENGE_EXISTS'
        )
      }

      try {
        const doc = await MongoReproductionChallengeModel.create(record)
        return toPlain<IReproductionChallenge>(doc)
      } catch (err) {
        const code = (err as { code?: number })?.code
        if (code === 11000) {
          throw new ContinuityConflictError(
            'This challenger team already has an active reproduction challenge for the target project.',
            'ACTIVE_REPRODUCTION_CHALLENGE_EXISTS'
          )
        }
        throw err
      }
    }

    assertPersistenceAvailable('reproduction challenge persistence')
    const activeConflict = Array.from(inMemoryReproductionStore.values()).find(
      (r) =>
        r.targetProjectId === record.targetProjectId &&
        r.challengerTeamId === record.challengerTeamId &&
        ACTIVE_CHALLENGE_STATUSES.has(r.status)
    )
    if (activeConflict) {
      throw new ContinuityConflictError(
        'This challenger team already has an active reproduction challenge for the target project.',
        'ACTIVE_REPRODUCTION_CHALLENGE_EXISTS'
      )
    }
    inMemoryReproductionStore.set(record.id, record)
    return { ...record }
  },

  async findById(id: string): Promise<IReproductionChallenge | null> {
    if (isMongoConnected()) {
      const doc = await MongoReproductionChallengeModel.findOne({ id }).exec()
      return doc ? toPlain<IReproductionChallenge>(doc) : null
    }
    assertPersistenceAvailable('reproduction challenge persistence')
    const item = inMemoryReproductionStore.get(id)
    return item ? { ...item } : null
  },

  async update(
    id: string,
    updates: Partial<IReproductionChallenge>
  ): Promise<IReproductionChallenge | null> {
    const existing = await this.findById(id)
    if (!existing) return null

    const nextReproductionOutcome = updates.reproductionOutcome ?? existing.reproductionOutcome
    const nextModificationOutcome = updates.modificationOutcome ?? existing.modificationOutcome
    const hasModification =
      updates.proposedModification !== undefined
        ? Boolean(updates.proposedModification)
        : Boolean(existing.proposedModification)

    validateSeparateChallengeOutcomes(
      nextReproductionOutcome,
      nextModificationOutcome,
      hasModification
    )

    const payload = { ...updates, updatedAt: new Date().toISOString() }
    if (isMongoConnected()) {
      const updated = await MongoReproductionChallengeModel.findOneAndUpdate(
        { id },
        buildMongoUpdateOp(payload as Record<string, unknown>),
        { new: true, runValidators: true }
      ).exec()
      return updated ? toPlain<IReproductionChallenge>(updated) : null
    }

    assertPersistenceAvailable('reproduction challenge persistence')
    const merged = { ...existing, ...payload }
    inMemoryReproductionStore.set(id, merged)
    return { ...merged }
  },

  async listByTargetProject(targetProjectId: string): Promise<IReproductionChallenge[]> {
    if (isMongoConnected()) {
      const docs = await MongoReproductionChallengeModel.find({ targetProjectId })
        .sort({ createdAt: -1 })
        .exec()
      return docs.map((d) => toPlain<IReproductionChallenge>(d))
    }
    assertPersistenceAvailable('reproduction challenge persistence')
    return Array.from(inMemoryReproductionStore.values())
      .filter((r) => r.targetProjectId === targetProjectId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  },

  async listByChallengerTeam(challengerTeamId: string): Promise<IReproductionChallenge[]> {
    if (isMongoConnected()) {
      const docs = await MongoReproductionChallengeModel.find({ challengerTeamId })
        .sort({ createdAt: -1 })
        .exec()
      return docs.map((d) => toPlain<IReproductionChallenge>(d))
    }
    assertPersistenceAvailable('reproduction challenge persistence')
    return Array.from(inMemoryReproductionStore.values())
      .filter((r) => r.challengerTeamId === challengerTeamId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  },

  async listBySupervisor(facultyId: string): Promise<IReproductionChallenge[]> {
    if (isMongoConnected()) {
      const docs = await MongoReproductionChallengeModel.find({ supervisingFacultyId: facultyId })
        .sort({ createdAt: -1 })
        .exec()
      return docs.map((d) => toPlain<IReproductionChallenge>(d))
    }
    assertPersistenceAvailable('reproduction challenge persistence')
    return Array.from(inMemoryReproductionStore.values())
      .filter((r) => r.supervisingFacultyId === facultyId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  },

  async listByChallengerTeams(challengerTeamIds: string[]): Promise<IReproductionChallenge[]> {
    const ids = Array.from(new Set(challengerTeamIds.filter(Boolean)))
    if (ids.length === 0) return []
    if (isMongoConnected()) {
      const docs = await MongoReproductionChallengeModel.find({ challengerTeamId: { $in: ids } })
        .sort({ createdAt: -1 })
        .exec()
      return docs.map((d) => toPlain<IReproductionChallenge>(d))
    }
    assertPersistenceAvailable('reproduction challenge persistence')
    const idSet = new Set(ids)
    return Array.from(inMemoryReproductionStore.values())
      .filter((r) => idSet.has(r.challengerTeamId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  },

  async listForFaculty(facultyId: string): Promise<IReproductionChallenge[]> {
    if (isMongoConnected()) {
      const docs = await MongoReproductionChallengeModel.find({
        $or: [{ supervisingFacultyId: facultyId }, { originalProjectGuideId: facultyId }],
      })
        .sort({ createdAt: -1 })
        .exec()
      return docs.map((d) => toPlain<IReproductionChallenge>(d))
    }
    assertPersistenceAvailable('reproduction challenge persistence')
    return Array.from(inMemoryReproductionStore.values())
      .filter(
        (r) => r.supervisingFacultyId === facultyId || r.originalProjectGuideId === facultyId
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  },

  async listAll(): Promise<IReproductionChallenge[]> {
    if (isMongoConnected()) {
      const docs = await MongoReproductionChallengeModel.find({}).sort({ createdAt: -1 }).exec()
      return docs.map((d) => toPlain<IReproductionChallenge>(d))
    }
    assertPersistenceAvailable('reproduction challenge persistence')
    return Array.from(inMemoryReproductionStore.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    )
  },
}

export interface IContinuityIndexInitResult {
  initialized: boolean
  collections: string[]
  verifiedIndexes: Record<string, string[]>
}

interface RawMongoIndexInfo {
  name?: string
  key?: Record<string, unknown>
  unique?: boolean
  partialFilterExpression?: Record<string, unknown>
}

function hasKeySpec(indexKey: Record<string, unknown> | undefined, expected: Record<string, unknown>): boolean {
  if (!indexKey) return false
  const expectedEntries = Object.entries(expected)
  const actualKeys = Object.keys(indexKey)
  if (actualKeys.length !== expectedEntries.length) return false
  return expectedEntries.every(([k, v]) => indexKey[k] === v)
}

/**
 * Safely creates continuity indexes using createIndexes() without calling syncIndexes()
 * (so unrelated existing indexes are never dropped) and explicitly verifies critical unique,
 * partial-unique, and text indexes exist in MongoDB. Throws on missing/failed indexes.
 */
export async function ensureContinuityIndexes(): Promise<IContinuityIndexInitResult> {
  if (!isMongoConnected()) {
    return {
      initialized: false,
      collections: [],
      verifiedIndexes: {},
    }
  }

  const checks: Array<{
    name: string
    model: mongoose.Model<any>
    verify: (indexes: RawMongoIndexInfo[]) => void
  }> = [
    {
      name: 'requirementtraceabilities',
      model: MongoRequirementTraceabilityModel,
      verify: (indexes) => {
        const hasIdUnique = indexes.some((i) => i.unique === true && hasKeySpec(i.key, { id: 1 }))
        const hasCompoundUnique = indexes.some(
          (i) => i.unique === true && hasKeySpec(i.key, { projectId: 1, objectiveKey: 1 })
        )
        if (!hasIdUnique || !hasCompoundUnique) {
          throw new Error(
            'Missing required unique indexes on requirementtraceabilities ({ id: 1 } and { projectId: 1, objectiveKey: 1 }).'
          )
        }
      },
    },
    {
      name: 'engineeringdecisions',
      model: MongoEngineeringDecisionModel,
      verify: (indexes) => {
        const hasIdUnique = indexes.some((i) => i.unique === true && hasKeySpec(i.key, { id: 1 }))
        const hasCompoundUnique = indexes.some(
          (i) => i.unique === true && hasKeySpec(i.key, { projectId: 1, decisionKey: 1 })
        )
        const hasTextIndex = indexes.some((i) => i.key?._fts === 'text')
        if (!hasIdUnique || !hasCompoundUnique || !hasTextIndex) {
          throw new Error(
            'Missing required indexes on engineeringdecisions (unique { id: 1 }, unique { projectId: 1, decisionKey: 1 }, or text index).'
          )
        }
      },
    },
    {
      name: 'projectknowledgepassports',
      model: MongoProjectKnowledgePassportModel,
      verify: (indexes) => {
        const hasIdUnique = indexes.some((i) => i.unique === true && hasKeySpec(i.key, { id: 1 }))
        const hasProjectUnique = indexes.some(
          (i) => i.unique === true && hasKeySpec(i.key, { projectId: 1 })
        )
        if (!hasIdUnique || !hasProjectUnique) {
          throw new Error(
            'Missing required unique indexes on projectknowledgepassports ({ id: 1 } and { projectId: 1 }).'
          )
        }
      },
    },
    {
      name: 'moduleunderstandingrecords',
      model: MongoModuleUnderstandingModel,
      verify: (indexes) => {
        const hasIdUnique = indexes.some((i) => i.unique === true && hasKeySpec(i.key, { id: 1 }))
        const hasStudentModuleUnique = indexes.some(
          (i) =>
            i.unique === true &&
            hasKeySpec(i.key, { projectId: 1, studentId: 1, moduleKey: 1 })
        )
        if (!hasIdUnique || !hasStudentModuleUnique) {
          throw new Error(
            'Missing required unique indexes on moduleunderstandingrecords ({ id: 1 } and { projectId: 1, studentId: 1, moduleKey: 1 }).'
          )
        }
      },
    },
    {
      name: 'reproductionchallenges',
      model: MongoReproductionChallengeModel,
      verify: (indexes) => {
        const hasIdUnique = indexes.some((i) => i.unique === true && hasKeySpec(i.key, { id: 1 }))
        const hasPartialUnique = indexes.some(
          (i) =>
            i.unique === true &&
            hasKeySpec(i.key, { targetProjectId: 1, challengerTeamId: 1 }) &&
            Boolean(i.partialFilterExpression)
        )
        if (!hasIdUnique || !hasPartialUnique) {
          throw new Error(
            'Missing required indexes on reproductionchallenges (unique { id: 1 } or partial unique { targetProjectId: 1, challengerTeamId: 1 }).'
          )
        }
      },
    },
  ]

  const verifiedIndexes: Record<string, string[]> = {}

  for (const check of checks) {
    await check.model.createIndexes()
    const indexes = (await check.model.collection.indexes()) as RawMongoIndexInfo[]
    check.verify(indexes)
    verifiedIndexes[check.name] = indexes
      .map((idx) => idx.name || JSON.stringify(idx.key))
      .filter(Boolean)
  }

  return {
    initialized: true,
    collections: checks.map((c) => c.name),
    verifiedIndexes,
  }
}
