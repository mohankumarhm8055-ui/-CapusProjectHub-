import assert from 'node:assert/strict'
import type { Server } from 'node:http'
import { after, before, describe, it } from 'node:test'
import { createApp } from '../app.js'
import { connectDatabase, disconnectDatabase } from '../config/db.js'
import { seedScheduleTemplates } from '../modules/schedules/schedule.seeder.js'
import { ProjectTaskRepository } from '../modules/workspace/projectTask.model.js'
import { ProjectDiscussionRepository } from '../modules/workspace/projectDiscussion.model.js'
import {
  closeTestServer,
  createAuthenticatedTestUser,
  startTestServer,
  type TestAuthSession,
} from './helpers/testAuth.js'

const TEST_MONGO_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/campusprojecthub_milestone3_test'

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
let taskId = ''
let threadId = ''

async function apiJson(path: string, opts: { method?: string; headers?: Record<string, string>; body?: any } = {}) {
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

describe('MILESTONE 3 — Complete Project Management System E2E & Security Suite', () => {
  before(async () => {
    delete process.env.ALLOW_INMEMORY_FALLBACK
    await connectDatabase(TEST_MONGO_URI)
    const mongoose = (await import('mongoose')).default
    await mongoose.connection.db!.dropDatabase()
    await seedScheduleTemplates()

    const app = createApp()
    const started = await startTestServer(app)
    server = started.server
    baseUrl = started.baseUrl

    adminUser = await createAuthenticatedTestUser({
      label: 'm3-admin',
      role: 'admin',
      fullName: 'Dr. M3 Admin',
      department: 'Computer Science',
    })

    faculty1 = await createAuthenticatedTestUser({
      label: 'm3-faculty1',
      role: 'faculty',
      fullName: 'Prof. Guide One',
      department: 'Computer Science',
    })

    faculty2 = await createAuthenticatedTestUser({
      label: 'm3-faculty2',
      role: 'faculty',
      fullName: 'Prof. Guide Two',
      department: 'Computer Science',
    })

    studentLead = await createAuthenticatedTestUser({
      label: 'm3-lead',
      role: 'student',
      fullName: 'Aarav Lead',
      department: 'Computer Science',
    })

    studentMember = await createAuthenticatedTestUser({
      label: 'm3-member',
      role: 'student',
      fullName: 'Diya Member',
      department: 'Computer Science',
    })

    outsiderStudent = await createAuthenticatedTestUser({
      label: 'm3-outsider',
      role: 'student',
      fullName: 'Rohan Outsider',
      department: 'Computer Science',
    })

    // Setup approved & scheduled project via Milestone 2 APIs
    const regRes = await apiJson('/api/registrations', {
      method: 'POST',
      headers: studentLead.headers,
      body: {
        projectType: 'MAJOR_PROJECT',
        title: 'Smart Campus Microgrid Optimizer',
        problemStatement: 'Campus solar and battery loads lack real-time predictive balancing.',
        objectives: ['Build telemetry ingestion API', 'Develop load forecasting engine'],
        proposedFeatures: ['Telemetry Ingestion', 'Forecasting Dashboard', 'Alert Rules'],
        scope: 'Web platform for campus energy monitoring and balancing',
        domain: 'Smart Energy & IoT',
        technologies: ['React', 'Node.js', 'MongoDB'],
        expectedOutcomes: ['Automated hourly load balance recommendations'],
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
      body: { projectId, name: 'GridSquad', maxMembers: 3 },
    })
    assert.equal(teamRes.status, 201)
    teamId = teamRes.payload.data.id

    const invRes = await apiJson(`/api/teams/${teamId}/invite`, {
      method: 'POST',
      headers: studentLead.headers,
      body: { identifier: studentMember.user.email },
    })
    assert.equal(invRes.status, 200)
    const respRes = await apiJson(`/api/teams/${teamId}/respond`, {
      method: 'POST',
      headers: studentMember.headers,
      body: { decision: 'ACCEPT' },
    })
    assert.equal(respRes.status, 200)
    await apiJson(`/api/registrations/${projectId}/submit`, {
      method: 'POST',
      headers: studentLead.headers,
      body: { comments: 'Ready for review' },
    })
    await apiJson(`/api/registrations/${projectId}/review`, {
      method: 'POST',
      headers: faculty1.headers,
      body: { decision: 'APPROVED', comments: 'Approved for Milestone 3 execution.' },
    })

    const tplRes = await apiJson('/api/schedules/templates', { headers: faculty1.headers })
    const templateId = tplRes.payload.data[0].id
    const todayIso = new Date().toISOString().slice(0, 10)
    const schedRes = await apiJson(`/api/registrations/${projectId}/initialize-schedule`, {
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
    assert.equal(schedRes.status, 201)
    scheduleId = schedRes.payload.data.schedule.id
  })

  after(async () => {
    await closeTestServer(server)
    await disconnectDatabase()
  })

  it('1. Enforces Workspace RBAC and Task lifecycle rules (assignments, transitions, blockers, criteria, corrections)', async () => {
    // Outsider student & unrelated faculty2 are blocked from workspace
    assert.equal((await apiJson(`/api/workspace/${projectId}`, { headers: outsiderStudent.headers })).status, 403)
    assert.equal((await apiJson(`/api/workspace/${projectId}`, { headers: faculty2.headers })).status, 403)

    // Cannot assign task to outsider student (400)
    const badAssign = await apiJson(`/api/workspace/${projectId}/tasks`, {
      method: 'POST',
      headers: studentLead.headers,
      body: {
        title: 'Unauthorized assignee task',
        assignedTo: [outsiderStudent.id],
      },
    })
    assert.equal(badAssign.status, 400)

    // Creating a task with omitted/empty description succeeds cleanly (regression for Mongoose String required bug)
    const minimalTaskRes = await apiJson(`/api/workspace/${projectId}/tasks`, {
      method: 'POST',
      headers: studentLead.headers,
      body: { title: 'Quick Sensor Check' },
    })
    assert.equal(minimalTaskRes.status, 201)

    // Create task assigned to accepted member with acceptance criteria
    const pastIso = new Date(Date.now() - 2 * 86400_000).toISOString().slice(0, 10)
    const createRes = await apiJson(`/api/workspace/${projectId}/tasks`, {
      method: 'POST',
      headers: studentLead.headers,
      body: {
        title: 'Build Telemetry Ingestion API',
        description: 'Validate incoming inverter readings and persist to MongoDB.',
        assignedTo: [studentMember.id],
        priority: 'CRITICAL',
        status: 'TODO',
        dueDate: pastIso,
        estimatedHours: 6,
        acceptanceCriteria: [
          { text: 'Zod schema validates payload', met: false },
          { text: 'Unit test passes', met: false },
        ],
      },
    })
    assert.equal(createRes.status, 201)
    taskId = createRes.payload.data.id

    // Arbitrary jump TODO -> COMPLETED is rejected (409)
    const jumpRes = await apiJson(`/api/workspace/${projectId}/tasks/${taskId}`, {
      method: 'PATCH',
      headers: studentMember.headers,
      body: { status: 'COMPLETED' },
    })
    assert.equal(jumpRes.status, 409)

    // Move TODO -> IN_PROGRESS
    const startRes = await apiJson(`/api/workspace/${projectId}/tasks/${taskId}`, {
      method: 'PATCH',
      headers: studentMember.headers,
      body: { status: 'IN_PROGRESS' },
    })
    assert.equal(startRes.status, 200)

    // Marking BLOCKED without blockedReason fails (400)
    const badBlock = await apiJson(`/api/workspace/${projectId}/tasks/${taskId}`, {
      method: 'PATCH',
      headers: studentMember.headers,
      body: { status: 'BLOCKED', blockedReason: 'hi' },
    })
    assert.equal(badBlock.status, 400)

    // Marking BLOCKED with reason succeeds and triggers BLOCKED project health
    const blockRes = await apiJson(`/api/workspace/${projectId}/tasks/${taskId}`, {
      method: 'PATCH',
      headers: studentMember.headers,
      body: { status: 'BLOCKED', blockedReason: 'Waiting for inverter sample CSV format from lab.' },
    })
    assert.equal(blockRes.status, 200)
    assert.equal(blockRes.payload.data.status, 'BLOCKED')

    const wsBlocked = await apiJson(`/api/workspace/${projectId}`, { headers: faculty1.headers })
    assert.equal(wsBlocked.status, 200)
    assert.equal(wsBlocked.payload.data.progress.health, 'BLOCKED')
    assert.equal(wsBlocked.payload.data.progress.blockedTasks, 1)
    assert.equal(wsBlocked.payload.data.progress.overdueTasks, 1)

    // Move BLOCKED -> IN_REVIEW; cannot COMPLETE while criteria are unmet (409)
    await apiJson(`/api/workspace/${projectId}/tasks/${taskId}`, {
      method: 'PATCH',
      headers: studentMember.headers,
      body: { status: 'IN_REVIEW' },
    })
    const unmetComplete = await apiJson(`/api/workspace/${projectId}/tasks/${taskId}`, {
      method: 'PATCH',
      headers: studentMember.headers,
      body: { status: 'COMPLETED' },
    })
    assert.equal(unmetComplete.status, 409)

    // Student cannot issue faculty correction request (403)
    const badCorr = await apiJson(`/api/workspace/${projectId}/tasks/${taskId}/comments`, {
      method: 'POST',
      headers: studentLead.headers,
      body: { body: 'Self correction', isCorrectionRequest: true },
    })
    assert.equal(badCorr.status, 403)

    // Faculty requests correction -> reopens IN_REVIEW -> IN_PROGRESS
    const corrRes = await apiJson(`/api/workspace/${projectId}/tasks/${taskId}/comments`, {
      method: 'POST',
      headers: faculty1.headers,
      body: { body: 'Handle negative voltage readings cleanly.', isCorrectionRequest: true },
    })
    assert.equal(corrRes.status, 201)
    assert.equal(corrRes.payload.data.status, 'IN_PROGRESS')

    // Meet all acceptance criteria and complete task
    const criteria = corrRes.payload.data.acceptanceCriteria.map((c: any) => ({ ...c, met: true }))
    const completeRes = await apiJson(`/api/workspace/${projectId}/tasks/${taskId}`, {
      method: 'PATCH',
      headers: studentMember.headers,
      body: { status: 'COMPLETED', acceptanceCriteria: criteria, actualHours: 5.5 },
    })
    assert.equal(completeRes.status, 200)
    assert.equal(completeRes.payload.data.status, 'COMPLETED')
    assert.ok(completeRes.payload.data.completedAt)
  })

  it('2. Allows assigned faculty to configure milestones and calculates real progress metrics', async () => {
    const todayIso = new Date().toISOString().slice(0, 10)
    const nextWeekIso = new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10)

    // Students cannot configure faculty schedule milestones (403)
    assert.equal(
      (
        await apiJson(`/api/workspace/${projectId}/milestones/configure`, {
          method: 'POST',
          headers: studentLead.headers,
          body: {
            activities: [
              {
                title: 'Tampered Milestone',
                description: 'Attempted student edit',
                startDate: todayIso,
                deadline: nextWeekIso,
                isMandatory: true,
                requiredSubmissionDescription: 'PDF',
              },
            ],
          },
        })
      ).status,
      403
    )

    // Faculty configures milestones cleanly
    const cfgRes = await apiJson(`/api/workspace/${projectId}/milestones/configure`, {
      method: 'POST',
      headers: faculty1.headers,
      body: {
        activities: [
          {
            title: 'Requirement Analysis & Telemetry Contract',
            description: 'Finalize API schema and solar meter specifications.',
            startDate: todayIso,
            deadline: nextWeekIso,
            isMandatory: true,
            requiredSubmissionDescription: 'Schema PDF + Repo Link',
          },
          {
            title: 'Forecasting Engine & Testing',
            description: 'Implement load prediction and integration tests.',
            startDate: todayIso,
            deadline: nextWeekIso,
            isMandatory: true,
            requiredSubmissionDescription: 'Test Report PDF',
          },
        ],
      },
    })
    assert.equal(cfgRes.status, 200)
    assert.equal(cfgRes.payload.data.activities.length, 2)

    const wsRes = await apiJson(`/api/workspace/${projectId}`, { headers: studentLead.headers })
    assert.equal(wsRes.status, 200)
    assert.equal(wsRes.payload.data.progress.totalTasks, 2)
    assert.equal(wsRes.payload.data.progress.completedTasks, 1)
    assert.equal(wsRes.payload.data.progress.taskCompletionPercent, 50)
    assert.equal(wsRes.payload.data.progress.totalMilestones, 2)
    assert.equal(wsRes.payload.data.progress.completedMilestones, 0)
    assert.equal(wsRes.payload.data.progress.overallProgressPercent, 25)
    assert.equal(wsRes.payload.data.progress.health, 'ON_TRACK')
  })

  it('3. Supports scoped project discussions, announcements, replies, read status, and revokes former guide access', async () => {
    // Student cannot post ANNOUNCEMENT (403)
    assert.equal(
      (
        await apiJson(`/api/workspace/${projectId}/discussions`, {
          method: 'POST',
          headers: studentLead.headers,
          body: { threadType: 'ANNOUNCEMENT', title: 'Fake Notice', body: 'Student announcement' },
        })
      ).status,
      403
    )

    // Faculty posts announcement
    const annRes = await apiJson(`/api/workspace/${projectId}/discussions`, {
      method: 'POST',
      headers: faculty1.headers,
      body: {
        threadType: 'ANNOUNCEMENT',
        title: 'Week 2 Review Slot Confirmed',
        body: 'Bring live telemetry test logs to Friday review.',
        isPinned: true,
      },
    })
    assert.equal(annRes.status, 201)
    threadId = annRes.payload.data.id

    // Member replies and marks read
    const replyRes = await apiJson(`/api/workspace/${projectId}/discussions/${threadId}/replies`, {
      method: 'POST',
      headers: studentMember.headers,
      body: { body: 'Understood, uploading integration test results tonight.' },
    })
    assert.equal(replyRes.status, 201)
    assert.equal(replyRes.payload.data.replies.length, 1)

    const readRes = await apiJson(`/api/workspace/${projectId}/discussions/${threadId}/read`, {
      method: 'POST',
      headers: studentLead.headers,
    })
    assert.equal(readRes.status, 200)
    assert.ok(readRes.payload.data.readBy.includes(studentLead.id))

    // Reassign guide from faculty1 -> faculty2 and confirm faculty1 loses workspace & discussion access
    const reassign = await apiJson(`/api/registrations/${projectId}/assign-guide`, {
      method: 'POST',
      headers: adminUser.headers,
      body: { facultyGuideId: faculty2.id, reason: 'Handover to faculty2' },
    })
    assert.equal(reassign.status, 200)
    assert.equal((await apiJson(`/api/workspace/${projectId}`, { headers: faculty1.headers })).status, 403)
    assert.equal((await apiJson(`/api/workspace/${projectId}`, { headers: faculty2.headers })).status, 200)
  })

  it('4. Project-aware AI Mentor & SDLC Learning enforce isolation and never mutate project records', async () => {
    // Outsider cannot invoke AI Mentor on another project (403)
    assert.equal(
      (
        await apiJson(`/api/workspace/${projectId}/ai-mentor`, {
          method: 'POST',
          headers: outsiderStudent.headers,
          body: { mode: 'WEEKLY_REVIEW' },
        })
      ).status,
      403
    )

    // Task breakdown suggests subtasks without creating DB tasks automatically
    const beforeTasks = await ProjectTaskRepository.listByProject(projectId)
    const breakdownRes = await apiJson(`/api/workspace/${projectId}/ai-mentor`, {
      method: 'POST',
      headers: studentLead.headers,
      body: { mode: 'TASK_BREAKDOWN', prompt: 'Forecasting Engine' },
    })
    assert.equal(breakdownRes.status, 200)
    assert.equal(breakdownRes.payload.data.aiGenerated, true)
    assert.ok(breakdownRes.payload.data.suggestedSubtasks.length >= 2)
    const afterTasks = await ProjectTaskRepository.listByProject(projectId)
    assert.equal(afterTasks.length, beforeTasks.length)

    // Weekly contextual review & QA fallback distinction + SDLC learning concepts present
    const weeklyRes = await apiJson(`/api/workspace/${projectId}/ai-mentor`, {
      method: 'POST',
      headers: studentLead.headers,
      body: { mode: 'WEEKLY_REVIEW' },
    })
    assert.equal(weeklyRes.status, 200)
    assert.equal(weeklyRes.payload.data.providerMode, 'DETERMINISTIC_FALLBACK')
    assert.equal(weeklyRes.payload.data.isFallback, true)
    assert.ok(weeklyRes.payload.data.groundedFacts.some((f: string) => f.includes('Smart Campus Microgrid Optimizer')))

    const qaRes = await apiJson(`/api/workspace/${projectId}/ai-mentor`, {
      method: 'POST',
      headers: studentLead.headers,
      body: { mode: 'QA', prompt: 'What should our team focus on next?' },
    })
    assert.equal(qaRes.status, 200)
    assert.equal(qaRes.payload.data.providerMode, 'DETERMINISTIC_FALLBACK')
    assert.equal(qaRes.payload.data.isFallback, true)
    assert.ok(qaRes.payload.data.summary.includes('Smart Campus Microgrid Optimizer'))

    const wsFinal = await apiJson(`/api/workspace/${projectId}`, { headers: faculty2.headers })
    assert.equal(wsFinal.status, 200)
    assert.ok(wsFinal.payload.data.learningConcepts.length >= 6)
    assert.ok(wsFinal.payload.data.auditHistory.some((a: any) => a.action === 'TASK_COMPLETED'))
    assert.ok(wsFinal.payload.data.auditHistory.some((a: any) => a.action === 'MILESTONE_CONFIGURED'))
    assert.ok(wsFinal.payload.data.auditHistory.some((a: any) => a.action === 'DISCUSSION_CREATED'))

    // Persistence across MongoDB reconnect
    await disconnectDatabase()
    await connectDatabase(TEST_MONGO_URI)
    const persistedTask = await ProjectTaskRepository.findById(taskId)
    const persistedThread = await ProjectDiscussionRepository.findById(threadId)
    assert.equal(persistedTask?.status, 'COMPLETED')
    assert.equal(persistedThread?.replies.length, 1)
    assert.ok(scheduleId)
  })

  it('5. Workspace AI integrates live LLM with Zod JSON validation, PII scrubbing, and automatic fallback', async () => {
    const { config } = await import('../config/env.js')
    const { aiQuotaService } = await import('../modules/ai/aiQuota.service.js')

    const prevProvider = config.AI_PROVIDER
    const prevFallback = config.AI_FALLBACK_PROVIDER
    const prevGroqKey = config.GROQ_API_KEY
    const prevGeminiKey = config.GEMINI_API_KEY
    const origFetch = globalThis.fetch

    ;(config as any).AI_PROVIDER = 'groq'
    ;(config as any).AI_FALLBACK_PROVIDER = 'mock'
    ;(config as any).GROQ_API_KEY = 'gsk_workspace_test_key'
    ;(config as any).GEMINI_API_KEY = undefined
    aiQuotaService.clearInMemory()

    let callIndex = 0
    let capturedPromptPayload = ''
    globalThis.fetch = (async (input: any, init?: any) => {
      const url = String(input)
      if (!url.includes('api.groq.com')) {
        return origFetch(input, init)
      }
      callIndex++
      capturedPromptPayload = String(init?.body || '')
      if (callIndex === 1) {
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    summary: 'Live weekly mentor review confirms milestone telemetry progress.',
                    recommendations: ['Finalize regression integration checks before next review.'],
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      }
      // Second call returns invalid non-JSON for TASK_BREAKDOWN -> triggers deterministic fallback cleanly
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Not valid JSON subtasks at all' } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    }) as typeof fetch

    try {
      const liveWeekly = await apiJson(`/api/workspace/${projectId}/ai-mentor`, {
        method: 'POST',
        headers: studentLead.headers,
        body: {
          mode: 'WEEKLY_REVIEW',
          prompt: 'Check status for lead@college.edu 1RV23CS099',
        },
      })
      assert.equal(liveWeekly.status, 200)
      assert.equal(liveWeekly.payload.data.provider, 'groq')
      assert.equal(liveWeekly.payload.data.providerMode, 'LIVE')
      assert.equal(liveWeekly.payload.data.isFallback, false)
      assert.ok(liveWeekly.payload.data.summary.includes('Live weekly mentor review'))
      assert.equal(capturedPromptPayload.includes('lead@college.edu'), false)
      assert.equal(capturedPromptPayload.includes('1RV23CS099'), false)

      const invalidJsonFallback = await apiJson(`/api/workspace/${projectId}/ai-mentor`, {
        method: 'POST',
        headers: studentLead.headers,
        body: { mode: 'TASK_BREAKDOWN', prompt: 'Audit reporting pipeline' },
      })
      assert.equal(invalidJsonFallback.status, 200)
      assert.equal(invalidJsonFallback.payload.data.provider, 'mock')
      assert.equal(invalidJsonFallback.payload.data.providerMode, 'DETERMINISTIC_FALLBACK')
      assert.equal(invalidJsonFallback.payload.data.isFallback, true)
      assert.ok(invalidJsonFallback.payload.data.suggestedSubtasks.length >= 2)
    } finally {
      globalThis.fetch = origFetch
      ;(config as any).AI_PROVIDER = prevProvider
      ;(config as any).AI_FALLBACK_PROVIDER = prevFallback
      ;(config as any).GROQ_API_KEY = prevGroqKey
      ;(config as any).GEMINI_API_KEY = prevGeminiKey
      aiQuotaService.clearInMemory()
    }
  })
})
