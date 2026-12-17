import mongoose, { Schema, Document } from 'mongoose'
import { isMongoConnected, assertPersistenceAvailable } from '../../config/db.js'
import type { IProjectTeam, ITeamMemberEntry } from './team.types.js'

const TeamMemberEntrySchema = new Schema<ITeamMemberEntry>(
  {
    studentId: { type: String, required: true },
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    usnOrEmployeeId: { type: String, trim: true },
    department: { type: String, trim: true },
    role: { type: String, enum: ['LEADER', 'MEMBER'], required: true, default: 'MEMBER' },
    invitationStatus: {
      type: String,
      enum: ['ACCEPTED', 'PENDING', 'REJECTED', 'REMOVED', 'LEFT'],
      required: true,
      default: 'PENDING',
    },
    invitedBy: { type: String },
    invitedAt: { type: Date },
    respondedAt: { type: Date },
  },
  { _id: false }
)

export interface ProjectTeamDocument extends Document, Omit<IProjectTeam, 'id'> {
  _id: mongoose.Types.ObjectId
}

const ProjectTeamSchema = new Schema<ProjectTeamDocument>(
  {
    name: { type: String, required: true, trim: true },
    projectId: { type: String, required: true },
    ownerId: { type: String, required: true, index: true },
    facultyGuideId: { type: String, index: true },
    facultyGuideName: { type: String, trim: true },
    maxMembers: { type: Number, required: true, default: 4, min: 1, max: 8 },
    status: {
      type: String,
      enum: ['ACTIVE', 'LOCKED', 'DISBANDED'],
      required: true,
      default: 'ACTIVE',
      index: true,
    },
    members: { type: [TeamMemberEntrySchema], default: [] },
  },
  { timestamps: true }
)

ProjectTeamSchema.index({ 'members.studentId': 1, status: 1 })
ProjectTeamSchema.index({ projectId: 1, status: 1 })
ProjectTeamSchema.index(
  { projectId: 1 },
  {
    unique: true,
    name: 'uniq_active_project_team',
    partialFilterExpression: { status: { $in: ['ACTIVE', 'LOCKED'] } },
  }
)

export const MongoProjectTeamModel =
  mongoose.models.ProjectTeam ||
  mongoose.model<ProjectTeamDocument>('ProjectTeam', ProjectTeamSchema)

function mapTeamDoc(doc: any): IProjectTeam {
  return {
    id: doc._id ? doc._id.toString() : doc.id,
    name: doc.name,
    projectId: doc.projectId,
    ownerId: doc.ownerId,
    facultyGuideId: doc.facultyGuideId,
    facultyGuideName: doc.facultyGuideName,
    maxMembers: doc.maxMembers ?? 4,
    status: doc.status,
    members: (doc.members || []).map((m: any) => ({
      studentId: m.studentId,
      fullName: m.fullName,
      email: m.email,
      usnOrEmployeeId: m.usnOrEmployeeId,
      department: m.department,
      role: m.role,
      invitationStatus: m.invitationStatus,
      invitedBy: m.invitedBy,
      invitedAt: m.invitedAt,
      respondedAt: m.respondedAt,
    })),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  }
}

export const inMemoryProjectTeamStore: IProjectTeam[] = []

export const ProjectTeamRepository = {
  async create(data: Omit<IProjectTeam, 'id' | 'createdAt' | 'updatedAt'>): Promise<IProjectTeam> {
    if (isMongoConnected()) {
      try {
        const doc = await MongoProjectTeamModel.create(data)
        return mapTeamDoc(doc)
      } catch (err) {
        if ((err as { code?: number } | null)?.code === 11000) {
          throw Object.assign(new Error('An active team already exists for this project.'), {
            statusCode: 409,
            code: 'TEAM_ALREADY_EXISTS',
          })
        }
        throw err
      }
    }
    assertPersistenceAvailable('project teams')
    const now = new Date()
    const created: IProjectTeam = {
      ...data,
      id: `team-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: now,
      updatedAt: now,
    }
    inMemoryProjectTeamStore.push(created)
    return JSON.parse(JSON.stringify(created))
  },

  async findById(id: string): Promise<IProjectTeam | null> {
    if (isMongoConnected()) {
      if (!mongoose.Types.ObjectId.isValid(id)) return null
      const doc = await MongoProjectTeamModel.findById(id).lean().exec()
      return doc ? mapTeamDoc(doc) : null
    }
    assertPersistenceAvailable('project teams')
    const found = inMemoryProjectTeamStore.find((t) => t.id === id)
    return found ? JSON.parse(JSON.stringify(found)) : null
  },

  async findByProjectId(projectId: string): Promise<IProjectTeam | null> {
    if (isMongoConnected()) {
      const doc = await MongoProjectTeamModel.findOne({
        projectId,
        status: { $ne: 'DISBANDED' },
      })
        .sort({ updatedAt: -1 })
        .lean()
        .exec()
      return doc ? mapTeamDoc(doc) : null
    }
    assertPersistenceAvailable('project teams')
    const found = inMemoryProjectTeamStore.find(
      (t) => t.projectId === projectId && t.status !== 'DISBANDED'
    )
    return found ? JSON.parse(JSON.stringify(found)) : null
  },

  async listForStudent(studentId: string): Promise<IProjectTeam[]> {
    if (isMongoConnected()) {
      const docs = await MongoProjectTeamModel.find({
        status: { $ne: 'DISBANDED' },
        $or: [{ ownerId: studentId }, { 'members.studentId': studentId }],
      })
        .sort({ updatedAt: -1 })
        .lean()
        .exec()
      return docs.map(mapTeamDoc)
    }
    assertPersistenceAvailable('project teams')
    return JSON.parse(
      JSON.stringify(
        inMemoryProjectTeamStore.filter(
          (t) =>
            t.status !== 'DISBANDED' &&
            (t.ownerId === studentId || t.members.some((m) => m.studentId === studentId))
        )
      )
    )
  },

  async listForFaculty(facultyId: string): Promise<IProjectTeam[]> {
    if (isMongoConnected()) {
      const docs = await MongoProjectTeamModel.find({
        facultyGuideId: facultyId,
        status: { $ne: 'DISBANDED' },
      })
        .sort({ updatedAt: -1 })
        .lean()
        .exec()
      return docs.map(mapTeamDoc)
    }
    assertPersistenceAvailable('project teams')
    return JSON.parse(
      JSON.stringify(
        inMemoryProjectTeamStore.filter(
          (t) => t.facultyGuideId === facultyId && t.status !== 'DISBANDED'
        )
      )
    )
  },

  async listAll(): Promise<IProjectTeam[]> {
    if (isMongoConnected()) {
      const docs = await MongoProjectTeamModel.find({}).sort({ updatedAt: -1 }).lean().exec()
      return docs.map(mapTeamDoc)
    }
    assertPersistenceAvailable('project teams')
    return JSON.parse(JSON.stringify(inMemoryProjectTeamStore))
  },

  async update(id: string, updates: Partial<IProjectTeam>): Promise<IProjectTeam | null> {
    if (isMongoConnected()) {
      if (!mongoose.Types.ObjectId.isValid(id)) return null
      const doc = await MongoProjectTeamModel.findByIdAndUpdate(
        id,
        { $set: updates },
        { new: true }
      )
        .lean()
        .exec()
      return doc ? mapTeamDoc(doc) : null
    }
    assertPersistenceAvailable('project teams')
    const idx = inMemoryProjectTeamStore.findIndex((t) => t.id === id)
    if (idx === -1) return null
    inMemoryProjectTeamStore[idx] = {
      ...inMemoryProjectTeamStore[idx],
      ...updates,
      updatedAt: new Date(),
    }
    return JSON.parse(JSON.stringify(inMemoryProjectTeamStore[idx]))
  },
}
