/**
 * Shared authenticated session & API header/URL helpers.
 * Uses verified server-issued Bearer JWT tokens and NEVER generates
 * client-side fake student identities or trusts spoofed identity headers.
 */

export type AuthenticatedRole = 'student' | 'faculty' | 'admin'

export type FacultyApprovalStatus = 'APPROVED' | 'PENDING_APPROVAL' | 'REJECTED'

export interface UserProfileStatus {
  isComplete: boolean
  projectEligible: boolean
  completedCount: number
  totalCount: number
  percentage: number
  missingFields: string[]
}

export interface AuthenticatedUser {
  id: string
  email: string
  role: AuthenticatedRole
  fullName: string
  usnOrEmployeeId?: string
  department?: string
  semesterOrDesignation?: string
  collegeName?: string
  academicYear?: string
  areasOfExpertise?: string[]
  approvalStatus?: FacultyApprovalStatus
  academicProfileCompleted?: boolean
  profileStatus?: UserProfileStatus
  isActive?: boolean
}

const AUTH_TOKEN_KEY = 'cph_auth_token'
const AUTH_USER_KEY = 'cph_auth_user'
const LEGACY_STUDENT_KEY = 'campusprojecthub_student_session_id'

export function notifyAuthChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('cph:auth-changed'))
  }
}

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY) || localStorage.getItem('token')
  } catch {
    return null
  }
}

export function getCurrentAuthUser(): AuthenticatedUser | null {
  try {
    const raw = localStorage.getItem(AUTH_USER_KEY)
    if (!raw) return null
    return JSON.parse(raw) as AuthenticatedUser
  } catch {
    return null
  }
}

export function setAuthSession(token: string, user: AuthenticatedUser): void {
  try {
    localStorage.setItem(AUTH_TOKEN_KEY, token)
    localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user))
    localStorage.removeItem(LEGACY_STUDENT_KEY)
    localStorage.removeItem('token')
  } catch {
    // Ignore storage quota issues
  }
  notifyAuthChanged()
}

export function clearAuthSession(): void {
  try {
    localStorage.removeItem(AUTH_TOKEN_KEY)
    localStorage.removeItem(AUTH_USER_KEY)
    localStorage.removeItem(LEGACY_STUDENT_KEY)
    localStorage.removeItem('token')
  } catch {
    // Ignore storage errors
  }
  notifyAuthChanged()
}

const PRODUCTION_RENDER_API_URL = 'https://campusprojecthub-backend.onrender.com'
const PRODUCTION_NETLIFY_HOST = 'cumpusprojecthub.netlify.app'

export function normalizeConfiguredApiBaseUrl(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return ''
  let normalized = raw.trim().replace(/\/+$/, '')
  if (!normalized || normalized === '/') return ''
  if (normalized.toLowerCase().endsWith('/api')) {
    normalized = normalized.slice(0, -4).replace(/\/+$/, '')
  }
  return normalized
}

export function getApiBaseUrl(): string {
  const configuredBase = normalizeConfiguredApiBaseUrl((import.meta as any).env?.VITE_API_BASE_URL)
  if (configuredBase) {
    if (typeof window === 'undefined' || configuredBase !== window.location.origin) {
      return configuredBase
    }
  }
  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase()
    if (host === PRODUCTION_NETLIFY_HOST) {
      return PRODUCTION_RENDER_API_URL
    }
    // Branch/deploy-preview Netlify hosts route relative /api/* requests via Netlify proxy rules
    // unless VITE_API_BASE_URL is explicitly configured, avoiding CORS failures on older backends.
    if (
      host.endsWith(`--${PRODUCTION_NETLIFY_HOST}`) ||
      host.endsWith(`.${PRODUCTION_NETLIFY_HOST}`)
    ) {
      return ''
    }
    if (window.location.port === '4173') {
      return 'http://127.0.0.1:5000'
    }
  }
  return ''
}

export function resolveBackendAssetUrl(url?: string): string {
  if (!url) return ''
  if (url.startsWith('/api/')) {
    const base = getApiBaseUrl()
    return base ? `${base}${url}` : url
  }
  return url
}

export function getApiHeaders(
  extra: Record<string, string> = {},
  includeContentType = true
): Record<string, string> {
  const token = getAuthToken()
  return {
    ...(includeContentType ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  }
}

export function extractApiErrorMessage(json: any, status: number, fallback: string): string {
  if (status === 401) {
    clearAuthSession()
    return json?.error?.message || 'Your session has expired. Please sign in again.'
  }
  if (status === 503 || json?.error?.code === 'DATABASE_UNAVAILABLE') {
    return (
      json?.error?.message ||
      'Persistent database storage is currently unavailable. Please try again once MongoDB is connected.'
    )
  }
  return json?.error?.message || json?.message || `${fallback} (${status})`
}
