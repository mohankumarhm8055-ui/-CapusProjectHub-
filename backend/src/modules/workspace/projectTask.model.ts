import mongoose, { Schema, Document } from 'mongoose'
import { isMongoConnected, assertPersistenceAvailable } from '../../config/db.js'
import type { IProjectTask, TaskPriority, TaskStatus } from './workspace.types.js'

export interface ProjectTaskDocument extends Document, Omit<IProjectTask, 'id'> {
  _id: mongoose.Types.ObjectId
}

const TaskAcceptanceCriterionSchema = new Schema(
  {
    id: { type: String, required: true },
    text: { type: String, required: true },
    met: { type: Boolean, default: false },
  },
  { _id: false }
)

const TaskAttachmentLinkSchema = new Schema(
  {
    label: { type: String, required: true },
    url: { type: String, required: true },
  },
  { _id: false }
)

const TaskCommentSchema = new Schema(
  {
    id: { type: String, required: true },
    authorId: { type: String, required: true },
    authorName: { type: String, required: true },
    authorRole: { type: String, required: true },
    body: { type: String, required: true },
    isCorrectionRequest: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
)

const ProjectTaskSchema = new Schema<ProjectTaskDocument>(
  {
    projectId: { type: String, required: true, index: true },
    milestoneActivityId: { type: String, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: false, default: '' },
    assignedTo: { type: [String], default: [], index: true },
    createdBy: { type: String, required: true },
    priority: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
      default: 'MEDIUM',
    },
    status: {
      type: String,
      enum: ['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'BLOCKED', 'COMPLETED'],
      default: 'TODO',
      index: true,
    },
    blockedReason: { type: String },
    startDate: { type: String },
    dueDate: { type: String, index: true },
    estimatedHours: { type: Number },
    actualHours: { type: Number },
    completedAt: { type: Date },
    dependencies: { type: [String], default: [] },
    acceptanceCriteria: { type: [TaskAcceptanceCriterionSchema], default: [] },
    links: { type: [TaskAttachmentLinkSchema], default: [] },
    comments: { type: [TaskCommentSchema], default: [] },
  },
  { timestamps: true }
)

ProjectTaskSchema.index({ projectId: 1, status: 1 })

const MongoProjectTaskModel =
  mongoose.models.ProjectTask ||
  mongoose.model<ProjectTaskDocument>('ProjectTask', ProjectTaskSchema)

const inMemoryTaskStore: IProjectTask[] = []

function mapTask(doc: ProjectTaskDocument): IProjectTask {
  return {
    id: doc._id.toString(),
    projectId: doc.projectId,
    milestoneActivityId: doc.milestoneActivityId,
    title: doc.title,
    description: doc.description,
    assignedTo: doc.assignedTo || [],
    createdBy: doc.createdBy,
    priority: (doc.priority as TaskPriority) || 'MEDIUM',
    status: (doc.status as TaskStatus) || 'TODO',
    blockedReason: doc.blockedReason,
    startDate: doc.startDate,
    dueDate: doc.dueDate,
    estimatedHours: doc.estimatedHours,
    actualHours: doc.actualHours,
    completedAt: doc.completedAt,
    dependencies: doc.dependencies || [],
    acceptanceCriteria: (doc.acceptanceCriteria || []).map((c) => ({
      id: c.id,
      text: c.text,
      met: Boolean(c.met),
    })),
    links: (doc.links || []).map((l) => ({ label: l.label, url: l.url })),
    comments: (doc.comments || []).map((c) => ({
      id: c.id,
      authorId: c.authorId,
      authorName: c.authorName,
      authorRole: c.authorRole,
      body: c.body,
      isCorrectionRequest: Boolean(c.isCorrectionRequest),
      createdAt: c.createdAt,
    })),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  }
}

export const ProjectTaskRepository = {
  async create(data: Omit<IProjectTask, 'id' | 'createdAt' | 'updatedAt'>): Promise<IProjectTask> {
    if (isMongoConnected()) {
      const doc = await MongoProjectTaskModel.create(data)
      return mapTask(doc)
    }
    assertPersistenceAvailable('project tasks')
    const now = new Date()
    const created: IProjectTask = {
      ...data,
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: now,
      updatedAt: now,
    }
    inMemoryTaskStore.push(created)
    return created
  },

  async findById(taskId: string): Promise<IProjectTask | null> {
    if (isMongoConnected()) {
      if (!mongoose.Types.ObjectId.isValid(taskId)) return null
      const doc = await MongoProjectTaskModel.findById(taskId)
      return doc ? mapTask(doc) : null
    }
    assertPersistenceAvailable('project tasks')
    return inMemoryTaskStore.find((t) => t.id === taskId) || null
  },

  async listByProject(projectId: string): Promise<IProjectTask[]> {
    if (isMongoConnected()) {
      const docs = await MongoProjectTaskModel.find({ projectId }).sort({ createdAt: -1 }).limit(300)
      return docs.map(mapTask)
    }
    assertPersistenceAvailable('project tasks')
    return inMemoryTaskStore
      .filter((t) => t.projectId === projectId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
  },

  async update(taskId: string, patch: Partial<IProjectTask>): Promise<IProjectTask | null> {
    if (isMongoConnected()) {
      if (!mongoose.Types.ObjectId.isValid(taskId)) return null
      const doc = await MongoProjectTaskModel.findByIdAndUpdate(
        taskId,
        { $set: patch },
        { new: true }
      )
      return doc ? mapTask(doc) : null
    }
    assertPersistenceAvailable('project tasks')
    const idx = inMemoryTaskStore.findIndex((t) => t.id === taskId)
    if (idx === -1) return null
    inMemoryTaskStore[idx] = {
      ...inMemoryTaskStore[idx],
      ...patch,
      updatedAt: new Date(),
    }
    return inMemoryTaskStore[idx]
  },
}
