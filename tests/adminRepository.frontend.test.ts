import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { repositoryService } from '../src/services/repositoryService.ts'
import {
  extractApiErrorMessage,
  getApiBaseUrl,
  getAuthToken,
  normalizeConfiguredApiBaseUrl,
  resolveBackendAssetUrl,
  setAuthSession,
  clearAuthSession,
} from '../src/services/sessionService.ts'

describe('Frontend Repository Service — Admin Publishing & Client API Integration', () => {
  const store = new Map<string, string>()
  const originalFetch = globalThis.fetch
  const originalWindow = (globalThis as any).window
  const originalLocalStorage = (globalThis as any).localStorage

  beforeEach(() => {
    store.clear()
    const storageMock = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, String(v))
      },
      removeItem: (k: string) => {
        store.delete(k)
      },
      clear: () => store.clear(),
    }
    ;(globalThis as any).localStorage = storageMock
    ;(globalThis as any).window = {
      location: { hostname: '127.0.0.1', port: '4179' },
      localStorage: storageMock,
      dispatchEvent: () => true,
      CustomEvent: class CustomEventPolyfill {
        type: string
        detail: unknown
        constructor(type: string, init?: { detail?: unknown }) {
          this.type = type
          this.detail = init?.detail
        }
      },
    }
    setAuthSession('test-admin-jwt', {
      id: 'adm-1',
      email: 'admin@campusprojecthub.edu',
      role: 'admin',
      fullName: 'Test Admin',
    })
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    if (originalWindow === undefined) delete (globalThis as any).window
    else (globalThis as any).window = originalWindow
    if (originalLocalStorage === undefined) delete (globalThis as any).localStorage
    else (globalThis as any).localStorage = originalLocalStorage
  })

  it('1. Builds filtered admin directory requests cleanly and omits ALL filters', async () => {
    let capturedUrl = ''
    let capturedHeaders: Record<string, string> = {}

    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      capturedUrl = String(url)
      capturedHeaders = (init?.headers as Record<string, string>) || {}
      return new Response(
        JSON.stringify({
          success: true,
          data: { counts: { total: 1, published: 1, draft: 0, unpublished: 0, archived: 0 }, projects: [] },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    }) as any

    await repositoryService.adminListProjects({
      search: 'Drone',
      status: 'PUBLISHED',
      category: 'ALL',
      origin: 'ADMIN_PUBLISHED',
    })

    assert.equal(
      capturedUrl,
      '/api/repository/admin/projects?search=Drone&status=PUBLISHED&origin=ADMIN_PUBLISHED'
    )
    assert.equal(capturedHeaders.Authorization, 'Bearer test-admin-jwt')
  })

  it('2. Sends exact payloads for create, update, publish, unpublish, and archive endpoints', async () => {
    const calls: Array<{ url: string; method: string; body: any }> = []
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      calls.push({
        url: String(url),
        method: init?.method || 'GET',
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      })
      return new Response(JSON.stringify({ success: true, data: { id: 'proj-99', adminStatus: 'PUBLISHED' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }) as any

    await repositoryService.adminCreateProject({
      title: 'Solar Canopy Monitor',
      shortDescription: 'Real-time PV telemetry board.',
      detailedDescription: 'Comprehensive campus solar array tracking dashboard.',
      category: 'IoT & Embedded Systems',
      technologies: ['React', 'Express'],
      programmingLanguages: ['TypeScript'],
      objectives: ['Monitor output'],
      features: ['Live feed'],
      outcomes: ['99% uptime'],
      academicYear: '2026–27',
      department: 'Computer Science & Engineering',
      visibility: 'PUBLIC',
      statusAction: 'DRAFT',
    })
    await repositoryService.adminUpdateProject('proj-99', {
      title: 'Solar Canopy Monitor v2',
      shortDescription: 'Updated telemetry summary.',
      detailedDescription: 'Comprehensive campus solar array tracking dashboard v2.',
      category: 'IoT & Embedded Systems',
      technologies: ['React'],
      programmingLanguages: ['TypeScript'],
      objectives: ['Monitor output'],
      features: ['Live feed'],
      outcomes: ['99% uptime'],
      githubUrl: '',
      liveUrl: '',
      academicYear: '2026–27',
      department: 'Computer Science & Engineering',
      visibility: 'AUTHENTICATED_ONLY',
    })
    await repositoryService.adminPublishProject('proj-99', 'Verified for campus.')
    await repositoryService.adminUnpublishProject('proj-99', 'Temporary maintenance window.')
    await repositoryService.adminArchiveProject('proj-99', 'End of semester archive.')

    assert.equal(calls.length, 5)
    assert.deepEqual(
      calls.map((c) => `${c.method} ${c.url}`),
      [
        'POST /api/repository/admin/projects',
        'PUT /api/repository/admin/projects/proj-99',
        'POST /api/repository/admin/projects/proj-99/publish',
        'POST /api/repository/admin/projects/proj-99/unpublish',
        'POST /api/repository/admin/projects/proj-99/archive',
      ]
    )
    assert.equal(calls[0].body.statusAction, 'DRAFT')
    assert.equal(calls[1].body.githubUrl, '')
    assert.equal(calls[3].body.reason, 'Temporary maintenance window.')
    assert.equal(calls[4].body.reason, 'End of semester archive.')
  })

  it('3. Uploads admin thumbnail as FormData without hardcoded JSON content-type and propagates API errors', async () => {
    let seenHeaders: Record<string, string> = {}
    let isForm = false

    globalThis.fetch = (async (_url: string, init?: RequestInit) => {
      seenHeaders = (init?.headers as Record<string, string>) || {}
      isForm = init?.body instanceof FormData
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            fileId: 'file-123',
            originalName: 'thumb.png',
            mimeType: 'image/png',
            sizeBytes: 45,
            previewUrl: '/api/repository/admin/assets/file-123',
          },
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      )
    }) as any

    const file = new File([new Uint8Array([137, 80, 78, 71])], 'thumb.png', { type: 'image/png' })
    const uploaded = await repositoryService.uploadAdminThumbnail(file)
    assert.equal(uploaded.fileId, 'file-123')
    assert.equal(isForm, true)
    assert.equal(seenHeaders['Content-Type'], undefined)
    assert.equal(seenHeaders.Authorization, 'Bearer test-admin-jwt')

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({ success: false, error: { message: 'Duplicate project title detected.' } }),
        { status: 409 }
      )) as any

    await assert.rejects(
      () =>
        repositoryService.adminCreateProject({
          title: 'Dup',
          shortDescription: 'Valid short summary string.',
          detailedDescription: 'Valid detailed description string exceeding minimum length.',
          category: 'Web Development',
          technologies: [],
          programmingLanguages: [],
          objectives: [],
          features: [],
          outcomes: [],
          academicYear: '2026–27',
          department: 'Computer Science & Engineering',
          visibility: 'PUBLIC',
        }),
      /Duplicate project title detected/
    )
  })

  it('4. Routes public vs authenticated repository searches accurately and clears stale session on 401', async () => {
    const urls: string[] = []
    globalThis.fetch = (async (url: string) => {
      urls.push(String(url))
      return new Response(JSON.stringify({ success: true, data: [], totalCount: 0, totalPages: 1 }), {
        status: 200,
      })
    }) as any

    await repositoryService.searchProjects({ technology: 'FastAPI', category: 'IoT & Embedded Systems' })
    clearAuthSession()
    await repositoryService.searchProjects({ technology: 'FastAPI', category: 'IoT & Embedded Systems' })

    assert.equal(
      urls[0],
      '/api/repository/search?technology=FastAPI&category=IoT+%26+Embedded+Systems'
    )
    assert.equal(
      urls[1],
      '/api/repository/public/search?technology=FastAPI&category=IoT+%26+Embedded+Systems'
    )

    setAuthSession('expired-token', {
      id: 'u-1',
      email: 'u@campus.edu',
      role: 'student',
      fullName: 'Student',
    })
    assert.equal(getAuthToken(), 'expired-token')
    const msg = extractApiErrorMessage({ error: { message: 'Expired' } }, 401, 'Fallback')
    assert.equal(msg, 'Expired')
    assert.equal(getAuthToken(), null)
    assert.equal(resolveBackendAssetUrl('/api/repository/public/assets/p1/f1'), '/api/repository/public/assets/p1/f1')
    assert.equal(resolveBackendAssetUrl('https://cdn.example.com/a.png'), 'https://cdn.example.com/a.png')
  })

  it('5. Rejects HTML SPA fallback and non-JSON error responses before JSON parsing across public/admin repository methods', async () => {
    clearAuthSession()
    const htmlBody = '<!doctype html><html lang="en"><body>SPA</body></html>'

    globalThis.fetch = (async () =>
      new Response(htmlBody, {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=UTF-8' },
      })) as any

    await assert.rejects(
      () => repositoryService.searchProjects({ page: 1, limit: 9 }),
      (err: Error) => {
        assert.match(err.message, /returned text\/html/i)
        assert.doesNotMatch(err.message, /Unexpected token '<'/)
        return true
      }
    )

    setAuthSession('test-admin-jwt', {
      id: 'adm-1',
      email: 'admin@campusprojecthub.edu',
      role: 'admin',
      fullName: 'Test Admin',
    })

    globalThis.fetch = (async () =>
      new Response('<html><body>502 Bad Gateway</body></html>', {
        status: 502,
        headers: { 'Content-Type': 'text/html' },
      })) as any

    await assert.rejects(
      () => repositoryService.adminListProjects(),
      /returned text\/html.*HTTP 502/i
    )
  })

  it('6. Resolves production Render API URL for Netlify primary domain and proxy path for branch/preview hosts', () => {
    assert.equal(
      normalizeConfiguredApiBaseUrl('https://campusprojecthub-backend.onrender.com/api/'),
      'https://campusprojecthub-backend.onrender.com'
    )
    assert.equal(normalizeConfiguredApiBaseUrl(' / '), '')

    ;(globalThis as any).window.location = {
      hostname: 'cumpusprojecthub.netlify.app',
      port: '',
      origin: 'https://cumpusprojecthub.netlify.app',
    }
    assert.equal(getApiBaseUrl(), 'https://campusprojecthub-backend.onrender.com')

    ;(globalThis as any).window.location = {
      hostname: 'main--cumpusprojecthub.netlify.app',
      port: '',
      origin: 'https://main--cumpusprojecthub.netlify.app',
    }
    assert.equal(getApiBaseUrl(), '')
  })
})
