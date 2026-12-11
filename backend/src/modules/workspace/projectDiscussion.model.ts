import mongoose, { Schema, Document } from 'mongoose'
import { isMongoConnected, assertPersistenceAvailable } from '../../config/db.js'
import type { DiscussionThreadType, IProjectDiscussion } from './workspace.types.js'

export interface ProjectDiscussionDocument extends Document, Omit<IProjectDiscussion, 'id'> {
  _id: mongoose.Types.ObjectId
}

const DiscussionReplySchema = new Schema(
  {
    id: { type: String, required: true },
    authorId: { type: String, required: true },
    authorName: { type: String, required: true },
    authorRole: { type: String, required: true },
    body: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date },
  },
  { _id: false }
)

const ProjectDiscussionSchema = new Schema<ProjectDiscussionDocument>(
  {
    projectId: { type: String, required: true, index: true },
    threadType: {
      type: String,
      enum: ['GENERAL', 'QUESTION', 'FEEDBACK', 'ANNOUNCEMENT', 'TASK_THREAD', 'MILESTONE_THREAD'],
      default: 'GENERAL',
    },
    title: { type: String, required: true, trim: true },
    body: { type: String, required: true },
    taskId: { type: String, index: true },
    milestoneActivityId: { type: String, index: true },
    authorId: { type: String, required: true },
    authorName: { type: String, required: true },
    authorRole: { type: String, required: true },
    isPinned: { type: Boolean, default: false },
    readBy: { type: [String], default: [] },
    replies: { type: [DiscussionReplySchema], default: [] },
  },
  { timestamps: true }
)

ProjectDiscussionSchema.index({ projectId: 1, updatedAt: -1 })

const MongoProjectDiscussionModel =
  mongoose.models.ProjectDiscussion ||
  mongoose.model<ProjectDiscussionDocument>('ProjectDiscussion', ProjectDiscussionSchema)

const inMemoryDiscussionStore: IProjectDiscussion[] = []

function mapDiscussion(doc: ProjectDiscussionDocument): IProjectDiscussion {
  return {
    id: doc._id.toString(),
    projectId: doc.projectId,
    threadType: (doc.threadType as DiscussionThreadType) || 'GENERAL',
    title: doc.title,
    body: doc.body,
    taskId: doc.taskId,
    milestoneActivityId: doc.milestoneActivityId,
    authorId: doc.authorId,
    authorName: doc.authorName,
    authorRole: doc.authorRole,
    isPinned: Boolean(doc.isPinned),
    readBy: doc.readBy || [],
    replies: (doc.replies || []).map((r) => ({
      id: r.id,
      authorId: r.authorId,
      authorName: r.authorName,
      authorRole: r.authorRole,
      body: r.body,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    })),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  }
}

export const ProjectDiscussionRepository = {
  async create(
    data: Omit<IProjectDiscussion, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<IProjectDiscussion> {
    if (isMongoConnected()) {
      const doc = await MongoProjectDiscussionModel.create(data)
      return mapDiscussion(doc)
    }
    assertPersistenceAvailable('project discussions')
    const now = new Date()
    const created: IProjectDiscussion = {
      ...data,
      id: `disc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: now,
      updatedAt: now,
    }
    inMemoryDiscussionStore.push(created)
    return created
  },

  async findById(threadId: string): Promise<IProjectDiscussion | null> {
    if (isMongoConnected()) {
      if (!mongoose.Types.ObjectId.isValid(threadId)) return null
      const doc = await MongoProjectDiscussionModel.findById(threadId)
      return doc ? mapDiscussion(doc) : null
    }
    assertPersistenceAvailable('project discussions')
    return inMemoryDiscussionStore.find((d) => d.id === threadId) || null
  },

  async listByProject(projectId: string): Promise<IProjectDiscussion[]> {
    if (isMongoConnected()) {
      const docs = await MongoProjectDiscussionModel.find({ projectId })
        .sort({ isPinned: -1, updatedAt: -1 })
        .limit(200)
      return docs.map(mapDiscussion)
    }
    assertPersistenceAvailable('project discussions')
    return inMemoryDiscussionStore
      .filter((d) => d.projectId === projectId)
      .sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || b.updatedAt.getTime() - a.updatedAt.getTime())
  },

  async update(
    threadId: string,
    patch: Partial<IProjectDiscussion>
  ): Promise<IProjectDiscussion | null> {
    if (isMongoConnected()) {
      if (!mongoose.Types.ObjectId.isValid(threadId)) return null
      const doc = await MongoProjectDiscussionModel.findByIdAndUpdate(
        threadId,
        { $set: patch },
        { new: true }
      )
      return doc ? mapDiscussion(doc) : null
    }
    assertPersistenceAvailable('project discussions')
    const idx = inMemoryDiscussionStore.findIndex((d) => d.id === threadId)
    if (idx === -1) return null
    inMemoryDiscussionStore[idx] = {
      ...inMemoryDiscussionStore[idx],
      ...patch,
      updatedAt: new Date(),
    }
    return inMemoryDiscussionStore[idx]
  },
}
