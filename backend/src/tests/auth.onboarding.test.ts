import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import type { Server } from 'node:http'
import { after, before, describe, it } from 'node:test'
import mongoose from 'mongoose'
import { createApp } from '../app.js'
import { connectDatabase, disconnectDatabase } from '../config/db.js'
import { config } from '../config/env.js'
import { authService, hashPassword } from '../modules/auth/auth.service.js'
import {
  FacultyInvitationRepository,
} from '../modules/auth/facultyInvitation.model.js'
import { ensureUserIndexes, UserRepository } from '../modules/auth/user.model.js'
import { provisionAdminCliAccount } from '../scripts/createAdmin.js'
import { ReproductionChallengeRepository } from '../modules/continuity/continuity.model.js'
import { seedScheduleTemplates } from '../modules/schedules/schedule.seeder.js'
import { scheduleService } from '../modules/schedules/schedule.service.js'
import {
  closeTestServer,
  createAuthenticatedTestUser,
  startTestServer,
  type TestAuthSession,
} from './helpers/testAuth.js'

const TEST_DB_NAME = 'campusprojecthub_onboarding_auth_test'
const TEST_MONGO_URI =
  process.env.TEST_MONGODB_URI || `mongodb://127.0.0.1:27017/${TEST_DB_NAME}`

let server: Server
let baseUrl = ''
let adminUser: TestAuthSession
let completedStudentId = ''
let completedStudentToken = ''
let createdRegProjectId = ''
let createdTeamId = ''

interface ApiResult<T = any> {
  status: number
  body: {
    success: boolean
    message?: string
    data?: T
    error?: { code?: string; message?: string }
  }
}

async function apiJson<T = any>(
  path: string,
  opts: {
    method?: string
    token?: string
    body?: unknown
  } = {}
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Connection: 'close',
  }
  if (opts.token) {
    headers.Authorization = `Bearer ${opts.token}`
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method: opts.method || 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  })
  const body = (await res.json()) as ApiResult<T>['body']
  return { status: res.status, body }
}

describe('Registration & Onboarding Redesign Verification', () => {
  before(async () => {
    await connectDatabase(TEST_MONGO_URI)
    if (mongoose.connection.name === TEST_DB_NAME) {
      await mongoose.connection.dropDatabase()
    }
    await ensureUserIndexes()

    const app = createApp()
    const started = await startTestServer(app, 0)
    server = started.server
    baseUrl = started.baseUrl

    adminUser = await createAuthenticatedTestUser({
      label: 'onboarding-admin',
      role: 'admin',
      fullName: 'Onboarding Administrator',
    })
  })

  after(async () => {
    await closeTestServer(server)
    if (mongoose.connection.name === TEST_DB_NAME) {
      await mongoose.connection.dropDatabase()
    }
    await disconnectDatabase()
  })

  it('exposes onboarding capabilities and structured JSON 404 for unknown API paths', async () => {
    const res = await apiJson('/api/auth/onboarding-config')
    assert.equal(res.status, 200)
    assert.equal(res.body.success, true)
    assert.equal(res.body.data?.invitationRequiredForDirectSignup, true)
    assert.equal(typeof res.body.data?.facultySelfRequestEnabled, 'boolean')

    const missingRes = await apiJson('/api/nonexistent-endpoint-check')
    assert.equal(missingRes.status, 404)
    assert.equal(missingRes.body.error?.code, 'ENDPOINT_NOT_FOUND')
  })

  it('supports short 3-field student signup, login, progressive academic gating & duplicate USN defense', async () => {
    const studentEmail = 'short.student@rvce.edu.in'
    const password = 'StrongPass@2026'

    // 1. Short student registration succeeds with only fullName, email, password
    const signup = await apiJson('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Asha Student',
        email: studentEmail,
        password,
      },
    })
    assert.equal(signup.status, 201)
    assert.equal(signup.body.success, true)
    const token = signup.body.data.token as string
    completedStudentId = signup.body.data.user.id as string
    assert.ok(token.length > 20)
    assert.equal(signup.body.data.user.role, 'student')
    assert.equal(signup.body.data.user.profileStatus.isComplete, false)
    assert.equal(signup.body.data.user.profileStatus.projectEligible, false)
    assert.equal(signup.body.data.user.profileStatus.percentage, 0)
    assert.deepEqual(signup.body.data.user.profileStatus.missingFields, [
      'collegeName',
      'department',
      'usnOrEmployeeId',
      'semesterOrDesignation',
      'academicYear',
    ])

    // 2. Duplicate email registration blocked with 409
    const dupEmail = await apiJson('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Asha Duplicate',
        email: 'SHORT.STUDENT@rvce.edu.in',
        password,
      },
    })
    assert.equal(dupEmail.status, 409)
    assert.equal(dupEmail.body.error?.code, 'EMAIL_ALREADY_EXISTS')

    // 3. Login succeeds cleanly for incomplete student without requiring invite code
    const loginRes = await apiJson('/api/auth/login', {
      method: 'POST',
      body: { email: studentEmail, password },
    })
    assert.equal(loginRes.status, 200)
    assert.equal(loginRes.body.data.user.profileStatus.projectEligible, false)

    // 4. Student cannot register a project until academic profile is completed
    const blockedReg = await apiJson('/api/registrations', {
      method: 'POST',
      token,
      body: {
        projectType: 'MINI_PROJECT',
        title: 'Blocked Incomplete Project',
        problemStatement: 'Testing progressive onboarding gate before academic setup.',
        objectives: ['Verify onboarding enforcement'],
        proposedFeatures: ['Profile gate'],
        scope: 'Academic project workflow',
        domain: 'Full Stack',
        technologies: ['TypeScript'],
        expectedOutcomes: ['Clean validation'],
        academicYear: '2026-27',
        department: 'Computer Science & Engineering',
      },
    })
    assert.equal(blockedReg.status, 403)
    assert.equal(blockedReg.body.error?.code, 'ACADEMIC_PROFILE_INCOMPLETE')

    // 5. Student cannot create a team until academic profile is completed
    const blockedTeam = await apiJson('/api/teams', {
      method: 'POST',
      token,
      body: {
        projectId: 'dummy-proj-id',
        name: 'Team Blocked',
      },
    })
    assert.equal(blockedTeam.status, 403)
    assert.equal(blockedTeam.body.error?.code, 'ACADEMIC_PROFILE_INCOMPLETE')

    // 6. Complete guided academic profile (and verify role escalation payload field is ignored)
    const updateRes = await apiJson('/api/auth/profile', {
      method: 'PUT',
      token,
      body: {
        role: 'faculty',
        collegeName: 'RV College of Engineering',
        department: 'Computer Science & Engineering',
        usnOrEmployeeId: '1RV23CS001',
        semesterOrDesignation: '6th Semester',
        academicYear: '2026-27',
      },
    })
    assert.equal(updateRes.status, 200)
    assert.equal(updateRes.body.data.role, 'student')
    assert.equal(updateRes.body.data.profileStatus.isComplete, true)
    assert.equal(updateRes.body.data.profileStatus.projectEligible, true)
    assert.equal(updateRes.body.data.profileStatus.percentage, 100)

    // 7. Duplicate normalized USN rejected for another student
    const student2Signup = await apiJson('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Second Student',
        email: 'second.student@rvce.edu.in',
        password,
      },
    })
    assert.equal(student2Signup.status, 201)
    const student2Token = student2Signup.body.data.token as string

    const dupUsn = await apiJson('/api/auth/profile', {
      method: 'PUT',
      token: student2Token,
      body: {
        collegeName: 'RV College of Engineering',
        department: 'Computer Science & Engineering',
        usnOrEmployeeId: ' 1rv-23cs001 ',
        semesterOrDesignation: '6th Semester',
        academicYear: '2026-27',
      },
    })
    assert.equal(dupUsn.status, 409)
    assert.equal(dupUsn.body.error?.code, 'USN_ALREADY_EXISTS')

    // 8. Unlocked student can now create a real project registration and team
    const allowedReg = await apiJson('/api/registrations', {
      method: 'POST',
      token,
      body: {
        projectType: 'MINI_PROJECT',
        title: 'Progressive Onboarding Ready Project',
        problemStatement: 'End-to-end verification after student academic profile setup.',
        objectives: ['Verify registration creation after onboarding'],
        proposedFeatures: ['Guided onboarding'],
        scope: 'Academic project workflow',
        domain: 'Full Stack',
        technologies: ['React', 'TypeScript', 'MongoDB'],
        expectedOutcomes: ['Unlocked project workflow'],
        academicYear: '2026-27',
        department: 'Computer Science & Engineering',
      },
    })
    assert.equal(allowedReg.status, 201)
    const createdProjectId = allowedReg.body.data.project.id as string
    assert.ok(createdProjectId)

    const allowedTeam = await apiJson('/api/teams', {
      method: 'POST',
      token,
      body: {
        projectId: createdProjectId,
        name: 'Asha Innovators',
        maxMembers: 4,
      },
    })
    assert.equal(allowedTeam.status, 201)
    assert.equal(allowedTeam.body.data.members[0].usnOrEmployeeId, '1RV23CS001')
    const teamId = allowedTeam.body.data.id as string
    completedStudentToken = token
    createdRegProjectId = createdProjectId
    createdTeamId = teamId

    // 9. Incomplete invited student cannot accept team invitation until academic profile completes
    const inviteRes = await apiJson(`/api/teams/${teamId}/invite`, {
      method: 'POST',
      token,
      body: { identifier: 'second.student@rvce.edu.in' },
    })
    assert.equal(inviteRes.status, 200)

    const blockedAccept = await apiJson(`/api/teams/${teamId}/respond`, {
      method: 'POST',
      token: student2Token,
      body: { decision: 'ACCEPT' },
    })
    assert.equal(blockedAccept.status, 403)
    assert.equal(blockedAccept.body.error?.code, 'ACADEMIC_PROFILE_INCOMPLETE')

    const student2Complete = await apiJson('/api/auth/profile', {
      method: 'PUT',
      token: student2Token,
      body: {
        collegeName: 'RV College of Engineering',
        department: 'Computer Science & Engineering',
        usnOrEmployeeId: '1RV23CS002',
        semesterOrDesignation: '6th Semester',
        academicYear: '2026-27',
      },
    })
    assert.equal(student2Complete.status, 200)

    const allowedAccept = await apiJson(`/api/teams/${teamId}/respond`, {
      method: 'POST',
      token: student2Token,
      body: { decision: 'ACCEPT' },
    })
    assert.equal(allowedAccept.status, 200)
    const member2 = allowedAccept.body.data.members.find((m: any) => m.usnOrEmployeeId === '1RV23CS002')
    assert.ok(member2)
    assert.equal(member2.invitationStatus, 'ACCEPTED')

    // 10. Tampered JWT & revoked post-logout session tokens are rejected with 401
    const tamperedProfile = await apiJson('/api/auth/profile', {
      token: `${student2Token.slice(0, -4)}zzzz`,
    })
    assert.equal(tamperedProfile.status, 401)

    const logoutRes = await apiJson('/api/auth/logout', {
      method: 'POST',
      token: student2Token,
    })
    assert.equal(logoutRes.status, 200)

    const revokedProfile = await apiJson('/api/auth/profile', {
      token: student2Token,
    })
    assert.equal(revokedProfile.status, 401)
    assert.equal(revokedProfile.body.error?.code, 'SESSION_REVOKED')
  })

  it('maintains login and eligibility compatibility for legacy pre-v2 student accounts', async () => {
    const legacyEmail = 'legacy.student@rvce.edu.in'
    const password = 'LegacyPassword@2026'
    await UserRepository.create({
      email: legacyEmail,
      passwordHash: hashPassword(password),
      role: 'student',
      fullName: 'Legacy Senior Student',
      isActive: true,
    })

    const loginRes = await apiJson('/api/auth/login', {
      method: 'POST',
      body: { email: legacyEmail, password },
    })
    assert.equal(loginRes.status, 200)
    assert.equal(loginRes.body.data.user.profileStatus.projectEligible, true)
  })

  it('blocks privilege escalation and validates password & email rules', async () => {
    const escalateFaculty = await apiJson('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Fake Faculty',
        email: 'fake.faculty@rvce.edu.in',
        password: 'StrongPass@2026',
        role: 'faculty',
      },
    })
    assert.equal(escalateFaculty.status, 403)
    assert.equal(escalateFaculty.body.error?.code, 'FACULTY_INVITATION_REQUIRED')

    const escalateAdmin = await apiJson('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Fake Admin',
        email: 'fake.admin@rvce.edu.in',
        password: 'StrongPass@2026',
        role: 'admin',
      },
    })
    assert.equal(escalateAdmin.status, 403)
    assert.equal(escalateAdmin.body.error?.code, 'ADMIN_SELF_REGISTRATION_FORBIDDEN')

    await assert.rejects(
      () =>
        authService.register({
          fullName: 'Weak Pass',
          email: 'weak.pass@rvce.edu.in',
          password: 'password123',
        }),
      (err: any) => err?.code === 'WEAK_PASSWORD'
    )

    await assert.rejects(
      () =>
        authService.register({
          fullName: 'Letters Only',
          email: 'letters.only@rvce.edu.in',
          password: 'onlyalphabeticpass',
        }),
      (err: any) => err?.code === 'WEAK_PASSWORD'
    )
  })

  it('issues hashed single-use cryptographic faculty invitations and defeats reuse/mismatch/revocation/expiry', async () => {
    // 1. Admin creates invitation bound to email & institution
    const createdInv = await apiJson('/api/auth/admin/faculty-invitations', {
      method: 'POST',
      token: adminUser.token,
      body: {
        intendedEmail: 'dr.kavitha@rvce.edu.in',
        institutionName: 'RV College of Engineering',
        department: 'Computer Science & Engineering',
        expiresInHours: 48,
        note: 'Department Coordinator',
      },
    })
    assert.equal(createdInv.status, 201)
    const rawToken = createdInv.body.data.invitationToken as string
    const invitationId = createdInv.body.data.invitation.id as string
    assert.ok(rawToken.length >= 32)
    assert.match(createdInv.body.data.invitePath, /\/signup\?role=faculty&token=/)

    // Verify stored Mongo record NEVER holds plaintext token and stores SHA-256 hash
    const dbInv = await FacultyInvitationRepository.findById(invitationId)
    assert.ok(dbInv)
    assert.notEqual(dbInv.tokenHash, rawToken)
    const expectedHash = crypto.createHash('sha256').update(rawToken).digest('hex')
    assert.equal(dbInv.tokenHash, expectedHash)

    // 2. Validate invitation matches intended email & fails mismatch email
    const validRes = await apiJson('/api/auth/faculty-invitations/validate', {
      method: 'POST',
      body: { token: rawToken, email: 'dr.kavitha@rvce.edu.in' },
    })
    assert.equal(validRes.status, 200)
    assert.equal(validRes.body.data.valid, true)
    assert.equal(validRes.body.data.intendedEmail, 'dr.kavitha@rvce.edu.in')

    const mismatchRes = await apiJson('/api/auth/faculty-invitations/validate', {
      method: 'POST',
      body: { token: rawToken, email: 'imposter@rvce.edu.in' },
    })
    assert.equal(mismatchRes.status, 403)
    assert.equal(mismatchRes.body.error?.code, 'INVITATION_EMAIL_MISMATCH')

    // 3. Institution mismatch rejects registration without consuming token
    const instMismatch = await apiJson('/api/auth/faculty/register', {
      method: 'POST',
      body: {
        invitationToken: rawToken,
        fullName: 'Dr. Kavitha R',
        email: 'dr.kavitha@rvce.edu.in',
        password: 'FacultyPass@2026',
        department: 'Computer Science & Engineering',
        collegeName: 'Different Institute',
      },
    })
    assert.equal(instMismatch.status, 403)
    assert.equal(instMismatch.body.error?.code, 'INVITATION_INSTITUTION_MISMATCH')

    // 4. Invited faculty registers cleanly using cryptographic token
    const facReg = await apiJson('/api/auth/faculty/register', {
      method: 'POST',
      body: {
        invitationToken: rawToken,
        fullName: 'Dr. Kavitha R',
        email: 'dr.kavitha@rvce.edu.in',
        password: 'FacultyPass@2026',
        department: 'Computer Science & Engineering',
        collegeName: 'RV College of Engineering',
        semesterOrDesignation: 'Associate Professor',
      },
    })
    assert.equal(facReg.status, 201)
    assert.equal(facReg.body.data.user.role, 'faculty')
    assert.equal(facReg.body.data.user.approvalStatus, 'APPROVED')

    // 5. Reused/consumed token is rejected
    const reuseRes = await apiJson('/api/auth/faculty/register', {
      method: 'POST',
      body: {
        invitationToken: rawToken,
        fullName: 'Dr. Kavitha Clone',
        email: 'dr.kavitha@rvce.edu.in',
        password: 'FacultyPass@2026',
        department: 'Computer Science & Engineering',
      },
    })
    assert.equal(reuseRes.status, 403)
    assert.equal(reuseRes.body.error?.code, 'INVITATION_USED')

    // 6. Parallel single-use race check (atomic findOneAndUpdate)
    const raceInvite = await authService.createFacultyInvitation(adminUser.id, 'Admin', {
      intendedEmail: 'race.faculty@rvce.edu.in',
      department: 'Information Science & Engineering',
    })
    const [raceA, raceB] = await Promise.allSettled([
      authService.register({
        role: 'faculty',
        invitationToken: raceInvite.invitationToken,
        fullName: 'Race Winner',
        email: 'race.faculty@rvce.edu.in',
        password: 'FacultyPass@2026',
        department: 'Information Science & Engineering',
      }),
      authService.register({
        role: 'faculty',
        invitationToken: raceInvite.invitationToken,
        fullName: 'Race Duplicate',
        email: 'race.faculty@rvce.edu.in',
        password: 'FacultyPass@2026',
        department: 'Information Science & Engineering',
      }),
    ])
    const fulfilledCount = [raceA, raceB].filter((r) => r.status === 'fulfilled').length
    const rejectedCount = [raceA, raceB].filter((r) => r.status === 'rejected').length
    assert.equal(fulfilledCount, 1)
    assert.equal(rejectedCount, 1)

    // 7. Admin revocation blocks invitation usage
    const revokeTarget = await apiJson('/api/auth/admin/faculty-invitations', {
      method: 'POST',
      token: adminUser.token,
      body: {
        intendedEmail: 'revoked.faculty@rvce.edu.in',
        department: 'Mechanical Engineering',
      },
    })
    assert.equal(revokeTarget.status, 201)
    const revokeRes = await apiJson(
      `/api/auth/admin/faculty-invitations/${revokeTarget.body.data.invitation.id}/revoke`,
      {
        method: 'POST',
        token: adminUser.token,
        body: { reason: 'Issued to wrong department' },
      }
    )
    assert.equal(revokeRes.status, 200)
    assert.equal(revokeRes.body.data.status, 'REVOKED')

    const adminInvList = await apiJson<any[]>('/api/auth/admin/faculty-invitations', {
      token: adminUser.token,
    })
    assert.equal(adminInvList.status, 200)
    assert.ok(Array.isArray(adminInvList.body.data))
    const listedTarget = adminInvList.body.data.find((i: any) => i.id === revokeTarget.body.data.invitation.id)
    assert.equal(listedTarget?.status, 'REVOKED')
    assert.equal((listedTarget as any)?.tokenHash, undefined)

    const validateRevoked = await apiJson('/api/auth/faculty-invitations/validate', {
      method: 'POST',
      body: { token: revokeTarget.body.data.invitationToken },
    })
    assert.equal(validateRevoked.status, 403)
    assert.equal(validateRevoked.body.error?.code, 'INVITATION_REVOKED')

    // 8. Expired invitation rejection
    const expInvite = await authService.createFacultyInvitation(adminUser.id, 'Admin', {
      intendedEmail: 'expired.faculty@rvce.edu.in',
      department: 'Civil Engineering',
    })
    await FacultyInvitationRepository.updateById(expInvite.invitation.id, {
      expiresAt: new Date(Date.now() - 60_000),
    })
    await assert.rejects(
      () => authService.validateFacultyInvitation(expInvite.invitationToken),
      (err: any) => err?.code === 'INVITATION_EXPIRED'
    )
  })

  it('supports pending faculty access requests, enforces admin approval before login or supervision, and respects disable toggle', async () => {
    const reqEmail = 'pending.prof@rvce.edu.in'
    const password = 'FacultyRequest@2026'

    // 1. Faculty submits access request without invite
    const submitReq = await apiJson('/api/auth/faculty/request-access', {
      method: 'POST',
      body: {
        fullName: 'Prof. Arvind Rao',
        email: reqEmail,
        password,
        department: 'Artificial Intelligence & Machine Learning',
        collegeName: 'RV College of Engineering',
        usnOrEmployeeId: 'FAC-RV-204',
        semesterOrDesignation: 'Assistant Professor',
        reason: 'Supervising 6th sem AI mini-projects',
      },
    })
    assert.equal(submitReq.status, 201)
    assert.equal(submitReq.body.data.requestStatus, 'PENDING_APPROVAL')
    const reqUserId = submitReq.body.data.user.id as string
    assert.equal(submitReq.body.data.user.approvalStatus, 'PENDING_APPROVAL')

    // 2. Unapproved faculty CANNOT log in and receives no session token
    const blockedLogin = await apiJson('/api/auth/login', {
      method: 'POST',
      body: { email: reqEmail, password },
    })
    assert.equal(blockedLogin.status, 403)
    assert.equal(blockedLogin.body.error?.code, 'FACULTY_APPROVAL_PENDING')

    // 3. Pending faculty does NOT appear in active guide directory
    const studentToken = await apiJson('/api/auth/admin/faculty-requests', {
      token: adminUser.token,
    })
    assert.equal(studentToken.status, 200)
    assert.ok(studentToken.body.data.some((u: any) => u.id === reqUserId))

    const guidesBefore = await apiJson<any[]>('/api/registrations/guides', {
      token: adminUser.token,
    })
    assert.equal(guidesBefore.status, 200)
    assert.equal(
      (guidesBefore.body.data || []).some((g) => g.id === reqUserId),
      false
    )

    // 3b. Unauthorized roles cannot approve/reject faculty requests or manage invitations
    const stuReqList = await apiJson('/api/auth/admin/faculty-requests', {
      token: completedStudentToken,
    })
    assert.equal(stuReqList.status, 403)
    const stuApproveAttempt = await apiJson(`/api/auth/admin/faculty-requests/${reqUserId}/decision`, {
      method: 'POST',
      token: completedStudentToken,
      body: { decision: 'APPROVE' },
    })
    assert.equal(stuApproveAttempt.status, 403)
    const stuInvCreate = await apiJson('/api/auth/admin/faculty-invitations', {
      method: 'POST',
      token: completedStudentToken,
      body: { intendedEmail: 'unauthorized.invite@rvce.edu.in' },
    })
    assert.equal(stuInvCreate.status, 403)

    // 3c. Pending faculty cannot be assigned as project guide or schedule guide
    const assignPendingGuide = await apiJson(
      `/api/registrations/${createdRegProjectId}/assign-guide`,
      {
        method: 'POST',
        token: adminUser.token,
        body: { facultyGuideId: reqUserId },
      }
    )
    assert.equal(assignPendingGuide.status, 400)
    assert.equal(assignPendingGuide.body.error?.code, 'INVALID_FACULTY_GUIDE')

    await seedScheduleTemplates()
    const templates = await scheduleService.listTemplates()
    await assert.rejects(
      () =>
        scheduleService.initializeSchedule(
          { id: adminUser.id, role: 'admin', fullName: 'Admin', email: adminUser.user.email },
          {
            projectId: createdRegProjectId,
            templateId: templates[0].id,
            facultyGuideId: reqUserId,
            assignedStudents: [{ studentId: completedStudentId, isTeamLeader: true }],
            calendarConfig: {
              timezone: 'UTC_DATE_ONLY',
              projectStartDate: '2026-08-03',
              workingDays: [1, 2, 3, 4, 5],
              holidays: [],
            },
          }
        ),
      (err: any) => err?.code === 'INVALID_FACULTY_GUIDE'
    )

    const synthChallenge = await ReproductionChallengeRepository.create({
      targetProjectId: createdRegProjectId,
      targetProjectTitle: 'Synthetic Continuity Guard Target',
      challengerTeamId: createdTeamId,
      challengerTeamName: 'Asha Innovators',
      challengerOwnerId: completedStudentId,
      supervisorResolutionStatus: 'NEEDS_ADMIN_ASSIGNMENT',
      adminAssignedSupervisor: false,
      status: 'IN_PROGRESS',
      reproductionOutcome: 'NOT_EVALUATED',
      modificationOutcome: 'NOT_PROPOSED',
      steps: [],
      technicalBlockers: [],
      contextNotes: [],
    })
    const assignPendingSup = await apiJson(
      `/api/continuity/reproductions/${synthChallenge.id}/assign-supervisor`,
      {
        method: 'POST',
        token: adminUser.token,
        body: { facultyId: reqUserId },
      }
    )
    assert.equal(assignPendingSup.status, 409)
    assert.equal(assignPendingSup.body.error?.code, 'FACULTY_SUPERVISOR_UNAPPROVED')

    // 4. Admin approves pending faculty request -> login unlocked & appears in active guides
    const approveRes = await apiJson(`/api/auth/admin/faculty-requests/${reqUserId}/decision`, {
      method: 'POST',
      token: adminUser.token,
      body: { decision: 'APPROVE' },
    })
    assert.equal(approveRes.status, 200)
    assert.equal(approveRes.body.data.approvalStatus, 'APPROVED')

    const approvedLogin = await apiJson('/api/auth/login', {
      method: 'POST',
      body: { email: reqEmail, password },
    })
    assert.equal(approvedLogin.status, 200)
    assert.ok(approvedLogin.body.data.token)

    const guidesAfter = await apiJson<any[]>('/api/registrations/guides', {
      token: approvedLogin.body.data.token,
    })
    assert.equal(guidesAfter.status, 200)
    assert.equal(
      (guidesAfter.body.data || []).some((g) => g.id === reqUserId),
      true
    )

    // Approved faculty also blocked from Admin endpoints (role separation)
    const facInviteAttempt = await apiJson('/api/auth/admin/faculty-invitations', {
      method: 'POST',
      token: approvedLogin.body.data.token,
      body: { intendedEmail: 'fac.escalate@rvce.edu.in' },
    })
    assert.equal(facInviteAttempt.status, 403)

    // 5. Rejected faculty request stays locked out with clear rejection status
    const rejectReq = await apiJson('/api/auth/faculty/request-access', {
      method: 'POST',
      body: {
        fullName: 'External Declined',
        email: 'declined.prof@example.com',
        password,
        department: 'Computer Science & Engineering',
      },
    })
    assert.equal(rejectReq.status, 201)
    const declinedId = rejectReq.body.data.user.id as string

    const rejectDecision = await apiJson(`/api/auth/admin/faculty-requests/${declinedId}/decision`, {
      method: 'POST',
      token: adminUser.token,
      body: { decision: 'REJECT', reason: 'Use official institution email' },
    })
    assert.equal(rejectDecision.status, 200)
    assert.equal(rejectDecision.body.data.approvalStatus, 'REJECTED')

    const declinedLogin = await apiJson('/api/auth/login', {
      method: 'POST',
      body: { email: 'declined.prof@example.com', password },
    })
    assert.equal(declinedLogin.status, 403)
    assert.equal(declinedLogin.body.error?.code, 'FACULTY_ACCESS_REJECTED')

    // 6. Disabling FACULTY_SELF_REQUEST_ENABLED rejects access requests
    const prevSetting = config.FACULTY_SELF_REQUEST_ENABLED
    config.FACULTY_SELF_REQUEST_ENABLED = 'false'
    try {
      await assert.rejects(
        () =>
          authService.requestFacultyAccess({
            fullName: 'Disabled Test',
            email: 'disabled.req@rvce.edu.in',
            password,
            department: 'Computer Science & Engineering',
          }),
        (err: any) => err?.code === 'FACULTY_SELF_REQUEST_DISABLED'
      )
    } finally {
      config.FACULTY_SELF_REQUEST_ENABLED = prevSetting
    }
  })

  it('safely provisions administrator accounts via restricted CLI helper without elevating existing users or creating duplicates', async () => {
    const cliAdminEmail = 'cli.admin@rvce.edu.in'
    const cliPassword = 'CliAdminStrong@2026'

    // 1. Aborts safely when confirmation is omitted
    const aborted = await provisionAdminCliAccount({
      email: cliAdminEmail,
      password: cliPassword,
      fullName: 'CLI Institutional Admin',
      department: 'Administration',
      confirmed: false,
    })
    assert.equal(aborted.created, false)
    assert.equal(await UserRepository.findByEmail(cliAdminEmail), null)

    // 2. Enforces password strength
    await assert.rejects(
      () =>
        provisionAdminCliAccount({
          email: cliAdminEmail,
          password: 'password123',
          fullName: 'CLI Institutional Admin',
          confirmed: true,
        }),
      (err: any) => err?.code === 'WEAK_PASSWORD'
    )

    // 3. Refuses to elevate or overwrite existing student or faculty accounts
    await assert.rejects(
      () =>
        provisionAdminCliAccount({
          email: 'short.student@rvce.edu.in',
          password: cliPassword,
          fullName: 'Attempted Student Elevation',
          confirmed: true,
        }),
      (err: any) => err?.code === 'ROLE_ELEVATION_FORBIDDEN'
    )
    await assert.rejects(
      () =>
        provisionAdminCliAccount({
          email: 'pending.prof@rvce.edu.in',
          password: cliPassword,
          fullName: 'Attempted Faculty Elevation',
          confirmed: true,
        }),
      (err: any) => err?.code === 'ROLE_ELEVATION_FORBIDDEN'
    )

    // 4. Provisions active approved admin account and grants real login & admin permissions
    const createdRes = await provisionAdminCliAccount({
      email: cliAdminEmail,
      password: cliPassword,
      fullName: 'CLI Institutional Admin',
      department: 'Administration',
      collegeName: 'RV College of Engineering',
      confirmed: true,
    })
    assert.equal(createdRes.created, true)
    assert.equal(createdRes.admin?.role, 'admin')
    assert.equal(createdRes.admin?.isActive, true)
    assert.equal(createdRes.admin?.approvalStatus, 'APPROVED')

    const loginRes = await authService.login({ email: cliAdminEmail, password: cliPassword })
    assert.ok(loginRes.token)
    assert.equal(loginRes.user.role, 'admin')

    const adminOverviewRes = await apiJson('/api/registrations/admin/overview', {
      token: loginRes.token,
    })
    assert.equal(adminOverviewRes.status, 200)

    const studentOverviewAttempt = await apiJson('/api/registrations/admin/overview', {
      token: completedStudentToken,
    })
    assert.equal(studentOverviewAttempt.status, 403)

    // Verify all 3 roles access their dashboard endpoints with role separation preserved
    const [stuDash, facLogin, admDash] = await Promise.all([
      apiJson('/api/workspace/dashboard', { token: completedStudentToken }),
      apiJson('/api/workspace/dashboard', { token: adminUser.token }),
      apiJson('/api/workspace/dashboard', { token: loginRes.token }),
    ])
    assert.equal(stuDash.status, 200)
    assert.equal(stuDash.body.data.user.role, 'student')
    assert.equal(facLogin.status, 200)
    assert.equal(admDash.status, 200)
    assert.equal(admDash.body.data.user.role, 'admin')

    // 5. Rejects duplicate administrator accounts
    await assert.rejects(
      () =>
        provisionAdminCliAccount({
          email: cliAdminEmail,
          password: cliPassword,
          fullName: 'Duplicate CLI Admin',
          confirmed: true,
        }),
      (err: any) => err?.code === 'DUPLICATE_ADMIN'
    )
  })
})
