import { test, describe, before, after } from 'node:test'
import assert from 'node:assert'
import http from 'node:http'
import { createApp } from '../app.js'
import { inMemoryConversationStore } from '../modules/ai/conversation.model.js'
import { inMemoryMessageStore } from '../modules/ai/message.model.js'
import { ProjectRepository, inMemoryProjectStore } from '../modules/repository/project.model.js'
import {
  closeTestServer,
  createAuthenticatedTestUser,
  enableTestInMemoryFallback,
  startTestServer,
  type TestAuthSession,
} from './helpers/testAuth.js'

describe('Advanced Intelligent AI Project Mentor Verification Suite', () => {
  let server: http.Server
  let baseUrl: string
  let student: TestAuthSession
  let outsider: TestAuthSession
  let publishedDossierId = ''
  let mongoProjectId = ''
  let privateDraftId = ''

  before(async () => {
    enableTestInMemoryFallback()
    student = await createAuthenticatedTestUser({
      label: 'ai-intel-student',
      role: 'student',
      fullName: 'Aarav Sharma',
    })
    outsider = await createAuthenticatedTestUser({
      label: 'ai-intel-outsider',
      role: 'student',
      fullName: 'Neha Verma',
    })

    const published = await ProjectRepository.create({
      title: 'Used Car Price Appraiser',
      slug: `used-car-appraiser-${Date.now()}`,
      abstract: 'Predicts realistic second-hand car prices from vehicle specs and mileage using Random Forest.',
      problemStatement: 'Buyers and sellers lack transparent depreciation estimates for used cars.',
      proposedSolution: 'Train a regression pipeline with Streamlit prediction controls.',
      objectives: ['Clean tabular car features', 'Serve interactive valuation predictions'],
      features: ['Mileage depreciation estimator', 'Brand/fuel filtering'],
      modules: [
        { name: 'Feature Engineering Pipeline', description: 'Cleans age, mileage, and fuel columns' },
        { name: 'Random Forest Regressor', description: 'Predicts fair resale price range' },
        { name: 'Streamlit Estimator UI', description: 'Collects car inputs and renders valuation' },
      ],
      technologyStack: [
        { name: 'Python' },
        { name: 'scikit-learn' },
        { name: 'Streamlit' },
        { name: 'pandas' },
      ],
      limitations: ['Static historical listings dataset without live dealership feeds'],
      academicYear: '2025-2026',
      department: 'Data Science',
      collegeId: 'cph-main',
      teamMembers: [{ name: 'ashikathait07', role: 'Original Author' }],
      facultyGuide: { name: 'Open-Source Archive', department: 'Data Science' },
      screenshots: [],
      reportDocuments: [],
      githubUrl: 'https://github.com/ashikathait07/Used-Car-Price-Appraiser',
      externalAttribution: {
        isExternal: true,
        originalAuthor: 'ashikathait07',
        sourcePlatform: 'GitHub',
        licenseName: 'MIT',
        licenseStatus: 'VERIFIED',
        liveDemoStatus: 'UNAVAILABLE',
        liveDemoNotes: 'Demo host sleeps after inactivity and could not be reached cleanly.',
      },
      sourceType: 'ADMIN_IMPORTED_HISTORICAL',
      reviewStatus: 'APPROVED',
      academicStatus: 'COMPLETED',
      verificationStatus: 'VERIFIED_HISTORICAL',
      publicationStatus: 'PUBLISHED',
      visibility: 'PUBLIC',
      uploadedBy: 'admin-seed',
    })
    publishedDossierId = published.id

    const mongoWorkspace = await ProjectRepository.create({
      title: 'Campus Event & Hall Conflict Guard',
      slug: `hall-conflict-${Date.now()}`,
      abstract: 'Coordinates seminar hall bookings across clubs while blocking double-bookings.',
      problemStatement: 'Multiple student clubs accidentally reserve the same auditorium slot.',
      proposedSolution: 'Transactional booking checks in MongoDB paired with a React calendar UI.',
      objectives: ['Detect overlapping hall slots', 'Provide faculty coordinator approval queue'],
      features: ['Conflict Overlap Guard', 'Faculty Booking Approval'],
      modules: [
        { name: 'Auth & Role RBAC', description: 'Validates club lead vs faculty coordinator permissions' },
        { name: 'Slot Conflict Engine', description: 'Rejects overlapping start/end intervals cleanly' },
        { name: 'Audit Calendar UI', description: 'Visualizes approved auditorium allocations' },
      ],
      technologyStack: [
        { name: 'React' },
        { name: 'TypeScript' },
        { name: 'Express' },
        { name: 'MongoDB' },
      ],
      academicYear: '2026-2027',
      department: 'CSE',
      collegeId: 'cph-main',
      teamMembers: [{ studentId: student.user.id, name: 'Aarav Sharma', role: 'Backend Lead', isLeader: true }],
      facultyGuide: { name: 'Dr. Menon', department: 'CSE' },
      screenshots: [],
      reportDocuments: [],
      sourceType: 'STUDENT_SUBMISSION',
      reviewStatus: 'APPROVED',
      academicStatus: 'IN_PROGRESS',
      verificationStatus: 'PENDING_VERIFICATION',
      uploadedBy: student.user.id,
    })
    mongoProjectId = mongoWorkspace.id

    const privateDraft = await ProjectRepository.create({
      title: 'Private Unpublished Vault Project',
      slug: `private-vault-${Date.now()}`,
      abstract: 'Internal draft only.',
      problemStatement: 'Private draft.',
      objectives: ['Private'],
      features: ['Secret draft feature'],
      modules: [{ name: 'Secret Module', description: 'Private' }],
      technologyStack: [{ name: 'Node.js' }],
      academicYear: '2026-2027',
      department: 'CSE',
      collegeId: 'cph-main',
      teamMembers: [{ studentId: student.user.id, name: 'Aarav Sharma', isLeader: true }],
      facultyGuide: { name: 'Dr. Menon', department: 'CSE' },
      screenshots: [],
      reportDocuments: [],
      sourceType: 'STUDENT_SUBMISSION',
      reviewStatus: 'DRAFT',
      academicStatus: 'DRAFT',
      verificationStatus: 'PENDING_VERIFICATION',
      uploadedBy: student.user.id,
    })
    privateDraftId = privateDraft.id

    const started = await startTestServer(createApp())
    server = started.server
    baseUrl = started.baseUrl
  })

  after(async () => {
    await inMemoryConversationStore.clear()
    await inMemoryMessageStore.clear()
    await inMemoryProjectStore.clear()
    await closeTestServer(server)
  })

  async function ask(convId: string, content: string, projectId?: string): Promise<{ status: number; body: any }> {
    const res = await fetch(`${baseUrl}/api/ai/conversations/${convId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...student.headers },
      body: JSON.stringify({ content, projectId, stream: false }),
    })
    return { status: res.status, body: await res.json() }
  }

  test('1. Published repository dossier inspection works read-only without hijacking into CampusProjectHub intro; private drafts stay 403', async () => {
    const convRes = await fetch(`${baseUrl}/api/ai/conversations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...outsider.headers },
      body: JSON.stringify({ title: 'Explore Dossier Q&A', projectId: publishedDossierId }),
    })
    assert.strictEqual(convRes.status, 201)
    const conv = (await convRes.json()).data

    // Typo-heavy question about problem statement & architecture must answer about Used Car Price Appraiser, NOT CampusProjectHub
    const archRes = await fetch(`${baseUrl}/api/ai/conversations/${conv.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...outsider.headers },
      body: JSON.stringify({
        content: 'explian archtecture and moduls of this project',
        stream: false,
      }),
    })
    assert.strictEqual(archRes.status, 200)
    const archText = (await archRes.json()).data.content
    assert.ok(archText.includes('Used Car Price Appraiser'))
    assert.ok(archText.includes('Feature Engineering Pipeline'))
    assert.ok(archText.includes('Random Forest Regressor'))
    assert.ok(!archText.includes('Three-Tier System Architecture'), 'Must not hijack into CampusProjectHub architecture')

    // Private unpublished draft must remain strictly 403 Forbidden for outsider
    const forbidRes = await fetch(`${baseUrl}/api/ai/conversations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...outsider.headers },
      body: JSON.stringify({ title: 'Unauthorized Probe', projectId: privateDraftId }),
    })
    assert.strictEqual(forbidRes.status, 403)
  })

  test('2. Incorrect user assumptions & unavailable live demo are corrected explicitly', async () => {
    const convRes = await fetch(`${baseUrl}/api/ai/conversations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...student.headers },
      body: JSON.stringify({ title: 'Assumption Correction', projectId: mongoProjectId }),
    })
    const conv = (await convRes.json()).data

    const sqlRes = await ask(
      conv.id,
      'Since we use MySQL foreign keys, how should we design the databse schema for Slot Conflict Engine?'
    )
    assert.strictEqual(sqlRes.status, 200)
    const sqlText = sqlRes.body.data.content
    assert.ok(sqlText.includes('MongoDB'), 'Must correct MySQL assumption to verified MongoDB stack')
    assert.ok(
      sqlText.includes('Slot Conflict Engine') || sqlText.includes('slot_conflict_engine'),
      'Must reference requested module'
    )

    // Check unavailable demo correction on published dossier
    const demoConvRes = await fetch(`${baseUrl}/api/ai/conversations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...student.headers },
      body: JSON.stringify({ title: 'Demo Status Check', projectId: publishedDossierId }),
    })
    const demoConv = (await demoConvRes.json()).data
    const demoRes = await ask(
      demoConv.id,
      'Can I open the live demo url directly instead of running locally?'
    )
    assert.strictEqual(demoRes.status, 200)
    const demoText = demoRes.body.data.content
    assert.ok(demoText.toLowerCase().includes('unavailable'), 'Must disclose unavailable live demo status')
  })

  test('3. Unpasted file/README requests disclose non-inspection honestly; pasted code gets line-aware review', async () => {
    const convRes = await fetch(`${baseUrl}/api/ai/conversations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...student.headers },
      body: JSON.stringify({ title: 'Code & Honesty Check', projectId: mongoProjectId }),
    })
    const conv = (await convRes.json()).data

    const fileProbe = await ask(
      conv.id,
      'Read backend/src/modules/hall/booking.controller.ts and tell me which line validates slots.'
    )
    assert.strictEqual(fileProbe.status, 200)
    const fileText = fileProbe.body.data.content
    assert.ok(
      fileText.toLowerCase().includes('cannot read') || fileText.toLowerCase().includes('not readable'),
      'Must honestly refuse to invent uninspected file contents or line numbers'
    )
    assert.doesNotMatch(fileText, /\bline\s+\d+\b/i, 'Must never hallucinate line numbers from unread files')

    const codeReview = await ask(
      conv.id,
      'Explain what this route code does and any risks:\n```ts\nrouter.post("/book", async (req, res) => {\n  const saved = await Booking.create(req.body)\n  res.json(saved)\n})\n```'
    )
    assert.strictEqual(codeReview.status, 200)
    const reviewText = codeReview.body.data.content
    assert.ok(reviewText.includes('try/catch'), 'Must notice missing async error handling')
    assert.ok(
      reviewText.toLowerCase().includes('validate') || reviewText.toLowerCase().includes('authentication'),
      'Must catch missing input validation / auth guard on pasted Express route'
    )
  })

  test('4. Cause-first debugging & multi-turn follow-up continuity', async () => {
    const convRes = await fetch(`${baseUrl}/api/ai/conversations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...student.headers },
      body: JSON.stringify({ title: 'Debugging & Follow-ups', projectId: mongoProjectId }),
    })
    const conv = (await convRes.json()).data

    const bugRes = await ask(
      conv.id,
      'Our frontend call to POST /api/bookings gets blocked by CORS and returns 403 Forbidden.'
    )
    assert.strictEqual(bugRes.status, 200)
    const bugText = bugRes.body.data.content
    assert.ok(bugText.includes('Most Likely Cause'), 'Must identify likely root cause first')
    assert.ok(
      bugText.toLowerCase().includes('403') || bugText.toLowerCase().includes('cors') || bugText.toLowerCase().includes('authorization'),
      'Must diagnose permission/CORS failure accurately'
    )

    // Turn 2: brief follow-up on DB + testing
    const dbTurn = await ask(conv.id, 'What databse schema should we use?')
    assert.strictEqual(dbTurn.status, 200)
    assert.ok(dbTurn.body.data.content.includes('Database Design'))

    const followUp = await ask(conv.id, 'How should we test that?')
    assert.strictEqual(followUp.status, 200)
    const followText = followUp.body.data.content
    assert.ok(followText.includes('Campus Event & Hall Conflict Guard'))
    assert.ok(followText.toLowerCase().includes('test') || followText.toLowerCase().includes('validation'))

    // Viva preparation check
    const vivaRes = await ask(conv.id, 'Give us likely viva questions for our project.')
    assert.strictEqual(vivaRes.status, 200)
    const vivaText = vivaRes.body.data.content
    assert.ok(vivaText.includes('Campus Event & Hall Conflict Guard'))
    assert.ok(vivaText.toLowerCase().includes('examiner') || vivaText.toLowerCase().includes('viva'))
  })

  test('5. Live LLM prompt includes rich project modules/abstract and omits CampusProjectHub noise on user project queries', async () => {
    const { config } = await import('../config/env.js')
    const { aiService } = await import('../modules/ai/ai.service.js')

    const prevProvider = config.AI_PROVIDER
    const prevFallback = config.AI_FALLBACK_PROVIDER
    const prevGeminiKey = config.GEMINI_API_KEY
    const origFetch = globalThis.fetch

    let capturedSystem = ''
    let capturedHistoryCount = 0

    ;(config as any).AI_PROVIDER = 'gemini'
    ;(config as any).AI_FALLBACK_PROVIDER = 'none'
    ;(config as any).GEMINI_API_KEY = 'AIzaTestUpgradePromptCheck99'

    globalThis.fetch = (async (input: any, init?: any) => {
      if (!String(input).includes('generativelanguage.googleapis.com')) {
        return origFetch(input, init)
      }
      const payload = JSON.parse(String(init?.body || '{}'))
      capturedSystem = payload.systemInstruction?.parts?.[0]?.text || ''
      capturedHistoryCount = Array.isArray(payload.contents) ? payload.contents.length : 0
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'Grounded live diagnosis complete.' }] } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    }) as typeof fetch

    try {
      const convRes = await fetch(`${baseUrl}/api/ai/conversations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...student.headers },
        body: JSON.stringify({ title: 'Live Prompt Grounding', projectId: mongoProjectId }),
      })
      const conv = (await convRes.json()).data

      const res = await ask(
        conv.id,
        'Explain our system architecture and inspect backend/app.ts line 10 with MySQL foreign keys'
      )
      assert.strictEqual(res.status, 200)
      assert.strictEqual(res.body.data.providerMetadata.providerMode, 'LIVE')
      assert.ok(capturedHistoryCount >= 1)
      assert.ok(capturedSystem.includes('Slot Conflict Engine'), 'Live prompt must include detailed module info')
      assert.ok(capturedSystem.includes('Transactional booking checks in MongoDB'), 'Live prompt must include proposedSolution')
      assert.ok(capturedSystem.includes('Strict Honesty Alert'), 'Live prompt must warn LLM about uninspected files')
      assert.ok(capturedSystem.includes('User Assumption Mismatch To Correct'), 'Live prompt must pass DB mismatch cue')
      assert.strictEqual(
        capturedSystem.includes('[CAMPUSPROJECTHUB MASTER KNOWLEDGE - ARCHITECTURE & TECH STACK]'),
        false,
        'Must not inject CampusProjectHub marketing architecture when student asks about their own project'
      )
    } finally {
      globalThis.fetch = origFetch
      ;(config as any).AI_PROVIDER = prevProvider
      ;(config as any).AI_FALLBACK_PROVIDER = prevFallback
      ;(config as any).GEMINI_API_KEY = prevGeminiKey
      aiService.resetProviderToConfig()
    }
  })
})
