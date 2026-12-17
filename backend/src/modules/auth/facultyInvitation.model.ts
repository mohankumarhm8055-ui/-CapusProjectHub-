import mongoose, { Schema, Document } from 'mongoose'
import { isMongoConnected, assertPersistenceAvailable } from '../../config/db.js'

export type FacultyInvitationStatus = 'ACTIVE' | 'CONSUMED' | 'REVOKED' | 'EXPIRED'

export interface IFacultyInvitation {
  id: string
  tokenHash: string
  tokenPreview: string
  intendedEmail: string
  institutionName?: string
  department?: string
  authorizedRole: 'faculty'
  status: FacultyInvitationStatus
  expiresAt: Date
  consumedAt?: Date
  consumedByUserId?: string
  revokedAt?: Date
  revokedByAdminId?: string
  revocationReason?: string
  createdByAdminId: string
  createdByAdminName: string
  note?: string
  createdAt: Date
  updatedAt: Date
}

export interface IPublicFacultyInvitation {
  id: string
  tokenPreview: string
  intendedEmail: string
  institutionName?: string
  department?: string
  authorizedRole: 'faculty'
  status: FacultyInvitationStatus
  expiresAt: Date
  consumedAt?: Date
  consumedByUserId?: string
  revokedAt?: Date
  revocationReason?: string
  createdByAdminId: string
  createdByAdminName: string
  note?: string
  createdAt: Date
}

export function toPublicFacultyInvitation(inv: IFacultyInvitation): IPublicFacultyInvitation {
  const effectiveStatus: FacultyInvitationStatus =
    inv.status === 'ACTIVE' && inv.expiresAt.getTime() <= Date.now() ? 'EXPIRED' : inv.status
  return {
    id: inv.id,
    tokenPreview: inv.tokenPreview,
    intendedEmail: inv.intendedEmail,
    institutionName: inv.institutionName,
    department: inv.department,
    authorizedRole: inv.authorizedRole,
    status: effectiveStatus,
    expiresAt: inv.expiresAt,
    consumedAt: inv.consumedAt,
    consumedByUserId: inv.consumedByUserId,
    revokedAt: inv.revokedAt,
    revocationReason: inv.revocationReason,
    createdByAdminId: inv.createdByAdminId,
    createdByAdminName: inv.createdByAdminName,
    note: inv.note,
    createdAt: inv.createdAt,
  }
}

export interface FacultyInvitationDocument extends Document, Omit<IFacultyInvitation, 'id'> {}

const FacultyInvitationSchema = new Schema<FacultyInvitationDocument>(
  {
    tokenHash: { type: String, required: true, unique: true, index: true },
    tokenPreview: { type: String, required: true },
    intendedEmail: { type: String, required: true, lowercase: true, trim: true, index: true },
    institutionName: { type: String, trim: true },
    department: { type: String, trim: true },
    authorizedRole: { type: String, enum: ['faculty'], required: true, default: 'faculty' },
    status: {
      type: String,
      enum: ['ACTIVE', 'CONSUMED', 'REVOKED', 'EXPIRED'],
      required: true,
      default: 'ACTIVE',
      index: true,
    },
    expiresAt: { type: Date, required: true, index: true },
    consumedAt: { type: Date },
    consumedByUserId: { type: String },
    revokedAt: { type: Date },
    revokedByAdminId: { type: String },
    revocationReason: { type: String, trim: true },
    createdByAdminId: { type: String, required: true },
    createdByAdminName: { type: String, required: true },
    note: { type: String, trim: true },
  },
  {
    timestamps: true,
    collection: 'faculty_invitations',
  }
)

export const MongoFacultyInvitationModel =
  mongoose.models.FacultyInvitation ||
  mongoose.model<FacultyInvitationDocument>('FacultyInvitation', FacultyInvitationSchema)

class InMemoryFacultyInvitationStore {
  private items = new Map<string, IFacultyInvitation>()

  async create(
    data: Omit<IFacultyInvitation, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<IFacultyInvitation> {
    const id = `finv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    const now = new Date()
    const item: IFacultyInvitation = {
      ...data,
      intendedEmail: data.intendedEmail.toLowerCase().trim(),
      id,
      createdAt: now,
      updatedAt: now,
    }
    this.items.set(id, item)
    return { ...item }
  }

  async findByTokenHash(tokenHash: string): Promise<IFacultyInvitation | null> {
    for (const item of this.items.values()) {
      if (item.tokenHash === tokenHash) return { ...item }
    }
    return null
  }

  async findById(id: string): Promise<IFacultyInvitation | null> {
    const item = this.items.get(id)
    return item ? { ...item } : null
  }

  async listAll(): Promise<IFacultyInvitation[]> {
    return Array.from(this.items.values())
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((item) => ({ ...item }))
  }

  async consumeActiveByTokenHash(
    tokenHash: string,
    consumedByUserId: string
  ): Promise<IFacultyInvitation | null> {
    const now = new Date()
    for (const [id, item] of this.items.entries()) {
      if (
        item.tokenHash === tokenHash &&
        item.status === 'ACTIVE' &&
        item.expiresAt.getTime() > now.getTime()
      ) {
        const updated: IFacultyInvitation = {
          ...item,
          status: 'CONSUMED',
          consumedAt: now,
          consumedByUserId,
          updatedAt: now,
        }
        this.items.set(id, updated)
        return { ...updated }
      }
    }
    return null
  }

  async updateById(
    id: string,
    updates: Partial<IFacultyInvitation>
  ): Promise<IFacultyInvitation | null> {
    const existing = this.items.get(id)
    if (!existing) return null
    const updated: IFacultyInvitation = {
      ...existing,
      ...updates,
      id,
      updatedAt: new Date(),
    }
    this.items.set(id, updated)
    return { ...updated }
  }

  clear() {
    this.items.clear()
  }
}

export const inMemoryFacultyInvitationStore = new InMemoryFacultyInvitationStore()

function mapInvitationDoc(doc: any): IFacultyInvitation {
  return {
    id: doc._id.toString(),
    tokenHash: doc.tokenHash,
    tokenPreview: doc.tokenPreview,
    intendedEmail: doc.intendedEmail,
    institutionName: doc.institutionName,
    department: doc.department,
    authorizedRole: doc.authorizedRole,
    status: doc.status,
    expiresAt: doc.expiresAt,
    consumedAt: doc.consumedAt,
    consumedByUserId: doc.consumedByUserId,
    revokedAt: doc.revokedAt,
    revokedByAdminId: doc.revokedByAdminId,
    revocationReason: doc.revocationReason,
    createdByAdminId: doc.createdByAdminId,
    createdByAdminName: doc.createdByAdminName,
    note: doc.note,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  }
}

export const FacultyInvitationRepository = {
  async create(
    data: Omit<IFacultyInvitation, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<IFacultyInvitation> {
    if (isMongoConnected()) {
      const doc = await MongoFacultyInvitationModel.create({
        ...data,
        intendedEmail: data.intendedEmail.toLowerCase().trim(),
      })
      return mapInvitationDoc(doc)
    }
    assertPersistenceAvailable('faculty invitations')
    return inMemoryFacultyInvitationStore.create(data)
  },

  async findByTokenHash(tokenHash: string): Promise<IFacultyInvitation | null> {
    if (isMongoConnected()) {
      const doc = await MongoFacultyInvitationModel.findOne({ tokenHash }).lean().exec()
      return doc ? mapInvitationDoc(doc) : null
    }
    assertPersistenceAvailable('faculty invitations')
    return inMemoryFacultyInvitationStore.findByTokenHash(tokenHash)
  },

  async findById(id: string): Promise<IFacultyInvitation | null> {
    if (isMongoConnected()) {
      if (!mongoose.Types.ObjectId.isValid(id)) return null
      const doc = await MongoFacultyInvitationModel.findById(id).lean().exec()
      return doc ? mapInvitationDoc(doc) : null
    }
    assertPersistenceAvailable('faculty invitations')
    return inMemoryFacultyInvitationStore.findById(id)
  },

  async listAll(): Promise<IFacultyInvitation[]> {
    if (isMongoConnected()) {
      const docs = await MongoFacultyInvitationModel.find({}).sort({ createdAt: -1 }).lean().exec()
      return docs.map(mapInvitationDoc)
    }
    assertPersistenceAvailable('faculty invitations')
    return inMemoryFacultyInvitationStore.listAll()
  },

  async consumeActiveByTokenHash(
    tokenHash: string,
    consumedByUserId: string
  ): Promise<IFacultyInvitation | null> {
    if (isMongoConnected()) {
      const now = new Date()
      const doc = await MongoFacultyInvitationModel.findOneAndUpdate(
        {
          tokenHash,
          status: 'ACTIVE',
          expiresAt: { $gt: now },
        },
        {
          $set: {
            status: 'CONSUMED',
            consumedAt: now,
            consumedByUserId,
          },
        },
        { new: true }
      )
        .lean()
        .exec()
      return doc ? mapInvitationDoc(doc) : null
    }
    assertPersistenceAvailable('faculty invitations')
    return inMemoryFacultyInvitationStore.consumeActiveByTokenHash(tokenHash, consumedByUserId)
  },

  async updateById(
    id: string,
    updates: Partial<IFacultyInvitation>
  ): Promise<IFacultyInvitation | null> {
    if (isMongoConnected()) {
      if (!mongoose.Types.ObjectId.isValid(id)) return null
      const doc = await MongoFacultyInvitationModel.findByIdAndUpdate(
        id,
        { $set: updates },
        { new: true }
      )
        .lean()
        .exec()
      return doc ? mapInvitationDoc(doc) : null
    }
    assertPersistenceAvailable('faculty invitations')
    return inMemoryFacultyInvitationStore.updateById(id, updates)
  },
}
