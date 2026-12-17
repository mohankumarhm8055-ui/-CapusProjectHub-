import crypto from 'crypto'
import jwt from 'jsonwebtoken'
import { isMongoConnected } from '../../config/db.js'
import { config } from '../../config/env.js'
import { MongoProfileModel } from '../connections/connection.model.js'
import { academicNotificationService } from '../notifications/notification.service.js'
import {
  FacultyInvitationRepository,
  toPublicFacultyInvitation,
  type IFacultyInvitation,
  type IPublicFacultyInvitation,
} from './facultyInvitation.model.js'
import { SessionRepository } from './session.model.js'
import {
  computeProfileStatus,
  getEffectiveApprovalStatus,
  toPublicUser,
  UserRepository,
  type IPublicUser,
  type IUser,
  type UserRole,
} from './user.model.js'

export interface JwtSessionPayload {
  sub: string
  role: UserRole
  email: string
  name: string
  jti: string
  iat?: number
  exp?: number
}

export interface AuthResult {
  user: IPublicUser
  token: string
  expiresAt: string
}

export interface PublicOnboardingConfig {
  facultySelfRequestEnabled: boolean
  invitationRequiredForDirectSignup: boolean
  legacyInviteCodeConfigured: boolean
}

export interface ValidatedInvitationPreview {
  valid: true
  intendedEmail: string
  institutionName?: string
  department?: string
  authorizedRole: 'faculty'
  expiresAt: string
}

const COMMON_WEAK_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  '12345678',
  '123456789',
  'qwerty123',
  'admin123',
  'letmein1',
  'welcome1',
])

function authError(statusCode: number, code: string, message: string) {
  const err: any = new Error(message)
  err.statusCode = statusCode
  err.code = code
  return err
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex')
  const derivedKey = crypto.scryptSync(password, salt, 64).toString('hex')
  return `scrypt:${salt}:${derivedKey}`
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':')
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false
  const [, salt, originalHex] = parts
  const originalBuffer = Buffer.from(originalHex, 'hex')
  const derivedBuffer = crypto.scryptSync(password, salt, 64)
  if (originalBuffer.length !== derivedBuffer.length) return false
  return crypto.timingSafeEqual(originalBuffer, derivedBuffer)
}

export function hashInvitationToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken.trim()).digest('hex')
}

export function validatePasswordStrength(password: string): void {
  const trimmed = password || ''
  if (trimmed.length < 8) {
    throw authError(400, 'WEAK_PASSWORD', 'Password must be at least 8 characters long.')
  }
  if (trimmed.length > 128) {
    throw authError(400, 'INVALID_PASSWORD', 'Password cannot exceed 128 characters.')
  }
  if (COMMON_WEAK_PASSWORDS.has(trimmed.toLowerCase())) {
    throw authError(
      400,
      'WEAK_PASSWORD',
      'Choose a stronger password that cannot be easily guessed.'
    )
  }
  const hasLetter = /[A-Za-z]/.test(trimmed)
  const hasDigitOrSymbol = /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~`]/.test(trimmed)
  if (!hasLetter || !hasDigitOrSymbol) {
    throw authError(
      400,
      'WEAK_PASSWORD',
      'Password must include at least one letter and one number or symbol.'
    )
  }
}

function parseExpiryMs(expiresIn: string): number {
  const match = expiresIn.trim().match(/^(\d+)([smhd])$/i)
  if (!match) return 7 * 24 * 60 * 60 * 1000
  const val = Number(match[1])
  const unit = match[2].toLowerCase()
  if (unit === 's') return val * 1000
  if (unit === 'm') return val * 60 * 1000
  if (unit === 'h') return val * 60 * 60 * 1000
  return val * 24 * 60 * 60 * 1000
}

function constantTimeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

function parseInvitationFailure(inv: IFacultyInvitation | null, normalizedEmail?: string): never {
  if (!inv) {
    throw authError(
      403,
      'INVITATION_INVALID',
      'Faculty invitation token is invalid or unrecognized.'
    )
  }
  if (inv.status === 'REVOKED') {
    throw authError(
      403,
      'INVITATION_REVOKED',
      'This faculty invitation has been revoked by an administrator.'
    )
  }
  if (inv.status === 'CONSUMED') {
    throw authError(
      403,
      'INVITATION_USED',
      'This faculty invitation has already been used.'
    )
  }
  if (inv.status === 'EXPIRED' || inv.expiresAt.getTime() <= Date.now()) {
    throw authError(
      403,
      'INVITATION_EXPIRED',
      'This faculty invitation has expired. Ask your administrator for a new invitation.'
    )
  }
  if (normalizedEmail && inv.intendedEmail.toLowerCase().trim() !== normalizedEmail) {
    throw authError(
      403,
      'INVITATION_EMAIL_MISMATCH',
      'This invitation is issued for a different institutional email address.'
    )
  }
  throw authError(
    403,
    'INVITATION_INVALID',
    'This faculty invitation cannot be accepted.'
  )
}

export class AuthService {
  getOnboardingConfig(): PublicOnboardingConfig {
    return {
      facultySelfRequestEnabled: config.FACULTY_SELF_REQUEST_ENABLED !== 'false',
      invitationRequiredForDirectSignup: true,
      legacyInviteCodeConfigured: Boolean(config.FACULTY_INVITE_CODE?.trim()),
    }
  }

  private async issueSession(
    user: IPublicUser,
    userAgent?: string
  ): Promise<{ token: string; expiresAt: string }> {
    const jti = crypto.randomUUID()
    const ttlMs = parseExpiryMs(config.JWT_EXPIRES_IN || '7d')
    const expiresAt = new Date(Date.now() + ttlMs)

    await SessionRepository.create({
      jti,
      userId: user.id,
      role: user.role,
      expiresAt,
      userAgent,
    })

    const payload: JwtSessionPayload = {
      sub: user.id,
      role: user.role,
      email: user.email,
      name: user.fullName,
      jti,
    }

    const token = jwt.sign(payload, config.JWT_SECRET, {
      expiresIn: (config.JWT_EXPIRES_IN || '7d') as jwt.SignOptions['expiresIn'],
    })

    return { token, expiresAt: expiresAt.toISOString() }
  }

  private validateInvitationForRegistration(
    inv: IFacultyInvitation | null,
    normalizedEmail: string,
    collegeName?: string
  ): asserts inv is IFacultyInvitation {
    if (
      !inv ||
      inv.status !== 'ACTIVE' ||
      inv.expiresAt.getTime() <= Date.now() ||
      inv.intendedEmail.toLowerCase().trim() !== normalizedEmail
    ) {
      parseInvitationFailure(inv, normalizedEmail)
    }

    if (inv.authorizedRole !== 'faculty') {
      throw authError(403, 'INVITATION_ROLE_MISMATCH', 'Invitation authorizes faculty access only.')
    }

    if (
      inv.institutionName &&
      collegeName?.trim() &&
      inv.institutionName.trim().toLowerCase() !== collegeName.trim().toLowerCase()
    ) {
      throw authError(
        403,
        'INVITATION_INSTITUTION_MISMATCH',
        'College / University does not match the institution specified on this invitation.'
      )
    }
  }

  async validateFacultyInvitation(rawToken: string, email?: string): Promise<ValidatedInvitationPreview> {
    const cleanToken = rawToken.trim()
    if (!cleanToken) {
      throw authError(400, 'INVITATION_TOKEN_REQUIRED', 'Enter a faculty invitation token.')
    }
    const tokenHash = hashInvitationToken(cleanToken)
    const inv = await FacultyInvitationRepository.findByTokenHash(tokenHash)
    const normalizedEmail = email?.trim() ? email.toLowerCase().trim() : undefined

    if (!inv || inv.status !== 'ACTIVE' || inv.expiresAt.getTime() <= Date.now()) {
      parseInvitationFailure(inv, normalizedEmail)
    }
    if (normalizedEmail && inv.intendedEmail.toLowerCase().trim() !== normalizedEmail) {
      parseInvitationFailure(inv, normalizedEmail)
    }

    return {
      valid: true,
      intendedEmail: inv.intendedEmail,
      institutionName: inv.institutionName,
      department: inv.department,
      authorizedRole: inv.authorizedRole,
      expiresAt: inv.expiresAt.toISOString(),
    }
  }

  async register(input: {
    email: string
    password: string
    fullName: string
    role?: UserRole
    inviteCode?: string
    invitationToken?: string
    usnOrEmployeeId?: string
    department?: string
    semesterOrDesignation?: string
    collegeName?: string
    academicYear?: string
    areasOfExpertise?: string[]
    userAgent?: string
  }): Promise<AuthResult> {
    validatePasswordStrength(input.password)

    const requestedRole: UserRole = input.role || 'student'
    const normalizedEmail = input.email.toLowerCase().trim()

    if (requestedRole === 'admin') {
      throw authError(
        403,
        'ADMIN_SELF_REGISTRATION_FORBIDDEN',
        'Administrator accounts cannot be self-registered. Use controlled provisioning.'
      )
    }

    if (requestedRole === 'faculty') {
      const cleanToken = input.invitationToken?.trim()
      const cleanLegacyCode = input.inviteCode?.trim()
      const cleanDept = input.department?.trim()

      if (cleanToken) {
        if (!cleanDept) {
          throw authError(400, 'DEPARTMENT_REQUIRED', 'Academic department is required for faculty registration.')
        }
        const tokenHash = hashInvitationToken(cleanToken)
        const preCheck = await FacultyInvitationRepository.findByTokenHash(tokenHash)
        this.validateInvitationForRegistration(preCheck, normalizedEmail, input.collegeName)

        const existingUser = await UserRepository.findByEmail(normalizedEmail)
        if (existingUser) {
          throw authError(409, 'EMAIL_ALREADY_EXISTS', 'An account with this email already exists.')
        }

        // Atomically claim active invitation before creating the faculty user to defeat parallel replay races
        const claimed = await FacultyInvitationRepository.consumeActiveByTokenHash(
          tokenHash,
          `pending:${normalizedEmail}`
        )
        if (!claimed) {
          const latest = await FacultyInvitationRepository.findByTokenHash(tokenHash)
          parseInvitationFailure(latest, normalizedEmail)
        }

        const passwordHash = hashPassword(input.password)
        let created: IUser
        try {
          created = await UserRepository.create({
            email: normalizedEmail,
            passwordHash,
            role: 'faculty',
            fullName: input.fullName.trim(),
            usnOrEmployeeId: input.usnOrEmployeeId?.trim(),
            department: preCheck.department || cleanDept,
            semesterOrDesignation: input.semesterOrDesignation?.trim() || 'Faculty Guide',
            collegeName: preCheck.institutionName || input.collegeName?.trim(),
            areasOfExpertise: input.areasOfExpertise,
            approvalStatus: 'APPROVED',
            onboardingVersion: 2,
            academicProfileCompleted: true,
            invitedByAdminId: preCheck.createdByAdminId,
            invitationId: preCheck.id,
            isActive: true,
          })
        } catch (err) {
          await FacultyInvitationRepository.updateById(claimed.id, {
            status: 'ACTIVE',
            consumedAt: undefined,
            consumedByUserId: undefined,
          })
          throw err
        }

        await FacultyInvitationRepository.updateById(claimed.id, {
          consumedByUserId: created.id,
        })

        const publicUser = toPublicUser(created)
        const { token, expiresAt } = await this.issueSession(publicUser, input.userAgent)
        return { user: publicUser, token, expiresAt }
      }

      // Backward-compatible env code fallback ONLY when explicitly passed and configured
      if (cleanLegacyCode) {
        const configuredInvite = config.FACULTY_INVITE_CODE?.trim()
        if (!configuredInvite) {
          throw authError(
            403,
            'FACULTY_REGISTRATION_CONTROLLED',
            'Self-service faculty registration is controlled. Provide a valid faculty invitation token or request access.'
          )
        }
        if (!constantTimeMatch(cleanLegacyCode, configuredInvite)) {
          throw authError(403, 'INVALID_FACULTY_INVITE_CODE', 'Invalid faculty invite code.')
        }

        const passwordHash = hashPassword(input.password)
        const created = await UserRepository.create({
          email: normalizedEmail,
          passwordHash,
          role: 'faculty',
          fullName: input.fullName.trim(),
          usnOrEmployeeId: input.usnOrEmployeeId?.trim(),
          department: cleanDept,
          semesterOrDesignation: input.semesterOrDesignation?.trim(),
          collegeName: input.collegeName?.trim(),
          areasOfExpertise: input.areasOfExpertise,
          approvalStatus: 'APPROVED',
          onboardingVersion: 2,
          academicProfileCompleted: Boolean(cleanDept),
          isActive: true,
        })
        const publicUser = toPublicUser(created)
        const { token, expiresAt } = await this.issueSession(publicUser, input.userAgent)
        return { user: publicUser, token, expiresAt }
      }

      throw authError(
        403,
        'FACULTY_INVITATION_REQUIRED',
        'A valid faculty invitation token is required for direct faculty registration. Submit a Faculty Access Request if you do not have an invitation.'
      )
    }

    // Student Registration: short onboarding needs only fullName, email, password
    const hasAllAcademicFields = Boolean(
      input.collegeName?.trim() &&
        input.department?.trim() &&
        input.usnOrEmployeeId?.trim() &&
        input.semesterOrDesignation?.trim() &&
        input.academicYear?.trim()
    )

    const passwordHash = hashPassword(input.password)
    const created = await UserRepository.create({
      email: normalizedEmail,
      passwordHash,
      role: 'student',
      fullName: input.fullName.trim(),
      usnOrEmployeeId: input.usnOrEmployeeId?.trim() || undefined,
      department: input.department?.trim() || undefined,
      semesterOrDesignation: input.semesterOrDesignation?.trim() || undefined,
      collegeName: input.collegeName?.trim() || undefined,
      academicYear: input.academicYear?.trim() || undefined,
      approvalStatus: 'APPROVED',
      onboardingVersion: 2,
      academicProfileCompleted: hasAllAcademicFields,
      isActive: true,
    })

    const publicUser = toPublicUser(created)
    const { token, expiresAt } = await this.issueSession(publicUser, input.userAgent)
    return { user: publicUser, token, expiresAt }
  }

  async requestFacultyAccess(input: {
    email: string
    password: string
    fullName: string
    department: string
    collegeName?: string
    usnOrEmployeeId?: string
    semesterOrDesignation?: string
    reason?: string
  }): Promise<{ requestStatus: 'PENDING_APPROVAL'; user: IPublicUser }> {
    if (config.FACULTY_SELF_REQUEST_ENABLED === 'false') {
      throw authError(
        403,
        'FACULTY_SELF_REQUEST_DISABLED',
        'Self-service faculty access requests are disabled. Contact your college administrator for an invitation link.'
      )
    }

    validatePasswordStrength(input.password)
    const normalizedEmail = input.email.toLowerCase().trim()
    const passwordHash = hashPassword(input.password)

    const created = await UserRepository.create({
      email: normalizedEmail,
      passwordHash,
      role: 'faculty',
      fullName: input.fullName.trim(),
      department: input.department.trim(),
      collegeName: input.collegeName?.trim() || undefined,
      usnOrEmployeeId: input.usnOrEmployeeId?.trim() || undefined,
      semesterOrDesignation: input.semesterOrDesignation?.trim() || 'Faculty Applicant',
      requestedReason: input.reason?.trim() || undefined,
      approvalStatus: 'PENDING_APPROVAL',
      onboardingVersion: 2,
      academicProfileCompleted: Boolean(input.department?.trim()),
      isActive: false,
    })

    const users = await UserRepository.listAll()
    const admins = users.filter((u) => u.isActive && u.role === 'admin')
    await Promise.all(
      admins.map((admin) =>
        academicNotificationService
          .dispatchAcademicNotification({
            recipientId: admin.id,
            type: 'SCHEDULE_ANNOUNCEMENT',
            category: 'SUBMISSION',
            title: `Faculty Access Request: ${created.fullName}`,
            message: `${created.fullName} (${created.department || 'Engineering'}) requested faculty access awaiting administrator approval.`,
            actionUrl: '/admin',
            deduplicationKey: `facreq:${admin.id}:${created.id}`,
            entityType: 'SUBMISSION',
            entityId: created.id,
            data: { senderId: created.id, senderName: created.fullName },
          })
          .catch(() => {})
      )
    )

    return {
      requestStatus: 'PENDING_APPROVAL',
      user: toPublicUser(created),
    }
  }

  async login(input: {
    email: string
    password: string
    userAgent?: string
  }): Promise<AuthResult> {
    const user = await UserRepository.findByEmail(input.email)
    if (!user || !verifyPassword(input.password, user.passwordHash)) {
      throw authError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.')
    }

    const effectiveApproval = getEffectiveApprovalStatus(user)
    if (effectiveApproval === 'PENDING_APPROVAL') {
      throw authError(
        403,
        'FACULTY_APPROVAL_PENDING',
        'Your faculty access request is pending administrator approval.'
      )
    }
    if (effectiveApproval === 'REJECTED') {
      throw authError(
        403,
        'FACULTY_ACCESS_REJECTED',
        user.rejectionReason
          ? `Your faculty access request was declined: ${user.rejectionReason}`
          : 'Your faculty access request was declined by an administrator.'
      )
    }
    if (!user.isActive) {
      throw authError(
        403,
        'ACCOUNT_INACTIVE',
        'Account has been deactivated. Contact an administrator.'
      )
    }

    const updated = (await UserRepository.updateById(user.id, { lastLoginAt: new Date() })) || user
    const publicUser = toPublicUser(updated)
    const { token, expiresAt } = await this.issueSession(publicUser, input.userAgent)
    return { user: publicUser, token, expiresAt }
  }

  async verifyBearerToken(token: string): Promise<{
    user: IPublicUser
    jti: string
  }> {
    let decoded: JwtSessionPayload
    try {
      decoded = jwt.verify(token, config.JWT_SECRET) as JwtSessionPayload
    } catch {
      throw authError(401, 'INVALID_TOKEN', 'Invalid or expired authentication token.')
    }

    if (!decoded?.sub || !decoded?.jti) {
      throw authError(401, 'INVALID_TOKEN', 'Malformed authentication token.')
    }

    const activeSession = await SessionRepository.findActiveByJti(decoded.jti)
    if (!activeSession) {
      throw authError(
        401,
        'SESSION_REVOKED',
        'Session expired or signed out. Please sign in again.'
      )
    }

    const user = await UserRepository.findById(decoded.sub)
    if (!user || !user.isActive || getEffectiveApprovalStatus(user) !== 'APPROVED') {
      throw authError(
        401,
        'USER_UNAVAILABLE',
        'Authenticated user account not found, unapproved, or inactive.'
      )
    }

    return { user: toPublicUser(user), jti: decoded.jti }
  }

  async logout(jti: string): Promise<void> {
    if (jti) {
      await SessionRepository.revokeByJti(jti)
    }
  }

  async updateAcademicProfile(
    userId: string,
    input: {
      fullName?: string
      collegeName?: string
      department?: string
      usnOrEmployeeId?: string
      semesterOrDesignation?: string
      academicYear?: string
      areasOfExpertise?: string[]
    }
  ): Promise<IPublicUser> {
    const existing = await UserRepository.findById(userId)
    if (!existing) {
      throw authError(404, 'USER_NOT_FOUND', 'User account not found.')
    }

    const patch: Partial<IUser> = {}
    if (input.fullName !== undefined) patch.fullName = input.fullName.trim()
    if (input.collegeName !== undefined) patch.collegeName = input.collegeName.trim()
    if (input.department !== undefined) patch.department = input.department.trim()
    if (input.usnOrEmployeeId !== undefined) {
      patch.usnOrEmployeeId = input.usnOrEmployeeId.trim() || undefined
    }
    if (input.semesterOrDesignation !== undefined) {
      patch.semesterOrDesignation = input.semesterOrDesignation.trim()
    }
    if (input.academicYear !== undefined) patch.academicYear = input.academicYear.trim()
    if (input.areasOfExpertise !== undefined) patch.areasOfExpertise = input.areasOfExpertise

    const merged: IUser = { ...existing, ...patch }
    const nextStatus = computeProfileStatus(merged)
    patch.academicProfileCompleted = nextStatus.isComplete

    const updated = (await UserRepository.updateById(userId, patch))!

    if (isMongoConnected() && updated.role === 'student') {
      const gradMatch = updated.academicYear?.match(/\d{4}$/)
      await MongoProfileModel.updateOne(
        { studentId: updated.id },
        {
          $set: {
            displayName: updated.fullName,
            ...(updated.department ? { department: updated.department } : {}),
            ...(gradMatch ? { graduationYear: Number(gradMatch[0]) } : {}),
          },
        }
      ).catch(() => {})
    }

    return toPublicUser(updated)
  }

  async createFacultyInvitation(
    adminId: string,
    adminName: string,
    input: {
      intendedEmail: string
      institutionName?: string
      department?: string
      expiresInHours?: number
      note?: string
    }
  ): Promise<{
    invitation: IPublicFacultyInvitation
    invitationToken: string
    invitePath: string
  }> {
    const cleanEmail = input.intendedEmail.toLowerCase().trim()
    const rawToken = crypto.randomBytes(32).toString('base64url')
    const tokenHash = hashInvitationToken(rawToken)
    const tokenPreview = `...${rawToken.slice(-6)}`
    const ttlHours = input.expiresInHours || config.FACULTY_INVITATION_TTL_HOURS || 72
    const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000)

    const created = await FacultyInvitationRepository.create({
      tokenHash,
      tokenPreview,
      intendedEmail: cleanEmail,
      institutionName: input.institutionName?.trim() || undefined,
      department: input.department?.trim() || undefined,
      authorizedRole: 'faculty',
      status: 'ACTIVE',
      expiresAt,
      createdByAdminId: adminId,
      createdByAdminName: adminName,
      note: input.note?.trim() || undefined,
    })

    return {
      invitation: toPublicFacultyInvitation(created),
      invitationToken: rawToken,
      invitePath: `/signup?role=faculty&token=${encodeURIComponent(rawToken)}`,
    }
  }

  async listFacultyInvitations(): Promise<IPublicFacultyInvitation[]> {
    const items = await FacultyInvitationRepository.listAll()
    return items.map(toPublicFacultyInvitation)
  }

  async revokeFacultyInvitation(
    invitationId: string,
    adminId: string,
    reason?: string
  ): Promise<IPublicFacultyInvitation> {
    const inv = await FacultyInvitationRepository.findById(invitationId)
    if (!inv) {
      throw authError(404, 'INVITATION_NOT_FOUND', 'Faculty invitation not found.')
    }
    if (inv.status === 'CONSUMED') {
      throw authError(
        409,
        'INVITATION_ALREADY_CONSUMED',
        'Cannot revoke an invitation that has already been consumed.'
      )
    }
    if (inv.status === 'REVOKED') {
      return toPublicFacultyInvitation(inv)
    }
    const updated = (await FacultyInvitationRepository.updateById(invitationId, {
      status: 'REVOKED',
      revokedAt: new Date(),
      revokedByAdminId: adminId,
      revocationReason: reason?.trim() || 'Revoked by administrator',
    }))!
    return toPublicFacultyInvitation(updated)
  }

  async listFacultyRequests(): Promise<IPublicUser[]> {
    const users = await UserRepository.listAll()
    return users
      .filter(
        (u) =>
          u.role === 'faculty' &&
          (u.approvalStatus === 'PENDING_APPROVAL' || u.approvalStatus === 'REJECTED')
      )
      .map(toPublicUser)
  }

  async reviewFacultyRequest(
    adminId: string,
    targetUserId: string,
    decision: 'APPROVE' | 'REJECT',
    reason?: string
  ): Promise<IPublicUser> {
    const target = await UserRepository.findById(targetUserId)
    if (!target || target.role !== 'faculty') {
      throw authError(404, 'FACULTY_REQUEST_NOT_FOUND', 'Faculty account request not found.')
    }

    const updated = (await UserRepository.updateById(targetUserId, {
      approvalStatus: decision === 'APPROVE' ? 'APPROVED' : 'REJECTED',
      isActive: decision === 'APPROVE',
      reviewedByAdminId: adminId,
      reviewedAt: new Date(),
      rejectionReason: decision === 'REJECT' ? reason?.trim() || 'Declined by administrator' : undefined,
    }))!

    if (decision === 'REJECT') {
      await SessionRepository.revokeAllForUser(targetUserId)
    }

    return toPublicUser(updated)
  }

  async provisionAdminWithSecret(input: {
    provisionSecret: string
    email: string
    password: string
    fullName: string
    department?: string
    collegeName?: string
  }): Promise<IPublicUser> {
    const configuredSecret = config.ADMIN_PROVISION_SECRET?.trim()
    if (!configuredSecret || configuredSecret.length < 12) {
      throw authError(
        403,
        'ADMIN_PROVISIONING_DISABLED',
        'Administrator provisioning secret is not configured on the server.'
      )
    }

    if (!input.provisionSecret || !constantTimeMatch(input.provisionSecret, configuredSecret)) {
      throw authError(
        403,
        'INVALID_PROVISION_SECRET',
        'Invalid administrator provisioning secret.'
      )
    }

    validatePasswordStrength(input.password)
    const passwordHash = hashPassword(input.password)
    const created = await UserRepository.create({
      email: input.email.toLowerCase().trim(),
      passwordHash,
      role: 'admin',
      fullName: input.fullName.trim(),
      department: input.department?.trim(),
      collegeName: input.collegeName?.trim(),
      approvalStatus: 'APPROVED',
      academicProfileCompleted: true,
      isActive: true,
    })
    return toPublicUser(created)
  }

  async provisionUserByAdmin(input: {
    email: string
    password: string
    fullName: string
    role: UserRole
    usnOrEmployeeId?: string
    department?: string
    semesterOrDesignation?: string
    collegeName?: string
    academicYear?: string
  }): Promise<IPublicUser> {
    validatePasswordStrength(input.password)
    const passwordHash = hashPassword(input.password)
    const created = await UserRepository.create({
      email: input.email.toLowerCase().trim(),
      passwordHash,
      role: input.role,
      fullName: input.fullName.trim(),
      usnOrEmployeeId: input.usnOrEmployeeId?.trim(),
      department: input.department?.trim(),
      semesterOrDesignation: input.semesterOrDesignation?.trim(),
      collegeName: input.collegeName?.trim(),
      academicYear: input.academicYear?.trim(),
      approvalStatus: 'APPROVED',
      academicProfileCompleted: true,
      isActive: true,
    })
    return toPublicUser(created)
  }

  async listUsers(): Promise<IPublicUser[]> {
    const users = await UserRepository.listAll()
    return users.map(toPublicUser)
  }

  async updateUserStatus(userId: string, isActive: boolean): Promise<IPublicUser | null> {
    const existing = await UserRepository.findById(userId)
    if (!existing) return null
    const updates: Partial<IUser> = { isActive }
    if (isActive && existing.role === 'faculty' && existing.approvalStatus === 'PENDING_APPROVAL') {
      updates.approvalStatus = 'APPROVED'
    }
    const updated = await UserRepository.updateById(userId, updates)
    if (!updated) return null
    if (!isActive) {
      await SessionRepository.revokeAllForUser(userId)
    }
    return toPublicUser(updated)
  }
}

export const authService = new AuthService()
