import mongoose, { Schema, Document } from 'mongoose'
import { isMongoConnected, assertPersistenceAvailable } from '../../config/db.js'

export type UserRole = 'student' | 'faculty' | 'admin'
export type FacultyApprovalStatus = 'APPROVED' | 'PENDING_APPROVAL' | 'REJECTED'

export interface IProfileStatus {
  isComplete: boolean
  projectEligible: boolean
  completedCount: number
  totalCount: number
  percentage: number
  missingFields: string[]
}

export interface IUser {
  id: string
  email: string
  passwordHash: string
  role: UserRole
  fullName: string
  usnOrEmployeeId?: string
  usnNormalized?: string
  department?: string
  semesterOrDesignation?: string
  collegeName?: string
  academicYear?: string
  areasOfExpertise?: string[]
  approvalStatus?: FacultyApprovalStatus
  onboardingVersion?: number
  academicProfileCompleted?: boolean
  requestedReason?: string
  reviewedByAdminId?: string
  reviewedAt?: Date
  rejectionReason?: string
  invitedByAdminId?: string
  invitationId?: string
  isActive: boolean
  lastLoginAt?: Date
  createdAt: Date
  updatedAt: Date
}

export interface IPublicUser {
  id: string
  email: string
  role: UserRole
  fullName: string
  usnOrEmployeeId?: string
  department?: string
  semesterOrDesignation?: string
  collegeName?: string
  academicYear?: string
  areasOfExpertise?: string[]
  approvalStatus: FacultyApprovalStatus
  onboardingVersion?: number
  academicProfileCompleted: boolean
  profileStatus: IProfileStatus
  requestedReason?: string
  rejectionReason?: string
  isActive: boolean
  lastLoginAt?: Date
  createdAt: Date
}

export function normalizeStudentUsn(role: UserRole, usnOrEmployeeId?: string): string | undefined {
  if (role !== 'student') return undefined
  const clean = usnOrEmployeeId?.trim().replace(/[\s-]+/g, '')
  return clean ? clean.toUpperCase() : undefined
}

export function getEffectiveApprovalStatus(user: Pick<IUser, 'approvalStatus'>): FacultyApprovalStatus {
  return user.approvalStatus || 'APPROVED'
}

export function computeProfileStatus(user: IUser): IProfileStatus {
  if (user.role === 'student') {
    const checks: Array<[boolean, string]> = [
      [Boolean(user.collegeName?.trim()), 'collegeName'],
      [Boolean(user.department?.trim()), 'department'],
      [Boolean(user.usnOrEmployeeId?.trim()), 'usnOrEmployeeId'],
      [Boolean(user.semesterOrDesignation?.trim()), 'semesterOrDesignation'],
      [Boolean(user.academicYear?.trim()), 'academicYear'],
    ]
    const missingFields = checks.filter(([ok]) => !ok).map(([, field]) => field)
    const totalCount = checks.length
    const completedCount = totalCount - missingFields.length
    const isComplete = missingFields.length === 0
    const legacyCompatible = user.onboardingVersion !== 2 && user.academicProfileCompleted !== false
    return {
      isComplete,
      projectEligible: isComplete || legacyCompatible,
      completedCount,
      totalCount,
      percentage: Math.round((completedCount / totalCount) * 100),
      missingFields,
    }
  }

  if (user.role === 'faculty') {
    const checks: Array<[boolean, string]> = [
      [Boolean(user.department?.trim()), 'department'],
      [Boolean(user.collegeName?.trim()), 'collegeName'],
      [Boolean(user.usnOrEmployeeId?.trim()), 'usnOrEmployeeId'],
      [Boolean(user.semesterOrDesignation?.trim()), 'semesterOrDesignation'],
    ]
    const missingFields = checks.filter(([ok]) => !ok).map(([, field]) => field)
    const totalCount = checks.length
    const completedCount = totalCount - missingFields.length
    const isComplete = missingFields.length === 0
    return {
      isComplete,
      projectEligible: true,
      completedCount,
      totalCount,
      percentage: Math.round((completedCount / totalCount) * 100),
      missingFields,
    }
  }

  return {
    isComplete: true,
    projectEligible: true,
    completedCount: 1,
    totalCount: 1,
    percentage: 100,
    missingFields: [],
  }
}

export function toPublicUser(user: IUser): IPublicUser {
  const profileStatus = computeProfileStatus(user)
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    fullName: user.fullName,
    usnOrEmployeeId: user.usnOrEmployeeId,
    department: user.department,
    semesterOrDesignation: user.semesterOrDesignation,
    collegeName: user.collegeName,
    academicYear: user.academicYear,
    areasOfExpertise: user.areasOfExpertise,
    approvalStatus: getEffectiveApprovalStatus(user),
    onboardingVersion: user.onboardingVersion,
    academicProfileCompleted: profileStatus.isComplete,
    profileStatus,
    requestedReason: user.requestedReason,
    rejectionReason: user.rejectionReason,
    isActive: user.isActive,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  }
}

export function assertStudentProjectEligibility(user: IUser | null | undefined): void {
  if (!user || user.role !== 'student') return
  const status = computeProfileStatus(user)
  if (!status.projectEligible) {
    const err: any = new Error(
      'Please complete your academic profile (College, Department, USN, Semester, and Academic Year) before creating a project or joining a team.'
    )
    err.statusCode = 403
    err.code = 'ACADEMIC_PROFILE_INCOMPLETE'
    err.details = { missingFields: status.missingFields }
    throw err
  }
}

export interface UserDocument extends Document, Omit<IUser, 'id'> {}

const UserSchema = new Schema<UserDocument>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['student', 'faculty', 'admin'], required: true, default: 'student', index: true },
    fullName: { type: String, required: true, trim: true },
    usnOrEmployeeId: { type: String, trim: true },
    usnNormalized: { type: String, trim: true },
    department: { type: String, trim: true },
    semesterOrDesignation: { type: String, trim: true },
    collegeName: { type: String, trim: true },
    academicYear: { type: String, trim: true },
    areasOfExpertise: [{ type: String, trim: true }],
    approvalStatus: {
      type: String,
      enum: ['APPROVED', 'PENDING_APPROVAL', 'REJECTED'],
      index: true,
    },
    onboardingVersion: { type: Number },
    academicProfileCompleted: { type: Boolean },
    requestedReason: { type: String, trim: true },
    reviewedByAdminId: { type: String },
    reviewedAt: { type: Date },
    rejectionReason: { type: String, trim: true },
    invitedByAdminId: { type: String },
    invitationId: { type: String },
    isActive: { type: Boolean, default: true, index: true },
    lastLoginAt: { type: Date },
  },
  {
    timestamps: true,
    collection: 'users',
  }
)

UserSchema.index(
  { usnNormalized: 1 },
  {
    unique: true,
    name: 'uniq_student_usn_normalized',
    partialFilterExpression: {
      role: 'student',
      usnNormalized: { $type: 'string' },
    },
  }
)

export const MongoUserModel =
  mongoose.models.User || mongoose.model<UserDocument>('User', UserSchema)

export async function ensureUserIndexes(): Promise<void> {
  if (!isMongoConnected()) return
  await MongoUserModel.createIndexes()
}

function buildUsnConflictError(): Error {
  const err: any = new Error('This USN / Student ID is already registered to another student account.')
  err.statusCode = 409
  err.code = 'USN_ALREADY_EXISTS'
  return err
}

class InMemoryUserStore {
  private users = new Map<string, IUser>()

  async create(data: Omit<IUser, 'id' | 'createdAt' | 'updatedAt'>): Promise<IUser> {
    const email = data.email.toLowerCase().trim()
    const usnNormalized = normalizeStudentUsn(data.role, data.usnOrEmployeeId)
    for (const u of this.users.values()) {
      if (u.email === email) {
        const err: any = new Error('An account with this email already exists.')
        err.statusCode = 409
        err.code = 'EMAIL_ALREADY_EXISTS'
        throw err
      }
      if (usnNormalized && u.role === 'student' && (u.usnNormalized || normalizeStudentUsn(u.role, u.usnOrEmployeeId)) === usnNormalized) {
        throw buildUsnConflictError()
      }
    }
    const id = `usr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    const now = new Date()
    const user: IUser = {
      ...data,
      email,
      usnNormalized,
      id,
      createdAt: now,
      updatedAt: now,
    }
    this.users.set(id, user)
    return { ...user }
  }

  async findById(id: string): Promise<IUser | null> {
    const user = this.users.get(id)
    return user ? { ...user } : null
  }

  async findByEmail(email: string): Promise<IUser | null> {
    const normalized = email.toLowerCase().trim()
    for (const u of this.users.values()) {
      if (u.email === normalized) return { ...u }
    }
    return null
  }

  async findStudentByUsn(usn: string, excludeUserId?: string): Promise<IUser | null> {
    const usnNorm = normalizeStudentUsn('student', usn)
    if (!usnNorm) return null
    for (const u of this.users.values()) {
      if (u.id === excludeUserId) continue
      if (u.role === 'student' && (u.usnNormalized || normalizeStudentUsn(u.role, u.usnOrEmployeeId)) === usnNorm) {
        return { ...u }
      }
    }
    return null
  }

  async listAll(): Promise<IUser[]> {
    return Array.from(this.users.values()).map((u) => ({ ...u }))
  }

  async updateById(id: string, updates: Partial<IUser>): Promise<IUser | null> {
    const existing = this.users.get(id)
    if (!existing) return null
    const nextRole = updates.role || existing.role
    const nextUsn = updates.usnOrEmployeeId !== undefined ? updates.usnOrEmployeeId : existing.usnOrEmployeeId
    const usnNormalized = normalizeStudentUsn(nextRole, nextUsn)
    if (usnNormalized) {
      const dup = await this.findStudentByUsn(nextUsn || '', id)
      if (dup) throw buildUsnConflictError()
    }
    const updated: IUser = {
      ...existing,
      ...updates,
      usnNormalized: updates.usnOrEmployeeId !== undefined || updates.role !== undefined ? usnNormalized : existing.usnNormalized,
      id,
      updatedAt: new Date(),
    }
    this.users.set(id, updated)
    return { ...updated }
  }

  clear() {
    this.users.clear()
  }
}

export const inMemoryUserStore = new InMemoryUserStore()

function mapUserDoc(doc: any): IUser {
  return {
    id: doc._id.toString(),
    email: doc.email,
    passwordHash: doc.passwordHash,
    role: doc.role,
    fullName: doc.fullName,
    usnOrEmployeeId: doc.usnOrEmployeeId,
    usnNormalized: doc.usnNormalized,
    department: doc.department,
    semesterOrDesignation: doc.semesterOrDesignation,
    collegeName: doc.collegeName,
    academicYear: doc.academicYear,
    areasOfExpertise: doc.areasOfExpertise,
    approvalStatus: doc.approvalStatus,
    onboardingVersion: doc.onboardingVersion,
    academicProfileCompleted: doc.academicProfileCompleted,
    requestedReason: doc.requestedReason,
    reviewedByAdminId: doc.reviewedByAdminId,
    reviewedAt: doc.reviewedAt,
    rejectionReason: doc.rejectionReason,
    invitedByAdminId: doc.invitedByAdminId,
    invitationId: doc.invitationId,
    isActive: doc.isActive !== false,
    lastLoginAt: doc.lastLoginAt,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  }
}

export const UserRepository = {
  async findStudentByUsn(usn: string, excludeUserId?: string): Promise<IUser | null> {
    const usnNorm = normalizeStudentUsn('student', usn)
    if (!usnNorm) return null
    if (isMongoConnected()) {
      const cleanRaw = usn.trim()
      const escaped = cleanRaw.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')
      const query: Record<string, any> = {
        role: 'student',
        $or: [
          { usnNormalized: usnNorm },
          { usnOrEmployeeId: new RegExp(`^${escaped}$`, 'i') },
        ],
      }
      if (excludeUserId && mongoose.Types.ObjectId.isValid(excludeUserId)) {
        query._id = { $ne: excludeUserId }
      }
      const doc = await MongoUserModel.findOne(query).lean().exec()
      return doc ? mapUserDoc(doc) : null
    }
    assertPersistenceAvailable('user accounts')
    return inMemoryUserStore.findStudentByUsn(usn, excludeUserId)
  },

  async create(data: Omit<IUser, 'id' | 'createdAt' | 'updatedAt'>): Promise<IUser> {
    const usnNormalized = normalizeStudentUsn(data.role, data.usnOrEmployeeId)
    if (isMongoConnected()) {
      const normalizedEmail = data.email.toLowerCase().trim()
      const existing = await MongoUserModel.findOne({ email: normalizedEmail }).lean().exec()
      if (existing) {
        const err: any = new Error('An account with this email already exists.')
        err.statusCode = 409
        err.code = 'EMAIL_ALREADY_EXISTS'
        throw err
      }
      if (usnNormalized) {
        const dupUsn = await this.findStudentByUsn(data.usnOrEmployeeId || '')
        if (dupUsn) throw buildUsnConflictError()
      }
      try {
        const doc = await MongoUserModel.create({
          ...data,
          email: normalizedEmail,
          ...(usnNormalized ? { usnNormalized } : {}),
        })
        return mapUserDoc(doc)
      } catch (err: any) {
        if (err?.code === 11000) {
          if (err?.keyPattern?.usnNormalized) throw buildUsnConflictError()
          const dupErr: any = new Error('An account with this email already exists.')
          dupErr.statusCode = 409
          dupErr.code = 'EMAIL_ALREADY_EXISTS'
          throw dupErr
        }
        throw err
      }
    }
    assertPersistenceAvailable('user accounts')
    return inMemoryUserStore.create(data)
  },

  async findById(id: string): Promise<IUser | null> {
    if (isMongoConnected()) {
      if (!mongoose.Types.ObjectId.isValid(id)) return null
      const doc = await MongoUserModel.findById(id).lean().exec()
      return doc ? mapUserDoc(doc) : null
    }
    assertPersistenceAvailable('user accounts')
    return inMemoryUserStore.findById(id)
  },

  async findByEmail(email: string): Promise<IUser | null> {
    const normalized = email.toLowerCase().trim()
    if (isMongoConnected()) {
      const doc = await MongoUserModel.findOne({ email: normalized }).lean().exec()
      return doc ? mapUserDoc(doc) : null
    }
    assertPersistenceAvailable('user accounts')
    return inMemoryUserStore.findByEmail(normalized)
  },

  async findStudentByIdentifier(identifier: string): Promise<IUser | null> {
    const clean = identifier.trim()
    if (!clean) return null
    const cleanLower = clean.toLowerCase()
    const usnNorm = normalizeStudentUsn('student', clean)
    if (isMongoConnected()) {
      const orClauses: Record<string, any>[] = [
        { email: cleanLower },
        { usnOrEmployeeId: new RegExp(`^${clean.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}$`, 'i') },
      ]
      if (usnNorm) {
        orClauses.push({ usnNormalized: usnNorm })
      }
      if (mongoose.Types.ObjectId.isValid(clean)) {
        orClauses.unshift({ _id: clean })
      }
      const doc = await MongoUserModel.findOne({ role: 'student', $or: orClauses }).lean().exec()
      return doc ? mapUserDoc(doc) : null
    }
    assertPersistenceAvailable('user accounts')
    const all = await inMemoryUserStore.listAll()
    return (
      all.find(
        (u) =>
          u.role === 'student' &&
          (u.id === clean ||
            u.email.toLowerCase() === cleanLower ||
            (u.usnOrEmployeeId || '').toLowerCase() === cleanLower ||
            (usnNorm && u.usnNormalized === usnNorm))
      ) || null
    )
  },

  async listAll(): Promise<IUser[]> {
    if (isMongoConnected()) {
      const docs = await MongoUserModel.find({}).sort({ createdAt: -1 }).lean().exec()
      return docs.map(mapUserDoc)
    }
    assertPersistenceAvailable('user accounts')
    return inMemoryUserStore.listAll()
  },

  async updateById(id: string, updates: Partial<IUser>): Promise<IUser | null> {
    if (isMongoConnected()) {
      if (!mongoose.Types.ObjectId.isValid(id)) return null
      const current = await this.findById(id)
      if (!current) return null
      const nextRole = updates.role || current.role
      const nextUsn =
        updates.usnOrEmployeeId !== undefined ? updates.usnOrEmployeeId : current.usnOrEmployeeId
      const usnNormalized = normalizeStudentUsn(nextRole, nextUsn)
      if (usnNormalized) {
        const dupUsn = await this.findStudentByUsn(nextUsn || '', id)
        if (dupUsn) throw buildUsnConflictError()
      }

      const setPayload: Record<string, any> = { ...updates }
      const unsetPayload: Record<string, 1> = {}
      if (updates.usnOrEmployeeId !== undefined || updates.role !== undefined) {
        if (usnNormalized) {
          setPayload.usnNormalized = usnNormalized
        } else {
          delete setPayload.usnNormalized
          unsetPayload.usnNormalized = 1
        }
      }

      const updateDoc: Record<string, any> = { $set: setPayload }
      if (Object.keys(unsetPayload).length > 0) {
        updateDoc.$unset = unsetPayload
      }

      try {
        const doc = await MongoUserModel.findByIdAndUpdate(id, updateDoc, { new: true })
          .lean()
          .exec()
        return doc ? mapUserDoc(doc) : null
      } catch (err: any) {
        if (err?.code === 11000 && err?.keyPattern?.usnNormalized) {
          throw buildUsnConflictError()
        }
        throw err
      }
    }
    assertPersistenceAvailable('user accounts')
    return inMemoryUserStore.updateById(id, updates)
  },
}
