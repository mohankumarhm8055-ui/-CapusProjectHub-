import type { AuthorizedProjectSnapshot } from '../project-context.mentor.js'
import type { IMessage } from '../message.model.js'
import type { IConversationContext } from './context.types.js'
import { sanitizeForExternalAI } from '../aiQuota.service.js'
import {
  classifyQuestionCategory,
  detectIncorrectUserAssumptions,
  detectUnavailableSourceInspectionRequest,
  normalizeAcademicQuery,
  type NormalizedQueryInfo,
  type QuestionCategory,
} from './query.understanding.js'

function pickFocusModule(promptLower: string, snapshot: AuthorizedProjectSnapshot): {
  name: string
  description: string
  features: string[]
} {
  const matched =
    snapshot.modulesDetail.find((m) => promptLower.includes(m.name.toLowerCase())) ||
    snapshot.modulesDetail.find((m) =>
      m.name
        .toLowerCase()
        .split(/\s+/)
        .some((tok) => tok.length >= 4 && promptLower.includes(tok))
    )
  if (matched) return matched
  if (snapshot.modulesDetail[0]) return snapshot.modulesDetail[0]
  return {
    name: snapshot.moduleNames[0] || 'Core System Workflow',
    description: snapshot.proposedSolutionSummary || snapshot.problemSummary || '',
    features: snapshot.features.slice(0, 3),
  }
}

function analyzePastedCodeSnippet(rawPrompt: string, snapshot: AuthorizedProjectSnapshot | null): string {
  const codeBlockMatch = rawPrompt.match(/```[\w-]*\n?([\s\S]*?)```/)
  const code = (codeBlockMatch ? codeBlockMatch[1] : rawPrompt).trim()
  const lowerCode = code.toLowerCase()

  const observations: string[] = []
  const improvements: string[] = []

  if (/\basync\b/.test(lowerCode) && /\bawait\b/.test(lowerCode)) {
    observations.push('Uses asynchronous `async/await` control flow.')
    if (!/\btry\s*\{/.test(lowerCode) && !/\.catch\s*\(/.test(lowerCode)) {
      improvements.push(
        'Wrap awaited operations in `try/catch` (or forward errors to Express `next(err)`) so rejected promises do not crash or hang the request.'
      )
    }
  }
  if (/router\.(?:get|post|put|patch|delete)|app\.(?:get|post|put|patch|delete)/.test(lowerCode)) {
    observations.push('Defines HTTP route handlers (Express-style routing).')
    if (!/authenticate|authorize|requireRole|req\.user/.test(lowerCode)) {
      improvements.push('Verify whether authentication/ownership checks are applied upstream on this route.')
    }
    if (!/safeParse|parse\(|validate|schema/.test(lowerCode)) {
      improvements.push('Validate `req.body`, `req.params`, and `req.query` cleanly (e.g., via Zod) before hitting services or DB queries.')
    }
  }
  if (/useEffect\s*\(/.test(lowerCode)) {
    observations.push('Runs a React `useEffect` side-effect lifecycle hook.')
    if (!/AbortController|isMounted|cancelled|cleanup/i.test(lowerCode) && /fetch\(|api/i.test(lowerCode)) {
      improvements.push(
        'Cancel or guard async fetches on unmount (`AbortController` or `isMounted` flag) to avoid stale state updates on fast navigation.'
      )
    }
  }
  if (/\b(?:find|findOne|findById|aggregate|updateOne|deleteOne)\b/.test(lowerCode)) {
    observations.push('Performs database persistence/query operations.')
    if (/\.find\(/.test(lowerCode) && !/\.limit\(|limit:/.test(lowerCode)) {
      improvements.push('Apply explicit pagination (`.limit()`) and field projections (`.select()`) instead of unbounded list queries.')
    }
  }
  if (/\b(?:def |import streamlit|sklearn|predict\(|fit\()\b/.test(lowerCode)) {
    observations.push('Contains Python workflow / ML inference or Streamlit UI logic.')
    if (/pickle\.load|joblib\.load/.test(lowerCode) && !/st\.cache_resource|lru_cache/.test(lowerCode)) {
      improvements.push('Cache loaded model artifacts (e.g., `@st.cache_resource` or module singleton) rather than reloading from disk per request.')
    }
  }

  if (observations.length === 0) {
    observations.push(
      `Inspecting your ${code.split('\n').length}-line snippet directly${
        snapshot ? ` in the context of **${snapshot.title}**` : ''
      }.`
    )
  }
  if (improvements.length === 0) {
    improvements.push(
      'Check null/empty input handling at function boundaries, explicit return types/status codes, and clear error propagation.'
    )
  }

  return [
    `### Code Review & Walkthrough${snapshot ? ` — ${snapshot.title}` : ''}`,
    '',
    `**What this snippet is doing (observed directly from your pasted code):**`,
    ...observations.map((o) => `- ${o}`),
    '',
    `**Key Risks & Improvements to Check:**`,
    ...improvements.map((i, idx) => `${idx + 1}. ${i}`),
    '',
    `*Note: Analysis covers only the snippet pasted above; surrounding files or imports were not read directly.*`,
  ].join('\n')
}

function buildCauseFirstDebugResponse(
  rawPrompt: string,
  info: NormalizedQueryInfo,
  snapshot: AuthorizedProjectSnapshot | null
): string {
  const p = info.lower
  const stackText = snapshot?.techStack.length ? snapshot.techStack.join(', ') : 'your configured stack'
  const focusMod = snapshot ? pickFocusModule(p, snapshot) : null

  let likelyCause = 'An unhandled mismatch at the boundary between input payload, async state, or service configuration.'
  let whyItHappens =
    'When frontend request format, auth headers, route paths, or expected DB/model types drift from what the handler expects, the boundary throws or rejects.'
  let targetedFix: string[] = [
    'Log or inspect the exact input payload right before the failing call and verify null/undefined guards.',
    'Check the server/terminal traceback line number and HTTP status code in DevTools Network.',
  ]
  let verifyStep = 'Re-run the single failing request or function call with valid and invalid sample inputs and confirm clean status + error handling.'

  if (/\b404\b|not found/.test(p)) {
    likelyCause = 'Route URL mismatch, duplicate `/api` prefix, or route registration order conflict.'
    whyItHappens =
      'Either the frontend base URL already ends with `/api` while the call appends `/api/...` (`/api/api/...`), the router is not mounted in `app.ts`, or a dynamic `/:id` route captures the path earlier.'
    targetedFix = [
      'Inspect the exact Network tab URL (`Request URL`) and match it against your Express `app.use(...)` mount prefix.',
      'Ensure static sub-routes are declared before wildcard `/:id` routes.',
      'Restart the backend server after adding routes so compiled `dist/` or `tsx` picks up changes.',
    ]
    verifyStep = 'Send a direct request (`curl` / Postman / DevTools Replay) to the full resolved URL and confirm HTTP `200`/`201` (or `401` if auth is required) instead of `404`.'
  } else if (/\b401\b|\b403\b|unauthorized|forbidden|jwt|token/.test(p)) {
    likelyCause =
      /\b403\b|forbidden/.test(p)
        ? 'Role or ownership authorization check rejected the authenticated user.'
        : 'Missing, malformed, or expired `Authorization: Bearer <token>` header or mismatched JWT secret.'
    whyItHappens =
      /\b403\b|forbidden/.test(p)
        ? 'Even with a valid token, `authorizeRoles(...)` or project/team ownership checks (`uploadedBy`, accepted `teamMembers`, assigned `facultyGuide`) block users who do not own the resource.'
        : 'Protected endpoints reject requests without `Bearer <token>` or signed under a different `JWT_SECRET` across restarts.'
    targetedFix = [
      'Inspect `req.headers.authorization` and verify `Authorization: Bearer <token>` is attached on both JSON and `FormData` requests.',
      'Verify the signed-in user role and resource membership (`ownerId` / `teamMembers` / `facultyId`) match the route guard.',
      'Check `JWT_SECRET` consistency between token issuance (`/auth/login`) and `authenticate` middleware.',
    ]
    verifyStep = 'Decode the non-sensitive JWT payload claims (`role`, `id`, `exp`) or inspect auth middleware logs while re-issuing the request.'
  } else if (/cors|blocked by cors|access-control-allow-origin/.test(p)) {
    likelyCause = 'Backend CORS origin allowlist does not include the exact frontend origin (scheme + host + port).'
    whyItHappens =
      'Browsers block cross-origin responses (including preflight `OPTIONS`) when `Access-Control-Allow-Origin` omits `http://localhost:5173` or the deployed Netlify origin, or when `Authorization`/`Content-Type` headers are disallowed.'
    targetedFix = [
      'Verify `CLIENT_URL` / `CORS_ALLOWED_ORIGINS` includes the exact browser `window.location.origin` (no trailing slash).',
      'Ensure `OPTIONS` preflight requests respond with `200`/`204` before rate-limiters or auth middleware reject them.',
    ]
    verifyStep = 'Check the browser Network `OPTIONS` preflight headers for `Access-Control-Allow-Origin` matching your page origin.'
  } else if (/cannot read propert|undefined|null|typeerror|referenceerror/.test(p)) {
    likelyCause = 'Accessing a property or method on a value that is `undefined` or `null` (commonly before async data resolves or when API response shape differs).'
    whyItHappens =
      'UI components often render before API fetch completes, or backend service queries expect a nested field (`json.data.items` vs `json.items`) when zero records exist.'
    targetedFix = [
      'Log `typeof` / keys of the object immediately before the failing access line.',
      'Initialize state safely (e.g., `[]` for arrays), use optional chaining (`obj?.field ?? defaultValue`), and handle loading/empty states before mapping.',
    ]
    verifyStep = 'Test the component/handler with both an empty payload (`[]`/`null`) and a full payload.'
  } else if (/econnrefused|mongoservererror|connection refused|timeout|mongo/.test(p)) {
    likelyCause = 'Target database or backend service port is down, bound to a different interface, or using a mismatched URI.'
    whyItHappens =
      'Local MongoDB daemon is stopped, port `5000`/`27017` differs from `.env`, or Atlas IP allowlist / TLS parameters reject the connection.'
    targetedFix = [
      'Confirm the database/server process is listening on the expected port and check `/health` endpoint status.',
      'Verify `MONGODB_URI` / `VITE_API_BASE_URL` env names match without trailing spaces or invalid credentials.',
    ]
    verifyStep = 'Run health probe (`GET /health`) and confirm `database` reports connected before retrying the workflow.'
  } else if (/\bpython\b|streamlit|sklearn|pandas|valueerror|keyerror|shape|feature names/.test(p)) {
    likelyCause = 'Input feature columns, data types, or preprocessing scaler order do not match what the trained model expects.'
    whyItHappens =
      'Inference scripts fail when categorical encoding (OneHot/LabelEncoder), column ordering, or missing-value imputation differs from training.'
    targetedFix = [
      'Bundle preprocessing (`ColumnTransformer`/`Pipeline`) together with the model rather than encoding features manually in the UI.',
      'Print `df.columns` and `df.dtypes` right before `model.predict(df)` to spot mismatched column names or NaNs.',
    ]
    verifyStep = 'Run inference on a single known test row from your validation set and confirm output shape and probability range.'
  } else if (!info.hasErrorOrStackTrace && !info.hasCodeBlock && p.split(/\s+/).length <= 14) {
    return [
      `### Debugging Diagnosis${snapshot ? ` — ${snapshot.title}` : ''}`,
      '',
      `To pinpoint the exact root cause instead of guessing across **${stackText}**, share:`,
      '1. **Exact Error Text / Status Code** (browser console or backend terminal traceback)',
      '2. **Where It Happens** (component, API endpoint, or script action)',
      '3. **Relevant Snippet** (paste 10–30 lines around the failure)',
      '',
      focusMod
        ? `Meanwhile, if the bug is in **${focusMod.name}**, verify the input validation schema, auth role/ownership check, and null-safety before DB/state updates.`
        : 'Meanwhile, isolate whether the failure starts in the UI state, network payload (DevTools Network), API validation, or database layer.',
    ].join('\n')
  }

  return [
    `### Root-Cause Diagnosis${snapshot ? ` — ${snapshot.title}` : ''}`,
    '',
    `**1. Most Likely Cause:** ${likelyCause}`,
    '',
    `**2. Why It Happens:** ${whyItHappens}`,
    '',
    `**3. Targeted Fix Steps (${stackText}):**`,
    ...targetedFix.map((step, i) => `${i + 1}. ${step}`),
    '',
    `**4. How to Verify:** ${verifyStep}`,
  ].join('\n')
}

export function resolvePriorTopicFromHistory(
  history: IMessage[] = [],
  currentPrompt?: string
): string | undefined {
  const normalizedCurrent = (currentPrompt || '').trim()
  for (let i = history.length - 1; i >= 0; i--) {
    const msg = history[i]
    if (
      i === history.length - 1 &&
      msg.role === 'user' &&
      normalizedCurrent &&
      msg.content.trim() === normalizedCurrent
    ) {
      continue
    }
    if (msg.role === 'user') {
      const content = msg.content.toLowerCase()
      if (/\b(database|schema|mongodb|sql|table|collection)\b/.test(content)) return 'Database Design'
      if (/\b(api|endpoint|backend|route|controller|validation)\b/.test(content)) return 'API & Backend Architecture'
      if (/\b(frontend|react|ui|component|dashboard)\b/.test(content)) return 'Frontend UI & State'
      if (/\b(security|auth|jwt|rbac|privacy|xss|idor)\b/.test(content)) return 'Security & Authorization'
      if (/\b(test|testing|qa|playwright|unit|integration)\b/.test(content)) return 'Testing & Verification'
      if (/\b(performance|optimi|cache|index|latency)\b/.test(content)) return 'Performance Optimization'
      if (/\b(architecture|workflow|module|pipeline)\b/.test(content)) return 'System Architecture'
      if (/\b(debug|error|typeerror|404|403|401|500|cors|bug)\b/.test(content)) return 'Error Debugging'
    } else if (msg.role === 'assistant') {
      const heading = msg.content.split('\n')[0]?.toLowerCase() || ''
      if (heading.includes('database')) return 'Database Design'
      if (heading.includes('backend') || heading.includes('api')) return 'API & Backend Architecture'
      if (heading.includes('frontend')) return 'Frontend UI & State'
      if (heading.includes('security')) return 'Security & Authorization'
      if (heading.includes('testing')) return 'Testing & Verification'
      if (heading.includes('performance')) return 'Performance Optimization'
      if (heading.includes('architecture')) return 'System Architecture'
      if (heading.includes('debug') || heading.includes('diagnosis')) return 'Error Debugging'
    }
  }
  return undefined
}

export function generateProjectEngineeringGuidance(params: {
  userPrompt: string
  snapshot: AuthorizedProjectSnapshot | null
  history?: IMessage[]
  context?: Partial<IConversationContext>
  alreadyMatchedCategory?: QuestionCategory
}): { response: string; detectedTopic?: string } | null {
  const { userPrompt, snapshot, history = [], context = {} } = params
  const info = normalizeAcademicQuery(userPrompt)
  const inferredPrevTopic = context.lastTopicCovered || resolvePriorTopicFromHistory(history, userPrompt)
  const enrichedContext: Partial<IConversationContext> = {
    ...context,
    lastTopicCovered: inferredPrevTopic,
  }

  const category = classifyQuestionCategory(info, enrichedContext, snapshot)
  const unavailableReq = detectUnavailableSourceInspectionRequest(info, snapshot)
  const assumptions = detectIncorrectUserAssumptions(userPrompt, snapshot)

  const prefaces: string[] = []
  if (assumptions.length > 0) {
    prefaces.push(`> **Context Correction:** ${assumptions.join(' ')}`)
  }
  if (unavailableReq.needsDisclosure) {
    prefaces.push(
      `> **Honest Context Limit:** Direct repository source files (\`${unavailableReq.requestedArtifact}\`) and external GitHub code are not readable from here. Guidance below uses your verified project metadata; paste the code or README snippet directly if you want line-by-line review.`
    )
  }

  const joinWithPrefaces = (body: string) =>
    prefaces.length > 0 ? `${prefaces.join('\n\n')}\n\n${body}` : body

  // 1. Pasted Code Review
  if (category === 'CODE_EXPLANATION' && info.hasCodeBlock) {
    return {
      response: joinWithPrefaces(analyzePastedCodeSnippet(userPrompt, snapshot)),
      detectedTopic: 'Code Walkthrough',
    }
  }

  // 2. Unpasted File / Source Inspection Request when NO project is linked or ONLY metadata exists
  if (category === 'CODE_EXPLANATION' && unavailableReq.needsDisclosure) {
    const stackStr = snapshot?.techStack.length ? snapshot.techStack.join(', ') : 'not recorded'
    const modSummary = snapshot?.modulesDetail.length
      ? snapshot.modulesDetail
          .map((m) => `- **${m.name}**: ${m.description || 'Module registered without detailed implementation notes'}`)
          .join('\n')
      : '- No detailed module breakdown recorded in project metadata.'

    return {
      response: joinWithPrefaces(
        [
          `### Source Inspection Status${snapshot ? ` — ${snapshot.title}` : ''}`,
          '',
          `I cannot read \`${unavailableReq.requestedArtifact}\` directly because CampusProjectHub stores structured project metadata, workspace records, and uploaded reports — it does **not** clone or open live repository source files inside chat.`,
          '',
          snapshot
            ? `**What IS verified in your project record (Stack: \`${stackStr}\`):**\n${modSummary}`
            : `**How to get exact code-level help right now:**\n1. Paste the contents (or failing function) inside a \`\`\` code block.\n2. Tell me the error message or question about that code.`,
        ].join('\n')
      ),
      detectedTopic: 'Code Inspection Boundary',
    }
  }

  // 3. Debugging / Stack Trace
  if (category === 'ERROR_DEBUGGING') {
    return {
      response: joinWithPrefaces(buildCauseFirstDebugResponse(userPrompt, info, snapshot)),
      detectedTopic: 'Error Debugging',
    }
  }

  // If no snapshot and no general engineering category matched beyond generic, let ConversationalEngine handle idea discovery/CPH intro
  if (!snapshot) {
    return null
  }

  const stack = snapshot.techStack
  const stackStr = stack.length > 0 ? stack.join(', ') : 'Not recorded yet'
  const stackLower = stack.map((t) => t.toLowerCase())
  const usesMongo = stackLower.some((t) => t.includes('mongo'))
  const usesPython = stackLower.some((t) => /python|streamlit|flask|fastapi|django|sklearn|pytorch|tensorflow/.test(t))
  const usesReact = stackLower.some((t) => t.includes('react'))
  const focusModule = pickFocusModule(info.lower, snapshot)

  // Short concise path for simple factual questions (avoids long essays)
  if (info.isSimpleQuestion) {
    if (info.lower.includes('guide') || info.lower.includes('mentor')) {
      return {
        response: joinWithPrefaces(
          `Assigned faculty guide for **${snapshot.title}**: **${snapshot.facultyGuideName}** (${snapshot.department}).`
        ),
        detectedTopic: 'Project Metadata',
      }
    }
    if (info.lower.includes('demo') || info.lower.includes('github') || info.lower.includes('url')) {
      const demoStatus =
        snapshot.externalAttribution?.liveDemoStatus === 'UNAVAILABLE'
          ? `Unavailable${snapshot.externalAttribution.liveDemoNotes ? ` (${snapshot.externalAttribution.liveDemoNotes})` : ''}`
          : snapshot.liveUrl || 'Not recorded'
      return {
        response: joinWithPrefaces(
          `**${snapshot.title}** links:\n- **GitHub:** ${snapshot.githubUrl || 'Not recorded'}\n- **Live Demo:** ${demoStatus}`
        ),
        detectedTopic: 'Project Links',
      }
    }
    if (category === 'TECH_STACK_EXPLANATION') {
      return {
        response: joinWithPrefaces(
          `**${snapshot.title}** uses: **${stackStr}**.`
        ),
        detectedTopic: 'Technology Stack',
      }
    }
  }

  switch (category) {
    case 'PROJECT_OVERVIEW': {
      const modulesBlock =
        snapshot.modulesDetail.length > 0
          ? snapshot.modulesDetail
              .map((m) => `- **${m.name}:** ${m.description || 'Core functional unit'}`)
              .join('\n')
          : '- No module breakdown recorded yet.'
      const body = info.isSimpleQuestion
        ? `**${snapshot.title}** (${snapshot.department}, ${snapshot.academicYear}): ${
            snapshot.abstractSummary || snapshot.problemSummary || 'No abstract recorded.'
          }\n\n**Stack:** \`${stackStr}\` · **Status:** \`${snapshot.academicStatus}\``
        : [
            `### ${snapshot.title} — Technical Overview`,
            '',
            snapshot.abstractSummary ? `**Abstract:** ${snapshot.abstractSummary}` : '',
            snapshot.problemSummary && snapshot.problemSummary !== snapshot.abstractSummary
              ? `**Problem Statement:** ${snapshot.problemSummary}`
              : '',
            snapshot.proposedSolutionSummary
              ? `**Proposed Approach:** ${snapshot.proposedSolutionSummary}`
              : '',
            `**Technology Stack:** \`${stackStr}\``,
            `**Faculty Guide:** ${snapshot.facultyGuideName}${
              snapshot.externalAttribution?.isExternal
                ? ` · **Original Author:** ${snapshot.externalAttribution.originalAuthor} (${snapshot.externalAttribution.licenseName || 'License listed'})`
                : ''
            }`,
            '',
            `#### Modules (${snapshot.modulesDetail.length})`,
            modulesBlock,
            !snapshot.isPublicRepositoryDossier
              ? `\n**Workspace Progress:** ${snapshot.progress.overallProgressPercent}% (${snapshot.progress.completedTasks}/${snapshot.progress.totalTasks} tasks · Health: \`${snapshot.progress.health}\`)`
              : `\n*Scope Note: Published Repository Dossier (read-only showcase record; private team execution metrics are not part of public dossiers).*`,
          ]
            .filter(Boolean)
            .join('\n')
      return { response: joinWithPrefaces(body), detectedTopic: 'Project Overview' }
    }

    case 'PROBLEM_AND_OBJECTIVES': {
      const objLines =
        snapshot.objectives.length > 0
          ? snapshot.objectives.map((o, i) => `${i + 1}. ${o}`).join('\n')
          : '- No explicit objectives array recorded in this project entry.'
      const outcomeLines =
        snapshot.expectedOutcomes.length > 0
          ? `\n\n**Expected Outcomes (Verified):**\n${snapshot.expectedOutcomes.map((o) => `- ${o}`).join('\n')}`
          : ''
      return {
        response: joinWithPrefaces(
          [
            `### Problem Statement & Objectives — ${snapshot.title}`,
            '',
            `**Problem Addressed (Verified):** ${
              snapshot.problemSummary || snapshot.abstractSummary || 'Not explicitly recorded in workspace metadata.'
            }`,
            snapshot.existingSystemSummary ? `**Existing Baseline Gap:** ${snapshot.existingSystemSummary}` : '',
            snapshot.proposedSolutionSummary ? `**Proposed Solution:** ${snapshot.proposedSolutionSummary}` : '',
            '',
            '**Stated Objectives:**',
            objLines + outcomeLines,
          ]
            .filter(Boolean)
            .join('\n')
        ),
        detectedTopic: 'Problem & Objectives',
      }
    }

    case 'SYSTEM_ARCHITECTURE': {
      const modulesFlow =
        snapshot.modulesDetail.length > 0
          ? snapshot.modulesDetail
              .map(
                (m, idx) =>
                  `${idx + 1}. **${m.name}** — ${m.description || 'Handles domain processing & state updates'}${
                    m.features.length ? ` *(Key features: ${m.features.join(', ')})*` : ''
                  }`
              )
              .join('\n')
          : '1. Modules have not been decomposed into entries yet in project metadata.'
      const adrText =
        snapshot.engineeringDecisionsSummary.length > 0
          ? `\n\n**Verified Engineering Decisions (ADRs):**\n${snapshot.engineeringDecisionsSummary
              .map((d) => `- \`${d.decisionKey}\` **${d.title}**: ${d.selectedDecision}`)
              .join('\n')}`
          : ''

      return {
        response: joinWithPrefaces(
          [
            `### System Architecture & Workflow — ${snapshot.title}`,
            '',
            snapshot.architectureDescription
              ? `**Documented Architecture (Verified):** ${snapshot.architectureDescription}`
              : `**Architecture Note:** Detailed diagram narrative is not stored explicitly in metadata; architectural layers below combine your verified stack (\`${stackStr}\`) and registered modules.`,
            snapshot.methodologySummary ? `**Methodology:** ${snapshot.methodologySummary}` : '',
            '',
            '**Component / Module Flow:**',
            modulesFlow,
            '',
            '**Data & Control Boundaries to Keep Clean:**',
            usesPython && !usesReact
              ? '- Keep UI interaction (`Streamlit`/view layer) separate from preprocessing, model inference, and evaluation scripts so models can be tested outside the browser.'
              : `- Separate **Presentation UI** (${usesReact ? 'React components & typed API client' : stackStr}) -> **Validated API / Controller Layer** -> **Service / Business Logic** -> **Persistence** (${usesMongo ? 'MongoDB collections with indexes' : 'Database / artifacts'}).`,
          ].join('\n') + adrText
        ),
        detectedTopic: 'System Architecture',
      }
    }

    case 'DATABASE_DESIGN': {
      const docStatus = snapshot.hasDatabaseSchemaDocumented
        ? 'Partial schema/architecture notes appear in your project decisions or uploaded report excerpts.'
        : 'Exact field-level database schema is **not documented** inside the CampusProjectHub project record — structure below is a **recommended architecture** derived from your modules and stack, not inspected codebase code.'

      const entitySuggestions =
        snapshot.modulesDetail.length > 0
          ? snapshot.modulesDetail.slice(0, 4).map((m) => {
              const safeColl = m.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
              return `- **\`${safeColl}\` (${m.name}):** core entity storing \`id\`, \`projectId\`, status/state fields, actor reference, and timestamps (${m.description || 'supports module operations'}).`
            })
          : ['- **Users / Auth**', '- **Core Domain Records** (primary project entities)', '- **Audit / Activity Logs**']

      const dbGuidance = usesMongo
        ? [
            '- Model frequently co-read sub-items (e.g., module checklist/features) embedded cleanly; reference cross-entity collections (`projectId`, `userId`) by indexed string/ObjectId keys.',
            '- Add compound indexes aligned to your filter queries (e.g., `{ projectId: 1, status: 1 }`) and never store unhashed passwords or PII in public projections.',
          ]
        : usesPython && !usesMongo
        ? [
            '- If this project runs inference over tabular/CSV/trained model artifacts rather than multi-user accounts, clarify whether persistence uses SQLite/PostgreSQL or saved prediction/audit logs.',
            '- Separate immutable training datasets from user inference logs (`timestamp`, `inputSummary`, `prediction`, `confidence`).',
          ]
        : [
            '- Normalize core transactional entities (`3NF`) with foreign keys and `NOT NULL` / `CHECK` constraints, plus indexes on lookup & join columns.',
          ]

      return {
        response: joinWithPrefaces(
          [
            `### Database Design Guidance — ${snapshot.title}`,
            '',
            `> **Schema Source Clarity:** ${docStatus} (Stack: \`${stackStr}\`)`,
            '',
            '**Recommended Core Entities / Collections (Mapped to Your Modules):**',
            ...entitySuggestions,
            '',
            '**Schema & Indexing Practices:**',
            ...dbGuidance,
          ].join('\n')
        ),
        detectedTopic: 'Database Design',
      }
    }

    case 'API_AND_BACKEND': {
      return {
        response: joinWithPrefaces(
          [
            `### Backend & API Design (${focusModule.name}) — ${snapshot.title}`,
            '',
            `**Target Context:** **${focusModule.name}**${
              focusModule.description ? ` (${focusModule.description})` : ''
            } · Stack: \`${stackStr}\``,
            '',
            '**How to Structure Verification & Reliability at the API Layer:**',
            '1. **Schema Validation at Boundary:** Validate request params, query filters, and JSON bodies cleanly before entering service logic (return HTTP `400` with field-level details on malformed inputs).',
            '2. **Auth & Ownership Enforcement:** Run authentication middleware first (`401`), then verify team/guide/role authorization (`403`) on the specific resource ID (`projectId`).',
            '3. **Consistent Error Envelope & Status Codes:** Distinguish `400` (bad input), `401` (unauthenticated), `403` (unauthorized), `404` (missing record), `409` (conflict/duplicate), and `500`/`502` (unexpected internal/upstream failure) without leaking stack traces or secrets.',
            '4. **Contract Tests:** Cover happy path + invalid payload + cross-user `403` checks before marking tasks complete.',
          ].join('\n')
        ),
        detectedTopic: 'API & Backend Architecture',
      }
    }

    case 'FRONTEND_DESIGN': {
      const uiTech = usesPython && !usesReact ? 'Streamlit / Python UI' : usesReact ? 'React + TypeScript' : stackStr
      return {
        response: joinWithPrefaces(
          [
            `### Frontend Architecture & Error Handling (${focusModule.name}) — ${snapshot.title}`,
            '',
            `**Context:** Implementing/refining **${focusModule.name}** using \`${uiTech}\`.`,
            '',
            usesPython && !usesReact
              ? [
                  '**UI State & Reliability Pattern (Streamlit/Python UI):**',
                  '1. **Input Guarding:** Validate form inputs (bounds, missing selections, empty text) before invoking `predict()` and display actionable `st.warning` / `st.error` messages.',
                  '2. **Caching & Performance:** Use `@st.cache_resource` for model loading so interactions do not re-load heavy pickle/joblib weights on every rerun.',
                  '3. **Honest Inference Feedback:** Catch exceptions cleanly around prediction execution instead of crashing the Streamlit script trace onto the screen.',
                ].join('\n')
              : [
                  `**Frontend Resilience Pattern (${focusModule.name} in ${usesReact ? 'React' : 'UI'}):**`,
                  '1. **Four Explicit UI States:** Model every async fetch with **Loading** (skeleton/spinner), **Empty** (clear explanation), **Error** (human-readable message + Retry action without clearing user input), and **Success**.',
                  '2. **API Client Validation & Safe Parsing:** Check `res.ok`, parse backend `error.message` gracefully, and cancel stale requests on unmount or project switch using `AbortController`.',
                  '3. **Submission Protection:** Disable submit buttons while in-flight to prevent duplicate writes, and sync state from authoritative server responses rather than optimistic-only fakes.',
                ].join('\n'),
          ].join('\n')
        ),
        detectedTopic: 'Frontend UI & State',
      }
    }

    case 'INSTALLATION_AND_RUN': {
      const repoLine = snapshot.githubUrl
        ? `GitHub repository link recorded: \`${snapshot.githubUrl}\``
        : 'No GitHub URL is currently attached to this project record.'
      const commands = usesPython
        ? [
            '1. Clone the repository and create a virtual environment (`python -m venv .venv`).',
            '2. Activate `.venv` and install dependencies (`pip install -r requirements.txt` — confirm exact filename in repo root).',
            stackLower.some((t) => t.includes('streamlit'))
              ? '3. Run the Streamlit app (`streamlit run app.py` — replace `app.py` with your entrypoint filename).'
              : '3. Start the Python backend/app entrypoint (`python app.py` or `uvicorn main:app --reload`).',
          ]
        : [
            '1. Clone the repository and inspect root `package.json` (plus `backend/package.json` if separate workspace).',
            '2. Install dependencies (`npm install`) and copy `.env.example` to `.env` with local DB/port values.',
            '3. Start backend & frontend dev servers using the scripts defined in `package.json` (typically `npm run dev`).',
          ]

      return {
        response: joinWithPrefaces(
          [
            `### Local Setup & Execution Guide — ${snapshot.title}`,
            '',
            `> **Transparency Note:** ${repoLine}. Exact entry filenames, \`.env\` keys, and script names cannot be confirmed without reading the repo's \`README.md\` or manifest files.`,
            '',
            `**Standard Setup Flow for \`${stackStr}\`:**`,
            ...commands,
            snapshot.externalAttribution?.liveDemoStatus === 'UNAVAILABLE'
              ? `\n**Demo Note:** Remote live demo is marked unavailable${snapshot.externalAttribution.liveDemoNotes ? ` (${snapshot.externalAttribution.liveDemoNotes})` : ''}, so local execution is the recommended verification path.`
              : '',
          ]
            .filter(Boolean)
            .join('\n')
        ),
        detectedTopic: 'Installation & Execution',
      }
    }

    case 'TESTING_AND_VALIDATION': {
      const gapNote =
        !snapshot.isPublicRepositoryDossier &&
        snapshot.requirementGaps.some((g) => g.toLowerCase().includes('testing'))
          ? `\n> **Workspace Gap Alert:** Multiple tasks exist, but no dedicated testing/QA task was detected in your board yet.`
          : ''
      return {
        response: joinWithPrefaces(
          [
            `### Testing & Validation Strategy — ${snapshot.title}`,
            gapNote,
            `**Focus Area:** **${focusModule.name}** (\`${stackStr}\`)`,
            '',
            '**1. Unit & Validation Checks (Core Logic):**',
            '- Test boundary inputs (empty fields, out-of-range numbers, malformed IDs, invalid enums) to verify explicit rejection instead of unhandled crashes.',
            '**2. API / Integration & Security Checks:**',
            '- Assert happy path persistence (`200`/`201`) plus unauthorized (`401`) and cross-user/cross-role (`403`) checks if auth/RBAC applies.',
            usesPython && !usesReact
              ? '**3. Model & Inference Evaluation:**\n- Verify train/test split metrics cleanly without data leakage, test unexpected category inputs, and ensure deterministic preprocessing alignment.'
              : '**3. End-to-End UI Workflow:**\n- Verify form validation errors, loading/retry states, persistence across browser refresh, and mobile responsiveness.',
          ]
            .filter(Boolean)
            .join('\n')
        ),
        detectedTopic: 'Testing & Verification',
      }
    }

    case 'PERFORMANCE_OPTIMIZATION': {
      const optBullets = usesPython && !usesReact
        ? [
            '1. **Cache Heavy Artifacts:** Decorate model/vectorizer loading with `@st.cache_resource` (and preprocessed datasets with `@st.cache_data`) so reruns take milliseconds.',
            '2. **Vectorize Data Transforms:** Replace Python row-by-row loops with vectorized `pandas`/`numpy` operations.',
            '3. **Measure First:** Time data loading vs inference separately before optimizing blindly.',
          ]
        : [
            '1. **Eliminate Unbounded Queries:** Add pagination (`page`/`limit`), field projections, and database indexes on filter keys (`projectId`, `status`, timestamps).',
            '2. **Batch Independent Async Calls:** Replace sequential `await` loops with `Promise.all(...)` on independent lookups.',
            '3. **Frontend Rendering & Caching:** Avoid redundant re-fetches on tab switches and lazy-load heavy secondary visualizations.',
          ]
      return {
        response: joinWithPrefaces(
          [
            `### Performance Optimization — ${snapshot.title}`,
            '',
            `**Target Stack:** \`${stackStr}\` (Module: **${focusModule.name}**)`,
            '',
            ...optBullets,
          ].join('\n')
        ),
        detectedTopic: 'Performance Optimization',
      }
    }

    case 'SECURITY_IMPROVEMENT': {
      const secBullets = usesPython && !usesReact
        ? [
            '1. **Sanitize File & Text Inputs:** Enforce file size/extension allowlists and neutralize formula injection (`=`, `+`, `-`, `@`) on CSV exports.',
            '2. **Secret Hygiene:** Keep API keys/DB strings exclusively in backend `.env` or environment secrets — never hardcoded in scripts or frontend.',
            '3. **Dependency & Model Artifact Safety:** Pin tested versions in `requirements.txt` and never deserialize untrusted uploaded pickle files.',
          ]
        : [
            '1. **Server-Side RBAC & Ownership Enforcement:** Enforce `401`/`403` guards at the route & service layer on every read/write — UI role checks alone can be bypassed.',
            '2. **Strict Schema Validation & Sanitization:** Validate payload types, lengths, and `https://` URLs with strict schema validators (`Zod`); sanitize PII (`email`, `USN`, phone) from external AI/public responses.',
            '3. **Auth, Secrets & Rate Limiting:** Hash passwords cleanly (`bcrypt`), protect auth/AI endpoints with rate limiters, and verify CORS origins strictly.',
          ]
      return {
        response: joinWithPrefaces(
          [
            `### Security Hardening — ${snapshot.title}`,
            '',
            `**Stack & Risk Surface:** \`${stackStr}\``,
            '',
            ...secBullets,
          ].join('\n')
        ),
        detectedTopic: 'Security & Authorization',
      }
    }

    case 'TECH_STACK_EXPLANATION': {
      const lims =
        snapshot.limitations.length > 0
          ? `\n\n**Documented Limitations / Trade-Offs (Verified):**\n${snapshot.limitations.map((l) => `- ${l}`).join('\n')}`
          : ''
      return {
        response: joinWithPrefaces(
          [
            `### Technology Stack Rationale — ${snapshot.title}`,
            '',
            `**Recorded Stack:** \`${stackStr}\``,
            snapshot.proposedSolutionSummary ? `**Role in Solution:** ${snapshot.proposedSolutionSummary}` : '',
            '',
            '**Engineering Trade-Offs:**',
            '- Choose tools your whole team can debug end-to-end under semester deadlines rather than chasing trendy extra services.',
            usesPython && !usesReact
              ? '- Python + ML/Streamlit enables fast interactive prototyping from notebook to UI, at the trade-off of limited complex multi-role workflow control compared to a separate React + REST API backend.'
              : '- Separating UI, typed API validation, and database indexing improves maintainability and testability across teammates, provided API contracts stay synchronized.',
          ]
            .filter(Boolean)
            .join('\n') + lims
        ),
        detectedTopic: 'Technology Stack',
      }
    }

    case 'FEATURE_RECOMMENDATIONS': {
      const existingLower = snapshot.features.map((f) => f.toLowerCase())
      const futureBlock =
        snapshot.futureEnhancements.length > 0
          ? snapshot.futureEnhancements.map((f, i) => `${i + 1}. **${f}** *(from documented roadmap)*`).join('\n')
          : ''
      const suggestions: string[] = []
      if (snapshot.challenges.length > 0) {
        suggestions.push(
          `**Address Recorded Challenge Directly:** Turn "${snapshot.challenges[0]}" into a verifiable automated check or UI safeguard.`
        )
      }
      if (!existingLower.some((f) => f.includes('export') || f.includes('report'))) {
        suggestions.push('**Verified Export / Audit Trail:** Generate clean downloadable summaries with timestamps and reproducible inputs.')
      }
      suggestions.push(
        '**Automated Edge-Case & Evaluation Suite:** Add repeatable test assertions covering boundary inputs and failure states (high value during faculty viva).'
      )
      return {
        response: joinWithPrefaces(
          [
            `### Meaningful Improvements & Extensions — ${snapshot.title}`,
            '',
            snapshot.features.length > 0
              ? `**Already Recorded Features:** ${snapshot.features.slice(0, 6).join(', ')}`
              : '',
            '',
            futureBlock ? `**Documented Future Directions:**\n${futureBlock}\n` : '',
            '**High-Value Engineering Additions (Avoiding Bloat):**',
            ...suggestions.map((s, idx) => `${idx + 1}. ${s}`),
          ]
            .filter(Boolean)
            .join('\n')
        ),
        detectedTopic: 'Feature Recommendations',
      }
    }

    case 'DOCUMENTATION_PREP': {
      return {
        response: joinWithPrefaces(
          [
            `### Documentation & Report Outline — ${snapshot.title}`,
            '',
            'Grounded strictly in your recorded project data (replace unrecorded metrics with actual measured results rather than estimates):',
            `- **1. Abstract:** ${snapshot.abstractSummary || snapshot.problemSummary || '[Needs abstract narrative]'}`,
            `- **2. Problem Statement:** ${snapshot.problemSummary || '[Needs formal problem framing]'}`,
            `- **3. Objectives (${snapshot.objectives.length}):** ${snapshot.objectives.join('; ') || '[List 3–4 measurable goals]'}`,
            `- **4. Architecture & Modules (${snapshot.modulesDetail.length}):** ${snapshot.modulesDetail.map((m) => m.name).join(', ') || '[List core modules]'}`,
            `- **5. Tech Stack:** ${stackStr}`,
            `- **6. Limitations & Future Scope:** ${snapshot.limitations.join('; ') || 'Document genuine technical constraints & evaluation boundaries transparently.'}`,
          ].join('\n')
        ),
        detectedTopic: 'Documentation Preparation',
      }
    }

    case 'VIVA_AND_PRESENTATION': {
      const qs = [
        `1. **Problem Validity:** *"Why was **${snapshot.title}** needed over existing workflows?"*\n   - Anchor on: ${snapshot.problemSummary || snapshot.abstractSummary || 'your core domain bottleneck'}.`,
        `2. **Stack Justification:** *"Why did you pick **${stackStr}** instead of simpler or alternative tools?"*\n   - Explain data/model needs, team fluency, and maintainability trade-offs.`,
        `3. **Core Module Walk-Through:** *"Walk us through **${focusModule.name}** end-to-end when an invalid input arrives."*\n   - Trace input validation -> core logic/DB -> error recovery.`,
        `4. **Limitations & Honesty:** *"Where can your current system fail or mispredict?"*\n   - Cite genuine constraints (${snapshot.limitations[0] || snapshot.challenges[0] || 'edge-case bounds, data quality, and latency limits'}).`,
        `5. **Testing Evidence:** *"How did you verify correctness beyond manual clicking?"*\n   - Present concrete test cases, validation metrics, and security/permission boundaries.`,
      ]
      return {
        response: joinWithPrefaces(
          [
            `### Viva & Defense Preparation — ${snapshot.title}`,
            '',
            '**High-Probability Examiner Questions & Structured Angles:**',
            ...qs,
          ].join('\n\n')
        ),
        detectedTopic: 'Viva Preparation',
      }
    }

    case 'PROJECT_COMPARISON': {
      if (/\b(trello|jira|whatsapp|google drive)\b/.test(info.lower)) {
        return null // Allow ConversationalEngine's specific tool comparison table when comparing CPH to commercial tools
      }
      return {
        response: joinWithPrefaces(
          [
            `### Comparative Design Analysis — ${snapshot.title}`,
            '',
            `Evaluating **"${sanitizeForExternalAI(userPrompt).slice(0, 100)}"** against your recorded project context (\`${stackStr}\`):`,
            '',
            `| Criterion | Current Choice (\`${stackStr}\`) | Alternative Option |`,
            `| :--- | :--- | :--- |`,
            `| **Alignment With Scope** | Already aligned to **${snapshot.title}** modules (${snapshot.moduleNames.slice(0, 3).join(', ') || 'core workflow'}) | Adds migration/learning overhead unless solving a blocking limitation |`,
            `| **Verification & Team Fit** | Preserves existing interfaces and schedule momentum | Requires rewriting contracts, validation, and deployment config |`,
            '',
            'Keep existing stack choices unless an actual bottleneck (concurrency, relational ACID joins, or latency) forces a change.',
          ].join('\n')
        ),
        detectedTopic: 'Technical Comparison',
      }
    }

    case 'GENERAL':
    case 'WORKSPACE_EXECUTION':
    default: {
      // Let specific workspace execution handlers in buildProjectAwareMockMentorResponse handle PROGRESS/RISKS/TEAM/DECISIONS/RESOURCES/INCONSISTENCIES/NEXT_STEPS cleanly
      if (category === 'WORKSPACE_EXECUTION') {
        return null
      }
      const prevNote = inferredPrevTopic ? ` (building on **${inferredPrevTopic}**)` : ''
      const moduleRef = snapshot.modulesDetail[0]
        ? `**${snapshot.modulesDetail[0].name}** (${snapshot.modulesDetail[0].description || 'core workflow'})`
        : 'your core module flow'
      return {
        response: joinWithPrefaces(
          [
            `### Engineering Guidance — ${snapshot.title}${prevNote}`,
            '',
            `Addressing **"${sanitizeForExternalAI(userPrompt).slice(0, 110)}"** with your recorded stack (\`${stackStr}\`) and ${moduleRef}:`,
            '',
            snapshot.problemSummary ? `- **Problem Alignment:** Keep changes tied directly to solving "${snapshot.problemSummary.slice(0, 160)}".` : '',
            `- **Practical Implementation:** Validate inputs cleanly at the boundary, keep business logic separate from UI state, and log clear actionable errors.`,
            snapshot.requirementGaps[0] ? `- **Workspace Alert:** ${snapshot.requirementGaps[0]}` : '',
          ]
            .filter(Boolean)
            .join('\n')
        ),
        detectedTopic: inferredPrevTopic || 'Engineering Guidance',
      }
    }
  }
}
