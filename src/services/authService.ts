/**
 * CampusProjectHub — Authentication & Progressive Onboarding Service
 * Connects directly to /api/auth/* endpoints with JWT + server-side session verification.
 * Passwords and invitation secrets are NEVER persisted client-side.
 */

import {
  clearAuthSession,
  getApiBaseUrl,
  getApiHeaders,
  getAuthToken,
  getCurrentAuthUser,
  setAuthSession,
  type AuthenticatedRole,
  type AuthenticatedUser,
} from './sessionService'

export type UserRole = 'student' | 'faculty'

export interface SignInCredentials {
  email: string
  password: string
  rememberMe?: boolean
}

export interface SignUpPayload {
  fullName: string
  email: string
  password: string
  role: UserRole
  college?: string
  department?: string
  usnOrStudentId?: string
  semester?: string
  academicYear?: string
  facultyId?: string
  designation?: string
  areasOfExpertise?: string[]
  inviteCode?: string
  invitationToken?: string
}

export interface FacultyAccessRequestPayload {
  fullName: string
  email: string
  department: string
  password: string
  collegeName?: string
  semesterOrDesignation?: string
  reason?: string
}

export interface AcademicProfileUpdatePayload {
  fullName?: string
  collegeName?: string
  department?: string
  usnOrEmployeeId?: string
  semesterOrDesignation?: string
  academicYear?: string
}

export interface OnboardingConfig {
  facultySelfRequestEnabled: boolean
  invitationRequiredForDirectSignup: boolean
  legacyInviteCodeConfigured: boolean
}

export interface ValidatedInvitationPreview {
  valid: true
  intendedEmail: string
  institutionName?: string
  department?: string
  authorizedRole: 'faculty'
  expiresAt: string
}

export interface AuthResponse {
  success: boolean
  status: 'authenticated' | 'pending_approval' | 'validation_error' | 'error' | 'database_unavailable'
  code?: string
  message: string
  timestamp: string
  targetDashboard?: string
  user?: AuthenticatedUser
}

export function isValidEmail(email: string): boolean {
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/
  return emailRegex.test(email.trim())
}

export function getRoleDashboardRoute(role: AuthenticatedRole): string {
  switch (role) {
    case 'admin':
      return '/admin'
    case 'faculty':
      return '/dashboard'
    case 'student':
    default:
      return '/dashboard'
  }
}

export function resolvePostLoginRoute(
  role: AuthenticatedRole,
  requestedFrom?: string | null,
  targetDashboard?: string
): string {
  const defaultRoute = targetDashboard || getRoleDashboardRoute(role)
  if (!requestedFrom || !requestedFrom.startsWith('/') || requestedFrom.startsWith('//')) {
    return defaultRoute
  }
  if ((requestedFrom === '/admin' || requestedFrom.startsWith('/admin/')) && role !== 'admin') {
    return defaultRoute
  }
  if (requestedFrom === '/signin' || requestedFrom === '/signup') {
    return defaultRoute
  }
  return requestedFrom
}

export const authService = {
  async getOnboardingConfig(): Promise<OnboardingConfig> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/auth/onboarding-config`)
      const json = await res.json().catch(() => null)
      if (res.ok && json?.success && json?.data) {
        return json.data as OnboardingConfig
      }
    } catch {
      // Safe fallback defaults when server unreachable
    }
    return {
      facultySelfRequestEnabled: true,
      invitationRequiredForDirectSignup: true,
      legacyInviteCodeConfigured: false,
    }
  },

  async validateFacultyInvitation(
    token: string,
    email?: string
  ): Promise<{ valid: true; data: ValidatedInvitationPreview } | { valid: false; code?: string; message: string }> {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/auth/faculty-invitations/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: token.trim(),
          ...(email?.trim() ? { email: email.trim() } : {}),
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (res.ok && json?.success && json?.data) {
        return { valid: true, data: json.data as ValidatedInvitationPreview }
      }
      return {
        valid: false,
        code: json?.error?.code,
        message: json?.error?.message || 'Faculty invitation token is invalid or expired.',
      }
    } catch {
      return {
        valid: false,
        message: 'Unable to validate invitation right now. Verify backend connectivity.',
      }
    }
  },

  async signIn(credentials: SignInCredentials): Promise<AuthResponse> {
    if (!credentials.email || !credentials.password) {
      return {
        success: false,
        status: 'validation_error',
        message: 'Please provide both institutional email and password.',
        timestamp: new Date().toISOString(),
      }
    }

    if (!isValidEmail(credentials.email)) {
      return {
        success: false,
        status: 'validation_error',
        message: 'Please provide a valid institutional email address.',
        timestamp: new Date().toISOString(),
      }
    }

    try {
      const res = await fetch(`${getApiBaseUrl()}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: credentials.email.trim(),
          password: credentials.password,
        }),
      })

      const json = await res.json().catch(() => ({}))

      if (!res.ok || !json.success) {
        const errCode = json?.error?.code
        const isDbDown = res.status === 503 || errCode === 'DATABASE_UNAVAILABLE'
        const isPending = errCode === 'FACULTY_APPROVAL_PENDING'
        return {
          success: false,
          status: isDbDown
            ? 'database_unavailable'
            : isPending
            ? 'pending_approval'
            : 'error',
          code: errCode,
          message:
            json?.error?.message ||
            (isDbDown
              ? 'Persistent database storage is currently unavailable.'
              : 'Invalid email or password.'),
          timestamp: new Date().toISOString(),
        }
      }

      const { token, user } = json.data
      setAuthSession(token, user)

      return {
        success: true,
        status: 'authenticated',
        message: json.message || 'Signed in successfully.',
        timestamp: new Date().toISOString(),
        targetDashboard: getRoleDashboardRoute(user.role),
        user,
      }
    } catch {
      return {
        success: false,
        status: 'error',
        message: 'Unable to reach authentication server. Verify backend is running.',
        timestamp: new Date().toISOString(),
      }
    }
  },

  async signUp(payload: SignUpPayload): Promise<AuthResponse> {
    if (!payload.fullName || !payload.email || !payload.password || !payload.role) {
      return {
        success: false,
        status: 'validation_error',
        message: 'Full name, institutional email, and password are required.',
        timestamp: new Date().toISOString(),
      }
    }

    if (!isValidEmail(payload.email)) {
      return {
        success: false,
        status: 'validation_error',
        message: 'Please enter a valid institutional email address.',
        timestamp: new Date().toISOString(),
      }
    }

    if (payload.password.length < 8) {
      return {
        success: false,
        status: 'validation_error',
        message: 'Password must be at least 8 characters long.',
        timestamp: new Date().toISOString(),
      }
    }

    if (payload.role === 'faculty' && !payload.department?.trim()) {
      return {
        success: false,
        status: 'validation_error',
        message: 'Academic department is required for faculty registration.',
        timestamp: new Date().toISOString(),
      }
    }

    try {
      const endpoint =
        payload.role === 'faculty'
          ? `${getApiBaseUrl()}/api/auth/faculty/register`
          : `${getApiBaseUrl()}/api/auth/register`

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          payload.role === 'faculty'
            ? {
                email: payload.email.trim(),
                password: payload.password,
                fullName: payload.fullName.trim(),
                department: payload.department?.trim(),
                invitationToken: payload.invitationToken?.trim() || undefined,
                inviteCode: payload.inviteCode?.trim() || undefined,
                collegeName: payload.college?.trim() || undefined,
                usnOrEmployeeId: payload.facultyId?.trim() || undefined,
                semesterOrDesignation: payload.designation?.trim() || undefined,
                areasOfExpertise: payload.areasOfExpertise,
              }
            : {
                email: payload.email.trim(),
                password: payload.password,
                fullName: payload.fullName.trim(),
                role: 'student',
                ...(payload.college?.trim() ? { collegeName: payload.college.trim() } : {}),
                ...(payload.department?.trim() ? { department: payload.department.trim() } : {}),
                ...(payload.usnOrStudentId?.trim() ? { usnOrEmployeeId: payload.usnOrStudentId.trim() } : {}),
                ...(payload.semester?.trim() ? { semesterOrDesignation: payload.semester.trim() } : {}),
                ...(payload.academicYear?.trim() ? { academicYear: payload.academicYear.trim() } : {}),
              }
        ),
      })

      const json = await res.json().catch(() => ({}))

      if (!res.ok || !json.success) {
        const errCode = json?.error?.code
        const isDbDown = res.status === 503 || errCode === 'DATABASE_UNAVAILABLE'
        return {
          success: false,
          status: isDbDown ? 'database_unavailable' : 'error',
          code: errCode,
          message:
            json?.error?.message ||
            (isDbDown
              ? 'Persistent database storage is currently unavailable.'
              : 'Account registration failed.'),
          timestamp: new Date().toISOString(),
        }
      }

      const { token, user } = json.data
      setAuthSession(token, user)

      return {
        success: true,
        status: 'authenticated',
        message: json.message || 'Account registered and authenticated.',
        timestamp: new Date().toISOString(),
        targetDashboard: getRoleDashboardRoute(user.role),
        user,
      }
    } catch {
      return {
        success: false,
        status: 'error',
        message: 'Unable to reach authentication server. Verify backend is running.',
        timestamp: new Date().toISOString(),
      }
    }
  },

  async requestFacultyAccess(payload: FacultyAccessRequestPayload): Promise<AuthResponse> {
    if (!payload.fullName || !payload.email || !payload.department || !payload.password) {
      return {
        success: false,
        status: 'validation_error',
        message: 'Full name, institutional email, department, and password are required.',
        timestamp: new Date().toISOString(),
      }
    }

    try {
      const res = await fetch(`${getApiBaseUrl()}/api/auth/faculty/request-access`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: payload.fullName.trim(),
          email: payload.email.trim(),
          department: payload.department.trim(),
          password: payload.password,
          collegeName: payload.collegeName?.trim() || undefined,
          semesterOrDesignation: payload.semesterOrDesignation?.trim() || undefined,
          reason: payload.reason?.trim() || undefined,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.success) {
        return {
          success: false,
          status: 'error',
          code: json?.error?.code,
          message: json?.error?.message || 'Unable to submit faculty access request.',
          timestamp: new Date().toISOString(),
        }
      }

      return {
        success: true,
        status: 'pending_approval',
        message:
          json.message ||
          'Your faculty access request has been submitted and awaits administrator approval.',
        timestamp: new Date().toISOString(),
        user: json.data?.user,
      }
    } catch {
      return {
        success: false,
        status: 'error',
        message: 'Unable to reach authentication server. Verify backend is running.',
        timestamp: new Date().toISOString(),
      }
    }
  },

  async updateAcademicProfile(payload: AcademicProfileUpdatePayload): Promise<{
    success: boolean
    message: string
    code?: string
    user?: AuthenticatedUser
  }> {
    const token = getAuthToken()
    if (!token) {
      return { success: false, message: 'Please sign in again before updating your profile.' }
    }
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/auth/profile`, {
        method: 'PUT',
        headers: getApiHeaders(),
        body: JSON.stringify(payload),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.success) {
        return {
          success: false,
          code: json?.error?.code,
          message: json?.error?.message || 'Failed to update academic profile.',
        }
      }
      const updatedUser = json.data as AuthenticatedUser
      setAuthSession(token, updatedUser)
      return {
        success: true,
        message: json.message || 'Academic profile updated.',
        user: updatedUser,
      }
    } catch {
      return {
        success: false,
        message: 'Network error while saving academic profile.',
      }
    }
  },

  async verifySession(): Promise<AuthenticatedUser | null> {
    const token = getAuthToken()
    if (!token) return null

    try {
      const res = await fetch(`${getApiBaseUrl()}/api/auth/me`, {
        headers: getApiHeaders({}, false),
      })

      if (res.status === 401) {
        clearAuthSession()
        return null
      }

      if (!res.ok) {
        return getCurrentAuthUser()
      }

      const json = await res.json().catch(() => null)
      if (json?.success && json?.data) {
        setAuthSession(token, json.data)
        return json.data
      }
      return null
    } catch {
      return getCurrentAuthUser()
    }
  },

  getCurrentUser(): AuthenticatedUser | null {
    if (!getAuthToken()) return null
    return getCurrentAuthUser()
  },

  async signOut(): Promise<void> {
    const token = getAuthToken()
    try {
      if (token) {
        await fetch(`${getApiBaseUrl()}/api/auth/logout`, {
          method: 'POST',
          headers: getApiHeaders(),
        })
      }
    } catch {
      // Clear local session regardless of network error
    } finally {
      clearAuthSession()
    }
  },
}

export default authService
