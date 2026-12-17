import assert from 'node:assert/strict'
import type { Server } from 'node:http'
import { after, before, describe, it } from 'node:test'
import { createApp } from '../app.js'
import { connectDatabase, disconnectDatabase } from '../config/db.js'
import { ensureContinuityIndexes } from '../modules/continuity/continuity.model.js'
import { ProjectEvidenceRepository } from '../modules/intelligence/intelligence.model.js'
import { AuditLogRepository } from '../modules/repository/auditLog.model.js'
import { ProjectRepository } from '../modules/repository/project.model.js'
import { ScheduleTemplateRepository } from '../modules/schedules/schedule.model.js'
import { seedScheduleTemplates } from '../modules/schedules/schedule.seeder.js'
import { ProjectTaskRepository } from '../modules/workspace/projectTask.model.js'
import {
  closeTestServer,
  createAuthenticatedTestUser,
  startTestServer,
  type TestAuthSession,
} from './helpers/testAuth.js'

const TEST_MONGO_URI =
  process.env.TEST_MONGODB_URI ||
  'mongodb://127.0.0.1:27017/campusprojecthub_continuity_phase2_test'

let server: Server
let baseUrl = ''

let adminUser: TestAuthSession
let faculty1: TestAuthSession
let faculty2: TestAuthSession
let studentLead: TestAuthSession
let studentMember: TestAuthSession
let challengerLead: TestAuthSession
let challengerMember: TestAuthSession
let outsiderStudent: TestAuthSession

let projectId = ''
let otherProjectId = ''
let teamId = ''
let overlappingTeamId = ''
let challengerTeamId = ''
let taskId = ''
let otherTaskId = ''
let decision1Id = ''
let understandingMemberRecordId = ''
let challengeId = ''

async function apiJson(
  path: string,
  opts: {
    method?: string
    headers?: Record<string, string>
    body?: unknown
  } = {}
): Promise<{ status: number; payload: any }> {
  const headers: Record<string, string> = { ...(opts.headers || {}) }
  let body: string | undefined
  if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(opts.body)
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method: opts.method || 'GET',
    headers,
    body,
  })
  const payload = await res.json().catch(() => ({}))
  return { status: res.status, payload }
}

describe('CONTINUITY PHASE 2 — Secure Service, API Integration & RBAC Suite', () => {
  before(async () => {
    await connectDatabase(TEST_MONGO_URI)
    const mongoose = (await import('mongoose')).default
    await mongoose.connection.db!.dropDatabase()

    const indexInit = await ensureContinuityIndexes()
    assert.equal(indexInit.initialized, true)
    assert.equal(indexInit.collections.length, 5)

    await seedScheduleTemplates()

    const app = createApp()
    const started = await startTestServer(app)
    server = started.server
    baseUrl = started.baseUrl

    adminUser = await createAuthenticatedTestUser({
      label: 'c2-admin',
      role: 'admin',
      fullName: 'Dr. Continuity Admin',
      department: 'Computer Science',
    })
    faculty1 = await createAuthenticatedTestUser({
      label: 'c2-faculty1',
      role: 'faculty',
      fullName: 'Prof. Original Guide',
      department: 'Computer Science',
    })
    faculty2 = await createAuthenticatedTestUser({
      label: 'c2-faculty2',
      role: 'faculty',
      fullName: 'Prof. Independent Reviewer',
      department: 'Computer Science',
    })
    studentLead = await createAuthenticatedTestUser({
      label: 'c2-orig-lead',
      role: 'student',
      fullName: 'Orig Lead Student',
      department: 'Computer Science',
    })
    studentMember = await createAuthenticatedTestUser({
      label: 'c2-orig-member',
      role: 'student',
      fullName: 'Orig Member Student',
      department: 'Computer Science',
    })
    challengerLead = await createAuthenticatedTestUser({
      label: 'c2-chal-lead',
      role: 'student',
      fullName: 'Challenger Lead',
      department: 'Computer Science',
    })
    challengerMember = await createAuthenticatedTestUser({
      label: 'c2-chal-member',
      role: 'student',
      fullName: 'Challenger Member',
      department: 'Computer Science',
    })
    outsiderStudent = await createAuthenticatedTestUser({
      label: 'c2-outsider',
      role: 'student',
      fullName: 'Outsider Student',
      department: 'Computer Science',
    })

    // Seed primary published project + team + approved registration + task + evidence
    const tpl = await ScheduleTemplateRepository.createTemplateWithVersion({
      code: 'C2_PLAN',
      name: 'Continuity Phase 2 Plan',
      description: 'Base schedule template.',
      targetDurationWeeks: 2,
      changelog: 'Initial',
      createdBy: adminUser.id,
      activities: [
        {
          sequenceNumber: 1,
          title: 'Build Core Service',
          description: 'Deliver API backend.',
          suggestedDurationDays: 7,
          isMandatory: true,
          requiredDeliverables: 'Repository + docs.',
          evidenceTypes: ['PDF_DOCUMENT'],
          weeklyUpdateRequired: false,
          studentUpdateInstructions: 'Submit repo.',
        },
      ],
    })

    const reg1 = await apiJson('/api/registrations', {
      method: 'POST',
      headers: studentLead.headers,
      body: {
        projectType: 'MAJOR_PROJECT',
        title: 'Campus Smart Energy Grid',
        problemStatement: 'Labs lack automated peak power anomaly telemetry.',
        objectives: ['Build ingestion pipeline', 'Provide setup handbook'],
        proposedFeatures: ['Ingestion API'],
        scope: 'Express + MongoDB telemetry platform',
        domain: 'IoT',
        technologies: ['TypeScript', 'Node.js', 'MongoDB'],
        expectedOutcomes: ['Real-time wattage visibility'],
        academicYear: '2026-27',
        department: 'Computer Science',
        facultyGuideId: faculty1.id,
        submitImmediately: false,
      },
    })
    assert.equal(reg1.status, 201)
    projectId = reg1.payload.data.project.id

    const t1 = await apiJson('/api/teams', {
      method: 'POST',
      headers: studentLead.headers,
      body: { projectId, name: 'GridSquad', maxMembers: 4 },
    })
    assert.equal(t1.status, 201)
    teamId = t1.payload.data.id

    await apiJson(`/api/teams/${teamId}/invite`, {
      method: 'POST',
      headers: studentLead.headers,
      body: { identifier: studentMember.user.email },
    })
    await apiJson(`/api/teams/${teamId}/respond`, {
      method: 'POST',
      headers: studentMember.headers,
      body: { decision: 'ACCEPT' },
    })

    await apiJson(`/api/registrations/${projectId}/submit`, {
      method: 'POST',
      headers: studentLead.headers,
      body: { comments: 'Ready for guide approval' },
    })
    await apiJson(`/api/registrations/${projectId}/review`, {
      method: 'POST',
      headers: faculty1.headers,
      body: { decision: 'APPROVED', comments: 'Approved.' },
    })
    await apiJson(`/api/registrations/${projectId}/initialize-schedule`, {
      method: 'POST',
      headers: faculty1.headers,
      body: {
        templateId: tpl.template.id,
        calendarConfig: {
          timezone: 'UTC_DATE_ONLY',
          projectStartDate: new Date().toISOString().slice(0, 10),
          workingDays: [1, 2, 3, 4, 5],
        },
      },
    })

    // Add real task & evidence record for primary project
    const task = await ProjectTaskRepository.create({
      projectId,
      title: 'Implement sensor packet API',
      description: 'Ingest sensor streams cleanly.',
      assignedTo: [studentLead.id],
      createdBy: studentLead.id,
      priority: 'HIGH',
      status: 'COMPLETED',
      dependencies: [],
      acceptanceCriteria: [],
      links: [],
      comments: [],
    })
    taskId = task.id

    await ProjectEvidenceRepository.upsertByKey({
      projectId,
      category: 'SOURCE_CODE',
      evidenceKey: 'github_repo',
      title: 'GitHub Repository',
      submittedValue: 'https://github.com/rvce/campus-smart-grid',
      verificationMethod: 'GITHUB_API_INSPECTION',
      verificationStatus: 'VERIFIED',
      verificationDetails: {
        summary: 'Verified GitHub repository is publicly reachable.',
        syntacticValid: true,
      },
      isApplicable: true,
      submittingUserId: studentLead.id,
      submittingUserName: studentLead.user.fullName,
    })

    // Seed second project + overlapping team (with studentMember) + clean disjoint challengerTeam
    const regOther = await apiJson('/api/registrations', {
      method: 'POST',
      headers: challengerLead.headers,
      body: {
        projectType: 'MINI_PROJECT',
        title: 'Disjoint Challenger Own Project',
        problemStatement: 'Independent mini project team.',
        objectives: ['Verify external projects'],
        proposedFeatures: ['Reproduction test harness'],
        scope: 'Independent student team workspace',
        domain: 'Systems',
        technologies: ['Node.js'],
        expectedOutcomes: ['Baseline validation'],
        academicYear: '2026-27',
        department: 'Computer Science',
        facultyGuideId: faculty1.id, // Intentionally conflicts with projectId's guide to test Admin resolution!
        submitImmediately: false,
      },
    })
    assert.equal(regOther.status, 201)
    otherProjectId = regOther.payload.data.project.id

    const otherTask = await ProjectTaskRepository.create({
      projectId: otherProjectId,
      title: 'Unrelated project task',
      description: 'Belongs to another project.',
      assignedTo: [challengerLead.id],
      createdBy: challengerLead.id,
      priority: 'LOW',
      status: 'TODO',
      dependencies: [],
      acceptanceCriteria: [],
      links: [],
      comments: [],
    })
    otherTaskId = otherTask.id

    const tChal = await apiJson('/api/teams', {
      method: 'POST',
      headers: challengerLead.headers,
      body: { projectId: otherProjectId, name: 'IndependentChallengers', maxMembers: 4 },
    })
    assert.equal(tChal.status, 201)
    challengerTeamId = tChal.payload.data.id

    await apiJson(`/api/teams/${challengerTeamId}/invite`, {
      method: 'POST',
      headers: challengerLead.headers,
      body: { identifier: challengerMember.user.email },
    })
    await apiJson(`/api/teams/${challengerTeamId}/respond`, {
      method: 'POST',
      headers: challengerMember.headers,
      body: { decision: 'ACCEPT' },
    })

    // Seed overlapping team where outsiderStudent leads and studentMember (from projectId) joins
    const regOverlap = await apiJson('/api/registrations', {
      method: 'POST',
      headers: outsiderStudent.headers,
      body: {
        projectType: 'MINI_PROJECT',
        title: 'Overlapping Team Draft Project',
        problemStatement: 'Used to verify disjoint challenger check.',
        objectives: ['Test overlap block'],
        proposedFeatures: ['None'],
        scope: 'Test overlap',
        domain: 'Systems',
        technologies: ['Node.js'],
        expectedOutcomes: ['Blocked'],
        academicYear: '2026-27',
        department: 'Computer Science',
        facultyGuideId: faculty2.id,
        submitImmediately: false,
      },
    })
    const overlapProjId = regOverlap.payload.data.project.id
    const tOverlap = await apiJson('/api/teams', {
      method: 'POST',
      headers: outsiderStudent.headers,
      body: { projectId: overlapProjId, name: 'OverlapSquad', maxMembers: 4 },
    })
    overlappingTeamId = tOverlap.payload.data.id
    await apiJson(`/api/teams/${overlappingTeamId}/invite`, {
      method: 'POST',
      headers: outsiderStudent.headers,
      body: { identifier: studentMember.user.email },
    })
    await apiJson(`/api/teams/${overlappingTeamId}/respond`, {
      method: 'POST',
      headers: studentMember.headers,
      body: { decision: 'ACCEPT' },
    })
  })

  after(async () => {
    await closeTestServer(server)
    const mongoose = (await import('mongoose')).default
    if (mongoose.connection.db) {
      await mongoose.connection.db.dropDatabase()
    }
    await disconnectDatabase()
  })

  it('1. Rejects unauthenticated, unpublished public access, outsider, and unassigned faculty calls', async () => {
    const unauthTrace = await apiJson(`/api/continuity/projects/${projectId}/traceability`)
    assert.equal(unauthTrace.status, 401)

    const unauthRepro = await apiJson('/api/continuity/reproductions')
    assert.equal(unauthRepro.status, 401)

    // Target project is NOT_PUBLISHED initially -> public dossier MUST reject 403
    const unpubPublic = await apiJson(`/api/continuity/public/projects/${projectId}`)
    assert.equal(unpubPublic.status, 403)
    assert.equal(unpubPublic.payload.error.code, 'PROJECT_NOT_PUBLISHED_FOR_CONTINUITY')

    // Outsider student and unassigned faculty2 blocked from internal project continuity APIs
    const outsiderRes = await apiJson(`/api/continuity/projects/${projectId}/decisions`, {
      headers: outsiderStudent.headers,
    })
    assert.equal(outsiderRes.status, 403)

    const unassignedFac = await apiJson(`/api/continuity/projects/${projectId}/traceability`, {
      headers: faculty2.headers,
    })
    assert.equal(unassignedFac.status, 403)
  })

  it('2. Manages Requirement Traceability with cross-project reference blocks, SSRF URL protection, duplicate prevention & review', async () => {
    // Reject cross-project task ID
    const badTask = await apiJson(`/api/continuity/projects/${projectId}/traceability`, {
      method: 'POST',
      headers: studentLead.headers,
      body: {
        objectiveKey: 'obj-ingestion',
        objectiveText: 'Ingest real-time telemetry reliably',
        linkedTaskIds: [otherTaskId],
      },
    })
    assert.equal(badTask.status, 400)
    assert.equal(badTask.payload.error.code, 'INVALID_LINKED_TASK')

    // Reject missing evidence key
    const badEvidence = await apiJson(`/api/continuity/projects/${projectId}/traceability`, {
      method: 'POST',
      headers: studentLead.headers,
      body: {
        objectiveKey: 'obj-ingestion',
        objectiveText: 'Ingest real-time telemetry reliably',
        linkedEvidenceKeys: ['nonexistent_key'],
      },
    })
    assert.equal(badEvidence.status, 400)
    assert.equal(badEvidence.payload.error.code, 'INVALID_LINKED_EVIDENCE_KEY')

    // Reject SSRF metadata/localhost URLs
    const ssrfAttempt = await apiJson(`/api/continuity/projects/${projectId}/traceability`, {
      method: 'POST',
      headers: studentLead.headers,
      body: {
        objectiveKey: 'obj-ingestion',
        objectiveText: 'Ingest real-time telemetry reliably',
        demonstrationUrl: 'http://169.254.169.254/latest/meta-data',
      },
    })
    assert.equal(ssrfAttempt.status, 400)
    assert.equal(ssrfAttempt.payload.error.code, 'SSRF_RESTRICTED_HOST')

    // Valid creation linking project's real taskId & evidence key
    const created = await apiJson(`/api/continuity/projects/${projectId}/traceability`, {
      method: 'POST',
      headers: studentLead.headers,
      body: {
        objectiveKey: 'obj-ingestion',
        objectiveText: 'Ingest real-time telemetry reliably from lab nodes',
        targetModule: 'ingestion-api',
        linkedTaskIds: [taskId],
        linkedEvidenceKeys: ['github_repo'],
        demonstrationUrl: 'https://demo.campusprojecthub.edu/telemetry',
      },
    })
    assert.equal(created.status, 201)
    assert.equal(created.payload.data.coverageStatus, 'LINKED')

    // Duplicate objectiveKey via POST rejected with 409
    const dup = await apiJson(`/api/continuity/projects/${projectId}/traceability`, {
      method: 'POST',
      headers: studentMember.headers,
      body: {
        objectiveKey: 'obj-ingestion',
        objectiveText: 'Duplicate objective attempt',
      },
    })
    assert.equal(dup.status, 409)
    assert.equal(dup.payload.error.code, 'DUPLICATE_OBJECTIVE_KEY')

    // Student cannot self-verify
    const stuRev = await apiJson(
      `/api/continuity/projects/${projectId}/traceability/obj-ingestion/review`,
      {
        method: 'POST',
        headers: studentLead.headers,
        body: { status: 'VERIFIED', note: 'Self approved attempt' },
      }
    )
    assert.equal(stuRev.status, 403)

    // Assigned guide verifies cleanly
    const facRev = await apiJson(
      `/api/continuity/projects/${projectId}/traceability/obj-ingestion/review`,
      {
        method: 'POST',
        headers: faculty1.headers,
        body: { status: 'VERIFIED', note: 'Verified linked task and GitHub repo evidence.' },
      }
    )
    assert.equal(facRev.status, 200)
    assert.equal(facRev.payload.data.coverageStatus, 'FACULTY_VERIFIED')
  })

  it('3. Creates, updates, searches, and reviews Engineering Decisions while scrubbing private guide notes from students', async () => {
    const adr1 = await apiJson(`/api/continuity/projects/${projectId}/decisions`, {
      method: 'POST',
      headers: studentLead.headers,
      body: {
        decisionKey: 'ADR-001',
        title: 'Store hourly telemetry rollups per device bucket',
        problemContext: 'Raw event rows quickly saturate free M0 cluster indexes.',
        alternativesConsidered: ['Unbounded raw documents', 'Hourly bucketed schema'],
        selectedDecision: 'Aggregate 60-minute buckets with capped arrays',
        rationale: 'Keeps working index footprint well below 512MB.',
        tradeOffs: 'Slightly higher write transformation complexity.',
        lessonsLearned: 'Index sizing matters early on M0 clusters.',
        impactedModules: ['ingestion-api'],
        submitForReview: true,
      },
    })
    assert.equal(adr1.status, 201)
    decision1Id = adr1.payload.data.id

    // Duplicate decisionKey rejected with 409
    const dupAdr = await apiJson(`/api/continuity/projects/${projectId}/decisions`, {
      method: 'POST',
      headers: studentMember.headers,
      body: {
        decisionKey: 'ADR-001',
        title: 'Duplicate key',
        problemContext: 'Duplicate context description.',
        selectedDecision: 'Duplicate decision',
        rationale: 'Duplicate rationale',
        tradeOffs: 'None',
      },
    })
    assert.equal(dupAdr.status, 409)
    assert.equal(dupAdr.payload.error.code, 'DUPLICATE_DECISION_KEY')

    // Second draft ADR (stays private/unpublished)
    const adr2 = await apiJson(`/api/continuity/projects/${projectId}/decisions`, {
      method: 'POST',
      headers: studentMember.headers,
      body: {
        decisionKey: 'ADR-002',
        title: 'Internal Draft Memory Buffer Tuning',
        problemContext: 'Draft experimental buffer parameters.',
        selectedDecision: 'Buffer 50 packets in memory',
        rationale: 'Lower DB roundtrips.',
        tradeOffs: 'Loss on hard crash.',
        submitForReview: false,
      },
    })
    assert.equal(adr2.status, 201)

    // Assigned guide verifies ADR-001 as public eligible + records private internal note
    const reviewed = await apiJson(
      `/api/continuity/projects/${projectId}/decisions/${decision1Id}/review`,
      {
        method: 'POST',
        headers: faculty1.headers,
        body: {
          decision: 'FACULTY_VERIFIED',
          isPublicEligible: true,
          internalFacultyNotes: 'CONFIDENTIAL_VIVA_NOTE_DO_NOT_LEAK',
        },
      }
    )
    assert.equal(reviewed.status, 200)
    assert.equal(reviewed.payload.data.isPublicEligible, true)

    // Student list scrubs internalFacultyNotes and filters cleanly by keyword
    const studentList = await apiJson(
      `/api/continuity/projects/${projectId}/decisions?search=bucket`,
      { headers: studentLead.headers }
    )
    assert.equal(studentList.status, 200)
    assert.equal(studentList.payload.data.length, 1)
    assert.equal(studentList.payload.data[0].internalFacultyNotes, undefined)
  })

  it('4. Validates Knowledge Passport secret-free env keys and handles faculty sign-off', async () => {
    const badSecret = await apiJson(`/api/continuity/projects/${projectId}/passport`, {
      method: 'PUT',
      headers: studentLead.headers,
      body: {
        architectureSummary: 'Modular Express API connected to MongoDB Atlas.',
        envVariableKeys: ['MONGODB_URI=mongodb+srv://user:secret@cluster.example.net/db'],
      },
    })
    assert.equal(badSecret.status, 400)
    assert.equal(badSecret.payload.error.code, 'SECRET_OR_VALUE_IN_ENV_KEY')

    const validPassport = await apiJson(`/api/continuity/projects/${projectId}/passport`, {
      method: 'PUT',
      headers: studentLead.headers,
      body: {
        architectureSummary:
          'Express telemetry ingestion API + MongoDB hourly bucket store + verification suite.',
        moduleInventory: [
          {
            moduleName: 'ingestion-api',
            responsibility: 'Validates and stores telemetry packets.',
            dependencies: ['express', 'zod'],
            entryPoints: ['backend/src/modules/ingestion/routes.ts'],
          },
        ],
        setupPrerequisites: ['Node.js >= 20', 'MongoDB 7'],
        envVariableKeys: ['PORT', 'MONGODB_URI', 'JWT_SECRET'],
        runCommands: [{ label: 'Boot backend', command: 'npm run dev', workingDirectory: 'backend' }],
        verificationCommands: [
          { label: 'Run suite', command: 'npm test', expectedOutcome: 'All suites pass' },
        ],
        knownLimitations: ['In-memory sliding rate limiter resets on restart'],
        continuationRoadmap: ['Add MQTT sensor adapter'],
        submitForReview: true,
      },
    })
    assert.equal(validPassport.status, 200)
    assert.deepEqual(validPassport.payload.data.envVariableKeys, ['PORT', 'MONGODB_URI', 'JWT_SECRET'])
    assert.equal(validPassport.payload.data.facultySignOffStatus, 'READY_FOR_REVIEW')

    const facReview = await apiJson(`/api/continuity/projects/${projectId}/passport/review`, {
      method: 'POST',
      headers: faculty1.headers,
      body: {
        decision: 'FACULTY_VERIFIED',
        internalFacultyRemarks: 'PRIVATE_PASSPORT_INTERNAL_REMARK',
      },
    })
    assert.equal(facReview.status, 200)
    assert.equal(facReview.payload.data.facultySignOffStatus, 'FACULTY_VERIFIED')

    const studentView = await apiJson(`/api/continuity/projects/${projectId}/passport`, {
      headers: studentMember.headers,
    })
    assert.equal(studentView.status, 200)
    assert.equal(studentView.payload.data.internalFacultyRemarks, undefined)
  })

  it('5. Enforces Individual Module Understanding privacy, self-only authorship, safe URL checks, and faculty review', async () => {
    // Faculty cannot author on student's behalf
    const facWrite = await apiJson(
      `/api/continuity/projects/${projectId}/understanding/ingestion-api`,
      {
        method: 'PUT',
        headers: faculty1.headers,
        body: {
          moduleName: 'Ingestion API',
          studentExplanation: 'Faculty attempting to author student understanding.',
          designChoicesAndEdgeCases: 'Validation edge cases.',
        },
      }
    )
    assert.equal(facWrite.status, 403)
    assert.equal(facWrite.payload.error.code, 'STUDENT_OWNERSHIP_REQUIRED')

    // Student cannot target another student
    const spoofedTarget = await apiJson(
      `/api/continuity/projects/${projectId}/understanding/ingestion-api`,
      {
        method: 'PUT',
        headers: studentLead.headers,
        body: {
          targetStudentId: studentMember.id,
          moduleName: 'Ingestion API',
          studentExplanation: 'Attempting to author teammate module explanation.',
          designChoicesAndEdgeCases: 'Validation edge cases.',
        },
      }
    )
    assert.equal(spoofedTarget.status, 403)
    assert.equal(spoofedTarget.payload.error.code, 'CANNOT_WRITE_OTHER_STUDENT_UNDERSTANDING')

    // Malicious walkthroughReference blocked (SSRF / path traversal)
    const ssrfWalkthrough = await apiJson(
      `/api/continuity/projects/${projectId}/understanding/ingestion-api`,
      {
        method: 'PUT',
        headers: studentMember.headers,
        body: {
          moduleName: 'Ingestion API',
          studentExplanation: 'Validates payload signatures and groups hourly metrics.',
          designChoicesAndEdgeCases: 'Handles negative sensor deltas cleanly.',
          walkthroughReference: 'http://127.0.0.1:9200/_cat',
        },
      }
    )
    assert.equal(ssrfWalkthrough.status, 400)
    assert.equal(ssrfWalkthrough.payload.error.code, 'UNSUPPORTED_PORT')

    const ssrfLoopbackIp = await apiJson(
      `/api/continuity/projects/${projectId}/understanding/ingestion-api`,
      {
        method: 'PUT',
        headers: studentMember.headers,
        body: {
          moduleName: 'Ingestion API',
          studentExplanation: 'Validates payload signatures and groups hourly metrics.',
          designChoicesAndEdgeCases: 'Handles negative sensor deltas cleanly.',
          walkthroughReference: 'http://127.0.0.1/internal-secret',
        },
      }
    )
    assert.equal(ssrfLoopbackIp.status, 400)
    assert.equal(ssrfLoopbackIp.payload.error.code, 'SSRF_PRIVATE_IP')

    const traverseWalkthrough = await apiJson(
      `/api/continuity/projects/${projectId}/understanding/ingestion-api`,
      {
        method: 'PUT',
        headers: studentMember.headers,
        body: {
          moduleName: 'Ingestion API',
          studentExplanation: 'Validates payload signatures and groups hourly metrics.',
          designChoicesAndEdgeCases: 'Handles negative sensor deltas cleanly.',
          walkthroughReference: '../../../etc/passwd',
        },
      }
    )
    assert.equal(traverseWalkthrough.status, 400)

    // Legitimate submissions from both students
    const leadSave = await apiJson(
      `/api/continuity/projects/${projectId}/understanding/schema-design`,
      {
        method: 'PUT',
        headers: studentLead.headers,
        body: {
          moduleName: 'Bucket Schema',
          studentExplanation: 'Designed hourly rollup documents bounded at 60 metrics.',
          designChoicesAndEdgeCases: 'Pre-allocates hourly key to avoid array fragmentation.',
          walkthroughReference: 'docs/walkthrough.md#schema',
          submitForReview: true,
        },
      }
    )
    assert.equal(leadSave.status, 200)

    const memberSave = await apiJson(
      `/api/continuity/projects/${projectId}/understanding/ingestion-api`,
      {
        method: 'PUT',
        headers: studentMember.headers,
        body: {
          moduleName: 'Ingestion API',
          studentExplanation: 'Implements signature verification and monotonic sequence checks.',
          designChoicesAndEdgeCases: 'Rejects out-of-window timestamps and negative readings.',
          walkthroughReference: 'docs/walkthrough.md#ingestion',
          submitForReview: true,
        },
      }
    )
    assert.equal(memberSave.status, 200)
    understandingMemberRecordId = memberSave.payload.data.id

    // Privacy isolation: studentLead sees ONLY studentLead's record; faculty1 sees BOTH!
    const leadList = await apiJson(`/api/continuity/projects/${projectId}/understanding`, {
      headers: studentLead.headers,
    })
    assert.equal(leadList.status, 200)
    assert.equal(leadList.payload.data.length, 1)
    assert.equal(leadList.payload.data[0].studentId, studentLead.id)

    const facultyList = await apiJson(`/api/continuity/projects/${projectId}/understanding`, {
      headers: faculty1.headers,
    })
    assert.equal(facultyList.status, 200)
    assert.equal(facultyList.payload.data.length, 2)

    // Unassigned faculty2 rejected
    const badReview = await apiJson(
      `/api/continuity/projects/${projectId}/understanding/${understandingMemberRecordId}/review`,
      {
        method: 'POST',
        headers: faculty2.headers,
        body: {
          facultyUnderstandingStatus: 'DEMONSTRATED',
          facultyFeedback: 'Attempt by unassigned faculty.',
        },
      }
    )
    assert.equal(badReview.status, 403)

    // Assigned faculty1 reviews cleanly
    const goodReview = await apiJson(
      `/api/continuity/projects/${projectId}/understanding/${understandingMemberRecordId}/review`,
      {
        method: 'POST',
        headers: faculty1.headers,
        body: {
          facultyUnderstandingStatus: 'DEMONSTRATED',
          facultyFeedback: 'Accurately explains monotonic sequence guards.',
        },
      }
    )
    assert.equal(goodReview.status, 200)
    assert.equal(goodReview.payload.data.facultyUnderstandingStatus, 'DEMONSTRATED')
  })

  it('6. Publishes target project, enforces challenger/guide separation, resolves supervision, keeps outcomes separate, and sanitizes public dossier', async () => {
    // Publish project officially (simulating completed Final Publication workflow)
    await ProjectRepository.update(projectId, {
      publicationStatus: 'PUBLISHED',
      verificationStatus: 'FACULTY_APPROVED',
      reviewStatus: 'APPROVED',
    })

    // Self-challenge blocked (same team)
    const selfTeamRes = await apiJson('/api/continuity/reproductions', {
      method: 'POST',
      headers: studentLead.headers,
      body: { targetProjectId: projectId, challengerTeamId: teamId },
    })
    assert.equal(selfTeamRes.status, 409)
    assert.equal(selfTeamRes.payload.error.code, 'SELF_REPRODUCTION_TEAM_MATCH')

    // Overlapping team member blocked (overlappingTeam shares studentMember)
    const overlapRes = await apiJson('/api/continuity/reproductions', {
      method: 'POST',
      headers: outsiderStudent.headers,
      body: { targetProjectId: projectId, challengerTeamId: overlappingTeamId },
    })
    assert.equal(overlapRes.status, 409)
    assert.equal(overlapRes.payload.error.code, 'CHALLENGER_TARGET_MEMBER_OVERLAP')

    // Disjoint challengerTeam starts challenge; challengerTeam's guide (faculty1) conflicts with original project guide -> NEEDS_ADMIN_ASSIGNMENT
    const started = await apiJson('/api/continuity/reproductions', {
      method: 'POST',
      headers: challengerLead.headers,
      body: { targetProjectId: projectId, challengerTeamId },
    })
    assert.equal(started.status, 201)
    assert.equal(started.payload.data.supervisorResolutionStatus, 'NEEDS_ADMIN_ASSIGNMENT')
    assert.equal(started.payload.data.supervisingFacultyId, undefined)
    challengeId = started.payload.data.id

    // Duplicate concurrent challenge by same challenger team rejected (409)
    const dupChallenge = await apiJson('/api/continuity/reproductions', {
      method: 'POST',
      headers: challengerMember.headers,
      body: { targetProjectId: projectId, challengerTeamId },
    })
    assert.equal(dupChallenge.status, 409)
    assert.equal(dupChallenge.payload.error.code, 'ACTIVE_REPRODUCTION_CHALLENGE_EXISTS')

    // Challenger records the 4 core baseline stages as PASS; SSRF URL rejected on step evidence
    const badStepUrl = await apiJson(`/api/continuity/reproductions/${challengeId}/steps`, {
      method: 'POST',
      headers: challengerLead.headers,
      body: {
        stepKey: 'env',
        category: 'ENVIRONMENT_SETUP',
        title: 'Install Node dependencies',
        outcome: 'PASS',
        evidenceSummary: 'Dependencies installed cleanly.',
        evidenceUrl: 'http://localhost:8080/internal-dump',
      },
    })
    assert.equal(badStepUrl.status, 400)

    const coreSteps = [
      { key: 'env', cat: 'ENVIRONMENT_SETUP', title: 'Install dependencies' },
      { key: 'cfg', cat: 'CONFIGURATION', title: 'Configure env identifiers' },
      { key: 'run', cat: 'APP_STARTUP', title: 'Start API & verify /health' },
      { key: 'tst', cat: 'TEST_EXECUTION', title: 'Execute test suite' },
    ]
    for (const st of coreSteps) {
      const r = await apiJson(`/api/continuity/reproductions/${challengeId}/steps`, {
        method: 'POST',
        headers: challengerLead.headers,
        body: {
          stepKey: st.key,
          category: st.cat,
          title: st.title,
          outcome: 'PASS',
          evidenceSummary: `${st.title} succeeded following Knowledge Passport.`,
        },
      })
      assert.equal(r.status, 200)
    }

    // Cannot log APPROVED_MODIFICATION = PASS before modification proposal is approved
    const unapprovedModStep = await apiJson(`/api/continuity/reproductions/${challengeId}/steps`, {
      method: 'POST',
      headers: challengerMember.headers,
      body: {
        stepKey: 'mod',
        category: 'APPROVED_MODIFICATION',
        title: 'Attempt unapproved modification',
        outcome: 'PASS',
        evidenceSummary: 'Attempted modification before approval.',
      },
    })
    assert.equal(unapprovedModStep.status, 409)
    assert.equal(unapprovedModStep.payload.error.code, 'MODIFICATION_APPROVAL_REQUIRED')

    // Propose small modification
    const proposed = await apiJson(
      `/api/continuity/reproductions/${challengeId}/modification-proposal`,
      {
        method: 'POST',
        headers: challengerLead.headers,
        body: {
          title: 'Add JSON health summary flag',
          specification: 'Expose ?compact=true on telemetry summary endpoint cleanly.',
        },
      }
    )
    assert.equal(proposed.status, 200)
    assert.equal(proposed.payload.data.proposedModification.approvalStatus, 'PENDING')

    // Original project guide (faculty1) MUST NOT approve independent modification or final challenge
    const origModApprove = await apiJson(
      `/api/continuity/reproductions/${challengeId}/modification-review`,
      {
        method: 'POST',
        headers: faculty1.headers,
        body: { decision: 'APPROVED', reviewNote: 'Original guide self-approval attempt.' },
      }
    )
    assert.equal(origModApprove.status, 403)
    assert.equal(origModApprove.payload.error.code, 'ORIGINAL_GUIDE_APPROVAL_FORBIDDEN')

    // Original project guide CAN post technical context notes ONLY
    const ctxNote = await apiJson(`/api/continuity/reproductions/${challengeId}/context-notes`, {
      method: 'POST',
      headers: faculty1.headers,
      body: { note: 'Ensure MongoDB 7 is running before running hourly aggregation tests.' },
    })
    assert.equal(ctxNote.status, 200)
    assert.equal(ctxNote.payload.data.contextNotes[0].roleLabel, 'ORIGINAL_PROJECT_GUIDE')

    // Non-admin rejected from assigning supervisor; admin cannot assign original guide (faculty1)
    const nonAdminAssign = await apiJson(
      `/api/continuity/reproductions/${challengeId}/assign-supervisor`,
      {
        method: 'POST',
        headers: faculty2.headers,
        body: { facultyId: faculty2.id },
      }
    )
    assert.equal(nonAdminAssign.status, 403)

    const conflictAssign = await apiJson(
      `/api/continuity/reproductions/${challengeId}/assign-supervisor`,
      {
        method: 'POST',
        headers: adminUser.headers,
        body: { facultyId: faculty1.id },
      }
    )
    assert.equal(conflictAssign.status, 409)
    assert.equal(conflictAssign.payload.error.code, 'CONFLICTING_ORIGINAL_GUIDE_ASSIGNMENT')

    // Admin assigns independent faculty2
    const assigned = await apiJson(
      `/api/continuity/reproductions/${challengeId}/assign-supervisor`,
      {
        method: 'POST',
        headers: adminUser.headers,
        body: { facultyId: faculty2.id },
      }
    )
    assert.equal(assigned.status, 200)
    assert.equal(assigned.payload.data.supervisorResolutionStatus, 'ADMIN_ASSIGNED')
    assert.equal(assigned.payload.data.supervisingFacultyId, faculty2.id)

    // Independent supervisor approves modification proposal
    const modApproved = await apiJson(
      `/api/continuity/reproductions/${challengeId}/modification-review`,
      {
        method: 'POST',
        headers: faculty2.headers,
        body: { decision: 'APPROVED', reviewNote: 'Scoped modification approved.' },
      }
    )
    assert.equal(modApproved.status, 200)
    assert.equal(modApproved.payload.data.proposedModification.approvalStatus, 'APPROVED')

    // Team attempts modification, fails that modification step, and submits report
    const modFail = await apiJson(`/api/continuity/reproductions/${challengeId}/steps`, {
      method: 'POST',
      headers: challengerMember.headers,
      body: {
        stepKey: 'mod',
        category: 'APPROVED_MODIFICATION',
        title: 'Add JSON health summary flag',
        outcome: 'FAIL',
        evidenceSummary: 'Summary handler broke strict schema validation.',
        blockerNote: 'ValidationSchema rejected optional query flag.',
      },
    })
    assert.equal(modFail.status, 200)
    assert.equal(modFail.payload.data.report.reproductionOutcome, 'REPRODUCED')
    assert.equal(modFail.payload.data.report.modificationOutcome, 'FAILED')

    const submitted = await apiJson(`/api/continuity/reproductions/${challengeId}/submit`, {
      method: 'POST',
      headers: challengerLead.headers,
      body: { technicalBlockers: ['ValidationSchema strict unknown keys flag'] },
    })
    assert.equal(submitted.status, 200)
    assert.equal(submitted.payload.data.challenge.status, 'SUBMITTED_FOR_REVIEW')

    // Original guide STILL forbidden from final verification review
    const origFinalReview = await apiJson(`/api/continuity/reproductions/${challengeId}/review`, {
      method: 'POST',
      headers: faculty1.headers,
      body: { decision: 'VERIFIED' },
    })
    assert.equal(origFinalReview.status, 403)
    assert.equal(origFinalReview.payload.error.code, 'ORIGINAL_GUIDE_APPROVAL_FORBIDDEN')

    // Independent supervisor verifies while keeping REPRODUCED baseline separate from FAILED modification
    const finalized = await apiJson(`/api/continuity/reproductions/${challengeId}/review`, {
      method: 'POST',
      headers: faculty2.headers,
      body: {
        decision: 'VERIFIED',
        reproductionOutcome: 'REPRODUCED',
        modificationOutcome: 'FAILED',
        internalSupervisorNotes: 'PRIVATE_SUPERVISOR_NOTE_123',
      },
    })
    assert.equal(finalized.status, 200)
    assert.equal(finalized.payload.data.challenge.reproductionOutcome, 'REPRODUCED')
    assert.equal(finalized.payload.data.challenge.modificationOutcome, 'FAILED')

    // Original guide viewing challenge does NOT see internalSupervisorNotes
    const origView = await apiJson(`/api/continuity/reproductions/${challengeId}`, {
      headers: faculty1.headers,
    })
    assert.equal(origView.status, 200)
    assert.equal(origView.payload.data.challenge.internalSupervisorNotes, undefined)

    // Unauthenticated public dossier is NOW available, strictly sanitized & PII-free
    const pubDossier = await apiJson(`/api/continuity/public/projects/${projectId}`)
    assert.equal(pubDossier.status, 200)
    const { dossier, verificationSummary } = pubDossier.payload.data
    assert.equal(dossier.passportAvailable, true)
    assert.deepEqual(dossier.passport.envVariableKeys, ['PORT', 'MONGODB_URI', 'JWT_SECRET'])
    assert.equal(dossier.verifiedDecisions.length, 1) // Only FACULTY_VERIFIED public ADR-001 (ADR-002 draft hidden)
    assert.equal(dossier.verifiedDecisions[0].decisionKey, 'ADR-001')
    assert.equal(dossier.reproductionOutcomes.length, 1)
    assert.equal(dossier.reproductionOutcomes[0].reproductionOutcome, 'REPRODUCED')
    assert.equal(dossier.reproductionOutcomes[0].modificationOutcome, 'FAILED')
    assert.equal(verificationSummary.verifiedEvidenceCount, 1)

    const serializedPublic = JSON.stringify(pubDossier.payload.data)
    assert.equal(serializedPublic.includes('CONFIDENTIAL_VIVA_NOTE_DO_NOT_LEAK'), false)
    assert.equal(serializedPublic.includes('PRIVATE_PASSPORT_INTERNAL_REMARK'), false)
    assert.equal(serializedPublic.includes('PRIVATE_SUPERVISOR_NOTE_123'), false)
    assert.equal(serializedPublic.includes(studentLead.user.email), false)
    assert.equal(serializedPublic.includes(studentMember.user.email), false)
    assert.equal(serializedPublic.includes(challengerLead.user.email), false)
    assert.equal(serializedPublic.includes('challengerOwnerId'), false)
    assert.equal(serializedPublic.includes('Bucket Schema'), false)
    assert.equal(serializedPublic.includes('Designed hourly rollup documents'), false)
    assert.equal(serializedPublic.includes('Implements signature verification'), false)

    // Verify role-scoped GET /reproductions listings
    const adminList = await apiJson('/api/continuity/reproductions', { headers: adminUser.headers })
    assert.equal(adminList.status, 200)
    assert.ok(adminList.payload.data.some((c: any) => c.id === challengeId))

    const chalList = await apiJson('/api/continuity/reproductions', { headers: challengerLead.headers })
    assert.equal(chalList.status, 200)
    assert.equal(chalList.payload.data.length, 1)

    const outsiderReproList = await apiJson('/api/continuity/reproductions', {
      headers: outsiderStudent.headers,
    })
    assert.equal(outsiderReproList.status, 200)
    assert.equal(outsiderReproList.payload.data.length, 0)

    // Unified Verification Report aggregates real counts cleanly
    const reportRes = await apiJson(`/api/continuity/projects/${projectId}/verification-report`, {
      headers: faculty1.headers,
    })
    assert.equal(reportRes.status, 200)
    assert.equal(reportRes.payload.data.traceabilitySummary.verifiedCount, 1)
    assert.equal(reportRes.payload.data.decisionsSummary.publicEligibleVerifiedCount, 1)
    assert.equal(reportRes.payload.data.moduleUnderstandingSummary.demonstratedCount, 1)
    assert.equal(reportRes.payload.data.reproductionOutcomes.length, 1)

    // Verify continuity audit events recorded in MongoDB
    const auditLogs = await AuditLogRepository.findByProject(projectId)
    const actions = new Set(auditLogs.map((a) => a.action))
    assert.ok(actions.has('TRACEABILITY_UPDATED'))
    assert.ok(actions.has('DECISION_CREATED'))
    assert.ok(actions.has('DECISION_REVIEWED'))
    assert.ok(actions.has('PASSPORT_UPDATED'))
    assert.ok(actions.has('MODULE_UNDERSTANDING_SUBMITTED'))
    assert.ok(actions.has('MODULE_UNDERSTANDING_REVIEWED'))
    assert.ok(actions.has('REPRODUCTION_STARTED'))
    assert.ok(actions.has('REPRODUCTION_SUPERVISOR_ASSIGNED'))
    assert.ok(actions.has('REPRODUCTION_MODIFICATION_REVIEWED'))
    assert.ok(actions.has('REPRODUCTION_REVIEWED'))
  })

  it('7. Preserves unrelated custom indexes during ensureContinuityIndexes and clears stale faculty sign-off on student re-edit', async () => {
    const mongoose = (await import('mongoose')).default
    const decisionsCol = mongoose.connection.db!.collection('engineeringdecisions')
    await decisionsCol.createIndex({ customNonContinuityTag: 1 }, { name: 'custom_non_continuity_idx' })

    const reinit = await ensureContinuityIndexes()
    assert.equal(reinit.initialized, true)
    assert.ok(reinit.verifiedIndexes.engineeringdecisions.includes('custom_non_continuity_idx'))
    assert.ok(reinit.verifiedIndexes.reproductionchallenges.some((name) => name.includes('targetProjectId')))

    // Student editing a verified Knowledge Passport must clear stale FACULTY_VERIFIED sign-off
    const editedPassport = await apiJson(`/api/continuity/projects/${projectId}/passport`, {
      method: 'PUT',
      headers: studentLead.headers,
      body: {
        architectureSummary: 'Updated Express ingestion service with MQTT bridge planned.',
        envVariableKeys: ['PORT', 'MONGODB_URI', 'JWT_SECRET'],
        submitForReview: true,
      },
    })
    assert.equal(editedPassport.status, 200)
    assert.equal(editedPassport.payload.data.facultySignOffStatus, 'READY_FOR_REVIEW')
    assert.equal(editedPassport.payload.data.verifiedAt, undefined)

    // Before guide reassignment, independent supervisor faculty2 sees internalSupervisorNotes in list
    const beforeReassignList = await apiJson('/api/continuity/reproductions', {
      headers: faculty2.headers,
    })
    assert.equal(beforeReassignList.status, 200)
    const chalBefore = beforeReassignList.payload.data.find((c: any) => c.id === challengeId)
    assert.equal(chalBefore?.internalSupervisorNotes, 'PRIVATE_SUPERVISOR_NOTE_123')

    // After reassigning target project's guide TO faculty2, BOTH list and detail must scrub internalSupervisorNotes
    await ProjectRepository.update(projectId, {
      facultyGuide: {
        facultyId: faculty2.id,
        name: faculty2.user.fullName,
        department: faculty2.user.department,
      },
    })

    const afterReassignList = await apiJson('/api/continuity/reproductions', {
      headers: faculty2.headers,
    })
    assert.equal(afterReassignList.status, 200)
    const chalAfterList = afterReassignList.payload.data.find((c: any) => c.id === challengeId)
    assert.equal(chalAfterList?.internalSupervisorNotes, undefined)

    const afterReassignDetail = await apiJson(`/api/continuity/reproductions/${challengeId}`, {
      headers: faculty2.headers,
    })
    assert.equal(afterReassignDetail.status, 200)
    assert.equal(afterReassignDetail.payload.data.challenge.internalSupervisorNotes, undefined)
  })
})
