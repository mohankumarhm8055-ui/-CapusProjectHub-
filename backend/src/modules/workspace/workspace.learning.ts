import type { IProject } from '../repository/project.model.js'
import type { ISdlcLearningConcept } from './workspace.types.js'

export function getContextualSdlcConcepts(project: IProject): ISdlcLearningConcept[] {
  const stackNames =
    project.technologyStack && project.technologyStack.length > 0
      ? project.technologyStack.map((t) => t.name).slice(0, 4).join(', ')
      : 'your chosen tech stack'
  const stage = project.academicStatus || project.reviewStatus || 'IN_PROGRESS'
  const title = project.title || 'this academic project'

  const catalog: ISdlcLearningConcept[] = [
    {
      id: 'req-functional-vs-nonfunctional',
      term: 'Functional vs. Non-Functional Requirements',
      category: 'REQUIREMENTS_PLANNING',
      stageRelevance: ['DRAFT', 'SUBMITTED', 'CHANGES_REQUESTED', 'APPROVED', 'IN_PROGRESS'],
      definition:
        'Functional requirements define what the system must do (features and workflows); non-functional requirements define how well it performs (security, latency, reliability, usability).',
      whyItMatters:
        'Prevents building features that work in happy-path demos but fail under real user roles, large inputs, or security checks.',
      whereUsedInProject: `Used in defining the core features and evaluation rubric for "${title}" using ${stackNames}.`,
      practicalExample:
        'Functional: "Students can create and assign project tasks." Non-functional: "Non-team students receive HTTP 403 within 100ms."',
      commonMistakes:
        'Listing only UI screens as requirements while omitting authorization, validation, and error handling.',
    },
    {
      id: 'req-acceptance-criteria',
      term: 'Acceptance Criteria & Definition of Done (DoD)',
      category: 'REQUIREMENTS_PLANNING',
      stageRelevance: ['APPROVED', 'IN_PROGRESS'],
      definition:
        'Explicit, testable conditions a task must satisfy before it can transition to Completed.',
      whyItMatters:
        'Eliminates vague "90% done" claims and aligns teammates and faculty guides on when work is genuinely finished.',
      whereUsedInProject: `Every task in "${title}" tracks an Acceptance Criteria checklist before completion.`,
      practicalExample:
        'Task "Auth Middleware": (1) Rejects missing JWT with 401, (2) Attaches user role, (3) Automated test passes.',
      commonMistakes:
        'Marking tasks Done as soon as code compiles without testing edge cases or error states.',
    },
    {
      id: 'dev-git-branching-pr',
      term: 'Git Branching, Commits & Pull Requests',
      category: 'DEVELOPMENT_COLLABORATION',
      stageRelevance: ['APPROVED', 'IN_PROGRESS'],
      definition:
        'Feature branches isolate in-progress code from the main branch; pull requests enable peer review before merging.',
      whyItMatters:
        'Stops teammates from overwriting each other’s files and keeps a clean rollback history if a bug is introduced.',
      whereUsedInProject: `Recommended workflow for team members collaborating on "${title}" (${stackNames}).`,
      practicalExample:
        'Create branch `feat/task-board`, commit small logical changes, open PR for a teammate to review before merging to `main`.',
      commonMistakes:
        'All team members pushing directly to `main` with giant "final_v2" commits right before review.',
    },
    {
      id: 'arch-rest-rbac',
      term: 'REST APIs & Server-Side Authorization (RBAC)',
      category: 'ARCHITECTURE_DESIGN',
      stageRelevance: ['SUBMITTED', 'APPROVED', 'IN_PROGRESS'],
      definition:
        'REST endpoints expose resources over HTTP methods; Role-Based Access Control verifies caller identity and permissions on the server.',
      whyItMatters:
        'Hiding a button in the UI never protects data—anyone can call API URLs directly unless the backend enforces ownership and role rules.',
      whereUsedInProject: `Protects "${title}" endpoints so only team members and the assigned guide can access workspace records.`,
      practicalExample:
        'Server checks `actor.role === "faculty" && project.facultyGuide.facultyId === actor.id` before allowing review.',
      commonMistakes:
        'Relying on client-side route guards alone or trusting `userId` sent in the request body instead of the verified JWT.',
    },
    {
      id: 'test-unit-integration',
      term: 'Unit, Integration & Regression Testing',
      category: 'TESTING_QUALITY',
      stageRelevance: ['IN_PROGRESS', 'COMPLETED'],
      definition:
        'Unit tests verify isolated functions; integration tests verify API + database flows; regression tests ensure new changes do not break existing features.',
      whyItMatters:
        'Catches silent breakages early and gives your faculty guide objective evidence that core workflows work.',
      whereUsedInProject: `Verifies "${title}" business rules (task transitions, permissions, progress calculations) against real MongoDB persistence.`,
      practicalExample:
        'Integration test submits an API call as an unrelated student and asserts HTTP 403 Forbidden.',
      commonMistakes:
        'Testing only happy paths manually once, or weakening failing assertions to make tests pass.',
    },
    {
      id: 'ops-env-build-deploy',
      term: 'Environment Variables, Builds & Deployment Pipelines',
      category: 'DEPLOYMENT_OPERATIONS',
      stageRelevance: ['IN_PROGRESS', 'COMPLETED'],
      definition:
        'Environment variables keep secrets and environment-specific URLs out of source code; production builds bundle and type-check assets before hosting.',
      whyItMatters:
        'Prevents leaked credentials in Git and avoids "works on my laptop" failures during final project demonstrations.',
      whereUsedInProject: `Separates development vs. production config and build checks for "${title}".`,
      practicalExample:
        'Keep `MONGODB_URI` and `JWT_SECRET` in `.env` (gitignored) and run `tsc --noEmit` + `vite build` before deploying.',
      commonMistakes:
        'Committing `.env` files with API keys or hardcoding `localhost` URLs in production code.',
    },
    {
      id: 'doc-readme-final-delivery',
      term: 'Technical Documentation, API Docs & Final Demo',
      category: 'DOCUMENTATION_DELIVERY',
      stageRelevance: ['IN_PROGRESS', 'COMPLETED'],
      definition:
        'Clear setup instructions, architecture overview, API contracts, and user manuals paired with a structured live demonstration.',
      whyItMatters:
        'Makes your project reproducible for evaluators, future junior batches, and portfolio reviewers.',
      whereUsedInProject: `Directly prepares "${title}" for Final Completion Review and optional Repository Publication.`,
      practicalExample:
        'README includes prerequisites, `.env.example`, `npm test` command, architecture diagram, and role walkthrough.',
      commonMistakes:
        'Writing documentation only in the last 2 hours before viva without matching the actual implemented routes/UI.',
    },
  ]

  // Prioritize concepts relevant to current academic stage while keeping all 6 categories accessible
  const prioritized = catalog.filter((c) => c.stageRelevance.includes(stage))
  const remaining = catalog.filter((c) => !c.stageRelevance.includes(stage))
  return [...prioritized, ...remaining]
}
