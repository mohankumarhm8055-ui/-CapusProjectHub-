import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import mongoose from 'mongoose'
import { createApp } from '../app.js'
import { connectDatabase, disconnectDatabase } from '../config/db.js'
import { ProjectRepository } from '../modules/repository/project.model.js'
import { seedRepository } from '../modules/repository/repository.seeder.js'
import { seedScheduleTemplates } from '../modules/schedules/schedule.seeder.js'
import {
  closeTestServer,
  createAuthenticatedTestUser,
  startTestServer,
  type TestAuthSession,
} from './helpers/testAuth.js'

const TEST_MONGO_URI = 'mongodb://127.0.0.1:27017/campusprojecthub_milestone2_test'

describe('MILESTONE 2 — Complete Academic Project Lifecycle E2E & Security Suite', () => {
  let server: http.Server | null = null
  let baseUrl = ''
  const origAllowFallback = process.env.ALLOW_INMEMORY_FALLBACK

  let adminUser: TestAuthSession
  let faculty1: TestAuthSession
  let faculty2: TestAuthSession
  let studentLead: TestAuthSession
  let studentMember: TestAuthSession
  let outsiderStudent: TestAuthSession

  let projectId = ''
  let proposalId = ''
  let teamId = ''
  let scheduleId = ''
  let templateId = ''

  async function apiJson(
    path: string,
    opts: { method?: string; headers?: Record<string, string>; body?: any } = {}
  ) {
    const res = await fetch(`${baseUrl}${path}`, {
      method: opts.method || 'GET',
      headers: {
        ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
        ...(opts.headers || {}),
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    })
    const payload = (await res.json().catch(() => ({}))) as any
    return { status: res.status, payload }
  }

  before(async () => {
    delete process.env.ALLOW_INMEMORY_FALLBACK
    await connectDatabase(TEST_MONGO_URI)
    await mongoose.connection.db!.dropDatabase()
    await seedRepository()
    await seedScheduleTemplates()

    adminUser = await createAuthenticatedTestUser({
      label: 'm2-admin',
      role: 'admin',
      fullName: 'Registrar Admin M2',
      department: 'Computer Science & Engineering',
    })
    faculty1 = await createAuthenticatedTestUser({
      label: 'm2-faculty1',
      role: 'faculty',
      fullName: 'Dr. Kavitha Rao',
      department: 'Computer Science & Engineering',
    })
    faculty2 = await createAuthenticatedTestUser({
      label: 'm2-faculty2',
      role: 'faculty',
      fullName: 'Prof. Arvind Menon',
      department: 'Information Science & Engineering',
    })
    studentLead = await createAuthenticatedTestUser({
      label: 'm2-lead',
      role: 'student',
      fullName: 'Ananya Verma',
      department: 'Computer Science & Engineering',
    })
    studentMember = await createAuthenticatedTestUser({
      label: 'm2-member',
      role: 'student',
      fullName: 'Karthik Nair',
      department: 'Computer Science & Engineering',
    })
    outsiderStudent = await createAuthenticatedTestUser({
      label: 'm2-outsider',
      role: 'student',
      fullName: 'Rohan Outsider',
      department: 'Mechanical Engineering',
    })
    delete process.env.ALLOW_INMEMORY_FALLBACK

    const started = await startTestServer(createApp())
    server = started.server
    baseUrl = started.baseUrl

    const tplRes = await apiJson('/api/schedules/templates', { headers: faculty1.headers })
    templateId = tplRes.payload.data[0].id
  })

  after(async () => {
    await closeTestServer(server)
    if (mongoose.connection.readyState === 1 && mongoose.connection.db) {
      await mongoose.connection.db.dropDatabase()
    }
    await disconnectDatabase()
    if (origAllowFallback !== undefined) {
      process.env.ALLOW_INMEMORY_FALLBACK = origAllowFallback
    } else {
      delete process.env.ALLOW_INMEMORY_FALLBACK
    }
  })

  it('1. Student creates a draft registration with NOT_PUBLISHED isolation and updates it cleanly', async () => {
    const createRes = await apiJson('/api/registrations', {
      method: 'POST',
      headers: studentLead.headers,
      body: {
        projectType: 'MAJOR_PROJECT',
        title: 'AI Campus Lab Equipment Fault Predictor',
        problemStatement: 'Prevent unexpected lab equipment downtime through predictive telemetry analytics.',
        objectives: ['Ingest sensor telemetry', 'Predict fault likelihood 48h ahead'],
        proposedFeatures: ['Anomaly Dashboard', 'Maintenance Alerting'],
        scope: 'Covers ECE and CSE instructional laboratories.',
        domain: 'Artificial Intelligence & IoT',
        technologies: ['React', 'Node.js', 'MongoDB', 'Python'],
        expectedOutcomes: ['30% reduction in lab downtime'],
        academicYear: '2026-2027',
        department: 'Computer Science & Engineering',
        semester: '8th Semester',
        facultyGuideId: faculty1.id,
        submitImmediately: false,
      },
    })
    assert.equal(createRes.status, 201)
    projectId = createRes.payload.data.project.id
    proposalId = createRes.payload.data.proposal.id
    assert.equal(createRes.payload.data.project.projectType, 'MAJOR_PROJECT')
    assert.equal(createRes.payload.data.project.academicStatus, 'DRAFT')
    assert.equal(createRes.payload.data.project.publicationStatus, 'NOT_PUBLISHED')
    assert.equal(createRes.payload.data.project.facultyGuide.facultyId, faculty1.id)

    // Must NOT appear in public repository search
    const repoSearch = await apiJson('/api/repository/search?query=AI Campus Lab Equipment Fault Predictor', {
      headers: outsiderStudent.headers,
    })
    assert.equal(repoSearch.status, 200)
    assert.equal(repoSearch.payload.data.some((p: any) => p.id === projectId), false)

    // Owner updates draft
    const updateRes = await apiJson(`/api/registrations/${projectId}`, {
      method: 'PUT',
      headers: studentLead.headers,
      body: { scope: 'Covers CSE, ISE, and ECE instructional laboratories.' },
    })
    assert.equal(updateRes.status, 200)
    assert.ok(updateRes.payload.data.project.scope.includes('ISE'))

    // Outsider student cannot read or edit
    assert.equal(
      (await apiJson(`/api/registrations/${projectId}`, { headers: outsiderStudent.headers })).status,
      403
    )
    assert.equal(
      (
        await apiJson(`/api/registrations/${projectId}`, {
          method: 'PUT',
          headers: outsiderStudent.headers,
          body: { title: 'Hijacked Title' },
        })
      ).status,
      403
    )
  })

  it('2. Student creates ProjectTeam, invites member, prevents duplicates/overflow, and member accepts', async () => {
    const teamCreate = await apiJson('/api/teams', {
      method: 'POST',
      headers: studentLead.headers,
      body: { projectId, name: 'LabPulse Squad', maxMembers: 2 },
    })
    assert.equal(teamCreate.status, 201)
    teamId = teamCreate.payload.data.id
    assert.equal(teamCreate.payload.data.ownerId, studentLead.id)

    // Outsider cannot invite
    assert.equal(
      (
        await apiJson(`/api/teams/${teamId}/invite`, {
          method: 'POST',
          headers: outsiderStudent.headers,
          body: { identifier: studentMember.user.email },
        })
      ).status,
      403
    )

    // Invite studentMember by email
    const inviteRes = await apiJson(`/api/teams/${teamId}/invite`, {
      method: 'POST',
      headers: studentLead.headers,
      body: { identifier: studentMember.user.email },
    })
    assert.equal(inviteRes.status, 200)
    assert.equal(inviteRes.payload.data.members.length, 2)

    // Duplicate invite & capacity limit (maxMembers = 2) rejected
    assert.equal(
      (
        await apiJson(`/api/teams/${teamId}/invite`, {
          method: 'POST',
          headers: studentLead.headers,
          body: { identifier: studentMember.user.email },
        })
      ).status,
      409
    )
    assert.equal(
      (
        await apiJson(`/api/teams/${teamId}/invite`, {
          method: 'POST',
          headers: studentLead.headers,
          body: { identifier: outsiderStudent.user.email },
        })
      ).status,
      409
    )

    // Uninvited student cannot accept
    assert.equal(
      (
        await apiJson(`/api/teams/${teamId}/respond`, {
          method: 'POST',
          headers: outsiderStudent.headers,
          body: { decision: 'ACCEPT' },
        })
      ).status,
      403
    )

    // Invited member accepts -> syncs into Project & registration view
    const acceptRes = await apiJson(`/api/teams/${teamId}/respond`, {
      method: 'POST',
      headers: studentMember.headers,
      body: { decision: 'ACCEPT' },
    })
    assert.equal(acceptRes.status, 200)
    const memberEntry = acceptRes.payload.data.members.find((m: any) => m.studentId === studentMember.id)
    assert.equal(memberEntry.invitationStatus, 'ACCEPTED')

    const memberRegs = await apiJson('/api/registrations/my', { headers: studentMember.headers })
    assert.equal(memberRegs.status, 200)
    assert.ok(memberRegs.payload.data.some((r: any) => r.project.id === projectId))
  })

  it('3. Student submits registration, faculty requests changes, student revises & resubmits, faculty approves', async () => {
    const submitRes = await apiJson(`/api/registrations/${projectId}/submit`, {
      method: 'POST',
      headers: studentLead.headers,
      body: { comments: 'Ready for guide review.' },
    })
    assert.equal(submitRes.status, 200)
    assert.equal(submitRes.payload.data.project.academicStatus, 'SUBMITTED')

    // Duplicate submit rejected
    assert.equal(
      (await apiJson(`/api/registrations/${projectId}/submit`, { method: 'POST', headers: studentLead.headers })).status,
      409
    )

    // Student cannot approve own proposal
    assert.equal(
      (
        await apiJson(`/api/registrations/${projectId}/review`, {
          method: 'POST',
          headers: studentLead.headers,
          body: { decision: 'APPROVED', comments: 'Self approve' },
        })
      ).status,
      403
    )

    // Unrelated faculty2 cannot list, read, or review faculty1's assigned registration
    const f2List = await apiJson('/api/registrations/faculty', { headers: faculty2.headers })
    assert.equal(f2List.status, 200)
    assert.equal(f2List.payload.data.some((r: any) => r.project.id === projectId), false)
    assert.equal((await apiJson(`/api/registrations/${projectId}`, { headers: faculty2.headers })).status, 403)
    assert.equal(
      (
        await apiJson(`/api/registrations/${projectId}/review`, {
          method: 'POST',
          headers: faculty2.headers,
          body: { decision: 'APPROVED', comments: 'Cross-guide hijack' },
        })
      ).status,
      403
    )

    // Assigned faculty1 lists and requests changes
    const f1List = await apiJson('/api/registrations/faculty?projectType=MAJOR_PROJECT&status=SUBMITTED', {
      headers: faculty1.headers,
    })
    assert.equal(f1List.status, 200)
    assert.ok(f1List.payload.data.some((r: any) => r.project.id === projectId))

    const changesRes = await apiJson(`/api/registrations/${projectId}/review`, {
      method: 'POST',
      headers: faculty1.headers,
      body: { decision: 'CHANGES_REQUESTED', comments: 'Specify sensor sampling rate and fallback model.' },
    })
    assert.equal(changesRes.status, 200)
    assert.equal(changesRes.payload.data.project.academicStatus, 'CHANGES_REQUESTED')

    // Student revises and resubmits
    const reviseRes = await apiJson(`/api/registrations/${projectId}`, {
      method: 'PUT',
      headers: studentLead.headers,
      body: { expectedOutcomes: ['30% reduction in lab downtime', '1Hz telemetry sampling with rule-based fallback'] },
    })
    assert.equal(reviseRes.status, 200)

    const resubRes = await apiJson(`/api/registrations/${projectId}/submit`, {
      method: 'POST',
      headers: studentLead.headers,
      body: { comments: 'Added telemetry sampling rate and fallback architecture.' },
    })
    assert.equal(resubRes.status, 200)
    assert.equal(resubRes.payload.data.project.academicStatus, 'SUBMITTED')

    // Faculty1 approves proposal (keeps publicationStatus NOT_PUBLISHED and locks team)
    const approveRes = await apiJson(`/api/registrations/${projectId}/review`, {
      method: 'POST',
      headers: faculty1.headers,
      body: { decision: 'APPROVED', comments: 'Well scoped. Approved to start project execution.' },
    })
    assert.equal(approveRes.status, 200)
    assert.equal(approveRes.payload.data.project.academicStatus, 'APPROVED')
    assert.equal(approveRes.payload.data.project.publicationStatus, 'NOT_PUBLISHED')
    assert.equal(approveRes.payload.data.team.status, 'LOCKED')

    // Approved active project MUST still remain hidden from public repository search
    const searchAfterApprove = await apiJson('/api/repository/search?query=AI Campus Lab Equipment Fault Predictor', {
      headers: outsiderStudent.headers,
    })
    assert.equal(searchAfterApprove.payload.data.some((p: any) => p.id === projectId), false)
  })

  it('4. Admin assigns/reassigns guide, views overview, and rejects unauthorized admin calls', async () => {
    // Non-admin rejected from admin overview
    assert.equal((await apiJson('/api/registrations/admin/overview', { headers: faculty1.headers })).status, 403)
    assert.equal((await apiJson('/api/registrations/admin/overview', { headers: studentLead.headers })).status, 403)

    // Unrelated faculty2 cannot reassign guide
    assert.equal(
      (
        await apiJson(`/api/registrations/${projectId}/assign-guide`, {
          method: 'POST',
          headers: faculty2.headers,
          body: { facultyGuideId: faculty2.id, reason: 'Unauthorized takeover' },
        })
      ).status,
      403
    )

    // Admin reassigns guide to faculty2, then assigns back to faculty1 cleanly
    const reassign1 = await apiJson(`/api/registrations/${projectId}/assign-guide`, {
      method: 'POST',
      headers: adminUser.headers,
      body: { facultyGuideId: faculty2.id, reason: 'Departmental workload balance' },
    })
    assert.equal(reassign1.status, 200)
    assert.equal(reassign1.payload.data.project.facultyGuide.facultyId, faculty2.id)
    assert.equal(reassign1.payload.data.proposal.submission.facultyId, faculty2.id)
    assert.equal(reassign1.payload.data.team.facultyGuideId, faculty2.id)

    const overviewRes = await apiJson('/api/registrations/admin/overview', { headers: adminUser.headers })
    assert.equal(overviewRes.status, 200)
    assert.ok(overviewRes.payload.data.stats.totalUsers >= 6)
    assert.ok(overviewRes.payload.data.stats.totalRegistrations >= 1)
    assert.ok(overviewRes.payload.data.recentAuditLogs.some((l: any) => l.action === 'GUIDE_REASSIGNED'))

    // Reassign back to faculty1 for schedule initialization test
    await apiJson(`/api/registrations/${projectId}/assign-guide`, {
      method: 'POST',
      headers: adminUser.headers,
      body: { facultyGuideId: faculty1.id, reason: 'Restored original guide' },
    })
  })

  it('5. Connects approved project + team to existing ProjectSchedule workflow, prevents duplicates, and preserves historical repo', async () => {
    const todayIso = new Date().toISOString().slice(0, 10)
    const initRes = await apiJson(`/api/registrations/${projectId}/initialize-schedule`, {
      method: 'POST',
      headers: faculty1.headers,
      body: {
        templateId,
        calendarConfig: {
          timezone: 'UTC_DATE_ONLY',
          projectStartDate: todayIso,
          workingDays: [1, 2, 3, 4, 5],
          holidays: [],
        },
      },
    })
    assert.equal(initRes.status, 201)
    scheduleId = initRes.payload.data.schedule.id
    assert.equal(initRes.payload.data.bundle.project.academicStatus, 'IN_PROGRESS')
    assert.equal(initRes.payload.data.bundle.project.publicationStatus, 'NOT_PUBLISHED')
    assert.equal(initRes.payload.data.schedule.assignedStudentIds.length, 2)
    assert.ok(initRes.payload.data.schedule.assignedStudentIds.includes(studentLead.id))
    assert.ok(initRes.payload.data.schedule.assignedStudentIds.includes(studentMember.id))

    // Duplicate schedule initialization is blocked (409)
    const dupInit = await apiJson(`/api/registrations/${projectId}/initialize-schedule`, {
      method: 'POST',
      headers: faculty1.headers,
      body: {
        templateId,
        calendarConfig: {
          timezone: 'UTC_DATE_ONLY',
          projectStartDate: todayIso,
          workingDays: [1, 2, 3, 4, 5],
          holidays: [],
        },
      },
    })
    assert.equal(dupInit.status, 409)

    // Historical seeded repository projects remain untouched & accessible
    const repoSearch = await apiJson('/api/repository/search?query=AI Healthcare Prediction System', {
      headers: studentLead.headers,
    })
    assert.equal(repoSearch.status, 200)
    assert.ok(repoSearch.payload.data.length >= 1)

    // Deactivated user is blocked from protected lifecycle actions
    await apiJson(`/api/auth/admin/users/${outsiderStudent.id}/status`, {
      method: 'PATCH',
      headers: adminUser.headers,
      body: { isActive: false },
    })
    assert.equal(
      (await apiJson('/api/registrations/my', { headers: outsiderStudent.headers })).status,
      401
    )

    // Verify persistence across MongoDB disconnect & reconnect
    await disconnectDatabase()
    await connectDatabase(TEST_MONGO_URI)
    const reloaded = await ProjectRepository.findById(projectId)
    assert.equal(reloaded?.sourceScheduleId, scheduleId)
    assert.equal(reloaded?.academicStatus, 'IN_PROGRESS')
    assert.equal(reloaded?.publicationStatus, 'NOT_PUBLISHED')
    assert.ok(proposalId)
  })

  it('6. Revokes former guide schedule access after reassignment and rolls back partial guide-update failures', async () => {
    const { ProjectScheduleRepository } = await import('../modules/schedules/schedule.model.js')

    // Reassign guide from faculty1 -> faculty2 after schedule initialization
    const reassignRes = await apiJson(`/api/registrations/${projectId}/assign-guide`, {
      method: 'POST',
      headers: adminUser.headers,
      body: { facultyGuideId: faculty2.id, reason: 'Post-schedule faculty handover' },
    })
    assert.equal(reassignRes.status, 200)
    assert.equal(reassignRes.payload.data.schedule.facultyGuideId, faculty2.id)
    assert.equal(reassignRes.payload.data.schedule.createdByFacultyId, faculty2.id)

    // Former guide (faculty1) loses access to registration AND linked schedule
    assert.equal((await apiJson(`/api/registrations/${projectId}`, { headers: faculty1.headers })).status, 403)
    assert.equal((await apiJson(`/api/schedules/${scheduleId}`, { headers: faculty1.headers })).status, 403)

    // New guide (faculty2) has access to both
    assert.equal((await apiJson(`/api/registrations/${projectId}`, { headers: faculty2.headers })).status, 200)
    assert.equal((await apiJson(`/api/schedules/${scheduleId}`, { headers: faculty2.headers })).status, 200)

    // Simulate a partial failure on ProjectScheduleRepository.update and verify rollback consistency
    const originalUpdate = ProjectScheduleRepository.update
    let failOnce = true
    ProjectScheduleRepository.update = async (...args: Parameters<typeof originalUpdate>) => {
      if (failOnce) {
        failOnce = false
        throw new Error('Simulated schedule write failure')
      }
      return originalUpdate.apply(ProjectScheduleRepository, args)
    }

    try {
      const failedReassign = await apiJson(`/api/registrations/${projectId}/assign-guide`, {
        method: 'POST',
        headers: adminUser.headers,
        body: { facultyGuideId: faculty1.id, reason: 'Should roll back on schedule error' },
      })
      assert.equal(failedReassign.status, 500)
    } finally {
      ProjectScheduleRepository.update = originalUpdate
    }

    // All four linked records must still consistently point to faculty2
    const afterRollback = await apiJson(`/api/registrations/${projectId}`, { headers: adminUser.headers })
    assert.equal(afterRollback.status, 200)
    assert.equal(afterRollback.payload.data.project.facultyGuide.facultyId, faculty2.id)
    assert.equal(afterRollback.payload.data.proposal.submission.facultyId, faculty2.id)
    assert.equal(afterRollback.payload.data.team.facultyGuideId, faculty2.id)
    assert.equal(afterRollback.payload.data.schedule.facultyGuideId, faculty2.id)
  })

  it('7. Enforces unique active/locked team per project under concurrent creates and permits recreation after disband', async () => {
    const { MongoProjectTeamModel, ProjectTeamRepository } = await import(
      '../modules/teams/team.model.js'
    )
    await MongoProjectTeamModel.createIndexes()

    const syntheticProjectId = 'proj-concurrent-unique-index-test'
    const basePayload = {
      name: 'Concurrent Index Test Team',
      projectId: syntheticProjectId,
      ownerId: studentLead.id,
      facultyGuideId: faculty2.id,
      facultyGuideName: faculty2.user.fullName,
      maxMembers: 4,
      status: 'ACTIVE' as const,
      members: [
        {
          studentId: studentLead.id,
          fullName: studentLead.user.fullName,
          email: studentLead.user.email,
          role: 'LEADER' as const,
          invitationStatus: 'ACCEPTED' as const,
          invitedBy: studentLead.id,
        },
      ],
    }

    const results = await Promise.allSettled([
      ProjectTeamRepository.create(basePayload),
      ProjectTeamRepository.create({ ...basePayload, name: 'Concurrent Duplicate Team' }),
    ])

    const fulfilled = results.filter(
      (r): r is PromiseFulfilledResult<Awaited<ReturnType<typeof ProjectTeamRepository.create>>> =>
        r.status === 'fulfilled'
    )
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected')

    assert.equal(fulfilled.length, 1)
    assert.equal(rejected.length, 1)
    assert.equal((rejected[0].reason as { statusCode?: number }).statusCode, 409)
    assert.equal((rejected[0].reason as { code?: string }).code, 'TEAM_ALREADY_EXISTS')

    // Disbanding the active team frees the partial unique index for a fresh team on the same project
    await ProjectTeamRepository.update(fulfilled[0].value.id, { status: 'DISBANDED' })
    const recreated = await ProjectTeamRepository.create({
      ...basePayload,
      name: 'Post-Disband Replacement Team',
    })
    assert.equal(recreated.status, 'ACTIVE')
    assert.equal(recreated.projectId, syntheticProjectId)
  })
})
