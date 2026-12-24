import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import http, { type Server } from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'
import { createApp } from '../app.js'
import { connectDatabase, disconnectDatabase } from '../config/db.js'
import { AuditLogRepository } from '../modules/repository/auditLog.model.js'
import { MongoProjectModel, ProjectRepository } from '../modules/repository/project.model.js'
import { createAuthenticatedTestUser } from './helpers/testAuth.js'

type AuthTestUser = Awaited<ReturnType<typeof createAuthenticatedTestUser>>

const TEST_MONGO_URI =
  process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/campusprojecthub_admin_pub_test'

// Minimal valid 1x1 PNG bytes
const VALID_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44,
  0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90,
  0x77, 0x53, 0xde, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
])

// Minimal valid JPEG magic + EOI payload
const VALID_JPEG_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9])

// Minimal valid WEBP RIFF header payload
const VALID_WEBP_BYTES = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x14, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
  0x08, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
])

const VALID_PDF_BYTES = Buffer.from('%PDF-1.4\n%fake\n', 'utf8')

describe('Admin Project Publishing System — Security, Upload & Lifecycle E2E', () => {
  const tempEvidenceDir = path.join(os.tmpdir(), `cph-admin-pub-${Date.now()}`)
  const origStorageDir = process.env.EVIDENCE_STORAGE_DIR
  const origAllowFallback = process.env.ALLOW_INMEMORY_FALLBACK

  let server: Server | null = null
  let baseUrl = ''
  let adminUser: AuthTestUser
  let facultyUser: AuthTestUser
  let studentUser: AuthTestUser

  let uploadedPngFileId = ''
  let draftProjectId = ''
  let authOnlyProjectId = ''
  let authOnlyFileId = ''

  async function apiJson(
    reqPath: string,
    opts: { method?: string; headers?: Record<string, string>; body?: unknown } = {}
  ) {
    const res = await fetch(`${baseUrl}${reqPath}`, {
      method: opts.method || 'GET',
      headers: {
        ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
        ...(opts.headers || {}),
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    })
    const payload = (await res.json().catch(() => ({}))) as any
    return { status: res.status, payload, headers: res.headers }
  }

  async function uploadImage(
    headers: Record<string, string>,
    file?: { name: string; mime: string; bytes: Buffer }
  ) {
    const fd = new FormData()
    if (file) {
      fd.append('image', new Blob([new Uint8Array(file.bytes)], { type: file.mime }), file.name)
    }
    const res = await fetch(`${baseUrl}/api/repository/admin/assets/image`, {
      method: 'POST',
      headers,
      body: fd,
    })
    const payload = (await res.json().catch(() => ({}))) as any
    return { status: res.status, payload }
  }

  before(async () => {
    delete process.env.ALLOW_INMEMORY_FALLBACK
    process.env.EVIDENCE_STORAGE_DIR = tempEvidenceDir
    await connectDatabase(TEST_MONGO_URI)
    const { default: mongoose } = await import('mongoose')
    await mongoose.connection.db!.dropDatabase()

    adminUser = await createAuthenticatedTestUser({
      label: 'adm-pub-admin',
      role: 'admin',
      fullName: 'Dr. Vikram Sethi (Admin)',
      department: 'Computer Science & Engineering',
    })
    facultyUser = await createAuthenticatedTestUser({
      label: 'adm-pub-faculty',
      role: 'faculty',
      fullName: 'Prof. Meera Rao',
      department: 'Computer Science & Engineering',
    })
    studentUser = await createAuthenticatedTestUser({
      label: 'adm-pub-student',
      role: 'student',
      fullName: 'Aditya Menon',
      department: 'Computer Science & Engineering',
    })

    const app = createApp()
    server = http.createServer(app)
    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', () => resolve()))
    const addr = server.address() as any
    baseUrl = `http://127.0.0.1:${addr.port}`
  })

  after(async () => {
    if (server) {
      server.closeAllConnections?.()
      await new Promise<void>((resolve) => server!.close(() => resolve()))
    }
    try {
      const { default: mongoose } = await import('mongoose')
      if (mongoose.connection.readyState === 1) {
        await mongoose.connection.db!.dropDatabase()
      }
    } catch {
      // ignore cleanup failures
    }
    await disconnectDatabase()
    await fs.rm(tempEvidenceDir, { recursive: true, force: true }).catch(() => {})

    if (origAllowFallback !== undefined) {
      process.env.ALLOW_INMEMORY_FALLBACK = origAllowFallback
    } else {
      delete process.env.ALLOW_INMEMORY_FALLBACK
    }
    if (origStorageDir !== undefined) {
      process.env.EVIDENCE_STORAGE_DIR = origStorageDir
    } else {
      delete process.env.EVIDENCE_STORAGE_DIR
    }
  })

  it('1. Enforces strict RBAC and image signature/size validation on thumbnail uploads', async () => {
    const unauth = await uploadImage({}, { name: 'thumb.png', mime: 'image/png', bytes: VALID_PNG_BYTES })
    assert.equal(unauth.status, 401)

    const studentUpload = await uploadImage(studentUser.headers, {
      name: 'thumb.png',
      mime: 'image/png',
      bytes: VALID_PNG_BYTES,
    })
    assert.equal(studentUpload.status, 403)

    const facultyUpload = await uploadImage(facultyUser.headers, {
      name: 'thumb.png',
      mime: 'image/png',
      bytes: VALID_PNG_BYTES,
    })
    assert.equal(facultyUpload.status, 403)

    // Missing file
    const missingFile = await uploadImage(adminUser.headers)
    assert.equal(missingFile.status, 400)

    // Spoofed extension / wrong magic bytes (PDF content labeled .png)
    const spoofedPng = await uploadImage(adminUser.headers, {
      name: 'malware.png',
      mime: 'image/png',
      bytes: VALID_PDF_BYTES,
    })
    assert.equal(spoofedPng.status, 400)

    // Disallowed extension
    const pdfExt = await uploadImage(adminUser.headers, {
      name: 'doc.pdf',
      mime: 'application/pdf',
      bytes: VALID_PDF_BYTES,
    })
    assert.equal(pdfExt.status, 400)

    // Oversized > 5MB
    const tooLargeBuffer = Buffer.concat([VALID_PNG_BYTES, Buffer.alloc(5 * 1024 * 1024 + 512, 0)])
    const oversized = await uploadImage(adminUser.headers, {
      name: 'huge.png',
      mime: 'image/png',
      bytes: tooLargeBuffer,
    })
    assert.ok(oversized.status === 400 || oversized.status === 413, `Expected 400/413, got ${oversized.status}`)

    // Valid PNG upload
    const validPng = await uploadImage(adminUser.headers, {
      name: 'campus-grid.png',
      mime: 'image/png',
      bytes: VALID_PNG_BYTES,
    })
    assert.equal(validPng.status, 201, JSON.stringify(validPng.payload))
    assert.ok(validPng.payload.data.fileId)
    assert.equal(validPng.payload.data.mimeType, 'image/png')
    assert.equal(
      validPng.payload.data.previewUrl,
      `/api/repository/admin/assets/${validPng.payload.data.fileId}`
    )
    uploadedPngFileId = validPng.payload.data.fileId
  })

  it('2. Admin creates a Draft project; invisible to public/students and validated against bad URLs/duplicates', async () => {
    // Reject javascript: URL
    const badUrlRes = await apiJson('/api/repository/admin/projects', {
      method: 'POST',
      headers: adminUser.headers,
      body: {
        title: 'XSS Probe Project',
        shortDescription: 'Testing URL sanitization for admin project publishing.',
        detailedDescription: 'Comprehensive validation test ensuring unsafe javascript schemes are rejected.',
        category: 'Cybersecurity',
        technologies: ['Node.js'],
        programmingLanguages: ['TypeScript'],
        objectives: ['Reject javascript scheme'],
        features: [],
        outcomes: [],
        githubUrl: 'javascript:alert(1)',
        academicYear: '2026–27',
        department: 'Computer Science & Engineering',
        visibility: 'PUBLIC',
        statusAction: 'DRAFT',
      },
    })
    assert.equal(badUrlRes.status, 400)

    const draftRes = await apiJson('/api/repository/admin/projects', {
      method: 'POST',
      headers: adminUser.headers,
      body: {
        title: 'Smart Campus Microgrid Coordinator',
        shortDescription: 'Distributed telemetry and feeder balancing platform built for campus blocks.',
        detailedDescription:
          'Smart Campus Microgrid Coordinator collects solar array inverters, battery state-of-charge, and transformer load telemetry across campus substations with automated anomaly alerts and historical reporting.',
        category: 'IoT & Embedded Systems',
        technologies: ['FastAPI', 'React', 'PostgreSQL', 'MQTT'],
        programmingLanguages: ['Python', 'TypeScript'],
        objectives: ['Collect sub-second feeder telemetry', 'Balance solar battery dispatch'],
        features: ['Real-time substation map', 'Automated peak shaving schedule'],
        outcomes: ['18% reduction in simulated peak load drawdown'],
        githubUrl: 'https://github.com/campusprojecthub/smart-microgrid-coordinator',
        liveUrl: 'https://microgrid.campusprojecthub.edu',
        academicYear: '2026–27',
        department: 'Computer Science & Engineering',
        visibility: 'PUBLIC',
        statusAction: 'DRAFT',
        thumbnailFileId: uploadedPngFileId,
        mentorName: 'Dr. Rameshwar Iyer',
        contributors: ['Mohan Kumar HM', 'Girish KB'],
        displayType: 'IoT & Web Platform',
      },
    })
    assert.equal(draftRes.status, 201, JSON.stringify(draftRes.payload))
    const project = draftRes.payload.data
    draftProjectId = project.id
    assert.equal(project.adminStatus, 'DRAFT')
    assert.equal(project.originType, 'ADMIN_PUBLISHED')
    assert.equal(project.sourceType, 'ADMIN_IMPORTED_HISTORICAL')
    assert.equal(project.visibility, 'PUBLIC')

    // Admin can inspect draft & asset
    const adminInspect = await apiJson(`/api/repository/admin/projects/${draftProjectId}`, {
      headers: adminUser.headers,
    })
    assert.equal(adminInspect.status, 200)
    assert.equal(adminInspect.payload.data.title, 'Smart Campus Microgrid Coordinator')

    const adminPreviewAsset = await fetch(
      `${baseUrl}/api/repository/admin/assets/${uploadedPngFileId}`,
      { headers: adminUser.headers }
    )
    assert.equal(adminPreviewAsset.status, 200)
    const previewBytes = Buffer.from(await adminPreviewAsset.arrayBuffer())
    assert.deepEqual(previewBytes, VALID_PNG_BYTES)

    // Duplicate title rejected (409)
    const dupRes = await apiJson('/api/repository/admin/projects', {
      method: 'POST',
      headers: adminUser.headers,
      body: {
        title: 'Smart Campus Microgrid Coordinator',
        shortDescription: 'Duplicate title entry test with valid description length.',
        detailedDescription: 'Attempt to create duplicate title project which must be rejected cleanly.',
        category: 'IoT & Embedded Systems',
        technologies: ['Python'],
        programmingLanguages: ['Python'],
        academicYear: '2026–27',
        department: 'Computer Science & Engineering',
        visibility: 'PUBLIC',
        statusAction: 'DRAFT',
      },
    })
    assert.equal(dupRes.status, 409)

    // Draft MUST be hidden from public and student routes
    const pubList = await apiJson('/api/repository/public/search?query=Microgrid%20Coordinator')
    assert.equal(pubList.status, 200)
    assert.ok(!pubList.payload.data.some((p: any) => p.id === draftProjectId))

    const pubDetail = await apiJson(`/api/repository/public/projects/${draftProjectId}`)
    assert.equal(pubDetail.status, 403)

    const studList = await apiJson('/api/repository/search?query=Microgrid%20Coordinator', {
      headers: studentUser.headers,
    })
    assert.equal(studList.status, 200)
    assert.ok(!studList.payload.data.some((p: any) => p.id === draftProjectId))

    const studDetail = await apiJson(`/api/repository/projects/${draftProjectId}`, {
      headers: studentUser.headers,
    })
    assert.equal(studDetail.status, 403)

    const pubAssetDraft = await fetch(
      `${baseUrl}/api/repository/public/assets/${draftProjectId}/${uploadedPngFileId}`
    )
    assert.equal(pubAssetDraft.status, 403)

    const studAssetDraft = await fetch(
      `${baseUrl}/api/repository/assets/${draftProjectId}/${uploadedPngFileId}`,
      { headers: studentUser.headers }
    )
    assert.equal(studAssetDraft.status, 403)
  })

  it('3. Publishing exposes the project immediately in student & public repositories with thumbnail streaming', async () => {
    const pubAction = await apiJson(`/api/repository/admin/projects/${draftProjectId}/publish`, {
      method: 'POST',
      headers: adminUser.headers,
      body: { reason: 'Ready for Spring 2026 student showcase.' },
    })
    assert.equal(pubAction.status, 200, JSON.stringify(pubAction.payload))
    assert.equal(pubAction.payload.data.adminStatus, 'PUBLISHED')

    // Searchable publicly & by student via category + technology filters
    const byTech = await apiJson(
      '/api/repository/public/search?category=IoT%20%26%20Embedded%20Systems&technology=FastAPI'
    )
    assert.equal(byTech.status, 200)
    assert.ok(byTech.payload.data.some((p: any) => p.id === draftProjectId))

    const byStudent = await apiJson('/api/repository/search?technology=MQTT', {
      headers: studentUser.headers,
    })
    assert.equal(byStudent.status, 200)
    assert.ok(byStudent.payload.data.some((p: any) => p.id === draftProjectId))

    // Public dossier exposes complete fields and zero PII
    const pubDetail = await apiJson(`/api/repository/public/projects/${draftProjectId}`)
    assert.equal(pubDetail.status, 200)
    const detailData = pubDetail.payload.data
    assert.equal(detailData.originType, 'ADMIN_PUBLISHED')
    assert.equal(detailData.visibility, 'PUBLIC')
    assert.deepEqual(detailData.features, ['Real-time substation map', 'Automated peak shaving schedule'])
    assert.deepEqual(detailData.expectedOutcomes, ['18% reduction in simulated peak load drawdown'])
    assert.equal(detailData.githubUrl, 'https://github.com/campusprojecthub/smart-microgrid-coordinator')
    assert.equal(detailData.demoUrl, 'https://microgrid.campusprojecthub.edu/')
    assert.equal(detailData.facultyGuide.email, undefined)

    // Public asset URL serves valid PNG bytes with nosniff + CORP headers
    const pubAsset = await fetch(
      `${baseUrl}/api/repository/public/assets/${draftProjectId}/${uploadedPngFileId}`
    )
    assert.equal(pubAsset.status, 200)
    assert.equal(pubAsset.headers.get('content-type'), 'image/png')
    assert.equal(pubAsset.headers.get('x-content-type-options'), 'nosniff')
    const streamedBytes = Buffer.from(await pubAsset.arrayBuffer())
    assert.deepEqual(streamedBytes, VALID_PNG_BYTES)
  })

  it('4. AUTHENTICATED_ONLY visibility restricts project & asset from anonymous visitors while permitting signed-in students', async () => {
    const jpegUp = await uploadImage(adminUser.headers, {
      name: 'internal-arch.jpg',
      mime: 'image/jpeg',
      bytes: VALID_JPEG_BYTES,
    })
    assert.equal(jpegUp.status, 201)
    authOnlyFileId = jpegUp.payload.data.fileId

    const createAuthOnly = await apiJson('/api/repository/admin/projects', {
      method: 'POST',
      headers: adminUser.headers,
      body: {
        title: 'Campus Exam Proctoring Audit Console',
        shortDescription: 'Internal campus-only exam proctoring review dashboard.',
        detailedDescription:
          'Restricted campus engineering reference documenting internal exam integrity telemetry, alerting rules, and database partitioning.',
        category: 'Cybersecurity',
        technologies: ['Express', 'MongoDB'],
        programmingLanguages: ['TypeScript'],
        objectives: ['Provide campus-only architectural reference'],
        features: ['Tamper-evident audit stream'],
        outcomes: ['Adopted for internal lab evaluation'],
        academicYear: '2026–27',
        department: 'Computer Science & Engineering',
        visibility: 'AUTHENTICATED_ONLY',
        statusAction: 'PUBLISHED',
        thumbnailFileId: authOnlyFileId,
      },
    })
    assert.equal(createAuthOnly.status, 201, JSON.stringify(createAuthOnly.payload))
    authOnlyProjectId = createAuthOnly.payload.data.id
    assert.equal(createAuthOnly.payload.data.adminStatus, 'PUBLISHED')
    assert.equal(createAuthOnly.payload.data.visibility, 'AUTHENTICATED_ONLY')

    // Unauthenticated callers CANNOT discover, inspect, or stream asset
    const pubSearch = await apiJson('/api/repository/public/search?query=Exam%20Proctoring')
    assert.equal(pubSearch.status, 200)
    assert.ok(!pubSearch.payload.data.some((p: any) => p.id === authOnlyProjectId))

    const pubDetail = await apiJson(`/api/repository/public/projects/${authOnlyProjectId}`)
    assert.equal(pubDetail.status, 403)

    const pubAsset = await fetch(
      `${baseUrl}/api/repository/public/assets/${authOnlyProjectId}/${authOnlyFileId}`
    )
    assert.equal(pubAsset.status, 401)

    // Authenticated students CAN discover, inspect, and stream asset
    const studSearch = await apiJson('/api/repository/search?query=Exam%20Proctoring', {
      headers: studentUser.headers,
    })
    assert.equal(studSearch.status, 200)
    assert.ok(studSearch.payload.data.some((p: any) => p.id === authOnlyProjectId))

    const studDetail = await apiJson(`/api/repository/projects/${authOnlyProjectId}`, {
      headers: studentUser.headers,
    })
    assert.equal(studDetail.status, 200)
    assert.equal(studDetail.payload.data.visibility, 'AUTHENTICATED_ONLY')

    const studAsset = await fetch(
      `${baseUrl}/api/repository/assets/${authOnlyProjectId}/${authOnlyFileId}`,
      { headers: studentUser.headers }
    )
    assert.equal(studAsset.status, 200)
    assert.equal(studAsset.headers.get('content-type'), 'image/jpeg')
    assert.deepEqual(Buffer.from(await studAsset.arrayBuffer()), VALID_JPEG_BYTES)
  })

  it('5. Supports Edit (including WEBP replacement), Unpublish, Archive, and accurate Admin Directory filtering', async () => {
    const webpUp = await uploadImage(adminUser.headers, {
      name: 'microgrid-v2.webp',
      mime: 'image/webp',
      bytes: VALID_WEBP_BYTES,
    })
    assert.equal(webpUp.status, 201)
    const webpFileId = webpUp.payload.data.fileId

    const updateRes = await apiJson(`/api/repository/admin/projects/${draftProjectId}`, {
      method: 'PUT',
      headers: adminUser.headers,
      body: {
        title: 'Smart Campus Microgrid Coordinator v2',
        shortDescription: 'Updated telemetry and GraphQL feeder management platform for campus blocks.',
        detailedDescription:
          'Smart Campus Microgrid Coordinator v2 extends inverter monitoring with GraphQL federation and upgraded substation health scoring.',
        category: 'IoT & Embedded Systems',
        technologies: ['FastAPI', 'React', 'GraphQL'],
        programmingLanguages: ['Python', 'TypeScript'],
        objectives: ['Collect sub-second feeder telemetry', 'Expose GraphQL substation metrics'],
        features: ['Real-time substation map', 'GraphQL telemetry explorer'],
        outcomes: ['22% improvement in substation fault detection speed'],
        githubUrl: 'https://github.com/campusprojecthub/smart-microgrid-v2',
        academicYear: '2026–27',
        department: 'Computer Science & Engineering',
        visibility: 'PUBLIC',
        thumbnailFileId: webpFileId,
      },
    })
    assert.equal(updateRes.status, 200, JSON.stringify(updateRes.payload))
    assert.equal(updateRes.payload.data.title, 'Smart Campus Microgrid Coordinator v2')
    assert.equal(updateRes.payload.data.adminStatus, 'PUBLISHED')

    const searchUpdated = await apiJson('/api/repository/public/search?technology=GraphQL')
    assert.equal(searchUpdated.status, 200)
    assert.ok(searchUpdated.payload.data.some((p: any) => p.id === draftProjectId))

    const updatedAsset = await fetch(
      `${baseUrl}/api/repository/public/assets/${draftProjectId}/${webpFileId}`
    )
    assert.equal(updatedAsset.status, 200)
    assert.equal(updatedAsset.headers.get('content-type'), 'image/webp')
    assert.deepEqual(Buffer.from(await updatedAsset.arrayBuffer()), VALID_WEBP_BYTES)

    // Unpublish requires audit reason
    const badUnpub = await apiJson(`/api/repository/admin/projects/${draftProjectId}/unpublish`, {
      method: 'POST',
      headers: adminUser.headers,
      body: { reason: 'no' },
    })
    assert.equal(badUnpub.status, 400)

    const unpub = await apiJson(`/api/repository/admin/projects/${draftProjectId}/unpublish`, {
      method: 'POST',
      headers: adminUser.headers,
      body: { reason: 'Temporarily hiding pending curriculum update.' },
    })
    assert.equal(unpub.status, 200)
    assert.equal(unpub.payload.data.adminStatus, 'UNPUBLISHED')

    // Immediately hidden from public/students & asset streaming revoked
    const afterUnpubPub = await apiJson(`/api/repository/public/projects/${draftProjectId}`)
    assert.equal(afterUnpubPub.status, 403)
    const afterUnpubStud = await apiJson(`/api/repository/projects/${draftProjectId}`, {
      headers: studentUser.headers,
    })
    assert.equal(afterUnpubStud.status, 403)
    const afterUnpubAsset = await fetch(
      `${baseUrl}/api/repository/public/assets/${draftProjectId}/${webpFileId}`
    )
    assert.equal(afterUnpubAsset.status, 403)

    // Archive project
    const arch = await apiJson(`/api/repository/admin/projects/${draftProjectId}/archive`, {
      method: 'POST',
      headers: adminUser.headers,
      body: { reason: 'Superseded by 2027 edition.' },
    })
    assert.equal(arch.status, 200)
    assert.equal(arch.payload.data.adminStatus, 'ARCHIVED')

    // Directory list counts & filtering
    const dirAll = await apiJson('/api/repository/admin/projects?origin=ADMIN_PUBLISHED', {
      headers: adminUser.headers,
    })
    assert.equal(dirAll.status, 200)
    assert.equal(dirAll.payload.data.counts.total, 2)
    assert.equal(dirAll.payload.data.counts.published, 1)
    assert.equal(dirAll.payload.data.counts.archived, 1)

    const dirArchived = await apiJson('/api/repository/admin/projects?status=ARCHIVED', {
      headers: adminUser.headers,
    })
    assert.equal(dirArchived.status, 200)
    assert.equal(dirArchived.payload.data.projects.length, 1)
    assert.equal(dirArchived.payload.data.projects[0].id, draftProjectId)
  })

  it('6. Prevents non-admin callers from admin management and student mutation of admin projects; writes audit logs', async () => {
    const studListAdmin = await apiJson('/api/repository/admin/projects', {
      headers: studentUser.headers,
    })
    assert.equal(studListAdmin.status, 403)

    const facCreateAdmin = await apiJson('/api/repository/admin/projects', {
      method: 'POST',
      headers: facultyUser.headers,
      body: {
        title: 'Unauthorized Faculty Admin Create',
        shortDescription: 'Should be blocked by admin middleware.',
        detailedDescription: 'Faculty role must not access direct admin project publishing endpoints.',
        category: 'Web Development',
        academicYear: '2026–27',
        department: 'Computer Science & Engineering',
      },
    })
    assert.equal(facCreateAdmin.status, 403)

    const facArchive = await apiJson(`/api/repository/admin/projects/${authOnlyProjectId}/archive`, {
      method: 'POST',
      headers: facultyUser.headers,
      body: { reason: 'Unauthorized attempt' },
    })
    assert.equal(facArchive.status, 403)

    // Student submission update endpoints must reject modifying admin-published record
    const studMutate = await apiJson(`/api/repository/submissions/${authOnlyProjectId}`, {
      method: 'PUT',
      headers: studentUser.headers,
      body: { title: 'Tampered Title' },
    })
    assert.equal(studMutate.status, 403)

    const studSubmit = await apiJson(`/api/repository/submissions/${authOnlyProjectId}/submit`, {
      method: 'POST',
      headers: studentUser.headers,
      body: {},
    })
    assert.equal(studSubmit.status, 403)

    // Verify audit history recorded for draftProjectId
    const logs = await AuditLogRepository.findByProject(draftProjectId)
    const actions = logs.map((l) => l.action)
    assert.ok(actions.includes('PROJECT_PUBLISHED'), `Missing PROJECT_PUBLISHED in ${actions.join(',')}`)
    assert.ok(actions.includes('ADMIN_PROJECT_UPDATED'), `Missing ADMIN_PROJECT_UPDATED in ${actions.join(',')}`)
    assert.ok(actions.includes('PROJECT_UNPUBLISHED'), `Missing PROJECT_UNPUBLISHED in ${actions.join(',')}`)
    assert.ok(actions.includes('PROJECT_ARCHIVED'), `Missing PROJECT_ARCHIVED in ${actions.join(',')}`)
  })

  it('7. Verifies every admin endpoint rejects unauthenticated (401) and student/faculty (403) callers, persists MongoDB $unset updates, sanitizes XSS, and keeps student submissions unaffected', async () => {
    const adminEndpoints: Array<{ method: string; path: string; body?: unknown }> = [
      { method: 'GET', path: `/api/repository/admin/assets/${uploadedPngFileId}` },
      { method: 'GET', path: '/api/repository/admin/projects' },
      { method: 'GET', path: `/api/repository/admin/projects/${authOnlyProjectId}` },
      {
        method: 'POST',
        path: '/api/repository/admin/projects',
        body: {
          title: 'RBAC Endpoint Probe',
          shortDescription: 'Testing endpoint access controls systematically.',
          detailedDescription: 'Unauthorized caller test payload for admin creation endpoint.',
          category: 'Web Development',
          academicYear: '2026–27',
          department: 'Computer Science & Engineering',
        },
      },
      {
        method: 'PUT',
        path: `/api/repository/admin/projects/${authOnlyProjectId}`,
        body: {
          title: 'RBAC Put Probe',
          shortDescription: 'Testing PUT access control.',
          detailedDescription: 'Unauthorized caller PUT payload must be rejected by server middleware.',
          category: 'Web Development',
          academicYear: '2026–27',
          department: 'Computer Science & Engineering',
        },
      },
      { method: 'POST', path: `/api/repository/admin/projects/${authOnlyProjectId}/publish`, body: {} },
      {
        method: 'POST',
        path: `/api/repository/admin/projects/${authOnlyProjectId}/unpublish`,
        body: { reason: 'Unauthorized unpublish probe' },
      },
      {
        method: 'POST',
        path: `/api/repository/admin/projects/${authOnlyProjectId}/archive`,
        body: { reason: 'Unauthorized archive probe' },
      },
    ]

    for (const ep of adminEndpoints) {
      const unauthRes = await apiJson(ep.path, { method: ep.method, body: ep.body })
      assert.equal(unauthRes.status, 401, `Expected 401 unauthenticated for ${ep.method} ${ep.path}, got ${unauthRes.status}`)

      const studRes = await apiJson(ep.path, { method: ep.method, headers: studentUser.headers, body: ep.body })
      assert.equal(studRes.status, 403, `Expected 403 student for ${ep.method} ${ep.path}, got ${studRes.status}`)

      const facRes = await apiJson(ep.path, { method: ep.method, headers: facultyUser.headers, body: ep.body })
      assert.equal(facRes.status, 403, `Expected 403 faculty for ${ep.method} ${ep.path}, got ${facRes.status}`)
    }

    // Verify raw MongoDB document persistence + XSS sanitization + clearing optional fields ($unset) + Edit duplicate title check
    const rawMongoDoc = await MongoProjectModel.findById(draftProjectId).lean()
    assert.ok(rawMongoDoc, 'Expected project to be persisted directly in MongoDB')
    assert.equal(rawMongoDoc.originType, 'ADMIN_PUBLISHED')
    assert.equal(rawMongoDoc.publicationStatus, 'ARCHIVED')

    // Reject duplicate title on Edit (409)
    const editDup = await apiJson(`/api/repository/admin/projects/${draftProjectId}`, {
      method: 'PUT',
      headers: adminUser.headers,
      body: {
        title: 'Campus Exam Proctoring Audit Console',
        shortDescription: 'Duplicate title check during edit operation.',
        detailedDescription: 'Attempt to rename project to collide with another existing repository project.',
        category: 'Cybersecurity',
        academicYear: '2026–27',
        department: 'Computer Science & Engineering',
      },
    })
    assert.equal(editDup.status, 409)

    // XSS sanitization + clearing optional links, displayType & thumbnail in MongoDB
    const sanitizedEdit = await apiJson(`/api/repository/admin/projects/${draftProjectId}`, {
      method: 'PUT',
      headers: adminUser.headers,
      body: {
        title: '<script>alert(1)</script>Microgrid Coordinator Final',
        shortDescription: 'Clean summary without <b>html</b> brackets.',
        detailedDescription: 'Detailed overview after clearing optional links, project type, contributors, and uploaded thumbnail.',
        category: 'IoT & Embedded Systems',
        technologies: ['FastAPI'],
        programmingLanguages: ['Python'],
        displayType: '',
        githubUrl: '',
        liveUrl: '',
        contributors: [],
        removeThumbnail: true,
        academicYear: '2026–27',
        department: 'Computer Science & Engineering',
        visibility: 'PUBLIC',
        statusAction: 'PUBLISHED',
      },
    })
    assert.equal(sanitizedEdit.status, 200, JSON.stringify(sanitizedEdit.payload))
    assert.ok(!sanitizedEdit.payload.data.title.includes('<') && !sanitizedEdit.payload.data.title.includes('>'))
    const rawAfterClear = await MongoProjectModel.findById(draftProjectId).lean()
    assert.equal(rawAfterClear?.githubUrl, undefined)
    assert.equal(rawAfterClear?.demoUrl, undefined)
    assert.equal(rawAfterClear?.displayType, undefined)
    assert.equal(rawAfterClear?.deploymentStatus, undefined)
    assert.deepEqual(rawAfterClear?.screenshots, [])

    // Existing student-submitted records stay unaffected and separate from admin registrations list
    const publishedStudentProject = await ProjectRepository.create({
      title: 'Existing Student IoT Flood Monitor',
      slug: `student-iot-flood-${Date.now()}`,
      abstract: 'Existing approved student capstone project for campus drainage monitoring.',
      problemStatement: 'Detect flash drainage blockage early.',
      objectives: ['Alert campus maintenance on high water level'],
      features: ['Ultrasonic depth node'],
      modules: [],
      technologyStack: [{ name: 'C++' }, { name: 'MQTT' }],
      academicYear: '2025–26',
      department: 'Computer Science & Engineering',
      collegeId: 'rvce-main',
      teamMembers: [{ studentId: studentUser.id, name: studentUser.user.fullName, role: 'Lead', isLeader: true }],
      facultyGuide: { facultyId: facultyUser.id, name: facultyUser.user.fullName, department: 'Computer Science & Engineering' },
      screenshots: [],
      reportDocuments: [],
      sourceType: 'STUDENT_SUBMISSION',
      reviewStatus: 'APPROVED',
      verificationStatus: 'FACULTY_APPROVED',
      publicationStatus: 'PUBLISHED',
      uploadedBy: studentUser.id,
    })

    const studentDraftProject = await ProjectRepository.create({
      title: 'Unpublished Student Draft Proposal',
      slug: `student-draft-${Date.now()}`,
      abstract: 'Student private workspace draft that must remain invisible in repository.',
      problemStatement: 'Private draft problem.',
      objectives: ['Draft objective'],
      features: ['Draft feature'],
      modules: [],
      technologyStack: [{ name: 'React' }],
      academicYear: '2026–27',
      department: 'Computer Science & Engineering',
      collegeId: 'rvce-main',
      teamMembers: [{ studentId: studentUser.id, name: studentUser.user.fullName, role: 'Lead', isLeader: true }],
      facultyGuide: { facultyId: facultyUser.id, name: facultyUser.user.fullName, department: 'Computer Science & Engineering' },
      screenshots: [],
      reportDocuments: [],
      sourceType: 'STUDENT_SUBMISSION',
      reviewStatus: 'DRAFT',
      verificationStatus: 'PENDING_VERIFICATION',
      publicationStatus: 'NOT_PUBLISHED',
      uploadedBy: studentUser.id,
    })

    // Published student capstone still appears alongside admin published project
    const combinedSearch = await apiJson('/api/repository/public/search?technology=MQTT')
    assert.equal(combinedSearch.status, 200)
    assert.ok(combinedSearch.payload.data.some((p: any) => p.id === publishedStudentProject.id))

    // Student private draft remains hidden from public visitors
    const hiddenDraftRes = await apiJson(`/api/repository/public/projects/${studentDraftProject.id}`)
    assert.equal(hiddenDraftRes.status, 403)

    // Admin registration list includes ONLY student submissions, never ADMIN_PUBLISHED items
    const regs = await ProjectRepository.listAllRegistrations()
    assert.ok(regs.some((p) => p.id === publishedStudentProject.id))
    assert.ok(!regs.some((p) => p.id === draftProjectId || p.id === authOnlyProjectId))
  })

  it('8. Prevents accidental duplicate creations under concurrent requests and idempotencyKey retries', async () => {
    const idemPayload = {
      title: 'Concurrent Idempotency Shield Suite',
      shortDescription: 'Verifies concurrent double-clicks create only one MongoDB record.',
      detailedDescription:
        'Parallel submission test validating server-side idempotency key deduplication and concurrent title serialization.',
      category: 'Cybersecurity',
      technologies: ['Node.js', 'MongoDB'],
      programmingLanguages: ['TypeScript'],
      academicYear: '2026–27',
      department: 'Computer Science & Engineering',
      visibility: 'PUBLIC',
      statusAction: 'PUBLISHED',
      idempotencyKey: 'e2e-idem-key-001',
    }

    const [c1, c2] = await Promise.all([
      apiJson('/api/repository/admin/projects', { method: 'POST', headers: adminUser.headers, body: idemPayload }),
      apiJson('/api/repository/admin/projects', { method: 'POST', headers: adminUser.headers, body: idemPayload }),
    ])
    assert.equal(c1.status, 201)
    assert.equal(c2.status, 201)
    assert.equal(c1.payload.data.id, c2.payload.data.id)

    const replay = await apiJson('/api/repository/admin/projects', {
      method: 'POST',
      headers: adminUser.headers,
      body: idemPayload,
    })
    assert.equal(replay.status, 201)
    assert.equal(replay.payload.data.id, c1.payload.data.id)

    const idemDocs = await MongoProjectModel.find({ title: 'Concurrent Idempotency Shield Suite' }).lean()
    assert.equal(idemDocs.length, 1)

    // Parallel requests WITHOUT idempotencyKey sharing the same title: exactly 1 succeeds, other gets 409
    const racePayload = {
      ...idemPayload,
      title: 'Concurrent Title Lock Verification',
      idempotencyKey: undefined,
    }
    const [r1, r2] = await Promise.all([
      apiJson('/api/repository/admin/projects', { method: 'POST', headers: adminUser.headers, body: racePayload }),
      apiJson('/api/repository/admin/projects', { method: 'POST', headers: adminUser.headers, body: racePayload }),
    ])
    const statuses = [r1.status, r2.status].sort()
    assert.deepEqual(statuses, [201, 409])
    const raceDocs = await MongoProjectModel.find({ title: 'Concurrent Title Lock Verification' }).lean()
    assert.equal(raceDocs.length, 1)
  })

  it('9. Preserves external open-source attribution, flags unverified licenses, and omits unavailable live demos', async () => {
    const missingAuthor = await apiJson('/api/repository/admin/projects', {
      method: 'POST',
      headers: adminUser.headers,
      body: {
        title: 'External Repo Without Author',
        shortDescription: 'Missing creator check for external project curation.',
        detailedDescription:
          'External open-source repositories must specify the original creator so CampusProjectHub never claims authorship.',
        category: 'Machine Learning',
        technologies: ['Python'],
        programmingLanguages: ['Python'],
        academicYear: '2026–27',
        department: 'Artificial Intelligence & Machine Learning',
        visibility: 'PUBLIC',
        statusAction: 'PUBLISHED',
        externalAttribution: {
          isExternal: true,
          originalAuthor: '',
        },
      },
    })
    assert.equal(missingAuthor.status, 400)

    const flaggedNoDemo = await apiJson('/api/repository/admin/projects', {
      method: 'POST',
      headers: adminUser.headers,
      body: {
        title: 'Curated External Predictor Unverified License',
        shortDescription: 'External open-source ML repository with unverified license and broken demo omitted.',
        detailedDescription:
          'Curated open-source ML repository preserved with original creator attribution, license review flag, and no broken demo link.',
        category: 'Machine Learning',
        technologies: ['Scikit-learn', 'Streamlit'],
        programmingLanguages: ['Python'],
        githubUrl: 'https://github.com/example-author/student-ml-predictor',
        academicYear: '2026–27',
        department: 'Artificial Intelligence & Machine Learning',
        visibility: 'PUBLIC',
        statusAction: 'PUBLISHED',
        externalAttribution: {
          isExternal: true,
          originalAuthor: 'Example Author',
          originalAuthorHandle: 'example-author',
          licenseStatus: 'UNVERIFIED_FLAGGED_FOR_REVIEW',
          liveDemoStatus: 'UNAVAILABLE',
          liveDemoNotes: 'Live Streamlit deployment raised a runtime pickle error during verification.',
        },
      },
    })
    assert.equal(flaggedNoDemo.status, 201, JSON.stringify(flaggedNoDemo.payload))
    const p1 = flaggedNoDemo.payload.data
    assert.equal(p1.externalAttribution.isExternal, true)
    assert.equal(p1.externalAttribution.originalAuthor, 'Example Author')
    assert.equal(p1.externalAttribution.licenseStatus, 'UNVERIFIED_FLAGGED_FOR_REVIEW')
    assert.equal(p1.externalAttribution.liveDemoStatus, 'UNAVAILABLE')
    assert.equal(p1.demoUrl, undefined)
    assert.equal(p1.deploymentStatus, undefined)
    assert.equal(p1.teamMembers[0].name, 'Example Author')

    const verifiedWithDemo = await apiJson('/api/repository/admin/projects', {
      method: 'POST',
      headers: adminUser.headers,
      body: {
        title: 'Curated External NLP Classifier MIT',
        shortDescription: 'External MIT-licensed NLP detector with verified working Streamlit deployment.',
        detailedDescription:
          'Open-source NLP classifier with verified MIT License, preserved original attribution, and verified live interactive Streamlit app.',
        category: 'NLP',
        technologies: ['NLTK', 'Scikit-learn', 'Streamlit'],
        programmingLanguages: ['Python'],
        githubUrl: 'https://github.com/akashwav/Fake-News-Detection',
        liveUrl: 'https://akashwav-fake-news-detector.streamlit.app/',
        academicYear: '2026–27',
        department: 'Artificial Intelligence & Machine Learning',
        visibility: 'PUBLIC',
        statusAction: 'PUBLISHED',
        externalAttribution: {
          isExternal: true,
          originalAuthor: 'Akash Karmakar',
          originalAuthorHandle: 'akashwav',
          licenseName: 'MIT License',
          licenseStatus: 'VERIFIED',
        },
      },
    })
    assert.equal(verifiedWithDemo.status, 201)
    const p2 = verifiedWithDemo.payload.data
    assert.equal(p2.externalAttribution.licenseStatus, 'VERIFIED')
    assert.equal(p2.externalAttribution.licenseName, 'MIT License')
    assert.equal(p2.externalAttribution.liveDemoStatus, 'AVAILABLE')
    assert.equal(p2.demoUrl, 'https://akashwav-fake-news-detector.streamlit.app/')

    const extFilter = await apiJson('/api/repository/admin/projects?origin=EXTERNAL_OPEN_SOURCE', {
      headers: adminUser.headers,
    })
    assert.equal(extFilter.status, 200)
    assert.ok(extFilter.payload.data.projects.some((p: any) => p.id === p1.id))
    assert.ok(extFilter.payload.data.projects.some((p: any) => p.id === p2.id))
    assert.ok(!extFilter.payload.data.projects.some((p: any) => p.id === draftProjectId))
  })
})
