import type { AuthorizedProjectSnapshot } from '../project-context.mentor.js'
import type { IConversationContext } from './context.types.js'

export type QuestionCategory =
  | 'PROJECT_OVERVIEW'
  | 'PROBLEM_AND_OBJECTIVES'
  | 'SYSTEM_ARCHITECTURE'
  | 'TECH_STACK_EXPLANATION'
  | 'CODE_EXPLANATION'
  | 'DATABASE_DESIGN'
  | 'API_AND_BACKEND'
  | 'FRONTEND_DESIGN'
  | 'INSTALLATION_AND_RUN'
  | 'ERROR_DEBUGGING'
  | 'TESTING_AND_VALIDATION'
  | 'PERFORMANCE_OPTIMIZATION'
  | 'SECURITY_IMPROVEMENT'
  | 'FEATURE_RECOMMENDATIONS'
  | 'PROJECT_COMPARISON'
  | 'DOCUMENTATION_PREP'
  | 'VIVA_AND_PRESENTATION'
  | 'WORKSPACE_EXECUTION'
  | 'UNAVAILABLE_INFO_CHECK'
  | 'GENERAL'

export type ResponseVerbosity = 'concise' | 'structured'

export interface NormalizedQueryInfo {
  raw: string
  normalized: string
  lower: string
  hasCodeBlock: boolean
  codeSnippets: string[]
  hasErrorOrStackTrace: boolean
  looksLikeQuestionOrInstruction: boolean
  isShortFollowUp: boolean
  isSimpleQuestion: boolean
  verbosity: ResponseVerbosity
}

const TYPO_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\barch[ie]*t[aeu]*c[tu]*r[ey]*\b/gi, 'architecture'],
  [/\barcitecture\b/gi, 'architecture'],
  [/\bdatab[ae]*s[ey]*\b/gi, 'database'],
  [/\bdatbase\b/gi, 'database'],
  [/\bdb\s+design\b/gi, 'database design'],
  [/\bdb\s+schema\b/gi, 'database schema'],
  [/\bauth[aei]*n[t]?[ie]*c[ao]*t[ie]*o?n\b/gi, 'authentication'],
  [/\bauthetication\b/gi, 'authentication'],
  [/\bexpla[ie]+n[e]?\b/gi, 'explain'],
  [/\bexplane\b/gi, 'explain'],
  [/\bexpalin\b/gi, 'explain'],
  [/\bsummar[ie]+z[e]?\b/gi, 'summarize'],
  [/\bsumarise\b/gi, 'summarize'],
  [/\bimprov[ea]*m[ae]*nts?\b/gi, 'improvements'],
  [/\bperf[ao]*rm[ae]*nc[ey]?\b/gi, 'performance'],
  [/\bsec[ru]+i?t[yi]+\b/gi, 'security'],
  [/\bdebg+u?g?\b/gi, 'debug'],
  [/\bdebugg(?:ing)?\b/gi, 'debugging'],
  [/\binst[ao]+l+[ae]*t[io]*n\b/gi, 'installation'],
  [/\bdoc[uo]*m[ae]*nt[ae]*t[io]*n\b/gi, 'documentation'],
  [/\brec+[ao]*m+[ae]*nd(?:ations?|ed)?\b/gi, 'recommend'],
  [/\bprobl[ae]*ms?\b/gi, 'problem'],
  [/\bobje?ct[ie]+v[ae]*s?\b/gi, 'objectives'],
  [/\btech[no]*l[ao]*g(?:y|ies)\b/gi, 'technology'],
  [/\bfron[te]*nd\b/gi, 'frontend'],
  [/\bback[en]*d\b/gi, 'backend'],
  [/\bmod[uo]*l[ae]*s?\b/gi, 'modules'],
  [/\berr+o*r+s?\b/gi, 'error'],
  [/\bviva+a?\b/gi, 'viva'],
  [/\boptim[ie]+z[ae]*t[io]*n\b/gi, 'optimization'],
  [/\bvalid[ae]*t[io]*n\b/gi, 'validation'],
  [/\bcomp[ae]+r[ae]*s[io]*n\b/gi, 'comparison'],
  [/\bdepl[ao]+ym[ae]*nt\b/gi, 'deployment'],
  [/\bschem[ae]+\b/gi, 'schema'],
]

export function normalizeAcademicQuery(rawPrompt: string): NormalizedQueryInfo {
  const raw = (rawPrompt || '').trim()
  const codeSnippets: string[] = []
  const fencedRegex = /```[\s\S]*?```/g
  let m: RegExpExecArray | null
  while ((m = fencedRegex.exec(raw)) !== null) {
    codeSnippets.push(m[0])
  }

  const inlineCodeLike =
    codeSnippets.length > 0 ||
    /\b(function\s+\w+|const\s+\w+\s*=|import\s+.*from|export\s+(?:async\s+)?function|router\.(?:get|post|put|patch|delete)|app\.(?:use|get|post)|select\s+.*from|create\s+table|def\s+\w+\(|class\s+\w+\s*[\{:()])/i.test(
      raw
    )

  let cleaned = raw
  for (const [pattern, replacement] of TYPO_REPLACEMENTS) {
    cleaned = cleaned.replace(pattern, replacement)
  }
  const normalized = cleaned.replace(/\s+/g, ' ').trim()
  const lower = normalized.toLowerCase()

  const hasErrorOrStackTrace =
    /\b(typeerror|referenceerror|syntaxerror|rangeerror|validationerror|castError|econnrefused|enotfound|etimedout|cors|unhandledrejection|cannot read propert|is not a function|is not defined|failed to fetch|network error|stack trace|traceback|exception|401 unauthorized|403 forbidden|404 not found|500 internal|status 4\d\d|status 5\d\d|http 4\d\d|http 5\d\d|not working|keeps failing|crashing|broken|bug)\b/i.test(
      normalized
    )

  const looksLikeQuestionOrInstruction =
    inlineCodeLike ||
    hasErrorOrStackTrace ||
    lower.includes('?') ||
    /^(what|how|why|when|where|who|which|can|could|should|would|is|are|do|does|did|explain|summarize|compare|debug|fix|optimize|test|secure|design|review|list|show|help|give|tell|write|check|verify)\b/i.test(
      lower
    ) ||
    /\b(explain|how to|how do|how should|why is|why does|what is|what are|debug|fix|error|viva|database|schema|architecture|api|endpoint|frontend|backend|security|performance|testing|install|setup|run locally|readme|source code)\b/i.test(
      lower
    )

  const wordCount = normalized.split(/\s+/).filter(Boolean).length
  const isShortFollowUp =
    wordCount <= 8 &&
    (/\b(what about|how about|and what|and how|why|simplify|simpler|shorter|example|for that|that module|step \d|that error|its|it)\b/i.test(
      lower
    ) ||
      /^(why|how|example|more details?|clarify|elaborate)\??$/i.test(lower))

  const wantsConcise =
    /\b(in short|briefly|concise|quick answer|one sentence|short answer|tl;dr|tldr)\b/i.test(lower) ||
    (wordCount <= 10 &&
      /^(what (?:tech|stack|is the (?:title|guide|status|deadline|demo))|who is|is (?:the )?(?:live )?demo|does it (?:have|use)|how many|when is)\b/i.test(
        lower
      ))

  const isSimpleQuestion = wantsConcise

  return {
    raw,
    normalized,
    lower,
    hasCodeBlock: inlineCodeLike,
    codeSnippets,
    hasErrorOrStackTrace,
    looksLikeQuestionOrInstruction,
    isShortFollowUp,
    isSimpleQuestion,
    verbosity: wantsConcise ? 'concise' : 'structured',
  }
}

const NON_FILE_FRAMEWORK_TOKENS = new Set([
  'node.js',
  'react.js',
  'vue.js',
  'vuejs',
  'next.js',
  'nextjs',
  'nuxt.js',
  'nest.js',
  'express.js',
  'three.js',
  'd3.js',
  'chart.js',
  'alpine.js',
  'angular.js',
  'p5.js',
  'socket.io',
])

export function extractReferencedCodeFile(rawPrompt: string): string | null {
  const matches = rawPrompt.match(/\b([\w./-]+\.(?:tsx?|jsx?|py|java|cpp|sql|json|md|yml|yaml|txt))\b/gi)
  if (!matches) return null
  for (const candidate of matches) {
    if (NON_FILE_FRAMEWORK_TOKENS.has(candidate.toLowerCase())) continue
    return candidate
  }
  return null
}

export function classifyQuestionCategory(
  info: NormalizedQueryInfo,
  context: Partial<IConversationContext>,
  snapshot: AuthorizedProjectSnapshot | null
): QuestionCategory {
  const p = info.lower

  // Debugging & error traces take priority when concrete error signals exist
  if (
    info.hasErrorOrStackTrace ||
    /\b(debug|bug|stack trace|troubleshoot|root cause|why (?:is|does) .* fail|failing test|crash|not working)\b/.test(p)
  ) {
    return 'ERROR_DEBUGGING'
  }

  // Code explanation (either pasted snippet or request about a specific source file/function)
  const referencedFile = extractReferencedCodeFile(info.raw)
  if (
    info.hasCodeBlock ||
    Boolean(referencedFile) ||
    /\b(explain (?:this|the|my)?\s*code|walk through (?:this|the) (?:code|function|snippet)|what does this (?:code|function|line) do|line by line|code review|inspect (?:the )?(?:source )?(?:code|file|repo)|read (?:the )?(?:source )?(?:code|readme|files?))\b/.test(
      p
    )
  ) {
    return 'CODE_EXPLANATION'
  }

  // Workspace execution checks (tasks, progress, risks, next steps, team, decisions, inconsistencies)
  if (
    /\b(review (?:my|our) development progress|review (?:my|our) progress|project progress|development progress|identify project risks|blockers in (?:my|our) project|recommend the next development steps|next development steps|inconsistenc(?:y|ies)|requirements? vs implementation|team members? and responsibilities|who is assigned|engineering decisions?|adrs?|decision history|weekly reports?|continuity evidence)\b/.test(
      p
    )
  ) {
    return 'WORKSPACE_EXECUTION'
  }

  if (
    /\b(viva|presentation|examiner|defense|defence|panel questions?|demo script|ppt slides?)\b/.test(p)
  ) {
    return 'VIVA_AND_PRESENTATION'
  }

  if (
    /\b(install|installation|setup|set up|run locally|how to run|how do i run|start (?:the )?(?:app|server|project)|environment variables?|\.env|requirements\.txt|package\.json|npm run|pip install|streamlit run)\b/.test(
      p
    )
  ) {
    return 'INSTALLATION_AND_RUN'
  }

  if (
    /\b(database|schema|collections?|tables?|mongodb|mongoose|postgres|mysql|sqlite|sql|er diagram|entity|indexes?|foreign key|data model)\b/.test(
      p
    )
  ) {
    return 'DATABASE_DESIGN'
  }

  if (
    /\b(security|rbac|authorization|authentication|jwt|token|xss|csrf|injection|idor|sanitize|rate limit|password|privacy|pii|vulnerability|vulnerabilities)\b/.test(
      p
    )
  ) {
    return 'SECURITY_IMPROVEMENT'
  }

  if (
    /\b(performance|optimize|optimization|slow|latency|caching|cache|pagination|scalability|bottleneck|bundle size|memory leak|n\+1)\b/.test(
      p
    )
  ) {
    return 'PERFORMANCE_OPTIMIZATION'
  }

  if (
    /\b(test|tests|testing|unit test|integration test|e2e|playwright|qa|validation|edge cases?|test plan|verify|verification)\b/.test(
      p
    )
  ) {
    return 'TESTING_AND_VALIDATION'
  }

  if (
    /\b(api|endpoints?|routes?|controllers?|middleware|backend|server|rest|graphql|webhook|request|response|sse|streaming)\b/.test(
      p
    )
  ) {
    return 'API_AND_BACKEND'
  }

  if (
    /\b(frontend|ui|ux|react|component|components|page|routing|state management|form|forms|responsive|tailwind|css|loading state)\b/.test(
      p
    )
  ) {
    return 'FRONTEND_DESIGN'
  }

  if (
    /\b(architecture|system design|workflow|data flow|pipeline|how modules? connect|how does (?:this|the) (?:system|project|app) work|modules? breakdown)\b/.test(
      p
    )
  ) {
    return 'SYSTEM_ARCHITECTURE'
  }

  if (
    /\b(why (?:did|do|use)|tech stack|technology stack|technologies|frameworks?|libraries|tools used|python|scikit|flask|express|typescript|vite)\b/.test(
      p
    )
  ) {
    return 'TECH_STACK_EXPLANATION'
  }

  if (
    /\b(problem statement|objectives?|goals?|existing system|proposed solution|proposed system|why build|purpose of (?:this|our))\b/.test(
      p
    )
  ) {
    return 'PROBLEM_AND_OBJECTIVES'
  }

  if (
    /\b(overview|summarize|summary|abstract|about this project|what is this project|introduce (?:this|our) project)\b/.test(
      p
    )
  ) {
    return 'PROJECT_OVERVIEW'
  }

  if (
    /\b(recommend|suggest|what features|improvements?|extensions?|enhance|future scope|what else can (?:i|we) add)\b/.test(
      p
    )
  ) {
    return 'FEATURE_RECOMMENDATIONS'
  }

  if (
    /\b(compare|comparison|versus|\bvs\b|difference between|alternative to|better than)\b/.test(p)
  ) {
    return 'PROJECT_COMPARISON'
  }

  if (
    /\b(documentation|report|ieee|srs|proposal|methodology section|abstract writing)\b/.test(p)
  ) {
    return 'DOCUMENTATION_PREP'
  }

  if (snapshot && context.lastTopicCovered && info.isShortFollowUp) {
    const prev = context.lastTopicCovered.toLowerCase()
    if (prev.includes('database')) return 'DATABASE_DESIGN'
    if (prev.includes('api') || prev.includes('backend')) return 'API_AND_BACKEND'
    if (prev.includes('frontend')) return 'FRONTEND_DESIGN'
    if (prev.includes('security')) return 'SECURITY_IMPROVEMENT'
    if (prev.includes('test')) return 'TESTING_AND_VALIDATION'
    if (prev.includes('performance')) return 'PERFORMANCE_OPTIMIZATION'
    if (prev.includes('architecture')) return 'SYSTEM_ARCHITECTURE'
    if (prev.includes('debug')) return 'ERROR_DEBUGGING'
  }

  return 'GENERAL'
}

export function detectUnavailableSourceInspectionRequest(
  info: NormalizedQueryInfo,
  snapshot: AuthorizedProjectSnapshot | null
): {
  needsDisclosure: boolean
  requestedArtifact: string | null
} {
  if (info.hasCodeBlock) {
    return { needsDisclosure: false, requestedArtifact: null }
  }

  const p = info.lower
  const fileMatch = extractReferencedCodeFile(info.raw)
  const asksRepoFiles =
    Boolean(fileMatch) ||
    /\b(inspect (?:my|our|the) (?:code|codebase|files?|repo|repository)|read (?:the )?(?:readme|source code|files?)|which line|exact line|inside (?:the )?controller|look at my code|check my github code)\b/.test(
      p
    )

  if (!asksRepoFiles) {
    return { needsDisclosure: false, requestedArtifact: null }
  }

  if (snapshot?.hasReadableSourceCode) {
    return { needsDisclosure: false, requestedArtifact: null }
  }

  return {
    needsDisclosure: true,
    requestedArtifact: fileMatch || (p.includes('readme') ? 'README.md' : 'repository source files'),
  }
}

export function detectIncorrectUserAssumptions(
  rawPrompt: string,
  snapshot: AuthorizedProjectSnapshot | null
): string[] {
  if (!snapshot) return []
  const p = rawPrompt.toLowerCase()
  const stackLower = snapshot.techStack.map((t) => t.toLowerCase())
  const correctionNotes: string[] = []

  // Check database mismatch assumptions
  const usesMongo = stackLower.some((t) => t.includes('mongo'))
  const usesSql = stackLower.some((t) => /mysql|postgres|sqlite|sql/.test(t))
  if (usesMongo && !usesSql && /\b(mysql|postgresql|postgres|sqlite|foreign keys?|sql joins?|relational tables?)\b/.test(p)) {
    correctionNotes.push(
      `Your project **${snapshot.title}** specifies **MongoDB** in its recorded stack (${snapshot.techStack.join(', ')}), rather than a SQL/relational database with foreign keys.`
    )
  } else if (usesSql && !usesMongo && /\b(mongodb|mongoose|nosql collections?)\b/.test(p)) {
    correctionNotes.push(
      `Your project **${snapshot.title}** specifies relational/SQL tooling in its recorded stack (${snapshot.techStack.join(', ')}), rather than MongoDB.`
    )
  }

  // Check frontend mismatch assumptions
  const usesReact = stackLower.some((t) => t.includes('react'))
  const usesStreamlit = stackLower.some((t) => t.includes('streamlit'))
  if (usesReact && /\b(angular|vue\.js|vuejs|svelte)\b/.test(p) && !/\bvs\b|compare|instead of/i.test(p)) {
    correctionNotes.push(
      `Recorded stack check: **${snapshot.title}** uses **React**, not ${p.includes('angular') ? 'Angular' : p.includes('svelte') ? 'Svelte' : 'Vue'}.`
    )
  } else if (usesStreamlit && /\b(react|next\.js|angular|vue)\b/.test(p) && !/\bvs\b|compare|migrate|replace|instead of/i.test(p)) {
    correctionNotes.push(
      `Recorded stack check: **${snapshot.title}** uses **Streamlit** (${snapshot.techStack.join(', ')}), rather than a React/Node frontend.`
    )
  }

  // Check live demo unavailable assumption
  if (
    snapshot.externalAttribution?.liveDemoStatus === 'UNAVAILABLE' &&
    /\b(open (?:the )?live demo|test (?:the )?deployed url|use (?:the )?live link|why is live demo working)\b/.test(p)
  ) {
    correctionNotes.push(
      `Verified deployment check: the external live demo for **${snapshot.title}** is marked **Unavailable**${
        snapshot.externalAttribution.liveDemoNotes ? ` (${snapshot.externalAttribution.liveDemoNotes})` : ''
      }, so you should run or inspect it locally using the GitHub repository instead of relying on a live URL.`
    )
  }

  // Check false completion assumption
  if (
    !snapshot.isPublicRepositoryDossier &&
    snapshot.progress.totalTasks > 0 &&
    snapshot.progress.completedTasks === 0 &&
    /\b(since all tasks are done|everything is completed|now that testing is finished)\b/.test(p)
  ) {
    correctionNotes.push(
      `Verified workspace check: **0 of ${snapshot.progress.totalTasks}** workspace tasks are marked \`COMPLETED\` right now (${snapshot.progress.overallProgressPercent}% overall progress).`
    )
  }

  return correctionNotes
}
