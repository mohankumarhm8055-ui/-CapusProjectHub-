import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import { connectDatabase, disconnectDatabase } from '../config/db.js'
import type { AuthUser } from '../middleware/auth.middleware.js'
import {
  assertCanAddReproductionContextNote,
  assertCanReviewModuleUnderstanding,
  assertCanSuperviseReproductionChallenge,
  assertCanWriteOwnModuleUnderstanding,
  assertChallengerTeamDisjointFromTargetProject,
  assertProjectEligibleForPublicContinuity,
  resolveInitialSupervisingGuide,
  sanitizeContinuityForPublicDossier,
  validateAdminSupervisorResolution,
} from '../modules/continuity/continuity.guards.js'
import {
  EngineeringDecisionRepository,
  ensureContinuityIndexes,
  KnowledgePassportRepository,
  ModuleUnderstandingRepository,
  ReproductionChallengeRepository,
  RequirementTraceabilityRepository,
} from '../modules/continuity/continuity.model.js'
import {
  computeHonestReproductionReport,
  ContinuityDomainError,
  validateEnvVariableKeys,
  validateSafeExternalReferenceUrl,
  validateSeparateChallengeOutcomes,
} from '../modules/continuity/continuity.validators.js'
import { AuditLogRepository } from '../modules/repository/auditLog.model.js'
import type { IProject } from '../modules/repository/project.model.js'
import type { IProjectTeam } from '../modules/teams/team.types.js'

const TEST_MONGO_URI =
  process.env.TEST_MONGODB_URI ||
  'mongodb://127.0.0.1:27017/campusprojecthub_continuity_phase1_test'

function buildProjectFixture(overrides: Partial<IProject> = {}): IProject {
  const base = {
    id: 'proj-published-1',
    title: 'Smart Campus Energy Telemetry',
    abstract: 'Telemetry ingestion and anomaly detection platform.',
    problemStatement: 'Track lab power usage accurately.',
    proposedSolution: 'Edge sensors with timeseries alerts.',
    department: 'Computer Science',
    academicYear: '2025-26',
    semester: 'Sem 7',
    batch: '2026',
    projectType: 'MAJOR_PROJECT',
    technologyStack: ['TypeScript', 'Node.js', 'MongoDB'],
    tags: ['iot', 'telemetry'],
    objectives: ['Ingest sensor packets reliably', 'Detect power spikes'],
    modules: ['ingestion-api', 'anomaly-worker'],
    githubRepoUrl: 'https://github.com/campus/smart-energy',
    facultyGuide: {
      facultyId: 'fac-orig-1',
      name: 'Prof. Original Guide',
      department: 'Computer Science',
    },
    teamId: 'team-orig-1',
    teamMembers: [
      {
        studentId: 'stu-orig-lead',
        name: 'Aarav Lead',
        email: 'aarav.secret@example.edu',
        usn: '1RV22CS001',
        role: 'Team Lead',
      },
      {
        studentId: 'stu-orig-2',
        name: 'Diya Member',
        email: 'diya.secret@example.edu',
        usn: '1RV22CS002',
        role: 'Backend Developer',
      },
    ],
    uploadedBy: 'stu-orig-lead',
    reviewStatus: 'APPROVED',
    verificationStatus: 'FACULTY_APPROVED',
    publicationStatus: 'PUBLISHED',
    sourceType: 'STUDENT_SUBMISSION',
    createdAt: '2026-01-10T10:00:00.000Z',
    updatedAt: '2026-01-20T10:00:00.000Z',
  }
  return { ...base, ...overrides } as IProject
}

function buildTeamFixture(overrides: Partial<IProjectTeam> = {}): IProjectTeam {
  return {
    id: 'team-challenger-1',
    name: 'Challenger Verify Squad',
    ownerId: 'stu-challenger-lead',
    projectId: 'proj-challenger-own',
    facultyGuideId: 'fac-challenger-1',
    facultyGuideName: 'Prof. Challenger Guide',
    maxMembers: 4,
    status: 'LOCKED',
    members: [
      {
        studentId: 'stu-challenger-lead',
        fullName: 'Rohan Challenger',
        email: 'rohan@example.edu',
        role: 'LEADER',
        invitationStatus: 'ACCEPTED',
        invitedBy: 'stu-challenger-lead',
        invitedAt: new Date('2026-02-01T10:00:00.000Z'),
        respondedAt: new Date('2026-02-01T10:00:00.000Z'),
      },
      {
        studentId: 'stu-challenger-2',
        fullName: 'Meera Challenger',
        email: 'meera@example.edu',
        role: 'MEMBER',
        invitationStatus: 'ACCEPTED',
        invitedBy: 'stu-challenger-lead',
        invitedAt: new Date('2026-02-01T10:01:00.000Z'),
        respondedAt: new Date('2026-02-01T10:05:00.000Z'),
      },
    ],
    createdAt: new Date('2026-02-01T10:00:00.000Z'),
    updatedAt: new Date('2026-02-01T10:05:00.000Z'),
    ...overrides,
  } as IProjectTeam
}

const adminActor: AuthUser = { id: 'admin-1', role: 'admin', fullName: 'Platform Admin' }
const originalGuideActor: AuthUser = {
  id: 'fac-orig-1',
  role: 'faculty',
  fullName: 'Prof. Original Guide',
}
const challengerGuideActor: AuthUser = {
  id: 'fac-challenger-1',
  role: 'faculty',
  fullName: 'Prof. Challenger Guide',
}
const independentFacultyActor: AuthUser = {
  id: 'fac-indep-2',
  role: 'faculty',
  fullName: 'Prof. Independent Reviewer',
}
const challengerLeadActor: AuthUser = {
  id: 'stu-challenger-lead',
  role: 'student',
  fullName: 'Rohan Challenger',
}
const origLeadActor: AuthUser = {
  id: 'stu-orig-lead',
  role: 'student',
  fullName: 'Aarav Lead',
}
const origMemberActor: AuthUser = {
  id: 'stu-orig-2',
  role: 'student',
  fullName: 'Diya Member',
}
const outsiderStudentActor: AuthUser = {
  id: 'stu-outsider-99',
  role: 'student',
  fullName: 'Outsider Student',
}

describe('CONTINUITY PHASE 1 — Backend Foundation, Schemas, Guards & Sanitizers', () => {
  before(async () => {
    await connectDatabase(TEST_MONGO_URI)
    const mongoose = (await import('mongoose')).default
    await mongoose.connection.db!.dropDatabase()
    await ensureContinuityIndexes()
  })

  after(async () => {
    const mongoose = (await import('mongoose')).default
    if (mongoose.connection.db) {
      await mongoose.connection.db.dropDatabase()
    }
    await disconnectDatabase()
  })

  it('persists RequirementTraceabilityRecord uniquely per { projectId, objectiveKey } in MongoDB', async () => {
    const created = await RequirementTraceabilityRepository.upsertByObjectiveKey({
      projectId: 'proj-published-1',
      objectiveKey: 'obj-sensor-ingestion',
      objectiveText: 'Ingest sensor packets reliably under concurrent load',
      targetModule: 'ingestion-api',
      linkedTaskIds: ['task-1'],
      linkedSubmissionIds: ['sub-1'],
      linkedEvidenceKeys: ['GITHUB_REPOSITORY', 'BACKEND_DEPLOYMENT'],
      testEvidenceNote: 'Load test checked 100 req/s',
      demonstrationUrl: 'https://demo.example.com/telemetry',
      coverageStatus: 'LINKED',
      provenance: 'STUDENT_SUBMITTED',
      facultyVerificationStatus: 'PENDING',
      updatedByUserId: origLeadActor.id,
    })

    assert.ok(created.id.startsWith('tr-'))
    assert.equal(created.linkedEvidenceKeys.length, 2)

    // Upsert same { projectId, objectiveKey } updates in place
    const updated = await RequirementTraceabilityRepository.upsertByObjectiveKey({
      projectId: 'proj-published-1',
      objectiveKey: 'obj-sensor-ingestion',
      objectiveText: 'Ingest sensor packets reliably under concurrent load',
      targetModule: 'ingestion-api',
      linkedTaskIds: ['task-1', 'task-2'],
      linkedSubmissionIds: ['sub-1'],
      linkedEvidenceKeys: ['GITHUB_REPOSITORY', 'BACKEND_DEPLOYMENT'],
      coverageStatus: 'FACULTY_VERIFIED',
      provenance: 'FACULTY_VERIFIED',
      facultyVerificationStatus: 'VERIFIED',
      reviewedByFacultyId: originalGuideActor.id,
      reviewedByFacultyName: originalGuideActor.fullName,
      reviewedAt: '2026-02-10T10:00:00.000Z',
      updatedByUserId: originalGuideActor.id,
    })

    assert.equal(updated.id, created.id)
    assert.equal(updated.coverageStatus, 'FACULTY_VERIFIED')
    const listed = await RequirementTraceabilityRepository.listByProject('proj-published-1')
    assert.equal(listed.length, 1)
  })

  it('persists EngineeringDecisions, rejects duplicate keys, supports keyword search, and unsets internal notes cleanly', async () => {
    const adr1 = await EngineeringDecisionRepository.create({
      projectId: 'proj-published-1',
      decisionKey: 'ADR-001',
      title: 'Use Timescale-friendly MongoDB bucket documents for telemetry',
      problemContext: 'Raw per-reading documents bloat indexes.',
      alternativesConsidered: ['PostgreSQL', 'Bucketed MongoDB'],
      selectedDecision: 'Bucket 60 readings per sensor hour document',
      rationale: 'Lower index footprint within M0 tier limits.',
      tradeOffs: 'Slightly more complex update queries.',
      lessonsLearned: 'Schema design prevents M0 quota stalls.',
      impactedModules: ['ingestion-api'],
      provenance: 'STUDENT_SUBMITTED',
      reviewStatus: 'FACULTY_VERIFIED',
      isPublicEligible: true,
      internalFacultyNotes: 'Private faculty remark: verify write lock metrics in viva.',
      reviewedByFacultyId: originalGuideActor.id,
      reviewedByFacultyName: originalGuideActor.fullName,
      reviewedAt: '2026-02-12T12:00:00.000Z',
      createdByUserId: origLeadActor.id,
      createdByName: origLeadActor.fullName || 'Aarav Lead',
    })

    await EngineeringDecisionRepository.create({
      projectId: 'proj-published-1',
      decisionKey: 'ADR-002',
      title: 'Adopt Redis-free rate limiter for Render Free tier',
      problemContext: 'Single dyno deployment has no Redis add-on.',
      alternativesConsidered: ['Hosted Redis', 'In-memory sliding window'],
      selectedDecision: 'In-memory sliding window middleware',
      rationale: 'Zero paid infra.',
      tradeOffs: 'Counters reset across restarts.',
      lessonsLearned: 'Document horizontal scaling boundary in passport.',
      impactedModules: ['gateway'],
      provenance: 'STUDENT_SUBMITTED',
      reviewStatus: 'DRAFT',
      isPublicEligible: false,
      createdByUserId: origLeadActor.id,
      createdByName: origLeadActor.fullName || 'Aarav Lead',
    })

    // Duplicate key rejected
    await assert.rejects(
      () =>
        EngineeringDecisionRepository.create({
          projectId: 'proj-published-1',
          decisionKey: 'ADR-001',
          title: 'Duplicate decision',
          problemContext: 'Duplicate context',
          alternativesConsidered: [],
          selectedDecision: 'Duplicate',
          rationale: 'Duplicate',
          tradeOffs: 'None',
          lessonsLearned: '',
          impactedModules: [],
          provenance: 'STUDENT_SUBMITTED',
          reviewStatus: 'DRAFT',
          isPublicEligible: false,
          createdByUserId: origLeadActor.id,
          createdByName: origLeadActor.fullName || 'Aarav Lead',
        }),
      (err: unknown) =>
        err instanceof ContinuityDomainError &&
        err.statusCode === 409 &&
        err.code === 'DUPLICATE_DECISION_KEY'
    )

    const hits = await EngineeringDecisionRepository.listByProject('proj-published-1', {
      search: 'bucket',
    })
    assert.equal(hits.length, 1)
    assert.equal(hits[0].decisionKey, 'ADR-001')

    const cleared = await EngineeringDecisionRepository.update(adr1.id, {
      internalFacultyNotes: undefined,
    })
    assert.equal(cleared?.internalFacultyNotes, undefined)

    // Restore internal note to test public sanitization later
    await EngineeringDecisionRepository.update(adr1.id, {
      internalFacultyNotes: 'CONFIDENTIAL_FACULTY_VIVA_NOTE',
    })
  })

  it('strictly validates Knowledge Passport envVariableKeys (rejects secrets, URLs, assignments)', async () => {
    const valid = validateEnvVariableKeys([
      'PORT',
      'MONGODB_URI',
      'POSTGRES_URL',
      'REDIS_HOST',
      'PORT',
      'AI_PROVIDER',
      'JWT_SECRET',
    ])
    assert.deepEqual(valid, [
      'PORT',
      'MONGODB_URI',
      'POSTGRES_URL',
      'REDIS_HOST',
      'AI_PROVIDER',
      'JWT_SECRET',
    ])

    const forbiddenSamples = [
      ['MONGODB_URI=mongodb://user:pass@localhost/db'],
      ['https://api.example.com/secret'],
      ['sk-proj-secret123456'],
      ['ghp_1234567890abcdef'],
      ['mongodb+srv://admin:pass@cluster.mongodb.net'],
      ['eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.payload'],
      ['lowercase_var'],
      ['BAD SPACE_VAR'],
      [''],
    ]

    for (const sample of forbiddenSamples) {
      assert.throws(
        () => validateEnvVariableKeys(sample),
        (err: unknown) => err instanceof ContinuityDomainError && err.statusCode === 400
      )
    }

    assert.throws(
      () => validateSafeExternalReferenceUrl('javascript:alert(1)', 'demonstrationUrl'),
      (err: unknown) => err instanceof ContinuityDomainError && err.statusCode === 400
    )

    // Repository-level guard also rejects secret values
    await assert.rejects(
      () =>
        KnowledgePassportRepository.upsertByProjectId({
          projectId: 'proj-published-1',
          architectureSummary: 'Modular Express + Mongo backend.',
          moduleInventory: [],
          setupPrerequisites: ['Node.js 20+'],
          envVariableKeys: ['SECRET_KEY=supersecretvalue'],
          runCommands: [],
          verificationCommands: [],
          knownLimitations: [],
          continuationRoadmap: [],
          sectionProvenance: { architecture: 'STUDENT_SUBMITTED' },
          facultySignOffStatus: 'DRAFT',
          lastUpdatedByUserId: origLeadActor.id,
        }),
      (err: unknown) => err instanceof ContinuityDomainError && err.code === 'SECRET_OR_VALUE_IN_ENV_KEY'
    )

    const savedPassport = await KnowledgePassportRepository.upsertByProjectId({
      projectId: 'proj-published-1',
      architectureSummary: 'Modular Express + MongoDB ingestion and alert service.',
      moduleInventory: [
        {
          moduleName: 'ingestion-api',
          responsibility: 'Accepts signed telemetry payloads',
          dependencies: ['express', 'zod'],
          entryPoints: ['src/modules/ingestion/routes.ts'],
        },
      ],
      setupPrerequisites: ['Node.js >= 20', 'MongoDB 7'],
      envVariableKeys: ['PORT', 'MONGODB_URI', 'JWT_SECRET'],
      runCommands: [{ label: 'Start backend', command: 'npm run dev', workingDirectory: 'backend' }],
      verificationCommands: [
        { label: 'Run suite', command: 'npm test', expectedOutcome: 'All suites pass' },
      ],
      knownLimitations: ['Rate limiter state resets on restart'],
      continuationRoadmap: ['Add MQTT bridge for hardware nodes'],
      sectionProvenance: {
        architecture: 'REPOSITORY_IMPORTED',
        reproduction: 'FACULTY_VERIFIED',
      },
      facultySignOffStatus: 'FACULTY_VERIFIED',
      internalFacultyRemarks: 'PRIVATE_FACULTY_PASSPORT_REMARK',
      verifiedByFacultyId: originalGuideActor.id,
      verifiedByFacultyName: originalGuideActor.fullName,
      verifiedAt: '2026-02-15T10:00:00.000Z',
      lastUpdatedByUserId: origLeadActor.id,
    })

    assert.equal(savedPassport.envVariableKeys.length, 3)
    assert.equal(savedPassport.facultySignOffStatus, 'FACULTY_VERIFIED')
  })

  it('enforces student-only Individual Module Understanding ownership and faculty/admin review separation', async () => {
    const project = buildProjectFixture()
    const origTeam = buildTeamFixture({
      id: 'team-orig-1',
      ownerId: 'stu-orig-lead',
      facultyGuideId: 'fac-orig-1',
      members: [
        {
          studentId: 'stu-orig-lead',
          fullName: 'Aarav Lead',
          email: 'aarav@example.edu',
          role: 'LEADER',
          invitationStatus: 'ACCEPTED',
          invitedBy: 'stu-orig-lead',
          invitedAt: new Date('2026-01-10T10:00:00.000Z'),
        },
        {
          studentId: 'stu-orig-2',
          fullName: 'Diya Member',
          email: 'diya@example.edu',
          role: 'MEMBER',
          invitationStatus: 'ACCEPTED',
          invitedBy: 'stu-orig-lead',
          invitedAt: new Date('2026-01-10T10:01:00.000Z'),
        },
      ],
    })

    // Outsider cannot write
    assert.throws(
      () =>
        assertCanWriteOwnModuleUnderstanding({
          actor: outsiderStudentActor,
          targetStudentId: outsiderStudentActor.id,
          project,
          projectTeam: origTeam,
        }),
      (err: unknown) => err instanceof ContinuityDomainError && err.statusCode === 403
    )

    // Teammate cannot author on another teammate's behalf
    assert.throws(
      () =>
        assertCanWriteOwnModuleUnderstanding({
          actor: origLeadActor,
          targetStudentId: origMemberActor.id,
          project,
          projectTeam: origTeam,
        }),
      (err: unknown) =>
        err instanceof ContinuityDomainError &&
        err.code === 'CANNOT_WRITE_OTHER_STUDENT_UNDERSTANDING'
    )

    // Faculty cannot author student's own understanding explanation
    assert.throws(
      () =>
        assertCanWriteOwnModuleUnderstanding({
          actor: originalGuideActor,
          targetStudentId: origMemberActor.id,
          project,
          projectTeam: origTeam,
        }),
      (err: unknown) =>
        err instanceof ContinuityDomainError && err.code === 'STUDENT_OWNERSHIP_REQUIRED'
    )

    // Unassigned faculty cannot review
    assert.throws(
      () =>
        assertCanReviewModuleUnderstanding({
          actor: independentFacultyActor,
          project,
          projectTeam: origTeam,
        }),
      (err: unknown) => err instanceof ContinuityDomainError && err.statusCode === 403
    )

    // Accepted member writes own understanding; guide reviews it
    assertCanWriteOwnModuleUnderstanding({
      actor: origMemberActor,
      targetStudentId: origMemberActor.id,
      project,
      projectTeam: origTeam,
    })
    assertCanReviewModuleUnderstanding({
      actor: originalGuideActor,
      project,
      projectTeam: origTeam,
    })

    const saved = await ModuleUnderstandingRepository.upsertByStudentModule({
      projectId: project.id,
      studentId: origMemberActor.id,
      studentName: origMemberActor.fullName || 'Diya Member',
      moduleKey: 'ingestion-api',
      moduleName: 'Telemetry Ingestion API',
      studentExplanation: 'Validates payload signatures and groups metrics into hourly buckets.',
      designChoicesAndEdgeCases: 'Rejects negative timestamps and caps batch sizes at 100.',
      walkthroughReference: 'docs/walkthrough.md#ingestion',
      status: 'SUBMITTED',
      submittedAt: '2026-02-14T10:00:00.000Z',
    })

    const reviewed = await ModuleUnderstandingRepository.update(saved.id, {
      status: 'REVIEWED',
      facultyFeedback: 'Clear handling of out-of-order sensor timestamps.',
      facultyUnderstandingStatus: 'DEMONSTRATED',
      reviewedByFacultyId: originalGuideActor.id,
      reviewedByFacultyName: originalGuideActor.fullName,
      reviewedAt: '2026-02-14T15:00:00.000Z',
    })

    assert.equal(reviewed?.facultyUnderstandingStatus, 'DEMONSTRATED')
  })

  it('enforces disjoint challenger teams, unpublished project blocks, independent guide supervision, and partial uniqueness', async () => {
    const publishedProject = buildProjectFixture()
    const draftProject = buildProjectFixture({
      id: 'proj-draft-1',
      publicationStatus: 'NOT_PUBLISHED',
      reviewStatus: 'DRAFT',
    })

    assert.throws(
      () => assertProjectEligibleForPublicContinuity(draftProject),
      (err: unknown) => err instanceof ContinuityDomainError && err.statusCode === 403
    )

    // Self-challenge blocked when challenger shares target teamId
    const sameTeam = buildTeamFixture({ id: 'team-orig-1' })
    assert.throws(
      () =>
        assertChallengerTeamDisjointFromTargetProject({
          actor: challengerLeadActor,
          challengerTeam: sameTeam,
          targetProject: publishedProject,
        }),
      (err: unknown) => err instanceof ContinuityDomainError && err.code === 'SELF_REPRODUCTION_TEAM_MATCH'
    )

    // Self-challenge blocked when challenger team includes an author/member of target project
    const overlappingTeam = buildTeamFixture({
      id: 'team-overlap-99',
      ownerId: 'stu-challenger-lead',
      members: [
        {
          studentId: 'stu-challenger-lead',
          fullName: 'Rohan Challenger',
          email: 'rohan@example.edu',
          role: 'LEADER',
          invitationStatus: 'ACCEPTED',
          invitedBy: 'stu-challenger-lead',
          invitedAt: new Date('2026-02-01T10:00:00.000Z'),
        },
        {
          studentId: 'stu-orig-2',
          fullName: 'Diya Member',
          email: 'diya@example.edu',
          role: 'MEMBER',
          invitationStatus: 'ACCEPTED',
          invitedBy: 'stu-challenger-lead',
          invitedAt: new Date('2026-02-01T10:01:00.000Z'),
        },
      ],
    })
    assert.throws(
      () =>
        assertChallengerTeamDisjointFromTargetProject({
          actor: challengerLeadActor,
          challengerTeam: overlappingTeam,
          targetProject: publishedProject,
        }),
      (err: unknown) => err instanceof ContinuityDomainError && err.code === 'CHALLENGER_TARGET_MEMBER_OVERLAP'
    )

    // Disjoint team succeeds
    const validChallengerTeam = buildTeamFixture()
    assertChallengerTeamDisjointFromTargetProject({
      actor: challengerLeadActor,
      challengerTeam: validChallengerTeam,
      targetProject: publishedProject,
    })

    // Supervision resolution: defaults to challenger guide when distinct
    const assigned = resolveInitialSupervisingGuide(validChallengerTeam, publishedProject)
    assert.equal(assigned.supervisorResolutionStatus, 'CHALLENGER_GUIDE_ASSIGNED')
    assert.equal(assigned.supervisingFacultyId, challengerGuideActor.id)

    // Supervision conflict: if challenger guide equals original project guide -> NEEDS_ADMIN_ASSIGNMENT
    const conflictedTeam = buildTeamFixture({
      facultyGuideId: originalGuideActor.id,
      facultyGuideName: originalGuideActor.fullName,
    })
    const conflictResolved = resolveInitialSupervisingGuide(conflictedTeam, publishedProject)
    assert.equal(conflictResolved.supervisorResolutionStatus, 'NEEDS_ADMIN_ASSIGNMENT')
    assert.equal(conflictResolved.supervisingFacultyId, undefined)

    // Legacy placeholder guide -> NEEDS_ADMIN_ASSIGNMENT
    const placeholderTeam = buildTeamFixture({
      facultyGuideId: 'faculty-guide-default',
    })
    const placeholderResolved = resolveInitialSupervisingGuide(placeholderTeam, publishedProject)
    assert.equal(placeholderResolved.supervisorResolutionStatus, 'NEEDS_ADMIN_ASSIGNMENT')

    // Persist conflicted challenge -> verify original guide CANNOT approve, can ONLY add context note
    const challenge = await ReproductionChallengeRepository.create({
      targetProjectId: publishedProject.id,
      targetProjectTitle: publishedProject.title,
      originalProjectGuideId: originalGuideActor.id,
      challengerTeamId: validChallengerTeam.id,
      challengerTeamName: validChallengerTeam.name,
      challengerOwnerId: challengerLeadActor.id,
      ...conflictResolved,
      status: 'IN_PROGRESS',
      reproductionOutcome: 'NOT_EVALUATED',
      modificationOutcome: 'NOT_PROPOSED',
      steps: [],
      technicalBlockers: [],
      contextNotes: [],
    })

    // Original guide blocked from approval
    assert.throws(
      () => assertCanSuperviseReproductionChallenge(originalGuideActor, challenge, publishedProject),
      (err: unknown) =>
        err instanceof ContinuityDomainError && err.code === 'ORIGINAL_GUIDE_APPROVAL_FORBIDDEN'
    )

    // Original guide permitted ONLY for technical context notes
    const noteRole = assertCanAddReproductionContextNote(
      originalGuideActor,
      challenge,
      publishedProject
    )
    assert.equal(noteRole, 'ORIGINAL_PROJECT_GUIDE')

    // Non-admin blocked from assigning supervisor; admin assigning original guide blocked
    assert.throws(
      () =>
        validateAdminSupervisorResolution({
          actor: challengerGuideActor,
          assignedFaculty: { id: independentFacultyActor.id, role: 'faculty', fullName: 'Indep' },
          targetProject: publishedProject,
          challenge,
        }),
      (err: unknown) => err instanceof ContinuityDomainError && err.statusCode === 403
    )

    assert.throws(
      () =>
        validateAdminSupervisorResolution({
          actor: adminActor,
          assignedFaculty: {
            id: originalGuideActor.id,
            role: 'faculty',
            fullName: originalGuideActor.fullName,
          },
          targetProject: publishedProject,
          challenge,
        }),
      (err: unknown) =>
        err instanceof ContinuityDomainError && err.code === 'CONFLICTING_ORIGINAL_GUIDE_ASSIGNMENT'
    )

    // Admin assigns independent faculty -> now authorized
    const adminResolution = validateAdminSupervisorResolution({
      actor: adminActor,
      assignedFaculty: {
        id: independentFacultyActor.id,
        role: 'faculty',
        fullName: independentFacultyActor.fullName,
      },
      targetProject: publishedProject,
      challenge,
    })
    assert.equal(adminResolution.supervisorResolutionStatus, 'ADMIN_ASSIGNED')

    const reassigned = await ReproductionChallengeRepository.update(challenge.id, adminResolution)
    assert.ok(reassigned)
    assertCanSuperviseReproductionChallenge(independentFacultyActor, reassigned, publishedProject)

    // Partial unique index prevents duplicate concurrent active attempt by same challenger team
    await assert.rejects(
      () =>
        ReproductionChallengeRepository.create({
          targetProjectId: publishedProject.id,
          targetProjectTitle: publishedProject.title,
          originalProjectGuideId: originalGuideActor.id,
          challengerTeamId: validChallengerTeam.id,
          challengerTeamName: validChallengerTeam.name,
          challengerOwnerId: challengerLeadActor.id,
          ...assigned,
          status: 'IN_PROGRESS',
          reproductionOutcome: 'NOT_EVALUATED',
          modificationOutcome: 'NOT_PROPOSED',
          steps: [],
          technicalBlockers: [],
          contextNotes: [],
        }),
      (err: unknown) =>
        err instanceof ContinuityDomainError &&
        err.statusCode === 409 &&
        err.code === 'ACTIVE_REPRODUCTION_CHALLENGE_EXISTS'
    )
  })

  it('records Reproduction vs Approved-Modification outcomes independently and sanitizes public continuity dossiers', async () => {
    const publishedProject = buildProjectFixture()
    const challenges = await ReproductionChallengeRepository.listByChallengerTeam('team-challenger-1')
    assert.equal(challenges.length, 1)
    const active = challenges[0]

    // Validation catches modification outcome without proposal
    assert.throws(
      () => validateSeparateChallengeOutcomes('REPRODUCED', 'COMPLETED', false),
      (err: unknown) =>
        err instanceof ContinuityDomainError && err.code === 'MODIFICATION_OUTCOME_WITHOUT_PROPOSAL'
    )

    const steps = [
      {
        stepKey: 'env',
        category: 'ENVIRONMENT_SETUP' as const,
        title: 'Install dependencies',
        outcome: 'PASS' as const,
        evidenceSummary: 'Node 20 installed dependencies cleanly.',
        recordedByUserId: challengerLeadActor.id,
        recordedAt: '2026-02-16T09:00:00.000Z',
      },
      {
        stepKey: 'cfg',
        category: 'CONFIGURATION' as const,
        title: 'Configure required env keys',
        outcome: 'PASS' as const,
        evidenceSummary: 'Local test database configured using documented keys.',
        recordedByUserId: challengerLeadActor.id,
        recordedAt: '2026-02-16T09:15:00.000Z',
      },
      {
        stepKey: 'run',
        category: 'APP_STARTUP' as const,
        title: 'Boot API and health check',
        outcome: 'PASS' as const,
        evidenceSummary: '/health returned 200 OK.',
        recordedByUserId: challengerLeadActor.id,
        recordedAt: '2026-02-16T09:30:00.000Z',
      },
      {
        stepKey: 'test',
        category: 'TEST_EXECUTION' as const,
        title: 'Execute repository test suite',
        outcome: 'PASS' as const,
        evidenceSummary: 'Existing integration tests passed.',
        recordedByUserId: challengerLeadActor.id,
        recordedAt: '2026-02-16T09:45:00.000Z',
      },
      {
        stepKey: 'mod',
        category: 'APPROVED_MODIFICATION' as const,
        title: 'Add CSV export header option',
        outcome: 'FAIL' as const,
        evidenceSummary: 'CSV serializer failed integration assertion.',
        blockerNote: 'Stream writer threw ERR_STREAM_WRITE_AFTER_END.',
        recordedByUserId: challengerLeadActor.id,
        recordedAt: '2026-02-16T11:00:00.000Z',
      },
    ]

    const proposedModification = {
      title: 'Add CSV telemetry export toggle',
      specification: 'Allow ?format=csv on telemetry export route.',
      approvalStatus: 'APPROVED' as const,
      approvedByFacultyId: independentFacultyActor.id,
      approvedByFacultyName: independentFacultyActor.fullName,
      reviewedAt: '2026-02-16T08:00:00.000Z',
    }

    const report = computeHonestReproductionReport({
      id: active.id,
      status: 'VERIFIED',
      steps,
      proposedModification,
      technicalBlockers: [],
    })

    // Critical requirement: REPRODUCED baseline stays independent of FAILED modification!
    assert.equal(report.reproductionOutcome, 'REPRODUCED')
    assert.equal(report.modificationOutcome, 'FAILED')
    assert.equal(report.coreStepsPassed, 4)
    assert.ok(report.blockers.includes('Stream writer threw ERR_STREAM_WRITE_AFTER_END.'))

    const finalized = await ReproductionChallengeRepository.update(active.id, {
      status: 'VERIFIED',
      steps,
      proposedModification,
      reproductionOutcome: report.reproductionOutcome,
      modificationOutcome: report.modificationOutcome,
      technicalBlockers: report.blockers,
      honestSummary: report.summaryStatement,
      internalSupervisorNotes: 'SECRET_SUPERVISOR_EVALUATION_NOTE',
      verifiedByFacultyId: independentFacultyActor.id,
      verifiedByFacultyName: independentFacultyActor.fullName,
      verifiedAt: '2026-02-16T12:00:00.000Z',
    })
    assert.ok(finalized)

    // Public dossier sanitization check
    const passport = await KnowledgePassportRepository.findByProjectId(publishedProject.id)
    const decisions = await EngineeringDecisionRepository.listByProject(publishedProject.id)
    const reproductions = await ReproductionChallengeRepository.listByTargetProject(
      publishedProject.id
    )

    // Unpublished project returns zero public continuity data
    const unpublishedDossier = sanitizeContinuityForPublicDossier({
      project: buildProjectFixture({ publicationStatus: 'NOT_PUBLISHED' }),
      passport,
      decisions,
      reproductions,
    })
    assert.equal(unpublishedDossier.passportAvailable, false)
    assert.equal(unpublishedDossier.verifiedDecisions.length, 0)
    assert.equal(unpublishedDossier.reproductionOutcomes.length, 0)

    // Published verified project leaks zero PII or internal notes
    const publicDossier = sanitizeContinuityForPublicDossier({
      project: publishedProject,
      passport,
      decisions,
      reproductions,
    })
    assert.equal(publicDossier.passportAvailable, true)
    assert.equal(publicDossier.verifiedDecisions.length, 1) // Only FACULTY_VERIFIED + public eligible (ADR-002 draft excluded)
    assert.equal(publicDossier.reproductionOutcomes.length, 1)
    assert.equal(publicDossier.reproductionOutcomes[0].reproductionOutcome, 'REPRODUCED')
    assert.equal(publicDossier.reproductionOutcomes[0].modificationOutcome, 'FAILED')

    const serialized = JSON.stringify(publicDossier)
    assert.equal(serialized.includes('CONFIDENTIAL_FACULTY_VIVA_NOTE'), false)
    assert.equal(serialized.includes('PRIVATE_FACULTY_PASSPORT_REMARK'), false)
    assert.equal(serialized.includes('SECRET_SUPERVISOR_EVALUATION_NOTE'), false)
    assert.equal(serialized.includes('aarav.secret@example.edu'), false)
    assert.equal(serialized.includes('1RV22CS001'), false)
    assert.equal(serialized.includes('moduleUnderstanding'), false)
    assert.equal(serialized.includes('challengerOwnerId'), false)
  })

  it('logs continuity AuditLog actions reliably in MongoDB', async () => {
    const entry = await AuditLogRepository.record({
      projectId: 'proj-published-1',
      action: 'REPRODUCTION_SUPERVISOR_ASSIGNED',
      actorId: adminActor.id,
      actorName: adminActor.fullName || 'Platform Admin',
      actorRole: 'admin',
      previousStatus: 'NEEDS_ADMIN_ASSIGNMENT',
      newStatus: 'ADMIN_ASSIGNED',
      notes: 'Resolved conflicting guide assignment with independent faculty.',
    })

    assert.equal(entry.action, 'REPRODUCTION_SUPERVISOR_ASSIGNED')
    const logs = await AuditLogRepository.findByProject('proj-published-1')
    assert.ok(logs.some((l) => l.action === 'REPRODUCTION_SUPERVISOR_ASSIGNED'))
  })
})
