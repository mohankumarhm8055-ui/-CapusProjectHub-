import assert from 'node:assert/strict'
import type { Server } from 'node:http'
import { after, before, describe, it } from 'node:test'
import { createApp } from '../app.js'
import { connectDatabase, disconnectDatabase } from '../config/db.js'
import { ProjectRepository } from '../modules/repository/project.model.js'
import { seedScheduleTemplates } from '../modules/schedules/schedule.seeder.js'
import {
  closeTestServer,
  createAuthenticatedTestUser,
  startTestServer,
  type TestAuthSession,
} from './helpers/testAuth.js'

const TEST_MONGO_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/campusprojecthub_master_test'

let server: Server
let baseUrl = ''

let adminUser: TestAuthSession
let facultyGuide: TestAuthSession
let studentOwner: TestAuthSession
let studentPeer: TestAuthSession

let publishedRepoProjectId = ''
let draftPrivateProjectId = ''
let registrationProjectId = ''
let commentId = ''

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

describe('MASTER PRODUCT UPGRADE — Role Dashboard, Repository Persistence & Deployment URLs', () => {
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
      label: 'master-admin',
      role: 'admin',
      fullName: 'Dr. Admin Master',
      department: 'Computer Science',
    })

    facultyGuide = await createAuthenticatedTestUser({
      label: 'master-guide',
      role: 'faculty',
      fullName: 'Prof. Guide Master',
      department: 'Computer Science',
    })

    studentOwner = await createAuthenticatedTestUser({
      label: 'master-student1',
      role: 'student',
      fullName: 'Rohan Lead',
      department: 'Computer Science',
    })

    studentPeer = await createAuthenticatedTestUser({
      label: 'master-student2',
      role: 'student',
      fullName: 'Sneha Junior',
      department: 'Computer Science',
    })

    const published = await ProjectRepository.create({
      title: 'Distributed Academic Plagiarism Mesh',
      slug: 'distributed-academic-plagiarism-mesh',
      abstract: 'Real-time distributed academic similarity detection and citation indexer.',
      problemStatement: 'Prevent hidden duplicate academic capstone ideas cleanly across departments.',
      objectives: ['Detect cross-department overlaps', 'Persist deployment URLs'],
      proposedSolution: 'Semantic n-gram shingling with Express backend.',
      features: ['Semantic shingling', 'Faculty approval queue'],
      modules: [{ name: 'Search Core', description: 'Semantic search and similarity API' }],
      technologyStack: [{ name: 'TypeScript', category: 'Backend' }],
      academicYear: '2025-26',
      department: 'Computer Science',
      collegeId: 'rvce-main',
      teamMembers: [{ studentId: studentOwner.id, name: studentOwner.user.fullName, isLeader: true }],
      facultyGuide: { facultyId: facultyGuide.id, name: facultyGuide.user.fullName },
      screenshots: [],
      reportDocuments: [],
      githubUrl: 'https://github.com/example/plagiarism-mesh',
      demoUrl: 'https://plagiarism-mesh.netlify.app',
      backendDeploymentUrl: 'https://plagiarism-mesh-api.onrender.com',
      sourceType: 'STUDENT_SUBMISSION',
      reviewStatus: 'APPROVED',
      verificationStatus: 'FACULTY_APPROVED',
      publicationStatus: 'PUBLISHED',
      uploadedBy: studentOwner.id,
    })
    publishedRepoProjectId = published.id

    const privateDraft = await ProjectRepository.create({
      title: 'Hidden Confidential Draft Project',
      slug: 'hidden-confidential-draft-project',
      abstract: 'Must never appear publicly or accept social reactions from unrelated users.',
      problemStatement: 'Ensure draft lifecycle remains strictly isolated.',
      objectives: ['Isolation test'],
      features: ['Isolation'],
      modules: [],
      technologyStack: [{ name: 'MongoDB' }],
      academicYear: '2025-26',
      department: 'Computer Science',
      collegeId: 'rvce-main',
      teamMembers: [{ studentId: studentOwner.id, name: studentOwner.user.fullName, isLeader: true }],
      facultyGuide: { facultyId: facultyGuide.id, name: facultyGuide.user.fullName },
      screenshots: [],
      reportDocuments: [],
      sourceType: 'STUDENT_SUBMISSION',
      reviewStatus: 'DRAFT',
      verificationStatus: 'PENDING_VERIFICATION',
      publicationStatus: 'NOT_PUBLISHED',
      uploadedBy: studentOwner.id,
    })
    draftPrivateProjectId = privateDraft.id
  })

  after(async () => {
    const mongoose = (await import('mongoose')).default
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.db!.dropDatabase()
    }
    await closeTestServer(server)
    await disconnectDatabase()
  })

  it('1. Rejects unauthenticated dashboard and social calls with HTTP 401', async () => {
    const dash = await apiJson('/api/workspace/dashboard')
    assert.equal(dash.status, 401)

    const like = await apiJson(`/api/repository/projects/${publishedRepoProjectId}/like`, {
      method: 'POST',
    })
    assert.equal(like.status, 401)
  })

  it('2. Persists repository likes, bookmarks, comments, replies, and enforces comment ownership', async () => {
    // Public project exposes backendDeploymentUrl and masked zero PII arrays
    const detail1 = await apiJson(`/api/repository/projects/${publishedRepoProjectId}`, {
      headers: studentPeer.headers,
    })
    assert.equal(detail1.status, 200)
    assert.equal(detail1.payload.data.backendDeploymentUrl, 'https://plagiarism-mesh-api.onrender.com')
    assert.equal(detail1.payload.data.likedBy, undefined)
    assert.equal(detail1.payload.data.bookmarkedBy, undefined)
    assert.equal(detail1.payload.data.likesCount, 0)

    // Toggle Like + Bookmark as junior peer student
    const likeRes = await apiJson(`/api/repository/projects/${publishedRepoProjectId}/like`, {
      method: 'POST',
      headers: studentPeer.headers,
    })
    assert.equal(likeRes.status, 200)
    assert.equal(likeRes.payload.data.isLiked, true)
    assert.equal(likeRes.payload.data.likesCount, 1)

    const bmRes = await apiJson(`/api/repository/projects/${publishedRepoProjectId}/bookmark`, {
      method: 'POST',
      headers: studentPeer.headers,
    })
    assert.equal(bmRes.status, 200)
    assert.equal(bmRes.payload.data.isBookmarked, true)
    assert.equal(bmRes.payload.data.bookmarksCount, 1)

    // Verify search bookmarkedOnly filter & /bookmarks endpoint
    const searchBm = await apiJson('/api/repository/search?bookmarkedOnly=true', {
      headers: studentPeer.headers,
    })
    assert.equal(searchBm.status, 200)
    assert.equal(searchBm.payload.data.length, 1)
    assert.equal(searchBm.payload.data[0].id, publishedRepoProjectId)
    assert.equal(searchBm.payload.data[0].isBookmarked, true)

    const bmList = await apiJson('/api/repository/bookmarks', { headers: studentPeer.headers })
    assert.equal(bmList.status, 200)
    assert.equal(bmList.payload.data.length, 1)

    // Post comment & reply
    const addCmt = await apiJson(`/api/repository/projects/${publishedRepoProjectId}/comments`, {
      method: 'POST',
      headers: studentPeer.headers,
      body: { content: 'Clean backend deployment separation!' },
    })
    assert.equal(addCmt.status, 201)
    assert.equal(addCmt.payload.data.commentsCount, 1)
    commentId = addCmt.payload.data.comments[0].id

    const addReply = await apiJson(`/api/repository/projects/${publishedRepoProjectId}/comments`, {
      method: 'POST',
      headers: studentOwner.headers,
      body: {
        parentCommentId: commentId,
        content: 'Thanks! Backend runs on Render while UI runs on Netlify.',
      },
    })
    assert.equal(addReply.status, 201)
    assert.equal(addReply.payload.data.commentsCount, 2)

    // Unrelated user cannot edit or delete peer comment
    const illegalEdit = await apiJson(
      `/api/repository/projects/${publishedRepoProjectId}/comments/${commentId}`,
      {
        method: 'PATCH',
        headers: studentOwner.headers,
        body: { content: 'Hijacked edit' },
      }
    )
    assert.equal(illegalEdit.status, 403)

    // Author can edit & delete own comment
    const validEdit = await apiJson(
      `/api/repository/projects/${publishedRepoProjectId}/comments/${commentId}`,
      {
        method: 'PATCH',
        headers: studentPeer.headers,
        body: { content: 'Updated praise for clean Render + Netlify architecture!' },
      }
    )
    assert.equal(validEdit.status, 200)
    assert.equal(
      validEdit.payload.data.comments[0].content,
      'Updated praise for clean Render + Netlify architecture!'
    )

    // Like & then delete the comment as its owner
    const likeCmt = await apiJson(
      `/api/repository/projects/${publishedRepoProjectId}/comments/${commentId}/like`,
      { method: 'POST', headers: studentOwner.headers }
    )
    assert.equal(likeCmt.status, 200)
    assert.equal(likeCmt.payload.data.comments[0].likesCount, 1)

    const delCmt = await apiJson(
      `/api/repository/projects/${publishedRepoProjectId}/comments/${commentId}`,
      { method: 'DELETE', headers: studentPeer.headers }
    )
    assert.equal(delCmt.status, 200)
    assert.equal(delCmt.payload.data.commentsCount, 0)

    // Unpublished private draft rejects social interactions by unrelated students
    const draftLike = await apiJson(`/api/repository/projects/${draftPrivateProjectId}/like`, {
      method: 'POST',
      headers: studentPeer.headers,
    })
    assert.equal(draftLike.status, 403)
  })

  it('3. Role-aware /api/workspace/dashboard aggregates projects, invites, review queue, and admin metrics', async () => {
    // Student owner registers project & team and invites peer student
    const regRes = await apiJson('/api/registrations', {
      method: 'POST',
      headers: studentOwner.headers,
      body: {
        projectType: 'MINI_PROJECT',
        title: 'Smart Lab Inventory Hub',
        domain: 'Systems Engineering',
        problemStatement: 'Track laboratory hardware loans cleanly across semesters.',
        scope: 'Web portal + Node API + QR checkout.',
        objectives: ['Loan tracking', 'Return reminders'],
        proposedFeatures: ['QR scanner', 'Guide dashboard'],
        technologies: ['React', 'Express', 'MongoDB'],
        expectedOutcomes: ['Zero lost lab hardware'],
        academicYear: '2025-26',
        department: 'Computer Science',
        semester: '6th Semester',
        facultyGuideId: facultyGuide.id,
      },
    })
    assert.equal(regRes.status, 201)
    registrationProjectId = regRes.payload.data.project.id

    const teamRes = await apiJson('/api/teams', {
      method: 'POST',
      headers: studentOwner.headers,
      body: { projectId: registrationProjectId, name: 'LabHub Squad', maxMembers: 4 },
    })
    assert.equal(teamRes.status, 201)
    const teamId = teamRes.payload.data.id

    const inviteRes = await apiJson(`/api/teams/${teamId}/invite`, {
      method: 'POST',
      headers: studentOwner.headers,
      body: { identifier: studentPeer.user.email },
    })
    assert.equal(inviteRes.status, 200)

    const submitRes = await apiJson(`/api/registrations/${registrationProjectId}/submit`, {
      method: 'POST',
      headers: studentOwner.headers,
      body: { facultyGuideId: facultyGuide.id, comments: 'Ready for faculty proposal review.' },
    })
    assert.equal(submitRes.status, 200)

    // Student peer sees pending invitation directly on dashboard
    const peerDash = await apiJson('/api/workspace/dashboard', { headers: studentPeer.headers })
    assert.equal(peerDash.status, 200)
    assert.equal(peerDash.payload.data.pendingInvitations.length, 1)
    assert.equal(peerDash.payload.data.pendingInvitations[0].teamId, teamId)

    // Assigned guide sees submitted proposal in pendingReviewQueue
    const guideDash = await apiJson('/api/workspace/dashboard', { headers: facultyGuide.headers })
    assert.equal(guideDash.status, 200)
    assert.ok(
      guideDash.payload.data.pendingReviewQueue.some(
        (item: any) => item.projectId === registrationProjectId && item.kind === 'PROPOSAL_REVIEW'
      )
    )

    // Admin sees aggregated institutional metrics
    const adminDash = await apiJson('/api/workspace/dashboard', { headers: adminUser.headers })
    assert.equal(adminDash.status, 200)
    assert.ok(adminDash.payload.data.adminSummary)
    assert.ok(adminDash.payload.data.adminSummary.totalUsers >= 4)
    assert.ok(adminDash.payload.data.adminSummary.pendingApprovalsCount >= 1)
  })

  it('4. Mentor directory masks private contact info and broadcast enforces role + guide ownership', async () => {
    // Peer updates mentoring availability with private contact kept off directory
    const profUpdate = await apiJson('/api/connections/profile/me', {
      method: 'PATCH',
      headers: studentOwner.headers,
      body: {
        displayName: 'Rohan Senior Mentor',
        department: 'Computer Science',
        isAvailableForMentoring: true,
        skills: ['TypeScript', 'MongoDB', 'Render'],
        email: 'private-secret@rvce.edu.in',
        phone: '+91-99999-88888',
      },
    })
    assert.equal(profUpdate.status, 200)

    const mentorsRes = await apiJson('/api/connections/mentors?search=Render', {
      headers: studentPeer.headers,
    })
    assert.equal(mentorsRes.status, 200)
    const found = mentorsRes.payload.data.find((m: any) => m.studentId === studentOwner.id)
    assert.ok(found)
    assert.equal(found.email, undefined)
    assert.equal(found.phone, undefined)

    // Student cannot broadcast project announcements
    const studentBroadcast = await apiJson('/api/notifications/broadcast', {
      method: 'POST',
      headers: studentOwner.headers,
      body: {
        scheduleId: 'ALL',
        title: 'Unauthorized broadcast',
        message: 'Students must receive 403.',
      },
    })
    assert.equal(studentBroadcast.status, 403)

    // Faculty approves registration + initializes schedule, then broadcasts announcement
    const approveRes = await apiJson(`/api/registrations/${registrationProjectId}/review`, {
      method: 'POST',
      headers: facultyGuide.headers,
      body: { decision: 'APPROVED', comments: 'Approved for schedule creation.' },
    })
    assert.equal(approveRes.status, 200)

    const templatesRes = await apiJson('/api/schedules/initialization-options', {
      headers: facultyGuide.headers,
    })
    assert.equal(templatesRes.status, 200)
    const firstTemplate = templatesRes.payload.data.templates[0]
    assert.ok(firstTemplate)

    const initSched = await apiJson(
      `/api/registrations/${registrationProjectId}/initialize-schedule`,
      {
        method: 'POST',
        headers: facultyGuide.headers,
        body: {
          templateId: firstTemplate.id,
          calendarConfig: {
            timezone: 'Asia/Kolkata',
            projectStartDate: '2026-08-03',
            workingDays: [1, 2, 3, 4, 5],
            holidays: [],
          },
        },
      }
    )
    assert.equal(initSched.status, 201)
    const liveScheduleId = initSched.payload.data.schedule.id

    // Publish schedule if still DRAFT
    await apiJson(`/api/schedules/${liveScheduleId}/publish`, {
      method: 'POST',
      headers: facultyGuide.headers,
      body: {},
    })

    const guideBroadcast = await apiJson('/api/notifications/broadcast', {
      method: 'POST',
      headers: facultyGuide.headers,
      body: {
        scheduleId: liveScheduleId,
        title: 'Sprint Review Check-In',
        message: 'Please attach updated architecture notes before Friday.',
      },
    })
    assert.equal(guideBroadcast.status, 201)
    assert.ok(guideBroadcast.payload.data.targetedSchedules >= 1)
    assert.ok(guideBroadcast.payload.data.dispatchedCount >= 1)

    const ownerNotifs = await apiJson('/api/notifications', { headers: studentOwner.headers })
    assert.equal(ownerNotifs.status, 200)
    assert.ok(
      ownerNotifs.payload.data.items.some((n: any) => n.title.includes('Sprint Review Check-In'))
    )
  })

  it('5. Public repository endpoints expose verified projects safely without leaking drafts, PII, or relaxing private routes', async () => {
    // Private repository endpoints remain strictly authenticated
    const privateSearchUnauth = await apiJson('/api/repository/search')
    assert.equal(privateSearchUnauth.status, 401)
    const privateDetailUnauth = await apiJson(`/api/repository/projects/${publishedRepoProjectId}`)
    assert.equal(privateDetailUnauth.status, 401)

    // Public search returns published project details safely without auth
    const pubSearch = await apiJson('/api/repository/public/search?query=Plagiarism')
    assert.equal(pubSearch.status, 200)
    assert.ok(Array.isArray(pubSearch.payload.data))
    const hit = pubSearch.payload.data.find((p: any) => p.id === publishedRepoProjectId)
    assert.ok(hit)
    assert.equal(hit.githubUrl, 'https://github.com/example/plagiarism-mesh')
    assert.equal(hit.demoUrl, 'https://plagiarism-mesh.netlify.app')
    assert.equal(hit.backendDeploymentUrl, 'https://plagiarism-mesh-api.onrender.com')
    assert.equal(hit.facultyGuide?.officialEmail, undefined)
    assert.equal(hit.likedBy, undefined)
    assert.equal(hit.bookmarkedBy, undefined)
    assert.equal(hit.teamMembers?.[0]?.email, undefined)
    assert.equal(hit.teamMembers?.[0]?.phone, undefined)

    // Hidden draft/non-published projects never appear in public search or detail
    const allPubSearch = await apiJson('/api/repository/public/search')
    assert.equal(allPubSearch.status, 200)
    assert.ok(!allPubSearch.payload.data.some((p: any) => p.id === draftPrivateProjectId))
    assert.ok(!allPubSearch.payload.data.some((p: any) => p.id === registrationProjectId))

    const draftPubDetail = await apiJson(`/api/repository/public/projects/${draftPrivateProjectId}`)
    assert.equal(draftPubDetail.status, 403)

    // Public detail endpoint returns full verified project metadata safely
    const pubDetail = await apiJson(`/api/repository/public/projects/${publishedRepoProjectId}`)
    assert.equal(pubDetail.status, 200)
    assert.equal(pubDetail.payload.data.id, publishedRepoProjectId)
    assert.equal(pubDetail.payload.data.githubUrl, 'https://github.com/example/plagiarism-mesh')
    assert.equal(pubDetail.payload.data.backendDeploymentUrl, 'https://plagiarism-mesh-api.onrender.com')
    assert.equal(pubDetail.payload.data.likesCount, 1)
    assert.equal(pubDetail.payload.data.facultyGuide?.officialEmail, undefined)
    assert.equal(pubDetail.payload.data.publishedAssetFileIds, undefined)
  })

  it('6. Workspace development links persist securely and DRAFT projects return truthful stage guidance', async () => {
    // Draft private project returns truthful next action (not "approved project scope")
    const draftWs = await apiJson(`/api/workspace/${draftPrivateProjectId}`, {
      headers: studentOwner.headers,
    })
    assert.equal(draftWs.status, 200)
    assert.ok(!draftWs.payload.data.progress.recommendedNextAction.includes('approved project scope'))
    assert.ok(draftWs.payload.data.progress.recommendedNextAction.includes('faculty review'))

    // Unrelated student receives 403 updating development links
    const forbiddenLinks = await apiJson(`/api/workspace/${registrationProjectId}/development-links`, {
      method: 'PATCH',
      headers: studentPeer.headers,
      body: { githubUrl: 'https://github.com/example/forbidden' },
    })
    assert.equal(forbiddenLinks.status, 403)

    // Invalid URL protocol rejected with HTTP 400
    const badUrl = await apiJson(`/api/workspace/${registrationProjectId}/development-links`, {
      method: 'PATCH',
      headers: studentOwner.headers,
      body: { githubUrl: 'javascript:alert(1)' },
    })
    assert.equal(badUrl.status, 400)

    // Authorized student owner updates GitHub, Frontend, and Backend deployment links cleanly
    const okLinks = await apiJson(`/api/workspace/${registrationProjectId}/development-links`, {
      method: 'PATCH',
      headers: studentOwner.headers,
      body: {
        githubUrl: 'https://github.com/rvce/labhub',
        demoUrl: 'https://labhub.netlify.app',
        backendDeploymentUrl: 'https://labhub-api.onrender.com',
        documentationUrl: 'https://docs.labhub.dev',
      },
    })
    assert.equal(okLinks.status, 200)
    assert.equal(okLinks.payload.data.githubUrl, 'https://github.com/rvce/labhub')
    assert.equal(okLinks.payload.data.demoUrl, 'https://labhub.netlify.app')
    assert.equal(okLinks.payload.data.backendDeploymentUrl, 'https://labhub-api.onrender.com')
    assert.equal(okLinks.payload.data.documentationUrl, 'https://docs.labhub.dev')

    const reloadedWs = await apiJson(`/api/workspace/${registrationProjectId}`, {
      headers: studentOwner.headers,
    })
    assert.equal(reloadedWs.status, 200)
    assert.equal(reloadedWs.payload.data.project.backendDeploymentUrl, 'https://labhub-api.onrender.com')
  })
})
