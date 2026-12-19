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

  test('12. GroqAIProvider uses OpenAI-compatible Bearer header and streams SSE tokens', async () => {
    const { GroqAIProvider } = await import('../modules/ai/ai.provider.js')
    const groq = new GroqAIProvider(
      'gsk_test_groq_secret',
      'openai/gpt-oss-20b',
      'https://api.groq.com/openai/v1'
    )
    const origFetch = globalThis.fetch
    let seenUrl = ''
    let seenAuth = ''
    let seenModel = ''

    const encoder = new TextEncoder()
    globalThis.fetch = (async (input: any, init?: any) => {
      seenUrl = String(input)
      seenAuth = init?.headers?.Authorization || ''
      const body = JSON.parse(String(init?.body || '{}'))
      seenModel = body.model

      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(
            encoder.encode('data: {"choices":[{"delta":{"content":"Groq "}}]}\n\n')
          )
          controller.enqueue(
            encoder.encode('data: {"choices":[{"delta":{"content":"live stream"}}]}\n\n')
          )
          controller.enqueue(encoder.encode('data: [DONE]\n\n'))
          controller.close()
        },
      })
      return new Response(stream, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      })
    }) as typeof fetch

    try {
      const tokens: string[] = []
      let completedText = ''
      let completedMeta: any = null

      await groq.streamResponse(
        { messages: [{ role: 'user', content: 'Review architecture' }] },
        {
          onToken: (t) => {
            tokens.push(t)
          },
          onComplete: (txt, meta) => {
            completedText = txt
            completedMeta = meta
          },
          onError: (e) => {
            throw e
          },
        }
      )

      assert.strictEqual(seenUrl, 'https://api.groq.com/openai/v1/chat/completions')
      assert.strictEqual(seenAuth, 'Bearer gsk_test_groq_secret')
      assert.strictEqual(seenModel, 'openai/gpt-oss-20b')
      assert.deepStrictEqual(tokens, ['Groq ', 'live stream'])
      assert.strictEqual(completedText, 'Groq live stream')
      assert.strictEqual(completedMeta.provider, 'groq')
      assert.strictEqual(completedMeta.providerMode, 'LIVE')
      assert.strictEqual(completedMeta.isFallback, false)
    } finally {
      globalThis.fetch = origFetch
    }
  })

  test('13. Live AI prompt omits mock answer anchoring and scrubs PII before external transmission', async () => {
    const { config } = await import('../config/env.js')
    const { aiService } = await import('../modules/ai/ai.service.js')

    const prevProvider = config.AI_PROVIDER
    const prevFallback = config.AI_FALLBACK_PROVIDER
    const prevGeminiKey = config.GEMINI_API_KEY
    const origFetch = globalThis.fetch

    let capturedSystemPrompt = ''
    let capturedUserPrompt = ''

    ;(config as any).AI_PROVIDER = 'gemini'
    ;(config as any).AI_FALLBACK_PROVIDER = 'none'
    ;(config as any).GEMINI_API_KEY = 'AIzaTestFakeKeyForPiiCheck99'

    globalThis.fetch = (async (input: any, init?: any) => {
      const url = String(input)
      if (!url.includes('generativelanguage.googleapis.com')) {
        return origFetch(input, init)
      }
      const parsed = JSON.parse(String(init?.body || '{}'))
      capturedSystemPrompt = parsed.systemInstruction?.parts?.[0]?.text || ''
      capturedUserPrompt = parsed.contents?.[parsed.contents.length - 1]?.parts?.[0]?.text || ''
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'Clean live response.' }] } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    }) as typeof fetch

    try {
      const convRes = await fetch(`${baseUrl}/api/ai/conversations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...student1.headers },
        body: JSON.stringify({ title: 'PII & Un-anchored Prompt Check' }),
      })
      const conv = (await convRes.json()).data

      const res = await fetch(`${baseUrl}/api/ai/conversations/${conv.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...student1.headers },
        body: JSON.stringify({
          content:
            'Help me scope my attendance project; contact student1@college.edu or 1RV23CS045, phone 9876543210.',
          stream: false,
        }),
      })

      assert.strictEqual(res.status, 200)
      const json = await res.json()
      assert.strictEqual(json.data.providerMetadata.providerMode, 'LIVE')
      assert.strictEqual(json.data.providerMetadata.isFallback, false)
      assert.strictEqual(
        capturedSystemPrompt.includes('[MENTOR_ANALYSIS_AND_DRAFT_EVIDENCE]'),
        false,
        'Live LLM prompt must not inject boilerplate mock draft responses'
      )
      assert.strictEqual(capturedUserPrompt.includes('student1@college.edu'), false)
      assert.strictEqual(capturedUserPrompt.includes('1RV23CS045'), false)
      assert.strictEqual(capturedUserPrompt.includes('9876543210'), false)
      assert.ok(capturedUserPrompt.includes('[EMAIL_REDACTED]'))
      assert.ok(capturedUserPrompt.includes('[USN_REDACTED]'))
      assert.ok(capturedUserPrompt.includes('[PHONE_REDACTED]'))
    } finally {
      globalThis.fetch = origFetch
      ;(config as any).AI_PROVIDER = prevProvider
      ;(config as any).AI_FALLBACK_PROVIDER = prevFallback
      ;(config as any).GEMINI_API_KEY = prevGeminiKey
      aiService.resetProviderToConfig()
    }
  })

  test('14. Streaming failover transitions Gemini -> Groq -> Mock cleanly without duplicating user messages', async () => {
    const { config } = await import('../config/env.js')
    const { aiService } = await import('../modules/ai/ai.service.js')
    const { aiQuotaService } = await import('../modules/ai/aiQuota.service.js')

    const prevProvider = config.AI_PROVIDER
    const prevFallback = config.AI_FALLBACK_PROVIDER
    const prevGeminiKey = config.GEMINI_API_KEY
    const prevGroqKey = config.GROQ_API_KEY
    const origFetch = globalThis.fetch

    ;(config as any).AI_PROVIDER = 'gemini'
    ;(config as any).AI_FALLBACK_PROVIDER = 'groq'
    ;(config as any).GEMINI_API_KEY = 'AIzaTestFailoverKey99'
    ;(config as any).GROQ_API_KEY = 'gsk_test_failover_key99'
    aiQuotaService.clearInMemory()

    globalThis.fetch = (async (input: any, init?: any) => {
      const url = String(input)
      if (url.includes('generativelanguage.googleapis.com')) {
        return new Response('Quota exceeded', { status: 429 })
      }
      if (url.includes('api.groq.com')) {
        return new Response('Groq temporarily overloaded', { status: 503 })
      }
      return origFetch(input, init)
    }) as typeof fetch

    try {
      const convRes = await fetch(`${baseUrl}/api/ai/conversations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...student1.headers },
        body: JSON.stringify({ title: 'Failover SSE Check' }),
      })
      const conv = (await convRes.json()).data

      const sseRes = await fetch(`${baseUrl}/api/ai/conversations/${conv.id}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
          ...student1.headers,
        },
        body: JSON.stringify({
          content: 'Explain microservice boundaries for student project.',
          stream: true,
        }),
      })
      assert.strictEqual(sseRes.status, 200)
      const sseText = await sseRes.text()
      assert.ok(sseText.includes('"type":"done"'), `Actual SSE text: ${sseText.slice(0, 600)}`)

      const convDetailsRes = await fetch(`${baseUrl}/api/ai/conversations/${conv.id}`, {
        headers: student1.headers,
      })
      const convDetails = await convDetailsRes.json()
      const msgs = convDetails.data.messages
      const userMsgs = msgs.filter((m: any) => m.role === 'user')
      const assistantMsgs = msgs.filter((m: any) => m.role === 'assistant')

      assert.strictEqual(userMsgs.length, 1, 'User prompt must only be persisted once during failover')
      assert.strictEqual(assistantMsgs.length, 1)
      assert.strictEqual(assistantMsgs[0].providerMetadata.provider, 'mock')
      assert.strictEqual(assistantMsgs[0].providerMetadata.providerMode, 'DETERMINISTIC_FALLBACK')
      assert.strictEqual(assistantMsgs[0].providerMetadata.isFallback, true)
      assert.ok(
        String(assistantMsgs[0].providerMetadata.fallbackReason || '').toLowerCase().includes('gemini'),
        'Fallback reason should document Gemini upstream failure'
      )
      assert.ok(
        String(assistantMsgs[0].providerMetadata.fallbackReason || '').toLowerCase().includes('groq'),
        'Fallback reason should document Groq secondary upstream failure'
      )
    } finally {
      globalThis.fetch = origFetch
      ;(config as any).AI_PROVIDER = prevProvider
      ;(config as any).AI_FALLBACK_PROVIDER = prevFallback
      ;(config as any).GEMINI_API_KEY = prevGeminiKey
      ;(config as any).GROQ_API_KEY = prevGroqKey
      aiQuotaService.clearInMemory()
      aiService.resetProviderToConfig()
    }
  })

  test('15. Per-user daily live quota limits upstream calls and enforces deterministic fallback after cap', async () => {
    const { config } = await import('../config/env.js')
    const { aiQuotaService } = await import('../modules/ai/aiQuota.service.js')

    const prevProvider = config.AI_PROVIDER
    const prevFallback = config.AI_FALLBACK_PROVIDER
    const prevGeminiKey = config.GEMINI_API_KEY
    const prevLimit = config.AI_USER_DAILY_LIVE_LIMIT
    const origFetch = globalThis.fetch

    ;(config as any).AI_PROVIDER = 'gemini'
    ;(config as any).AI_FALLBACK_PROVIDER = 'mock'
    ;(config as any).GEMINI_API_KEY = 'AIzaTestQuotaLimitKey99'
    ;(config as any).AI_USER_DAILY_LIVE_LIMIT = 1
    aiQuotaService.clearInMemory()

    let liveFetchCount = 0
    globalThis.fetch = (async (input: any, init?: any) => {
      const url = String(input)
      if (!url.includes('generativelanguage.googleapis.com')) {
        return origFetch(input, init)
      }
      liveFetchCount++
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'First live call succeeded.' }] } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    }) as typeof fetch

    try {
      const convRes = await fetch(`${baseUrl}/api/ai/conversations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...student2.headers },
        body: JSON.stringify({ title: 'Quota Protection Check' }),
      })
      const conv = (await convRes.json()).data

      const firstRes = await fetch(`${baseUrl}/api/ai/conversations/${conv.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...student2.headers },
        body: JSON.stringify({ content: 'First live query', stream: false }),
      })
      const firstBody = await firstRes.json()
      assert.strictEqual(firstBody.data.providerMetadata.providerMode, 'LIVE')
      assert.strictEqual(liveFetchCount, 1)

      const secondRes = await fetch(`${baseUrl}/api/ai/conversations/${conv.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...student2.headers },
        body: JSON.stringify({ content: 'Second query hits quota cap', stream: false }),
      })
      assert.strictEqual(secondRes.status, 200)
      const secondBody = await secondRes.json()
      assert.strictEqual(secondBody.data.providerMetadata.provider, 'mock')
      assert.strictEqual(
        secondBody.data.providerMetadata.providerMode,
        'DETERMINISTIC_FALLBACK'
      )
      assert.ok(
        String(secondBody.data.providerMetadata.fallbackReason || '').includes('quota')
      )
      assert.strictEqual(liveFetchCount, 1, 'External provider must not be called past quota')

      const quotaRes = await fetch(`${baseUrl}/api/ai/quota`, { headers: student2.headers })
      assert.strictEqual(quotaRes.status, 200)
      const quotaJson = await quotaRes.json()
      assert.strictEqual(quotaJson.data.used, 1)
      assert.strictEqual(quotaJson.data.limit, 1)
      assert.strictEqual(quotaJson.data.exceeded, true)
    } finally {
      globalThis.fetch = origFetch
      ;(config as any).AI_PROVIDER = prevProvider
      ;(config as any).AI_FALLBACK_PROVIDER = prevFallback
      ;(config as any).GEMINI_API_KEY = prevGeminiKey
      ;(config as any).AI_USER_DAILY_LIVE_LIMIT = prevLimit
      aiQuotaService.clearInMemory()
    }
  })

  test('16. GET /api/ai/status exposes safe runtime mode metadata with zero secret leaks', async () => {
    const res = await fetch(`${baseUrl}/api/ai/status`)
    assert.strictEqual(res.status, 200)
    const body = await res.json()
    assert.strictEqual(body.success, true)
    assert.strictEqual(body.data.activeProvider, 'mock')
    assert.strictEqual(body.data.providerMode, 'DETERMINISTIC_FALLBACK')
    assert.strictEqual(typeof body.data.dailyLiveLimitPerUser, 'number')
    const serialized = JSON.stringify(body)
    assert.strictEqual(serialized.includes('API_KEY'), false)
    assert.strictEqual(serialized.includes('AIza'), false)
    assert.strictEqual(serialized.includes('AQ.'), false)
    assert.strictEqual(serialized.includes('gsk_'), false)
  })

  test('17. Redacts Google AQ. and AIza API tokens in both external prompts and error messages', async () => {
    const { sanitizeForExternalAI } = await import('../modules/ai/aiQuota.service.js')
    const { GeminiAIProvider } = await import('../modules/ai/ai.provider.js')

    const fakeAqToken = 'AQ.Ab8RN6L_testFakeGoogleExpressToken9876543210'
    const fakeAiZaToken = 'AIzaSyTestFakeGoogleKey9876543210abcd'
    const sanitized = sanitizeForExternalAI(
      `Debug error using ${fakeAqToken} and ${fakeAiZaToken}`
    )
    assert.strictEqual(sanitized.includes('AQ.'), false)
    assert.strictEqual(sanitized.includes('AIza'), false)
    assert.ok(sanitized.includes('[SECRET_REDACTED]'))

    const origFetch = globalThis.fetch
    const p = new GeminiAIProvider(fakeAqToken, 'gemini-3.5-flash-lite')
    globalThis.fetch = (async () =>
      new Response(`Upstream failure echoing ${fakeAqToken}`, { status: 500 })) as typeof fetch

    try {
      await assert.rejects(
        () => p.generateResponse({ messages: [{ role: 'user', content: 'hi' }] }),
        (err: any) => {
          const msg = String(err?.message || '')
          return !msg.includes('AQ.') && msg.includes('[REDACTED]')
        }
      )
    } finally {
      globalThis.fetch = origFetch
    }
  })
})
