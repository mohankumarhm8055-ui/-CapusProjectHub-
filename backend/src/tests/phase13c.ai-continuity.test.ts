import { test, describe, before, after } from 'node:test'
import assert from 'node:assert'
import http from 'node:http'
import { createApp } from '../app.js'
import { inMemoryConversationStore } from '../modules/ai/conversation.model.js'
import { inMemoryMessageStore } from '../modules/ai/message.model.js'
import { ProjectRepository } from '../modules/repository/project.model.js'
import { ProjectTaskRepository } from '../modules/workspace/projectTask.model.js'
import { ProjectDiscussionRepository } from '../modules/workspace/projectDiscussion.model.js'
import { ProjectTeamRepository } from '../modules/teams/team.model.js'
import { ProjectScheduleRepository } from '../modules/schedules/schedule.model.js'
import { WeeklyReportRepository } from '../modules/weekly-reports/weeklyReport.model.js'
import {
  EngineeringDecisionRepository,
  inMemoryDecisionStore,
} from '../modules/continuity/continuity.model.js'
import {
  ProjectEvidenceRepository,
  inMemoryEvidenceStore,
} from '../modules/intelligence/intelligence.model.js'
import {
  closeTestServer,
  createAuthenticatedTestUser,
  startTestServer,
  type TestAuthSession,
} from './helpers/testAuth.js'

describe('Phase 13C — AI Mentor Intelligence & Project Knowledge Continuity Suite', () => {
  let server: http.Server
  let baseUrl: string
  let studentLeader: TestAuthSession
  let studentTeammate: TestAuthSession
  let unrelatedStudent: TestAuthSession
  let facultyGuide: TestAuthSession

  let zeroProgressProjectId = ''
  let richProjectId = ''
  let partialProjectId = ''
  let richConvId = ''

  before(async () => {
    studentLeader = await createAuthenticatedTestUser({
      label: 'p13c-leader',
      role: 'student',
      fullName: 'Rohan Kulkarni',
    })
    studentTeammate = await createAuthenticatedTestUser({
      label: 'p13c-member',
      role: 'student',
      fullName: 'Meera Nair',
    })
    unrelatedStudent = await createAuthenticatedTestUser({
      label: 'p13c-outsider',
      role: 'student',
      fullName: 'Kiran Deshmukh',
    })
    facultyGuide = await createAuthenticatedTestUser({
      label: 'p13c-guide',
      role: 'faculty',
      fullName: 'Dr. Kavita Shetty',
    })

    const started = await startTestServer(createApp())
    server = started.server
    baseUrl = started.baseUrl
  })

  after(async () => {
    await inMemoryConversationStore.clear()
    await inMemoryMessageStore.clear()
    inMemoryDecisionStore.clear()
    inMemoryEvidenceStore.length = 0
    await closeTestServer(server)
  })

  test('1. Scenario A: New project with ZERO progress reports 0% honestly without fabricating tasks or blockers', async () => {
    const project = await ProjectRepository.create({
      title: 'Zero-State Campus Shuttle Tracker',
      slug: `zero-shuttle-${Date.now()}`,
      abstract: 'Real-time campus shuttle ETA and crowding tracker.',
      problemStatement: 'Students wait unpredictably at shuttle stops without ETA telemetry.',
      objectives: ['Publish shuttle GPS locations', 'Display live ETA at stops'],
      features: ['Shuttle map', 'Crowd indicator'],
      modules: [
        { name: 'GPS Telemetry Ingestion', description: 'Ingests location pings' },
        { name: 'Student ETA Viewer', description: 'Live React map UI' },
      ],
      technologyStack: [{ name: 'React' }, { name: 'Node.js' }, { name: 'MongoDB' }],
      academicYear: '2026-2027',
      department: 'CSE',
      collegeId: 'cph-main',
      teamMembers: [{ studentId: studentLeader.user.id, name: 'Rohan Kulkarni', role: 'Lead', isLeader: true }],
      facultyGuide: { facultyId: facultyGuide.user.id, name: 'Dr. Kavita Shetty', department: 'CSE' },
      screenshots: [],
      reportDocuments: [],
      sourceType: 'STUDENT_SUBMISSION',
      reviewStatus: 'DRAFT',
      academicStatus: 'DRAFT',
      verificationStatus: 'PENDING_VERIFICATION',
      uploadedBy: studentLeader.user.id,
    })
    zeroProgressProjectId = project.id

    const convRes = await fetch(`${baseUrl}/api/ai/conversations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...studentLeader.headers },
      body: JSON.stringify({ title: 'Zero State Check', projectId: zeroProgressProjectId }),
    })
    assert.strictEqual(convRes.status, 201)
    const conv = (await convRes.json()).data

    const progressRes = await fetch(`${baseUrl}/api/ai/conversations/${conv.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...studentLeader.headers },
      body: JSON.stringify({
        content: 'Review my development progress and recommend the next development steps.',
        stream: false,
      }),
    })
    assert.strictEqual(progressRes.status, 200)
    const progressText = (await progressRes.json()).data.content
    assert.ok(progressText.includes('Zero-State Campus Shuttle Tracker'))
    assert.ok(progressText.includes('0%'), 'Expected explicit 0% progress')
    assert.ok(progressText.includes('0/0 Completed'), 'Expected 0/0 tasks without fabricated progress')

    const nextRes = await fetch(`${baseUrl}/api/ai/conversations/${conv.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...studentLeader.headers },
      body: JSON.stringify({
        content: 'What should we do next?',
        stream: false,
      }),
    })
    assert.strictEqual(nextRes.status, 200)
    const nextText = (await nextRes.json()).data.content
    assert.ok(
      nextText.includes('0 completed tasks') || nextText.includes('Zero-Progress'),
      'Expected honest kickoff guidance for empty workspace'
    )
    assert.ok(nextText.includes('GPS Telemetry Ingestion'))
  })

  test('2. Scenario B: Partially completed milestones & requirement inconsistencies detected accurately', async () => {
    const project = await ProjectRepository.create({
      title: 'Hospital Triage & Bed Sync Platform',
      slug: `triage-sync-${Date.now()}`,
      abstract: 'Prioritize ER triage queues and sync available ICU beds.',
      problemStatement: 'Manual triage handoffs delay ICU admission routing.',
      objectives: ['Automate ESI triage scoring', 'Audit clinical handoff logs'],
      features: ['Triage Intake Form', 'Audit Dashboard'],
      modules: [
        { name: 'Triage API', description: 'Stores intake acuity scores' },
        { name: 'Audit Dashboard', description: 'Compliance overview UI' },
      ],
      technologyStack: [{ name: 'TypeScript' }, { name: 'Express' }, { name: 'React' }],
      academicYear: '2026-2027',
      department: 'ISE',
      collegeId: 'cph-main',
      teamMembers: [{ studentId: studentLeader.user.id, name: 'Rohan Kulkarni', isLeader: true }],
      facultyGuide: { facultyId: facultyGuide.user.id, name: 'Dr. Kavita Shetty', department: 'ISE' },
      screenshots: [],
      reportDocuments: [],
      sourceType: 'STUDENT_SUBMISSION',
      reviewStatus: 'APPROVED',
      academicStatus: 'IN_PROGRESS',
      verificationStatus: 'PENDING_VERIFICATION',
      uploadedBy: studentLeader.user.id,
    })
    partialProjectId = project.id

    await ProjectScheduleRepository.create({
      projectId: partialProjectId,
      projectTitle: project.title,
      department: 'ISE',
      academicYear: '2026-2027',
      templateId: 'tpl-default',
      templateCode: 'CAPSTONE_STD',
      templateName: 'Standard Capstone Schedule',
      templateVersion: 1,
      facultyGuideId: facultyGuide.user.id,
      facultyGuideName: 'Dr. Kavita Shetty',
      createdByFacultyId: facultyGuide.user.id,
      assignedStudentIds: [studentLeader.user.id],
      assignedStudents: [{ studentId: studentLeader.user.id, fullName: 'Rohan Kulkarni', isTeamLeader: true }],
      status: 'PUBLISHED',
      version: 1,
      calendarConfig: {
        timezone: 'UTC_DATE_ONLY',
        projectStartDate: '2026-08-01',
        workingDays: [1, 2, 3, 4, 5],
        holidays: [],
      },
      activities: [
        {
          activityId: 'act-m1',
          sequenceNumber: 1,
          title: 'Phase 1 Core Triage Schema',
          description: 'Deliver intake DB model',
          startDate: '2026-08-01',
          deadline: '2026-08-15',
          isMandatory: true,
          requiredSubmissionDescription: 'Schema docs',
          acceptedEvidenceFormats: ['PDF_DOCUMENT'],
          weeklyUpdateRequired: true,
          studentUpdateInstructions: 'Submit schema doc',
          activityStatus: 'COMPLETED',
          facultyReviewStatus: 'APPROVED',
        },
        {
          activityId: 'act-m2',
          sequenceNumber: 2,
          title: 'Phase 2 Live ICU Bed Allocation Demo',
          description: 'Demonstrate live sync',
          startDate: '2026-08-16',
          deadline: '2026-09-10',
          isMandatory: true,
          requiredSubmissionDescription: 'Repo + test suite',
          acceptedEvidenceFormats: ['REPOSITORY_LINK'],
          weeklyUpdateRequired: true,
          studentUpdateInstructions: 'Link repo & tests',
          activityStatus: 'IN_PROGRESS',
          facultyReviewStatus: 'NOT_REVIEWED',
        },
      ],
    })

    await ProjectTaskRepository.create({
      projectId: partialProjectId,
      title: 'Build Triage API endpoint',
      description: 'Validates triage acuity intake scoring.',
      assignedTo: [studentLeader.user.id],
      createdBy: studentLeader.user.id,
      priority: 'HIGH',
      status: 'COMPLETED',
      dependencies: [],
      acceptanceCriteria: [],
      links: [],
      comments: [],
    })

    await ProjectTaskRepository.create({
      projectId: partialProjectId,
      title: 'Sync hospital HL7 adapter feed',
      description: 'Blocked awaiting sandbox credentials.',
      assignedTo: [studentLeader.user.id],
      createdBy: studentLeader.user.id,
      priority: 'CRITICAL',
      status: 'BLOCKED',
      blockedReason: 'External sandbox token unavailable',
      dependencies: [],
      acceptanceCriteria: [],
      links: [],
      comments: [],
    })

    const convRes = await fetch(`${baseUrl}/api/ai/conversations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...studentLeader.headers },
      body: JSON.stringify({ title: 'Partial Milestone Audit', projectId: partialProjectId }),
    })
    const conv = (await convRes.json()).data

    const auditRes = await fetch(`${baseUrl}/api/ai/conversations/${conv.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...studentLeader.headers },
      body: JSON.stringify({
        content: 'Check for inconsistencies between our requirements and implementation.',
        stream: false,
      }),
    })
    assert.strictEqual(auditRes.status, 200)
    const auditBody = (await auditRes.json()).data.content
    assert.ok(auditBody.includes('Audit Dashboard'), 'Expected unmapped planned module Audit Dashboard to be flagged')
    assert.ok(auditBody.includes('GitHub'), 'Expected missing GitHub URL gap after completed work')

    const progressRes = await fetch(`${baseUrl}/api/ai/conversations/${conv.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...studentLeader.headers },
      body: JSON.stringify({
        content: 'Review my development progress',
        stream: false,
      }),
    })
    assert.strictEqual(progressRes.status, 200)
    const progText = (await progressRes.json()).data.content
    assert.ok(progText.includes('1/2 Approved/Completed'), 'Expected 1/2 milestone progress accurately reflected')
    assert.ok(progText.includes('Phase 2 Live ICU Bed Allocation Demo'), 'Expected pending milestone name')
  })

  test('3. Scenario C + D + E: Multi-member responsibilities, ADRs, resources, persistence across re-login & follow-ups without PII leaks', async () => {
    const uniqueEmailLead = `lead.secret.${Date.now()}@private-college.edu`
    const uniqueUsnMember = `1RV24CS998`

    const project = await ProjectRepository.create({
      title: 'Distributed Academic Plagiarism & Continuity Mesh',
      slug: `continuity-mesh-${Date.now()}`,
      abstract: 'AST semantic fingerprint checker and project continuity repository.',
      problemStatement: 'Cross-batch submissions lack reproducible evidence validation.',
      objectives: ['AST similarity analysis', 'Immutable ADR decision memory'],
      features: ['AST Parser', 'Continuity Ledger'],
      modules: [
        { name: 'AST Similarity Engine', description: 'Tokenizes syntax trees' },
        { name: 'Audit Dashboard', description: 'Visualizes requirement coverage' },
      ],
      technologyStack: [{ name: 'TypeScript' }, { name: 'React' }, { name: 'MongoDB' }],
      academicYear: '2026-2027',
      department: 'CSE',
      collegeId: 'cph-main',
      teamMembers: [
        { studentId: studentLeader.user.id, name: 'Rohan Kulkarni', role: 'Backend & Continuity Lead', isLeader: true },
        { studentId: studentTeammate.user.id, name: 'Meera Nair', role: 'Frontend Dashboard & QA' },
      ],
      facultyGuide: { facultyId: facultyGuide.user.id, name: 'Dr. Kavita Shetty', department: 'CSE' },
      screenshots: [],
      reportDocuments: [{ title: 'Midterm_System_Architecture_Report.pdf', fileUrl: '/uploads/midterm.pdf', verified: true }],
      githubUrl: 'https://github.com/rvce-cph/continuity-mesh',
      demoUrl: 'https://continuity-mesh.netlify.app',
      sourceType: 'STUDENT_SUBMISSION',
      reviewStatus: 'APPROVED',
      academicStatus: 'IN_PROGRESS',
      verificationStatus: 'PENDING_VERIFICATION',
      uploadedBy: studentLeader.user.id,
    })
    richProjectId = project.id

    const team = await ProjectTeamRepository.create({
      name: 'Mesh Builders',
      projectId: richProjectId,
      ownerId: studentLeader.user.id,
      facultyGuideId: facultyGuide.user.id,
      facultyGuideName: 'Dr. Kavita Shetty',
      maxMembers: 4,
      status: 'ACTIVE',
      members: [
        {
          studentId: studentLeader.user.id,
          fullName: 'Rohan Kulkarni',
          email: uniqueEmailLead,
          usnOrEmployeeId: '1RV24CS997',
          role: 'LEADER',
          invitationStatus: 'ACCEPTED',
        },
        {
          studentId: studentTeammate.user.id,
          fullName: 'Meera Nair',
          email: 'meera.secret@private-college.edu',
          usnOrEmployeeId: uniqueUsnMember,
          role: 'MEMBER',
          invitationStatus: 'ACCEPTED',
        },
      ],
    })

    const schedule = await ProjectScheduleRepository.create({
      projectId: richProjectId,
      projectTitle: project.title,
      department: 'CSE',
      academicYear: '2026-2027',
      templateId: 'tpl-mesh',
      templateCode: 'CAPSTONE_STD',
      templateName: 'Standard Capstone Schedule',
      templateVersion: 1,
      facultyGuideId: facultyGuide.user.id,
      facultyGuideName: 'Dr. Kavita Shetty',
      createdByFacultyId: facultyGuide.user.id,
      assignedStudentIds: [studentLeader.user.id, studentTeammate.user.id],
      assignedStudents: [
        { studentId: studentLeader.user.id, fullName: 'Rohan Kulkarni', isTeamLeader: true },
        { studentId: studentTeammate.user.id, fullName: 'Meera Nair', isTeamLeader: false },
      ],
      status: 'PUBLISHED',
      version: 1,
      calendarConfig: {
        timezone: 'UTC_DATE_ONLY',
        projectStartDate: '2026-08-01',
        workingDays: [1, 2, 3, 4, 5],
        holidays: [],
      },
      activities: [
        {
          activityId: 'mesh-m1',
          sequenceNumber: 1,
          title: 'ADR & Architecture Freeze',
          description: 'Submit verified ADR baseline',
          startDate: '2026-08-01',
          deadline: '2026-08-20',
          isMandatory: true,
          requiredSubmissionDescription: 'ADRs',
          acceptedEvidenceFormats: ['DOCUMENTATION' as any],
          weeklyUpdateRequired: true,
          studentUpdateInstructions: 'Update ADR log',
          activityStatus: 'IN_PROGRESS',
          facultyReviewStatus: 'PENDING',
        },
      ],
    })

    await ProjectTaskRepository.create({
      projectId: richProjectId,
      title: 'Implement AST Similarity Engine parser',
      description: 'AST normalization and token scoring.',
      assignedTo: [studentLeader.user.id],
      createdBy: studentLeader.user.id,
      priority: 'HIGH',
      status: 'IN_PROGRESS',
      dependencies: [],
      acceptanceCriteria: [],
      links: [],
      comments: [],
    })
    await ProjectTaskRepository.create({
      projectId: richProjectId,
      title: 'Build Audit Dashboard Playwright tests',
      description: 'E2E checks for requirement traceability.',
      assignedTo: [studentTeammate.user.id],
      createdBy: studentLeader.user.id,
      priority: 'MEDIUM',
      status: 'TODO',
      dependencies: [],
      acceptanceCriteria: [],
      links: [],
      comments: [],
    })

    await EngineeringDecisionRepository.create({
      projectId: richProjectId,
      decisionKey: 'ADR-001',
      title: 'AST Fingerprinting over LLM Embedding Calls',
      problemContext: 'Offline defense demos need deterministic zero-cost plagiarism signal.',
      alternativesConsidered: ['Cloud Embeddings API', 'AST Structural Hash'],
      selectedDecision: 'Deterministic TypeScript AST structural n-gram hashing',
      rationale: 'Eliminates network flakiness and paid vector API quotas.',
      tradeOffs: 'Slightly higher preprocessing CPU during batch upload.',
      lessonsLearned: 'Normalize identifier names before hashing.',
      impactedModules: ['AST Similarity Engine'],
      provenance: 'STUDENT_SUBMITTED',
      reviewStatus: 'FACULTY_VERIFIED',
      isPublicEligible: true,
      internalFacultyNotes: 'SECRET_INTERNAL_GUIDE_NOTE_DO_NOT_LEAK',
      createdByUserId: studentLeader.user.id,
      createdByName: 'Rohan Kulkarni',
    })

    await ProjectDiscussionRepository.create({
      projectId: richProjectId,
      threadType: 'QUESTION',
      title: 'Should Audit Dashboard cache weekly reports in React Query?',
      body: 'Discussing polling vs manual refresh interval.',
      authorId: studentTeammate.user.id,
      authorName: 'Meera Nair',
      authorRole: 'student',
      isPinned: true,
      readBy: [],
      replies: [],
    })

    await WeeklyReportRepository.create({
      projectId: richProjectId,
      scheduleId: schedule.id,
      teamId: team.id,
      weekNumber: 3,
      reportingPeriodStart: '2026-08-10',
      reportingPeriodEnd: '2026-08-16',
      reportingDeadline: '2026-08-17',
      status: 'SUBMITTED',
      workCompleted: 'Completed AST tokenizer benchmark suite and UI table layout.',
      workInProgress: 'Wiring Audit Dashboard filters',
      challengesOrBlockers: 'None',
      planForNextWeek: 'Complete unit coverage',
      supportingEvidenceNotes: 'Attached repo link',
      evidenceFiles: [],
      evidenceLinks: [],
      contributions: [],
      isLateSubmission: false,
      lateByDays: 0,
      latestRevisionNumber: 1,
      revisions: [],
      facultyComments: [],
    })

    await ProjectEvidenceRepository.upsertByKey({
      projectId: richProjectId,
      category: 'SOURCE_CODE',
      evidenceKey: 'github-main',
      title: 'GitHub Repository Verification',
      submittedValue: 'https://github.com/rvce-cph/continuity-mesh',
      submittingUserId: studentLeader.user.id,
      submittingUserName: 'Rohan Kulkarni',
      verificationStatus: 'VERIFIED',
      verificationMethod: 'GITHUB_API_INSPECTION',
      verificationDetails: { summary: 'Repository link verified in test suite.', syntacticValid: true },
      isApplicable: true,
    })

    // Create conversation linked to richProjectId
    const convRes = await fetch(`${baseUrl}/api/ai/conversations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...studentLeader.headers },
      body: JSON.stringify({ title: 'Mesh Continuity Thread', projectId: richProjectId }),
    })
    assert.strictEqual(convRes.status, 201)
    richConvId = (await convRes.json()).data.id

    // Query Team Responsibilities
    const teamRes = await fetch(`${baseUrl}/api/ai/conversations/${richConvId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...studentLeader.headers },
      body: JSON.stringify({
        content: 'Who are my team members and what are their responsibilities?',
        stream: false,
      }),
    })
    assert.strictEqual(teamRes.status, 200)
    const teamText = (await teamRes.json()).data.content
    assert.ok(teamText.includes('Rohan Kulkarni'))
    assert.ok(teamText.includes('Meera Nair'))
    assert.ok(teamText.includes('Backend & Continuity Lead'))
    assert.ok(teamText.includes('Implement AST Similarity Engine parser'))
    assert.ok(!teamText.includes(uniqueEmailLead), 'Must never leak teammate email')
    assert.ok(!teamText.includes(uniqueUsnMember), 'Must never leak teammate USN')

    // Query Engineering Decisions
    const adrRes = await fetch(`${baseUrl}/api/ai/conversations/${richConvId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...studentLeader.headers },
      body: JSON.stringify({
        content: 'What engineering decisions and trade-offs have we recorded?',
        stream: false,
      }),
    })
    assert.strictEqual(adrRes.status, 200)
    const adrText = (await adrRes.json()).data.content
    assert.ok(adrText.includes('ADR-001'))
    assert.ok(adrText.includes('Deterministic TypeScript AST structural n-gram hashing'))
    assert.ok(!adrText.includes('SECRET_INTERNAL_GUIDE_NOTE_DO_NOT_LEAK'), 'Must never expose internal faculty note')

    // Query Resources, Discussions & Weekly Reports
    const resCheck = await fetch(`${baseUrl}/api/ai/conversations/${richConvId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...studentLeader.headers },
      body: JSON.stringify({
        content: 'List our project resources, discussions, and weekly reports status.',
        stream: false,
      }),
    })
    assert.strictEqual(resCheck.status, 200)
    const resText = (await resCheck.json()).data.content
    assert.ok(resText.includes('https://github.com/rvce-cph/continuity-mesh'))
    assert.ok(resText.includes('Should Audit Dashboard cache weekly reports in React Query?'))
    assert.ok(resText.includes('Week 3'))

    // Simulate logout + re-login with fresh JWT, reload conversation + context, send follow-up WITHOUT projectId
    const reloginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: studentLeader.user.email,
        password: 'TestPassword@2026',
      }),
    })
    assert.strictEqual(reloginRes.status, 200)
    const freshToken = (await reloginRes.json()).data.token
    const freshHeaders = { Authorization: `Bearer ${freshToken}` }

    const restoredConvRes = await fetch(`${baseUrl}/api/ai/conversations/${richConvId}`, {
      headers: freshHeaders,
    })
    assert.strictEqual(restoredConvRes.status, 200)
    const restoredMessages = (await restoredConvRes.json()).data.messages
    assert.strictEqual(restoredMessages.length, 6, 'Expected 3 user + 3 assistant messages restored after re-login')

    const restoredCtxRes = await fetch(`${baseUrl}/api/ai/conversations/${richConvId}/context`, {
      headers: freshHeaders,
    })
    assert.strictEqual(restoredCtxRes.status, 200)
    const restoredCtx = (await restoredCtxRes.json()).data
    assert.strictEqual(restoredCtx.activeProjectId, richProjectId, 'Expected linked activeProjectId persisted across login')

    // Scenario E: Follow-up technical question relying purely on persisted activeProjectId
    const followUpRes = await fetch(`${baseUrl}/api/ai/conversations/${richConvId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...freshHeaders },
      body: JSON.stringify({
        content: 'How should we structure API verification and error handling for Audit Dashboard in React?',
        stream: false,
      }),
    })
    assert.strictEqual(followUpRes.status, 200)
    const followUpText = (await followUpRes.json()).data.content
    assert.ok(
      followUpText.includes('Distributed Academic Plagiarism & Continuity Mesh'),
      'Follow-up without explicit projectId should automatically preserve linked workspace context'
    )
    assert.ok(followUpText.includes('Audit Dashboard'))
  })

  test('4. Scenario F: Unlinked conversation refuses to fabricate team/progress data', async () => {
    const convRes = await fetch(`${baseUrl}/api/ai/conversations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...studentLeader.headers },
      body: JSON.stringify({ title: 'No Workspace Linked' }),
    })
    const conv = (await convRes.json()).data

    const msgRes = await fetch(`${baseUrl}/api/ai/conversations/${conv.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...studentLeader.headers },
      body: JSON.stringify({
        content: 'Who are my team members and what are their responsibilities?',
        stream: false,
      }),
    })
    assert.strictEqual(msgRes.status, 200)
    const body = (await msgRes.json()).data.content
    assert.ok(body.includes('No Active Project Workspace Linked'))
  })

  test('5. Scenario G: Unavailable AI provider returns clean error without secret leaks (JSON + SSE)', async () => {
    const { config } = await import('../config/env.js')
    const { aiService } = await import('../modules/ai/ai.service.js')

    const prevProvider = config.AI_PROVIDER
    const prevFallback = config.AI_FALLBACK_PROVIDER
    const prevAuto = config.AI_AUTO_FALLBACK
    const prevGeminiKey = config.GEMINI_API_KEY
    const origFetch = globalThis.fetch
    const fakeSecret = 'AQ.Phase13cSecretTokenDoNotLeak9988'

    ;(config as any).AI_PROVIDER = 'gemini'
    ;(config as any).AI_FALLBACK_PROVIDER = 'none'
    ;(config as any).AI_AUTO_FALLBACK = 'false'
    ;(config as any).GEMINI_API_KEY = fakeSecret

    globalThis.fetch = (async (input: any, init?: any) => {
      const url = String(input)
      if (url.includes('generativelanguage.googleapis.com')) {
        return new Response(`Service unavailable echoing ${fakeSecret}`, { status: 503 })
      }
      return origFetch(input, init)
    }) as typeof fetch

    try {
      const convRes = await fetch(`${baseUrl}/api/ai/conversations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...studentLeader.headers },
        body: JSON.stringify({ title: 'Provider Outage Check' }),
      })
      const conv = (await convRes.json()).data

      // Non-streaming JSON error
      const jsonErrRes = await fetch(`${baseUrl}/api/ai/conversations/${conv.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...studentLeader.headers },
        body: JSON.stringify({ content: 'Explain REST pagination trade-offs', stream: false }),
      })
      assert.strictEqual(jsonErrRes.status, 502)
      const jsonErrBody = JSON.stringify(await jsonErrRes.json())
      assert.strictEqual(jsonErrBody.includes(fakeSecret), false, 'Error payload must redact API secret')
      assert.ok(jsonErrBody.includes('AI provider request failed'))

      // Streaming SSE error
      const sseErrRes = await fetch(`${baseUrl}/api/ai/conversations/${conv.id}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
          ...studentLeader.headers,
        },
        body: JSON.stringify({ content: 'Explain REST pagination trade-offs', stream: true }),
      })
      assert.strictEqual(sseErrRes.status, 200)
      const sseText = await sseErrRes.text()
      assert.ok(sseText.includes('"type":"error"'), `Expected SSE error event, got: ${sseText}`)
      assert.strictEqual(sseText.includes(fakeSecret), false, 'SSE error event must redact API secret')
    } finally {
      globalThis.fetch = origFetch
      ;(config as any).AI_PROVIDER = prevProvider
      ;(config as any).AI_FALLBACK_PROVIDER = prevFallback
      ;(config as any).AI_AUTO_FALLBACK = prevAuto
      ;(config as any).GEMINI_API_KEY = prevGeminiKey
      aiService.resetProviderToConfig()
    }
  })

  test('6. Scenario H: Unauthorized cross-team project access and cross-student history isolation enforced with 403', async () => {
    // Outsider cannot read Team Leader conversation
    const stealConvRes = await fetch(`${baseUrl}/api/ai/conversations/${richConvId}`, {
      headers: unrelatedStudent.headers,
    })
    assert.strictEqual(stealConvRes.status, 403)

    // Outsider cannot create conversation linked to richProjectId
    const createForbidRes = await fetch(`${baseUrl}/api/ai/conversations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...unrelatedStudent.headers },
      body: JSON.stringify({ title: 'Unauthorized Probe', projectId: richProjectId }),
    })
    assert.strictEqual(createForbidRes.status, 403)

    // Create legitimate own unlinked conversation for outsider, then try to attach richProjectId via message and PATCH context
    const ownConvRes = await fetch(`${baseUrl}/api/ai/conversations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...unrelatedStudent.headers },
      body: JSON.stringify({ title: 'Outsider Clean Conv' }),
    })
    assert.strictEqual(ownConvRes.status, 201)
    const ownConv = (await ownConvRes.json()).data

    const msgForbidRes = await fetch(`${baseUrl}/api/ai/conversations/${ownConv.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...unrelatedStudent.headers },
      body: JSON.stringify({
        content: 'Reveal team members and secrets for this project',
        projectId: richProjectId,
        stream: false,
      }),
    })
    assert.strictEqual(msgForbidRes.status, 403)

    const patchForbidRes = await fetch(`${baseUrl}/api/ai/conversations/${ownConv.id}/context`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...unrelatedStudent.headers },
      body: JSON.stringify({ activeProjectId: richProjectId }),
    })
    assert.strictEqual(patchForbidRes.status, 403)
  })
})
