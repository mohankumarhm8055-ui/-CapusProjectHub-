import mongoose, { Schema, Document } from 'mongoose'
import { isMongoConnected, assertPersistenceAvailable } from '../../config/db.js'

export type AuditAction =
  | 'PROJECT_CREATED'
  | 'PROJECT_INGESTED'
  | 'ADMIN_PROJECT_UPDATED'
  | 'STATUS_UPDATED'
  | 'SUBMISSION_EDITED'
  | 'VERIFIED_HISTORICAL'
  | 'SUBMITTED_TO_FACULTY'
  | 'FACULTY_APPROVED'
  | 'FACULTY_REJECTED'
  | 'CHANGES_REQUESTED'
  | 'PROJECT_DELETED'
  | 'FINAL_COMPLETION_APPROVED'
  | 'PUBLICATION_DRAFT_SAVED'
  | 'PROJECT_PUBLISHED'
  | 'PROJECT_UNPUBLISHED'
  | 'PROJECT_ARCHIVED'
  | 'TEAM_CREATED'
  | 'TEAM_MEMBER_INVITED'
  | 'TEAM_INVITATION_RESPONDED'
  | 'TEAM_MEMBER_REMOVED'
  | 'GUIDE_ASSIGNED'
  | 'GUIDE_REASSIGNED'
  | 'SCHEDULE_INITIALIZED'
  | 'PROPOSAL_RESUBMITTED'
  | 'TASK_CREATED'
  | 'TASK_ASSIGNED'
  | 'TASK_STATUS_CHANGED'
  | 'TASK_BLOCKED'
  | 'TASK_COMPLETED'
  | 'TASK_COMMENTED'
  | 'MILESTONE_CONFIGURED'
  | 'DISCUSSION_CREATED'
  | 'DISCUSSION_REPLIED'
  | 'DEVELOPMENT_LINKS_UPDATED'
  | 'EVIDENCE_SUBMITTED'
  | 'EVIDENCE_VERIFIED'
  | 'EVIDENCE_REVIEWED'
  | 'INTELLIGENCE_ANALYZED'
  | 'READINESS_ASSESSED'
  | 'TRACEABILITY_UPDATED'
  | 'DECISION_CREATED'
  | 'DECISION_UPDATED'
  | 'DECISION_REVIEWED'
  | 'PASSPORT_UPDATED'
  | 'MODULE_UNDERSTANDING_SUBMITTED'
  | 'MODULE_UNDERSTANDING_REVIEWED'
  | 'REPRODUCTION_STARTED'
  | 'REPRODUCTION_STEP_RECORDED'
  | 'REPRODUCTION_MODIFICATION_PROPOSED'
  | 'REPRODUCTION_MODIFICATION_REVIEWED'
  | 'REPRODUCTION_SUBMITTED'
  | 'REPRODUCTION_REVIEWED'
  | 'REPRODUCTION_SUPERVISOR_ASSIGNED'

export interface IAuditLog {
  id?: string
  projectId: string
  action: AuditAction
  actorId: string
  actorRole: string
  actorName?: string
  previousStatus?: string
  newStatus?: string
  notes?: string
  timestamp: Date
}

export interface AuditLogDocument extends Document, Omit<IAuditLog, 'id'> {
  _id: mongoose.Types.ObjectId
}

const AuditLogSchema = new Schema<AuditLogDocument>(
  {
    projectId: { type: String, required: true, index: true },
    action: { type: String, required: true },
    actorId: { type: String, required: true },
    actorRole: { type: String, required: true },
    actorName: { type: String },
    previousStatus: { type: String },
    newStatus: { type: String },
    notes: { type: String },
    timestamp: { type: Date, default: Date.now },
  },
  {
    timestamps: false,
  }
)

AuditLogSchema.index({ projectId: 1, timestamp: -1 })

export const MongoAuditLogModel = mongoose.model<AuditLogDocument>('AuditLog', AuditLogSchema)

class InMemoryAuditLogStore {
  private logs: IAuditLog[] = []

  async record(entry: IAuditLog): Promise<IAuditLog> {
    const item = { ...entry, id: `audit-${Date.now()}-${Math.random().toString(36).substring(2, 6)}` }
    this.logs.push(item)
    return item
  }

  async findByProject(projectId: string): Promise<IAuditLog[]> {
    return this.logs
      .filter((l) => l.projectId === projectId)
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
  }

  async clear(): Promise<void> {
    this.logs = []
  }
}

export const inMemoryAuditLogStore = new InMemoryAuditLogStore()

export const AuditLogRepository = {
  async record(entry: Omit<IAuditLog, 'id' | 'timestamp'> & { timestamp?: Date }): Promise<IAuditLog> {
    const timestamp = entry.timestamp || new Date()
    const logItem: IAuditLog = { ...entry, timestamp }

    if (isMongoConnected()) {
      const doc = await MongoAuditLogModel.create(logItem)
      return {
        ...logItem,
        id: doc._id.toString(),
      }
    }
    assertPersistenceAvailable()
    return inMemoryAuditLogStore.record(logItem)
  },

  async findByProject(projectId: string): Promise<IAuditLog[]> {
    if (isMongoConnected()) {
      const docs = await MongoAuditLogModel.find({ projectId }).sort({ timestamp: -1 })
      return docs.map((d) => ({
        id: d._id.toString(),
        projectId: d.projectId,
        action: d.action as AuditAction,
        actorId: d.actorId,
        actorRole: d.actorRole,
        actorName: d.actorName,
        previousStatus: d.previousStatus,
        newStatus: d.newStatus,
        notes: d.notes,
        timestamp: d.timestamp,
      }))
    }
    assertPersistenceAvailable()
    return inMemoryAuditLogStore.findByProject(projectId)
  },
}
