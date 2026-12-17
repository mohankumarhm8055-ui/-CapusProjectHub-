import { test, describe, before, after } from 'node:test'
import assert from 'node:assert'
import http from 'node:http'
import { createApp } from '../app.js'
import { inMemoryConversationStore } from '../modules/ai/conversation.model.js'
import { inMemoryMessageStore } from '../modules/ai/message.model.js'
import { ProjectRepository, inMemoryProjectStore } from '../modules/repository/project.model.js'
import { ProjectTaskRepository } from '../modules/workspace/projectTask.model.js'
import {
  closeTestServer,
  createAuthenticatedTestUser,
  startTestServer,
  type TestAuthSession,
} from './helpers/testAuth.js'

describe('AI Project Mentor Backend API Test Suite', () => {
  let server: http.Server
  let baseUrl: string
  let student1: TestAuthSession
  let student2: TestAuthSession

  before(async () => {
    student1 = await createAuthenticatedTestUser({
      label: 'ai-student-101',
      role: 'student',
      fullName: 'Student 101',
    })
    student2 = await createAuthenticatedTestUser({
      label: 'ai-student-202',
      role: 'student',
      fullName: 'Student 202',
    })

    const started = await startTestServer(createApp())
    server = started.server
    baseUrl = started.baseUrl
  })

  after(async () => {
    await inMemoryConversationStore.clear()
    await inMemoryMessageStore.clear()
    await closeTestServer(server)
  })

  test('1. GET /api/ai/status should return system identity and streaming capability', async () => {
    const res = await fetch(`${baseUrl}/api/ai/status`)
    assert.strictEqual(res.status, 200)
    const json = await res.json()
    assert.strictEqual(json.success, true)
    assert.strictEqual(json.data.identity, 'AI Project Mentor — Your Honest Academic Project Guide')
    assert.strictEqual(json.data.streamingSupported, true)
    assert.strictEqual(json.data.repositoryIntelligence, 'active')
  })

  test('2. POST /api/ai/conversations should create a conversation for authenticated student', async () => {
    const res = await fetch(`${baseUrl}/api/ai/conversations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...student1.headers,
      },
      body: JSON.stringify({ title: 'Capstone Feasibility Discussion' }),
    })

    assert.strictEqual(res.status, 201)
    const json = await res.json()
    assert.strictEqual(json.success, true)
    assert.strictEqual(json.data.title, 'Capstone Feasibility Discussion')
    assert.strictEqual(json.data.ownerId, student1.id)
    assert.ok(json.data.id)
  })

  test('3. GET /api/ai/conversations should list only conversations belonging to the student', async () => {
    const res1 = await fetch(`${baseUrl}/api/ai/conversations`, {
      headers: student1.headers,
    })
    const json1 = await res1.json()
    assert.strictEqual(json1.success, true)
    assert.ok(json1.data.length >= 1)
    assert.strictEqual(json1.data[0].ownerId, student1.id)

    const res2 = await fetch(`${baseUrl}/api/ai/conversations`, {
      headers: student2.headers,
    })
    const json2 = await res2.json()
    assert.strictEqual(json2.success, true)
    assert.strictEqual(json2.data.length, 0)
  })

  test('4. Conversation Ownership: Student 202 cannot read or modify Student 101 conversation', async () => {
    const createRes = await fetch(`${baseUrl}/api/ai/conversations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...student1.headers,
      },
      body: JSON.stringify({ title: 'Private Research' }),
    })
    const { data: conv } = await createRes.json()

    const getRes = await fetch(`${baseUrl}/api/ai/conversations/${conv.id}`, {
      headers: student2.headers,
    })
    assert.strictEqual(getRes.status, 403)

    const patchRes = await fetch(`${baseUrl}/api/ai/conversations/${conv.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...student2.headers,
      },
      body: JSON.stringify({ title: 'Hacked Title' }),
    })
    assert.strictEqual(patchRes.status, 403)
  })

  test('5. POST /api/ai/conversations/:id/messages (Non-Streaming) generates educational response', async () => {
    const createRes = await fetch(`${baseUrl}/api/ai/conversations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...student1.headers,
      },
      body: JSON.stringify({}),
    })
    const { data: conv } = await createRes.json()

    const msgRes = await fetch(`${baseUrl}/api/ai/conversations/${conv.id}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...student1.headers,
        Accept: 'application/json',
      },
      body: JSON.stringify({
        content: 'Is an automated attendance system with face recognition feasible for our semester project?',
        stream: false,
      }),
    })

    assert.strictEqual(msgRes.status, 200)
    const json = await msgRes.json()
    assert.strictEqual(json.success, true)
    assert.strictEqual(json.data.role, 'assistant')
    assert.ok(json.data.content.includes('Academic'))
    assert.ok(json.data.content.includes('repository search intelligence is'))

    const listRes = await fetch(`${baseUrl}/api/ai/conversations/${conv.id}`, {
      headers: student1.headers,
    })
    const listJson = await listRes.json()
    assert.strictEqual(listJson.data.messages.length, 2)
  })

  test('6. POST /api/ai/conversations/:id/messages (SSE Streaming) streams tokens in real-time', async () => {
    const createRes = await fetch(`${baseUrl}/api/ai/conversations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...student1.headers,
      },
      body: JSON.stringify({ title: 'Streaming Test' }),
    })
    const { data: conv } = await createRes.json()

    const streamRes = await fetch(`${baseUrl}/api/ai/conversations/${conv.id}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...student1.headers,
        Accept: 'text/event-stream',
      },
      body: JSON.stringify({
        content: 'Can you critique our system architecture?',
        stream: true,
      }),
    })

    assert.strictEqual(streamRes.status, 200)
    assert.ok(streamRes.headers.get('content-type')?.includes('text/event-stream'))

    const text = await streamRes.text()
    assert.ok(text.includes('data: {"type":"start"}'))
    assert.ok(text.includes('data: {"type":"token"'))
    assert.ok(text.includes('data: {"type":"done"'))
  })

  test('7. Validation error on empty message', async () => {
    const createRes = await fetch(`${baseUrl}/api/ai/conversations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...student1.headers,
      },
      body: JSON.stringify({}),
    })
    const { data: conv } = await createRes.json()

    const badRes = await fetch(`${baseUrl}/api/ai/conversations/${conv.id}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...student1.headers,
      },
      body: JSON.stringify({ content: '   ' }),
    })

    assert.strictEqual(badRes.status, 400) // Zod validation failure cleanly returns 400 Bad Request
  })

  test('8. PATCH and DELETE conversation', async () => {
    const createRes = await fetch(`${baseUrl}/api/ai/conversations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...student1.headers,
      },
      body: JSON.stringify({ title: 'Old Title' }),
    })
    const { data: conv } = await createRes.json()

    const renameRes = await fetch(`${baseUrl}/api/ai/conversations/${conv.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...student1.headers,
      },
      body: JSON.stringify({ title: 'Renamed Title' }),
    })
    const renameJson = await renameRes.json()
    assert.strictEqual(renameJson.data.title, 'Renamed Title')

    const deleteRes = await fetch(`${baseUrl}/api/ai/conversations/${conv.id}`, {
      method: 'DELETE',
      headers: student1.headers,
    })
    assert.strictEqual(deleteRes.status, 200)

    const verifyRes = await fetch(`${baseUrl}/api/ai/conversations/${conv.id}`, {
      headers: student1.headers,
    })
    assert.strictEqual(verifyRes.status, 404)
  })

  test('9. GeminiAIProvider retries 429 rate-limit and sends key via header rather than URL', async () => {
    const { GeminiAIProvider } = await import('../modules/ai/ai.provider.js')
    const provider = new GeminiAIProvider('test-gemini-secret-key', 'gemini-1.5-flash')
    const origFetch = globalThis.fetch
    let calls = 0
    let seenUrl = ''
    let seenHeaderKey = ''

    globalThis.fetch = (async (input: any, init?: any) => {
      calls++
      seenUrl = String(input)
      seenHeaderKey = init?.headers?.['x-goog-api-key'] || ''
      if (calls === 1) {
        return new Response('Rate limited', { status: 429 })
      }
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'Verified retry response' }] } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    }) as typeof fetch

    try {
      const result = await provider.generateResponse({
        messages: [{ role: 'user', content: 'Explain REST APIs' }],
      })
      assert.strictEqual(calls, 2)
      assert.strictEqual(seenUrl.includes('test-gemini-secret-key'), false)
      assert.strictEqual(seenHeaderKey, 'test-gemini-secret-key')
      assert.strictEqual(result.content, 'Verified retry response')
      assert.strictEqual(result.provider, 'gemini')
    } finally {
      globalThis.fetch = origFetch
    }
  })

  test('10. Unlinked progress query honestly discloses missing project workspace without fabrication', async () => {
    const createRes = await fetch(`${baseUrl}/api/ai/conversations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...student1.headers },
      body: JSON.stringify({ title: 'Progress Check' }),
    })
    assert.strictEqual(createRes.status, 201)
    const conv = (await createRes.json()).data

    const msgRes = await fetch(`${baseUrl}/api/ai/conversations/${conv.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...student1.headers },
      body: JSON.stringify({
        content: 'Review my development progress based on my linked project workspace tasks and milestones.',
        stream: false,
      }),
    })
    assert.strictEqual(msgRes.status, 200)
    const msgJson = await msgRes.json()
    assert.strictEqual(msgJson.success, true)
    assert.ok(
      msgJson.data.content.includes('No Active Project Workspace Linked'),
      'Expected honest disclosure when no project workspace is linked'
    )
  })

  test('11. Authorized projectId grounds mentor response and rejects cross-team access with 403', async () => {
    const project = await ProjectRepository.create({
      title: 'Smart Campus Energy Monitor',
      slug: `smart-campus-energy-${Date.now()}`,
      abstract: 'Real-time lab energy metering dashboard with alert thresholds.',
      problemStatement: 'Labs leave high-draw equipment idle overnight without telemetry.',
      objectives: ['Monitor lab power draw', 'Alert faculty admins on threshold breach'],
      features: ['Live meter ingestion', 'Threshold alerts'],
      modules: [{ name: 'Telemetry API', description: 'Ingests lab sensor packets' }],
      technologyStack: [{ name: 'TypeScript' }, { name: 'React' }, { name: 'MongoDB' }],
      academicYear: '2025-2026',
      department: 'CSE',
      collegeId: 'cph-main',
      teamMembers: [{ studentId: student1.user.id, name: 'Student 101', isLeader: true }],
      facultyGuide: { name: 'Dr. Ananya Rao', department: 'CSE' },
      screenshots: [],
      reportDocuments: [],
      githubUrl: 'https://github.com/example/campus-energy-monitor',
      sourceType: 'STUDENT_SUBMISSION',
      reviewStatus: 'APPROVED',
      academicStatus: 'IN_PROGRESS',
      verificationStatus: 'PENDING_VERIFICATION',
      uploadedBy: student1.user.id,
    })

    await ProjectTaskRepository.create({
      projectId: project.id,
      title: 'Implement MQTT ingestion worker',
      description: 'Consume broker frames and persist telemetry.',
      assignedTo: [student1.user.id],
      createdBy: student1.user.id,
      priority: 'HIGH',
      status: 'COMPLETED',
      dependencies: [],
      acceptanceCriteria: [],
      links: [],
      comments: [],
    })

    await ProjectTaskRepository.create({
      projectId: project.id,
      title: 'Calibrate breaker threshold alerts',
      description: 'Verify warning trigger on overloaded lab lines.',
      assignedTo: [student1.user.id],
      createdBy: student1.user.id,
      priority: 'CRITICAL',
      status: 'BLOCKED',
      blockedReason: 'Waiting on lab hardware meter calibration table',
      dependencies: [],
      acceptanceCriteria: [],
      links: [],
      comments: [],
    })

    try {
      const s1ConvRes = await fetch(`${baseUrl}/api/ai/conversations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...student1.headers },
        body: JSON.stringify({ title: 'Workspace Grounded Check' }),
      })
      const s1Conv = (await s1ConvRes.json()).data

      const progressRes = await fetch(`${baseUrl}/api/ai/conversations/${s1Conv.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...student1.headers },
        body: JSON.stringify({
          content: 'Review my development progress',
          projectId: project.id,
          stream: false,
        }),
      })
      assert.strictEqual(progressRes.status, 200)
      const progressBody = await progressRes.json()
      assert.ok(progressBody.data.content.includes('Smart Campus Energy Monitor'))
      assert.ok(progressBody.data.content.includes('50%'))

      const risksRes = await fetch(`${baseUrl}/api/ai/conversations/${s1Conv.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...student1.headers },
        body: JSON.stringify({
          content: 'Identify project risks',
          projectId: project.id,
          stream: false,
        }),
      })
      assert.strictEqual(risksRes.status, 200)
      const risksBody = await risksRes.json()
      assert.ok(risksBody.data.content.includes('Calibrate breaker threshold alerts'))

      // Cross-team isolation check: student2 cannot pass student1's projectId
      const s2ConvRes = await fetch(`${baseUrl}/api/ai/conversations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...student2.headers },
        body: JSON.stringify({ title: 'Unauthorized Probe' }),
      })
      const s2Conv = (await s2ConvRes.json()).data

      const forbiddenRes = await fetch(`${baseUrl}/api/ai/conversations/${s2Conv.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...student2.headers },
        body: JSON.stringify({
          content: 'Review my development progress',
          projectId: project.id,
          stream: false,
        }),
      })
      assert.strictEqual(forbiddenRes.status, 403)
    } finally {
      await ProjectRepository.delete(project.id)
      await inMemoryProjectStore.clear()
    }
  })
})
