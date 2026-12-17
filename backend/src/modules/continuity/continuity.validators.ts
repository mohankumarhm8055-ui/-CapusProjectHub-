import { validateExternalUrlSyntax } from '../intelligence/ssrfSafeVerifier.js'
import type {
  IHonestReproductionReport,
  IReproductionChallenge,
  IReproductionStepEntry,
  ModificationOutcome,
  ProvenanceTag,
  ReproductionOutcome,
  ReproductionStepCategory,
} from './continuity.types.js'

/**
 * Domain error carrying an HTTP-compatible status code and machine-readable error code.
 */
export class ContinuityDomainError extends Error {
  public readonly statusCode: number
  public readonly code: string

  constructor(message: string, statusCode = 400, code = 'CONTINUITY_VALIDATION_ERROR') {
    super(message)
    this.name = 'ContinuityDomainError'
    this.statusCode = statusCode
    this.code = code
  }
}

export class ContinuityAccessError extends ContinuityDomainError {
  constructor(message: string, code = 'CONTINUITY_FORBIDDEN') {
    super(message, 403, code)
    this.name = 'ContinuityAccessError'
  }
}

export class ContinuityConflictError extends ContinuityDomainError {
  constructor(message: string, code = 'CONTINUITY_CONFLICT') {
    super(message, 409, code)
    this.name = 'ContinuityConflictError'
  }
}

const VALID_ENV_KEY_REGEX = /^[A-Z][A-Z0-9_]{1,63}$/
const SECRET_VALUE_SUBSTRINGS = [
  '=',
  '://',
  'http:',
  'https:',
  'javascript:',
  'data:',
  '-----begin',
  'bearer ',
]
const SECRET_VALUE_PREFIXES = ['sk-', 'sk_', 'pk_', 'ghp_', 'gho_', 'glpat-', 'xox']

function containsForbiddenSecretPattern(candidate: string): boolean {
  const lower = candidate.toLowerCase()
  if (SECRET_VALUE_SUBSTRINGS.some((sub) => lower.includes(sub))) return true
  if (SECRET_VALUE_PREFIXES.some((prefix) => lower.startsWith(prefix))) return true
  if (candidate.startsWith('eyJ') || lower.includes('.eyj')) return true
  return false
}

const CORE_REPRODUCTION_CATEGORIES: ReproductionStepCategory[] = [
  'ENVIRONMENT_SETUP',
  'CONFIGURATION',
  'APP_STARTUP',
  'TEST_EXECUTION',
]

export const VALID_PROVENANCE_TAGS: ReadonlySet<ProvenanceTag> = new Set([
  'STUDENT_SUBMITTED',
  'REPOSITORY_IMPORTED',
  'AUTOMATICALLY_CHECKED',
  'FACULTY_VERIFIED',
  'AI_SUGGESTED',
])

/**
 * Validates that environment variable entries in Knowledge Passports contain ONLY
 * uppercase identifier names (e.g. MONGODB_URI, PORT) and NEVER values, connection
 * strings, URLs, equals assignments, or token prefixes.
 */
export function validateEnvVariableKeys(rawKeys: unknown): string[] {
  if (!Array.isArray(rawKeys)) {
    throw new ContinuityDomainError(
      'envVariableKeys must be an array of uppercase environment variable names.',
      400,
      'INVALID_ENV_KEYS_TYPE'
    )
  }

  if (rawKeys.length > 60) {
    throw new ContinuityDomainError(
      'envVariableKeys cannot exceed 60 entries.',
      400,
      'TOO_MANY_ENV_KEYS'
    )
  }

  const normalized: string[] = []
  const seen = new Set<string>()

  for (const item of rawKeys) {
    if (typeof item !== 'string') {
      throw new ContinuityDomainError(
        'Each entry in envVariableKeys must be a string identifier.',
        400,
        'INVALID_ENV_KEY_ITEM'
      )
    }

    const candidate = item.trim()
    if (!candidate) {
      throw new ContinuityDomainError(
        'Empty environment variable key entries are not permitted.',
        400,
        'EMPTY_ENV_KEY'
      )
    }

    if (/\s/.test(candidate)) {
      throw new ContinuityDomainError(
        `Environment variable key "${candidate}" must not contain whitespace.`,
        400,
        'ENV_KEY_CONTAINS_WHITESPACE'
      )
    }

    if (containsForbiddenSecretPattern(candidate)) {
      throw new ContinuityDomainError(
        `Secret values, URLs, or key assignments are forbidden in envVariableKeys (rejected "${candidate.slice(0, 24)}"). Store key names only.`,
        400,
        'SECRET_OR_VALUE_IN_ENV_KEY'
      )
    }

    if (!VALID_ENV_KEY_REGEX.test(candidate)) {
      throw new ContinuityDomainError(
        `Environment variable key "${candidate}" must match ^[A-Z][A-Z0-9_]{1,63}$ (uppercase letters, digits, and underscores only).`,
        400,
        'INVALID_ENV_KEY_FORMAT'
      )
    }

    if (!seen.has(candidate)) {
      seen.add(candidate)
      normalized.push(candidate)
    }
  }

  return normalized
}

/**
 * Validates and trims bounded text inputs consistently across continuity entities.
 */
export function validateBoundedText(
  value: unknown,
  fieldName: string,
  options: { required?: boolean; minLength?: number; maxLength: number }
): string | undefined {
  if (value === undefined || value === null) {
    if (options.required) {
      throw new ContinuityDomainError(`${fieldName} is required.`, 400, 'MISSING_REQUIRED_FIELD')
    }
    return undefined
  }

  if (typeof value !== 'string') {
    throw new ContinuityDomainError(`${fieldName} must be a string.`, 400, 'INVALID_TEXT_TYPE')
  }

  const trimmed = value.replace(/\0/g, '').trim()
  if (!trimmed) {
    if (options.required) {
      throw new ContinuityDomainError(`${fieldName} cannot be empty.`, 400, 'EMPTY_REQUIRED_FIELD')
    }
    return undefined
  }

  if (options.minLength !== undefined && trimmed.length < options.minLength) {
    throw new ContinuityDomainError(
      `${fieldName} must be at least ${options.minLength} characters.`,
      400,
      'TEXT_TOO_SHORT'
    )
  }

  if (trimmed.length > options.maxLength) {
    throw new ContinuityDomainError(
      `${fieldName} exceeds maximum length of ${options.maxLength} characters.`,
      400,
      'TEXT_TOO_LONG'
    )
  }

  return trimmed
}

/**
 * Validates stable continuity identifier keys (objectiveKey, decisionKey, moduleKey, stepKey).
 */
export function validateIdentifierKey(value: unknown, fieldName: string): string {
  const cleaned = validateBoundedText(value, fieldName, {
    required: true,
    minLength: 2,
    maxLength: 80,
  })!
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._:-]{1,79}$/.test(cleaned)) {
    throw new ContinuityDomainError(
      `${fieldName} must contain only alphanumeric characters, dots, underscores, colons, or hyphens.`,
      400,
      'INVALID_IDENTIFIER_KEY'
    )
  }
  return cleaned
}

/**
 * Validates a URL reference using existing SSRF-safe external syntax validator.
 */
export function validateSafeExternalReferenceUrl(
  rawUrl: unknown,
  fieldName: string
): string | undefined {
  if (rawUrl === undefined || rawUrl === null) return undefined
  if (typeof rawUrl !== 'string') {
    throw new ContinuityDomainError(`${fieldName} must be a URL string.`, 400, 'INVALID_URL_TYPE')
  }
  const trimmed = rawUrl.trim()
  if (!trimmed) return undefined

  const check = validateExternalUrlSyntax(trimmed)
  if (!check.valid) {
    throw new ContinuityDomainError(
      `${fieldName} is invalid: ${check.errorMessage || check.errorCode}`,
      400,
      check.errorCode || 'INVALID_REFERENCE_URL'
    )
  }

  return trimmed
}

/**
 * Validates optional Module Understanding walkthrough references.
 * Allows safe relative repository doc anchors (without path traversal) or SSRF-safe HTTP/HTTPS URLs.
 */
export function validateWalkthroughReference(rawRef: unknown): string | undefined {
  if (rawRef === undefined || rawRef === null) return undefined
  if (typeof rawRef !== 'string') {
    throw new ContinuityDomainError(
      'walkthroughReference must be a string path or external URL.',
      400,
      'INVALID_WALKTHROUGH_REFERENCE'
    )
  }
  const trimmed = rawRef.replace(/\0/g, '').trim()
  if (!trimmed) return undefined
  if (trimmed.length > 500) {
    throw new ContinuityDomainError(
      'walkthroughReference exceeds maximum length of 500 characters.',
      400,
      'WALKTHROUGH_REFERENCE_TOO_LONG'
    )
  }

  // Anything containing a URL scheme or protocol-relative prefix undergoes SSRF-safe validation
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) || trimmed.startsWith('//')) {
    return validateSafeExternalReferenceUrl(trimmed, 'walkthroughReference')
  }

  if (trimmed.includes('..') || trimmed.startsWith('/') || trimmed.startsWith('\\')) {
    throw new ContinuityDomainError(
      'Relative walkthroughReference paths cannot start with slashes or contain directory traversal ("..").',
      400,
      'UNSAFE_RELATIVE_WALKTHROUGH_PATH'
    )
  }

  return trimmed
}

/**
 * Validates bounded arrays of string entries without permitting empty noise.
 */
export function validateBoundedStringList(
  rawList: unknown,
  fieldName: string,
  options: { maxItems: number; maxItemLength: number; requiredNonEmpty?: boolean }
): string[] {
  if (rawList === undefined || rawList === null) {
    if (options.requiredNonEmpty) {
      throw new ContinuityDomainError(`${fieldName} requires at least one entry.`, 400, 'MISSING_LIST')
    }
    return []
  }

  if (!Array.isArray(rawList)) {
    throw new ContinuityDomainError(`${fieldName} must be an array.`, 400, 'INVALID_LIST_TYPE')
  }

  if (rawList.length > options.maxItems) {
    throw new ContinuityDomainError(
      `${fieldName} cannot exceed ${options.maxItems} items.`,
      400,
      'LIST_TOO_LONG'
    )
  }

  const out: string[] = []
  for (const item of rawList) {
    const cleaned = validateBoundedText(item, `${fieldName} entry`, {
      required: true,
      maxLength: options.maxItemLength,
    })
    if (cleaned) out.push(cleaned)
  }

  if (options.requiredNonEmpty && out.length === 0) {
    throw new ContinuityDomainError(`${fieldName} requires at least one non-empty entry.`, 400, 'EMPTY_LIST')
  }

  return out
}

/**
 * Validates documentation run/verification commands (never executed on backend).
 */
export function validatePassportDocumentationCommands<T extends { label: string; command: string }>(
  items: unknown,
  fieldName: string,
  maxItems = 20
): T[] {
  if (items === undefined || items === null) return []
  if (!Array.isArray(items)) {
    throw new ContinuityDomainError(`${fieldName} must be an array.`, 400, 'INVALID_COMMAND_LIST')
  }
  if (items.length > maxItems) {
    throw new ContinuityDomainError(`${fieldName} cannot exceed ${maxItems} entries.`, 400, 'TOO_MANY_COMMANDS')
  }

  return items.map((entry) => {
    if (!entry || typeof entry !== 'object') {
      throw new ContinuityDomainError(`${fieldName} items must be objects.`, 400, 'INVALID_COMMAND_ENTRY')
    }
    const record = entry as Record<string, unknown>
    const label = validateBoundedText(record.label, `${fieldName}.label`, {
      required: true,
      maxLength: 120,
    })!
    const command = validateBoundedText(record.command, `${fieldName}.command`, {
      required: true,
      maxLength: 400,
    })!
    const workingDirectory = validateBoundedText(record.workingDirectory, `${fieldName}.workingDirectory`, {
      required: false,
      maxLength: 160,
    })
    const expectedOutcome = validateBoundedText(record.expectedOutcome, `${fieldName}.expectedOutcome`, {
      required: false,
      maxLength: 300,
    })

    const sanitized: Record<string, unknown> = { label, command }
    if (workingDirectory !== undefined) sanitized.workingDirectory = workingDirectory
    if (expectedOutcome !== undefined) sanitized.expectedOutcome = expectedOutcome
    return sanitized as T
  })
}

/**
 * Computes honest, separate Reproduction vs Approved-Modification outcomes from recorded
 * challenge steps without fabricating unsupported success percentages or conflating the two.
 */
export function computeHonestReproductionReport(
  challenge: Pick<
    IReproductionChallenge,
    'id' | 'status' | 'steps' | 'proposedModification' | 'technicalBlockers'
  >
): IHonestReproductionReport {
  const latestByCategory = new Map<ReproductionStepCategory, IReproductionStepEntry>()
  for (const step of challenge.steps || []) {
    latestByCategory.set(step.category, step)
  }

  let coreStepsRecorded = 0
  let coreStepsPassed = 0
  let coreStepsFailedOrBlocked = 0

  for (const category of CORE_REPRODUCTION_CATEGORIES) {
    const entry = latestByCategory.get(category)
    if (!entry || entry.outcome === 'PENDING') continue
    coreStepsRecorded += 1
    if (entry.outcome === 'PASS') {
      coreStepsPassed += 1
    } else if (entry.outcome === 'FAIL' || entry.outcome === 'BLOCKED') {
      coreStepsFailedOrBlocked += 1
    }
  }

  let reproductionOutcome: ReproductionOutcome = 'NOT_EVALUATED'
  if (coreStepsRecorded > 0) {
    if (
      coreStepsPassed === CORE_REPRODUCTION_CATEGORIES.length &&
      coreStepsFailedOrBlocked === 0
    ) {
      reproductionOutcome = 'REPRODUCED'
    } else if (coreStepsPassed > 0) {
      reproductionOutcome = 'PARTIALLY_REPRODUCED'
    } else {
      reproductionOutcome = 'FAILED_REPRODUCTION'
    }
  }

  const modStep = latestByCategory.get('APPROVED_MODIFICATION')
  const modificationApproved = challenge.proposedModification?.approvalStatus === 'APPROVED'

  let modificationOutcome: ModificationOutcome = 'NOT_PROPOSED'
  if (challenge.proposedModification) {
    if (!modStep || modStep.outcome === 'PENDING') {
      modificationOutcome = 'NOT_ATTEMPTED'
    } else if (modStep.outcome === 'PASS' && modificationApproved) {
      modificationOutcome = 'COMPLETED'
    } else if (modStep.outcome === 'BLOCKED' || (modStep.outcome === 'PASS' && !modificationApproved)) {
      modificationOutcome = 'PARTIAL'
    } else {
      modificationOutcome = 'FAILED'
    }
  }

  const blockers = Array.from(
    new Set([
      ...(challenge.technicalBlockers || []),
      ...((challenge.steps || [])
        .map((s) => s.blockerNote?.trim())
        .filter((v): v is string => Boolean(v))),
    ])
  )

  const summaryStatement = [
    `Reproduction: ${reproductionOutcome} (${coreStepsPassed}/${CORE_REPRODUCTION_CATEGORIES.length} core stages passed, ${coreStepsFailedOrBlocked} failed or blocked).`,
    `Modification: ${modificationOutcome}${challenge.proposedModification ? ` (proposal ${challenge.proposedModification.approvalStatus})` : ''}.`,
  ].join(' ')

  return {
    challengeId: challenge.id,
    workflowStatus: challenge.status,
    reproductionOutcome,
    modificationOutcome,
    coreStepsRecorded,
    coreStepsPassed,
    coreStepsFailedOrBlocked,
    modificationApproved,
    modificationStepOutcome: modStep?.outcome,
    blockers,
    summaryStatement,
  }
}

/**
 * Validates that manually or faculty-verified independent outcomes remain well-formed and honest.
 */
export function validateSeparateChallengeOutcomes(
  reproductionOutcome: ReproductionOutcome,
  modificationOutcome: ModificationOutcome,
  hasProposedModification: boolean
): void {
  const validReproduction: ReproductionOutcome[] = [
    'NOT_EVALUATED',
    'REPRODUCED',
    'PARTIALLY_REPRODUCED',
    'FAILED_REPRODUCTION',
  ]
  const validModification: ModificationOutcome[] = [
    'NOT_PROPOSED',
    'NOT_ATTEMPTED',
    'COMPLETED',
    'PARTIAL',
    'FAILED',
  ]

  if (!validReproduction.includes(reproductionOutcome)) {
    throw new ContinuityDomainError(
      `Invalid reproductionOutcome "${reproductionOutcome}".`,
      400,
      'INVALID_REPRODUCTION_OUTCOME'
    )
  }
  if (!validModification.includes(modificationOutcome)) {
    throw new ContinuityDomainError(
      `Invalid modificationOutcome "${modificationOutcome}".`,
      400,
      'INVALID_MODIFICATION_OUTCOME'
    )
  }
  if (!hasProposedModification && modificationOutcome !== 'NOT_PROPOSED') {
    throw new ContinuityDomainError(
      'modificationOutcome cannot indicate execution before an approved modification is proposed.',
      400,
      'MODIFICATION_OUTCOME_WITHOUT_PROPOSAL'
    )
  }
}
