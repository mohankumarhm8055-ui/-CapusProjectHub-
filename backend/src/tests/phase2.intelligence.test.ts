import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import type { Server } from 'node:http'
import { after, before, describe, it } from 'node:test'
import { createApp } from '../app.js'
import { connectDatabase, disconnectDatabase } from '../config/db.js'
import { ActivitySubmissionRepository } from '../modules/activity-submissions/submission.model.js'
import { FinalLifecycleRepository } from '../modules/final-lifecycle/lifecycle.model.js'
import { ProjectEvidenceRepository } from '../modules/intelligence/intelligence.model.js'
import { projectIntelligenceService } from '../modules/intelligence/intelligence.service.js'
import {
  ssrfSafeFetch,
  type VerifierNetworkAdapter,
} from '../modules/intelligence/ssrfSafeVerifier.js'
import { ScheduleTemplateRepository } from '../modules/schedules/schedule.model.js'
import { seedScheduleTemplates } from '../modules/schedules/schedule.seeder.js'
import {
  closeTestServer,
  createAuthenticatedTestUser,
  startTestServer,
  type TestAuthSession,
} from './helpers/testAuth.js'

const TEST_MONGO_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/campusprojecthub_phase2_intelligence_test'

let server: Server
let baseUrl = ''

let adminUser: TestAuthSession
let faculty1: TestAuthSession
let faculty2: TestAuthSession
let studentLead: TestAuthSession
let studentMember: TestAuthSession
let outsiderStudent: TestAuthSession

let projectId = ''
let teamId = ''
let scheduleId = ''
let mandatoryActivityId = ''
let evidenceRequestLog: string[] = []

const mockAdapter: VerifierNetworkAdapter = {
  lookupAll: async (hostname: string) => {
    const h = hostname.toLowerCase()
    if (h === 'dns-rebind-private.example.com') {
      return [{ address: '192.168.1.50', family: 4 }]
    }
    if (h === 'dns-rebind-v6local.example.com') {
      return [{ address: '::ffff:127.0.0.1', family: 6 }]
    }
    return [{ address: '93.184.216.34', family: 4 }]
  },
  sendRequest: async ({ url }) => {
    const full = url.toString()
    evidenceRequestLog.push(full)

    // Redirect-based SSRF traps
    if (full === 'https://redirect-metadata.example.com/start') {
      return {
        statusCode: 302,
        headers: { location: 'http://169.254.169.254/latest/meta-data/iam' },
        bodyText: '',
      }
    }
    if (full === 'https://redirect-localhost.example.com/') {
      return {
        statusCode: 301,
        headers: { location: 'http://127.0.0.1:8080/internal-admin' },
        bodyText: '',
      }
    }

    // Valid GitHub repo endpoints
    if (full === 'https://api.github.com/repos/rvce/smart-microgrid') {
      return {
        statusCode: 200,
        headers: { 'content-type': 'application/json' },
        bodyText: JSON.stringify({
          full_name: 'rvce/smart-microgrid',
          default_branch: 'main',
          language: 'TypeScript',
          private: false,
          pushed_at: '2026-12-10T10:00:00Z',
          open_issues_count: 1,
        }),
      }
    }
    if (full === 'https://api.github.com/repos/rvce/smart-microgrid/readme') {
      return { statusCode: 200, headers: { 'content-type': 'application/json' }, bodyText: '{}' }
    }
    if (full === 'https://api.github.com/repos/rvce/smart-microgrid/commits?per_page=1') {
      return {
        statusCode: 200,
        headers: { 'content-type': 'application/json' },
        bodyText: JSON.stringify([
          { sha: 'abc1234567890', commit: { committer: { date: '2026-12-10T09:00:00Z' } } },
        ]),
      }
    }

    // Inaccessible / rate-limited GitHub repos
    if (full === 'https://api.github.com/repos/rvce/missing-private-repo') {
      return { statusCode: 404, headers: { 'content-type': 'application/json' }, bodyText: '{}' }
    }
    if (full === 'https://api.github.com/repos/rvce/rate-limited-repo') {
      return { statusCode: 403, headers: { 'content-type': 'application/json' }, bodyText: '{}' }
    }

    // Frontend deployments
    if (full === 'https://smart-microgrid.netlify.app/') {
      return {
        statusCode: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
        bodyText: '<!doctype html><html><body><div id="root">Smart Microgrid</div></body></html>',
      }
    }
    if (full === 'https://down-frontend.example.com/') {
      return {
        statusCode: 503,
        headers: { 'content-type': 'text/plain' },
        bodyText: 'Service Unavailable',
      }
    }

    // Backend /health endpoints
    if (full === 'https://smart-microgrid-api.onrender.com/health') {
      return {
        statusCode: 200,
        headers: { 'content-type': 'application/json' },
        bodyText: JSON.stringify({
          status: 'ok',
          service: 'CampusProjectHub API',
          database: { persistent: true },
        }),
      }
    }
    if (full === 'https://broken-api.example.com/health' || full === 'https://broken-api.example.com') {
      return {
        statusCode: 502,
        headers: { 'content-type': 'text/plain' },
        bodyText: 'Bad Gateway',
      }
    }

    return { statusCode: 404, headers: { 'content-type': 'text/plain' }, bodyText: 'Not found' }
  },
}

async function apiJson(
  path: string,
  opts: { method?: string; headers?: Record<string, string>; body?: any } = {}
) {
  const headers: Record<string, string> = { ...(opts.headers || {}) }
  let bodyStr: string | undefined
  if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    bodyStr = JSON.stringify(opts.body)
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method: opts.method || 'GET',
    headers,
    body: bodyStr,
  })
  const payload = await res.json().catch(() => ({}))
  return { status: res.status, payload }
}

describe('PHASE 2 — Integrated Project Intelligence & Evidence Verification Engine', () => {
  before(async () => {
    await connectDatabase(TEST_MONGO_URI)
    const mongoose = (await import('mongoose')).default
    await mongoose.connection.db!.dropDatabase()
    await seedScheduleTemplates()

    projectIntelligenceService.setNetworkAdapterForTesting(mockAdapter)

    const app = createApp()
    const started = await startTestServer(app)
    server = started.server
    baseUrl = started.baseUrl

    adminUser = await createAuthenticatedTestUser({
      label: 'p2-admin',
      role: 'admin',
      fullName: 'Dr. Phase2 Admin',
      department: 'Computer Science',
    })
    faculty1 = await createAuthenticatedTestUser({
      label: 'p2-faculty1',
      role: 'faculty',
      fullName: 'Prof. Microgrid Guide',
      department: 'Computer Science',
    })
    faculty2 = await createAuthenticatedTestUser({
      label: 'p2-faculty2',
      role: 'faculty',
      fullName: 'Prof. Unassigned Guide',
      department: 'Computer Science',
    })
    studentLead = await createAuthenticatedTestUser({
      label: 'p2-lead',
      role: 'student',
      fullName: 'Karthik Lead',
      department: 'Computer Science',
    })
    studentMember = await createAuthenticatedTestUser({
      label: 'p2-member',
      role: 'student',
      fullName: 'Priya Member',
      department: 'Computer Science',
    })
    outsiderStudent = await createAuthenticatedTestUser({
      label: 'p2-outsider',
      role: 'student',
      fullName: 'Other Student',
      department: 'Computer Science',
    })

    const tplRes = await ScheduleTemplateRepository.createTemplateWithVersion({
      code: 'P2_INTEL_2STAGE',
      name: 'Phase 2 Intelligence 2-Stage Plan',
      description: '1 mandatory stage and 1 optional benchmark stage.',
      targetDurationWeeks: 2,
      changelog: 'Phase 2 test template',
      createdBy: adminUser.id,
      activities: [
        {
          sequenceNumber: 1,
          title: 'Core Telemetry & Fault Classifier Build',
          description: 'Deliver telemetry ingestion API and test verification PDF.',
          suggestedDurationDays: 7,
          isMandatory: true,
          requiredDeliverables: 'Architecture and test report PDF.',
          evidenceTypes: ['PDF_DOCUMENT'],
          weeklyUpdateRequired: true,
          studentUpdateInstructions: 'Upload PDF verification.',
        },
        {
          sequenceNumber: 2,
          title: 'Optional Benchmark Notes',
          description: 'Optional stress notes.',
          suggestedDurationDays: 3,
          isMandatory: false,
          requiredDeliverables: 'Optional notes.',
          evidenceTypes: ['SUMMARY_NOTE'],
          weeklyUpdateRequired: false,
          studentUpdateInstructions: 'Optional.',
        },
      ],
    })

    const regRes = await apiJson('/api/registrations', {
      method: 'POST',
      headers: studentLead.headers,
      body: {
        projectType: 'MAJOR_PROJECT',
        title: 'Smart Microgrid Fault Telemetry Analyzer',
        problemStatement:
          'Distribution feeders experience unexpected outages without pinpointed telemetry analytics.',
        objectives: [
          'Build feeder telemetry ingestion pipeline',
          'Predict substation voltage anomalies early',
        ],
        proposedFeatures: ['Telemetry Ingestion', 'Anomaly Predictor'],
        scope:
          'React dashboard integrated with Node.js Express API and MongoDB telemetry anomaly prediction',
        domain: 'Smart Energy',
        technologies: ['React', 'TypeScript', 'Node.js', 'Express', 'MongoDB'],
        expectedOutcomes: ['Substation outage response speed improved by 40%'],
        academicYear: '2026-27',
        department: 'Computer Science',
        facultyGuideId: faculty1.id,
        submitImmediately: false,
      },
    })
    assert.equal(regRes.status, 201)
    projectId = regRes.payload.data.project.id

    const teamRes = await apiJson('/api/teams', {
      method: 'POST',
      headers: studentLead.headers,
      body: { projectId, name: 'TelemetrySquad', maxMembers: 4 },
    })
    teamId = teamRes.payload.data.id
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
      body: { comments: 'Submitting proposal for review' },
    })
    await apiJson(`/api/registrations/${projectId}/review`, {
      method: 'POST',
      headers: faculty1.headers,
      body: { decision: 'APPROVED', comments: 'Approved scope and objectives.' },
    })

    const schedRes = await apiJson(`/api/registrations/${projectId}/initialize-schedule`, {
      method: 'POST',
      headers: faculty1.headers,
      body: {
        templateId: tplRes.template.id,
        calendarConfig: {
          timezone: 'UTC_DATE_ONLY',
          projectStartDate: new Date().toISOString().slice(0, 10),
          workingDays: [1, 2, 3, 4, 5],
          holidays: [],
        },
      },
    })
    assert.equal(schedRes.status, 201)
    scheduleId = schedRes.payload.data.schedule.id
    mandatoryActivityId = schedRes.payload.data.schedule.activities[0].activityId

    const pubSched = await apiJson(`/api/schedules/${scheduleId}/publish`, {
      method: 'POST',
      headers: faculty1.headers,
      body: {},
    })
    assert.equal(pubSched.status, 200)
  })

  after(async () => {
    projectIntelligenceService.setNetworkAdapterForTesting(undefined)
    await closeTestServer(server)
    await disconnectDatabase()
  })

  it('1. Rejects unauthenticated, cross-team, and unassigned faculty access cleanly', async () => {
    const unauth = await apiJson(`/api/intelligence/projects/${projectId}`)
    assert.equal(unauth.status, 401)

    const crossTeamRead = await apiJson(`/api/intelligence/projects/${projectId}`, {
      headers: outsiderStudent.headers,
    })
    assert.equal(crossTeamRead.status, 403)

    const crossTeamSubmit = await apiJson(`/api/intelligence/projects/${projectId}/evidence`, {
      method: 'POST',
      headers: outsiderStudent.headers,
      body: {
        category: 'SOURCE_CODE',
        submittedValue: 'https://github.com/rvce/smart-microgrid',
      },
    })
    assert.equal(crossTeamSubmit.status, 403)

    const unassignedFaculty = await apiJson(`/api/intelligence/projects/${projectId}`, {
      headers: faculty2.headers,
    })
    assert.equal(unassignedFaculty.status, 403)
  })

  it('2. Blocks all SSRF vectors (localhost, loopback, private IPs, IPv6-mapped, cloud metadata, DNS rebind, unsafe protocols)', async () => {
    const blockedUrls = [
      'http://localhost:5000/health',
      'http://127.0.0.1:27017/',
      'http://169.254.169.254/latest/meta-data/',
      'http://10.0.0.5/internal',
      'http://172.16.0.4/api',
      'http://192.168.1.10/admin',
      'http://[::1]:5000/',
      'http://[::ffff:127.0.0.1]/secret',
      'http://metadata.google.internal/computeMetadata/v1/',
      'file:///etc/passwd',
      'ftp://files.example.com/data',
      'https://admin:secret@smart-microgrid.netlify.app/',
      'https://dns-rebind-private.example.com/',
      'https://dns-rebind-v6local.example.com/',
    ]

    evidenceRequestLog = []
    for (const badUrl of blockedUrls) {
      await assert.rejects(
        () => ssrfSafeFetch(badUrl, { adapter: mockAdapter }),
        (err: any) => err && (err.name === 'SsrfBlockedError' || String(err.code).includes('SSRF'))
      )
    }
    assert.equal(evidenceRequestLog.length, 0, 'SSRF checks must block BEFORE opening any socket')

    // Also verify API endpoint marks SSRF URLs FAILED with ssrfBlockedReason recorded in attempt log
    const apiSsrf = await apiJson(`/api/intelligence/projects/${projectId}/evidence`, {
      method: 'POST',
      headers: studentLead.headers,
      body: {
        category: 'BACKEND_DEPLOYMENT',
        submittedValue: 'http://169.254.169.254/latest/meta-data/',
      },
    })
    assert.equal(apiSsrf.status, 200)
    assert.equal(apiSsrf.payload.data.record.verificationStatus, 'FAILED')
    assert.ok(apiSsrf.payload.data.record.verificationDetails.errorCode?.startsWith('SSRF'))
    assert.equal(evidenceRequestLog.length, 0)
  })

  it('3. Blocks redirect-based SSRF to cloud metadata or localhost before second hop', async () => {
    evidenceRequestLog = []
    await assert.rejects(
      () => ssrfSafeFetch('https://redirect-metadata.example.com/start', { adapter: mockAdapter }),
      (err: any) => err?.code === 'SSRF_REDIRECT_BLOCKED'
    )
    assert.equal(evidenceRequestLog.length, 1)

    evidenceRequestLog = []
    const res = await apiJson(`/api/intelligence/projects/${projectId}/evidence`, {
      method: 'POST',
      headers: studentLead.headers,
      body: {
        category: 'FRONTEND_DEPLOYMENT',
        submittedValue: 'https://redirect-localhost.example.com/',
      },
    })
    assert.equal(res.status, 200)
    assert.equal(res.payload.data.record.verificationStatus, 'FAILED')
    assert.equal(res.payload.data.record.verificationDetails.errorCode, 'SSRF_REDIRECT_BLOCKED')
    assert.equal(evidenceRequestLog.length, 1)
  })

  it('4. Verifies valid, invalid, inaccessible, and rate-limited GitHub repositories with honest disclaimers', async () => {
    const invalidGit = await apiJson(`/api/intelligence/projects/${projectId}/evidence`, {
      method: 'POST',
      headers: studentLead.headers,
      body: { category: 'SOURCE_CODE', submittedValue: 'https://github.com/only-owner' },
    })
    assert.equal(invalidGit.status, 200)
    assert.equal(invalidGit.payload.data.record.verificationStatus, 'FAILED')
    assert.equal(invalidGit.payload.data.record.verificationMethod, 'SYNTACTIC_URL')

    const missingGit = await apiJson(`/api/intelligence/projects/${projectId}/evidence`, {
      method: 'POST',
      headers: studentLead.headers,
      body: {
        category: 'SOURCE_CODE',
        submittedValue: 'https://github.com/rvce/missing-private-repo',
      },
    })
    assert.equal(missingGit.status, 200)
    assert.equal(missingGit.payload.data.record.verificationStatus, 'FAILED')
    assert.equal(missingGit.payload.data.record.verificationDetails.httpStatus, 404)

    const rateLimitedGit = await apiJson(`/api/intelligence/projects/${projectId}/evidence`, {
      method: 'POST',
      headers: studentLead.headers,
      body: {
        category: 'SOURCE_CODE',
        submittedValue: 'https://github.com/rvce/rate-limited-repo',
      },
    })
    assert.equal(rateLimitedGit.status, 200)
    assert.equal(rateLimitedGit.payload.data.record.verificationStatus, 'NEEDS_REVIEW')

    const validGit = await apiJson(`/api/intelligence/projects/${projectId}/evidence`, {
      method: 'POST',
      headers: studentLead.headers,
      body: {
        category: 'SOURCE_CODE',
        submittedValue: 'https://github.com/rvce/smart-microgrid',
      },
    })
    assert.equal(validGit.status, 200)
    const rec = validGit.payload.data.record
    assert.equal(rec.verificationStatus, 'VERIFIED')
    assert.equal(rec.verificationMethod, 'GITHUB_API_INSPECTION')
    assert.equal(rec.verificationDetails.metadata.defaultBranch, 'main')
    assert.equal(rec.verificationDetails.metadata.hasReadme, true)
    assert.equal(rec.verificationDetails.metadata.latestCommitSha, 'abc1234')
    assert.ok(
      rec.verificationDetails.disclaimers.some((d: string) =>
        d.includes('does not prove student ownership')
      )
    )
  })

  it('5. Verifies unavailable vs valid frontend deployment and flags missing backend when frontend exists', async () => {
    const beId = (await ProjectEvidenceRepository.findByKey(
      projectId,
      'BACKEND_DEPLOYMENT',
      'backend_service'
    ))!.id
    // Verify invalid backend rationale (< 10 chars) rejected with 400
    const badExempt = await apiJson(`/api/intelligence/projects/${projectId}/evidence`, {
      method: 'POST',
      headers: studentLead.headers,
      body: {
        category: 'BACKEND_DEPLOYMENT',
        isApplicable: false,
        applicabilityNote: 'None',
      },
    })
    assert.equal(badExempt.status, 400)

    // Clear previous failed backend SSRF record cleanly so backend status returns NOT_SUBMITTED
    await ProjectEvidenceRepository.updateById(beId, {
      submittedValue: undefined,
      verificationStatus: 'NOT_SUBMITTED',
      verificationMethod: 'NONE',
      isApplicable: true,
      applicabilityNote: undefined,
    })

    const downFe = await apiJson(`/api/intelligence/projects/${projectId}/evidence`, {
      method: 'POST',
      headers: studentLead.headers,
      body: {
        category: 'FRONTEND_DEPLOYMENT',
        submittedValue: 'https://down-frontend.example.com/',
      },
    })
    assert.equal(downFe.status, 200)
    assert.equal(downFe.payload.data.record.verificationStatus, 'FAILED')
    assert.equal(downFe.payload.data.record.verificationDetails.httpStatus, 503)

    const okFe = await apiJson(`/api/intelligence/projects/${projectId}/evidence`, {
      method: 'POST',
      headers: studentLead.headers,
      body: {
        category: 'FRONTEND_DEPLOYMENT',
        submittedValue: 'https://smart-microgrid.netlify.app/',
      },
    })
    assert.equal(okFe.status, 200)
    assert.equal(okFe.payload.data.record.verificationStatus, 'VERIFIED')
    assert.equal(okFe.payload.data.record.verificationMethod, 'HTTP_LIVE_PROBE')
    assert.equal(okFe.payload.data.record.verificationDetails.metadata.looksHtmlApp, true)

    // Assert Cross-Stage Consistency identifies missing backend deployment & missing doc & missing milestone
    const findings = okFe.payload.data.bundle.intelligence.findings
    const missingBeFinding = findings.find((f: any) => f.findingId === 'missing_backend_deployment')
    assert.ok(missingBeFinding, 'Must flag missing backend deployment when frontend URL exists')
    assert.ok(missingBeFinding.reason.includes('frontend deployment URL'))
    assert.ok(findings.some((f: any) => f.findingId === 'missing_documentation_evidence'))
    assert.ok(findings.some((f: any) => f.findingId === 'missing_or_pending_milestone_evidence'))
  })

  it('6. Probes valid backend /health endpoint AND detects Weekly Report vs unstarted Tasks + Proposal vs Final drift', async () => {
    // Submit weekly report via exact /api/weekly-reports/projects/:scheduleId route while 0 tasks exist -> consistency finding!
    const wkSubmit = await apiJson(`/api/weekly-reports/projects/${scheduleId}/weeks/1/submit`, {
      method: 'POST',
      headers: studentLead.headers,
      body: {
        workCompleted: 'Set up telemetry ingestion routes.',
        workInProgress: 'Writing tests.',
        challengesOrBlockers: 'None',
        planForNextWeek: 'Complete dashboard.',
        supportingEvidenceNotes: 'Pushed commits.',
        links: [{ url: 'https://github.com/rvce/smart-microgrid', linkType: 'GITHUB_REPOSITORY', label: 'Repo' }],
      },
    })
    assert.equal(wkSubmit.status, 201)

    // Save a Final Draft with divergent Title & divergent Problem/Scope -> must trigger TITLE_ALIGNMENT & SCOPE_VS_FINAL_INFO drift!
    const draftPayload = {
      title: 'Unrelated Campus Canteen Pizza Delivery Portal',
      abstract: 'Mobile ordering platform for delivering pizza snacks inside dormitories quickly.',
      problemStatement: 'Cafeteria queues for pizza orders are slow during lunch hours.',
      proposedSolution: 'Flutter mobile app for canteen orders and menu checkout.',
      objectives: ['Take canteen orders online'],
      modules: [{ name: 'Menu Checkout', description: 'Handles food cart payments' }],
      technologyStack: [{ name: 'Flutter' }, { name: 'Firebase' }],
      challenges: ['Peak lunch queue volume'],
      learningOutcomes: ['Built food ordering app'],
      futureEnhancements: [],
      references: [],
      academicYear: '2026-27',
      department: 'Computer Science',
      githubUrl: 'https://github.com/rvce/smart-microgrid',
      demoUrl: 'https://smart-microgrid.netlify.app/',
      backendDeploymentUrl: 'https://smart-microgrid-api.onrender.com',
    }
    const fd = new FormData()
    fd.append('metadata', JSON.stringify(draftPayload))
    fd.append('retainFileIds', '[]')
    fd.append('fileSlots', '[]')
    fd.append('evidenceCategories', '[]')
    const draftRes = await fetch(`${baseUrl}/api/final-lifecycle/projects/${scheduleId}/draft`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${studentLead.token}` },
      body: fd,
    })
    assert.equal(draftRes.status, 200)

    // Probe Backend /health explicitly
    const okBe = await apiJson(`/api/intelligence/projects/${projectId}/evidence`, {
      method: 'POST',
      headers: studentLead.headers,
      body: {
        category: 'BACKEND_DEPLOYMENT',
        submittedValue: 'https://smart-microgrid-api.onrender.com',
      },
    })
    assert.equal(okBe.status, 200)
    assert.equal(okBe.payload.data.record.verificationStatus, 'VERIFIED')
    assert.equal(okBe.payload.data.record.verificationMethod, 'HTTP_HEALTH_PROBE')
    assert.equal(okBe.payload.data.record.verificationDetails.metadata.probedHealthEndpoint, true)

    const bundle = okBe.payload.data.bundle
    const findingIds = new Set(bundle.intelligence.findings.map((f: any) => f.findingId))
    assert.ok(findingIds.has('consistency_weekly_without_tasks'))
    assert.ok(findingIds.has('consistency_title_mismatch'))
    assert.ok(findingIds.has('consistency_scope_vs_final_drift'))
    assert.ok(findingIds.has('consistency_tech_stack_drift'))
    assert.ok(findingIds.has('missing_or_pending_milestone_evidence'))
  })

  it('7. Enforces faculty-only manual review permissions, blocks premature readiness approval (409), and expires stale verifications', async () => {
    const ghRec = await ProjectEvidenceRepository.findByKey(projectId, 'SOURCE_CODE', 'github_repo')
    assert.ok(ghRec)

    // Student cannot invoke faculty manual review or readiness approval
    const studentManualRev = await apiJson(
      `/api/intelligence/projects/${projectId}/evidence/${ghRec.id}/review`,
      {
        method: 'POST',
        headers: studentLead.headers,
        body: { decision: 'VERIFIED', notes: 'Attempting self-approval' },
      }
    )
    assert.equal(studentManualRev.status, 403)

    const studentReadinessBtn = await apiJson(
      `/api/intelligence/projects/${projectId}/readiness/decision`,
      {
        method: 'POST',
        headers: studentLead.headers,
        body: { decision: 'APPROVE', note: 'Self approving' },
      }
    )
    assert.equal(studentReadinessBtn.status, 403)

    // Faculty cannot force readiness APPROVAL while mandatory milestones/tasks/docs are still missing!
    const prematureApprove = await apiJson(
      `/api/intelligence/projects/${projectId}/readiness/decision`,
      {
        method: 'POST',
        headers: faculty1.headers,
        body: { decision: 'APPROVE', note: 'Attempting premature sign-off' },
      }
    )
    assert.equal(prematureApprove.status, 409)
    assert.equal(prematureApprove.payload.error.code, 'READINESS_GATES_UNMET')

    // Backdate GitHub expiresAt to simulate expired external verification -> becomes EXPIRED in DB and FAILED in readiness
    await ProjectEvidenceRepository.updateById(ghRec.id, {
      expiresAt: new Date(Date.now() - 60_000),
    })
    const expiredIntel = await apiJson(`/api/intelligence/projects/${projectId}`, {
      headers: studentMember.headers,
    })
    assert.equal(expiredIntel.status, 200)
    const expGh = expiredIntel.payload.data.evidenceRecords.find(
      (r: any) => r.evidenceKey === 'github_repo'
    )
    assert.equal(expGh.verificationStatus, 'EXPIRED')
    assert.equal(expiredIntel.payload.data.readiness.readinessStatus, 'NOT_READY')
    assert.ok(
      expiredIntel.payload.data.readiness.failedVerifications.some(
        (f: any) => f.key === 'github_evidence'
      )
    )

    // Re-verify GitHub evidence -> returns cleanly to VERIFIED
    const reverifyRes = await apiJson(
      `/api/intelligence/projects/${projectId}/evidence/${ghRec.id}/verify`,
      { method: 'POST', headers: studentLead.headers, body: {} }
    )
    assert.equal(reverifyRes.status, 200)
    assert.equal(reverifyRes.payload.data.record.verificationStatus, 'VERIFIED')

    // Faculty manual review works cleanly for assigned guide & records reviewerInfo
    const manualRev = await apiJson(
      `/api/intelligence/projects/${projectId}/evidence/${ghRec.id}/review`,
      {
        method: 'POST',
        headers: faculty1.headers,
        body: {
          decision: 'VERIFIED',
          notes: 'Reviewed commit history and module source code cleanly during lab walkthrough.',
        },
      }
    )
    assert.equal(manualRev.status, 200)
    assert.equal(manualRev.payload.data.record.verificationMethod, 'FACULTY_MANUAL_REVIEW')
    assert.equal(manualRev.payload.data.record.reviewerInfo.reviewerId, faculty1.id)
  })

  it('8. Transitions deterministically through IN_PROGRESS -> NEEDS_REVIEW -> READY_FOR_FACULTY_REVIEW -> FACULTY_APPROVED when genuine evidence satisfies all gates', async () => {
    // 1. Add and complete aligned tasks matching approved objectives
    const t1 = await apiJson(`/api/workspace/${projectId}/tasks`, {
      method: 'POST',
      headers: studentLead.headers,
      body: {
        title: 'Build feeder telemetry ingestion pipeline API',
        description: 'Implement feeder telemetry ingestion endpoints in Node.js Express and MongoDB.',
        assignedTo: [studentLead.id],
        priority: 'HIGH',
        acceptanceCriteria: [{ text: 'Ingestion tests pass', met: true }],
      },
    })
    assert.equal(t1.status, 201)
    await apiJson(`/api/workspace/${projectId}/tasks/${t1.payload.data.id}`, {
      method: 'PATCH',
      headers: studentLead.headers,
      body: { status: 'IN_PROGRESS' },
    })
    await apiJson(`/api/workspace/${projectId}/tasks/${t1.payload.data.id}`, {
      method: 'PATCH',
      headers: studentLead.headers,
      body: { status: 'COMPLETED' },
    })

    const t2 = await apiJson(`/api/workspace/${projectId}/tasks`, {
      method: 'POST',
      headers: studentMember.headers,
      body: {
        title: 'Predict substation voltage anomalies early',
        description: 'Build anomaly predictor worker and React telemetry charts.',
        assignedTo: [studentMember.id],
        priority: 'HIGH',
        acceptanceCriteria: [{ text: 'Anomaly predictor verified', met: true }],
      },
    })
    assert.equal(t2.status, 201)
    await apiJson(`/api/workspace/${projectId}/tasks/${t2.payload.data.id}`, {
      method: 'PATCH',
      headers: studentMember.headers,
      body: { status: 'IN_PROGRESS' },
    })
    await apiJson(`/api/workspace/${projectId}/tasks/${t2.payload.data.id}`, {
      method: 'PATCH',
      headers: studentMember.headers,
      body: { status: 'COMPLETED' },
    })

    // 2. Submit & Approve mandatory Activity #1
    const actForm = new FormData()
    actForm.append(
      'description',
      'Submitted Smart Microgrid telemetry ingestion and anomaly verification report PDF.'
    )
    actForm.append('links', '[]')
    actForm.append(
      'files',
      new Blob(['%PDF-1.4 Smart Microgrid Verification Report'], { type: 'application/pdf' }),
      'telemetry_verification.pdf'
    )
    const subRes = await fetch(
      `${baseUrl}/api/activity-submissions/workspaces/${scheduleId}/activities/${mandatoryActivityId}/submit`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${studentLead.token}` },
        body: actForm,
      }
    )
    assert.equal(subRes.status, 201)
    const subPayload: any = await subRes.json()
    const submissionId = subPayload.data.submission.id
    const actDecision = await apiJson(`/api/faculty-review/submissions/${submissionId}/decision`, {
      method: 'POST',
      headers: faculty1.headers,
      body: { outcome: 'APPROVED', feedback: 'Telemetry verification approved cleanly.' },
    })
    assert.equal(actDecision.status, 200)

    // 3. Submit aligned Final Completion package with real PDF + Screenshot
    const alignedFinalMeta = {
      title: 'Smart Microgrid Fault Telemetry Analyzer',
      abstract:
        'Distribution feeders telemetry analytics system built with React, Node.js, Express, and MongoDB.',
      problemStatement:
        'Distribution feeders experience unexpected outages without pinpointed telemetry analytics.',
      proposedSolution:
        'React dashboard integrated with Node.js Express API and MongoDB telemetry anomaly prediction pipeline.',
      objectives: [
        'Build feeder telemetry ingestion pipeline',
        'Predict substation voltage anomalies early',
      ],
      modules: [
        { name: 'Feeder Telemetry Ingestion Pipeline', description: 'Streams voltage telemetry into MongoDB' },
        { name: 'Substation Anomaly Predictor', description: 'Forecasts voltage anomalies early in Node.js' },
      ],
      technologyStack: [
        { name: 'React' },
        { name: 'TypeScript' },
        { name: 'Node.js' },
        { name: 'Express' },
        { name: 'MongoDB' },
      ],
      challenges: ['Noise filtering on voltage sensors'],
      learningOutcomes: ['Substation outage response speed improved by 40%'],
      futureEnhancements: [],
      references: [],
      academicYear: '2026-27',
      department: 'Computer Science',
      githubUrl: 'https://github.com/rvce/smart-microgrid',
      demoUrl: 'https://smart-microgrid.netlify.app/',
      backendDeploymentUrl: 'https://smart-microgrid-api.onrender.com',
    }
    const pngBytes = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2NsAAAAASUVORK5CYII=',
      'base64'
    )
    const finalForm = new FormData()
    finalForm.append('metadata', JSON.stringify(alignedFinalMeta))
    finalForm.append('retainFileIds', '[]')
    finalForm.append('fileSlots', JSON.stringify(['FINAL_REPORT', 'SCREENSHOT']))
    finalForm.append('evidenceCategories', JSON.stringify(['FINAL_REPORT', 'SCREENSHOT']))
    finalForm.append(
      'files',
      new Blob(['%PDF-1.4 Final Smart Microgrid Consolidated Report'], { type: 'application/pdf' }),
      'final_report.pdf'
    )
    finalForm.append('files', new Blob([pngBytes], { type: 'image/png' }), 'dashboard.png')

    const finalSubmit = await fetch(`${baseUrl}/api/final-lifecycle/projects/${scheduleId}/submit`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${studentLead.token}` },
      body: finalForm,
    })
    assert.equal(finalSubmit.status, 201)

    // Before faculty completion approval, evidence has PDF/visuals needing faculty review -> NEEDS_REVIEW
    const preReviewIntel = await apiJson(`/api/intelligence/projects/${projectId}`, {
      headers: faculty1.headers,
    })
    assert.equal(preReviewIntel.status, 200)
    assert.deepEqual(preReviewIntel.payload.data.readiness.missingRequirements, [])
    assert.deepEqual(preReviewIntel.payload.data.readiness.failedVerifications, [])
    assert.equal(preReviewIntel.payload.data.readiness.readinessStatus, 'NEEDS_REVIEW')
    // Verify title & scope drift findings cleared cleanly once aligned!
    const preFindingIds = new Set(
      preReviewIntel.payload.data.intelligence.findings.map((f: any) => f.findingId)
    )
    assert.equal(preFindingIds.has('consistency_title_mismatch'), false)
    assert.equal(preFindingIds.has('consistency_scope_vs_final_drift'), false)

    // Faculty manually verifies Final Report + Screenshot evidence -> transitions cleanly to READY_FOR_FACULTY_REVIEW!
    const docEv = preReviewIntel.payload.data.evidenceRecords.find(
      (e: any) => e.evidenceKey === 'final_report'
    )
    const visEv = preReviewIntel.payload.data.evidenceRecords.find(
      (e: any) => e.evidenceKey === 'screenshots'
    )
    await apiJson(`/api/intelligence/projects/${projectId}/evidence/${docEv.id}/review`, {
      method: 'POST',
      headers: faculty1.headers,
      body: { decision: 'VERIFIED', notes: 'Verified final project report formatting and test results.' },
    })
    const readyRes = await apiJson(
      `/api/intelligence/projects/${projectId}/evidence/${visEv.id}/review`,
      {
        method: 'POST',
        headers: faculty1.headers,
        body: { decision: 'VERIFIED', notes: 'UI screenshots match implemented telemetry dashboard.' },
      }
    )
    assert.equal(readyRes.status, 200)
    assert.equal(
      readyRes.payload.data.bundle.readiness.readinessStatus,
      'READY_FOR_FACULTY_REVIEW'
    )

    // Also approve Final Completion -> Readiness deterministically becomes FACULTY_APPROVED!
    await apiJson(`/api/final-lifecycle/projects/${scheduleId}/final-review`, {
      method: 'POST',
      headers: faculty1.headers,
      body: { action: 'APPROVE_COMPLETION', comment: 'All verified evidence and final package approved.' },
    })

    const approvedIntel = await apiJson(`/api/intelligence/projects/${projectId}?includeAi=true`, {
      headers: studentLead.headers,
    })
    assert.equal(approvedIntel.status, 200)
    assert.equal(approvedIntel.payload.data.readiness.readinessStatus, 'FACULTY_APPROVED')
    assert.equal(
      approvedIntel.payload.data.intelligence.aiSummary.providerMode,
      'DETERMINISTIC_FALLBACK'
    )
    assert.equal(approvedIntel.payload.data.intelligence.aiSummary.isFallback, true)
    assert.ok(approvedIntel.payload.data.verificationAttempts.length >= 4)

    // Ensure no secret/JWT token leaked in verification logs or findings
    const serialized = JSON.stringify(approvedIntel.payload.data)
    assert.equal(serialized.includes(studentLead.token), false)
    assert.equal(serialized.includes(faculty1.token), false)
  })
})
