import React, { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Building,
  CheckCircle2,
  Clock,
  GraduationCap,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react'
import AuthLayout from '../components/auth/AuthLayout'
import AuthInput from '../components/auth/AuthInput'
import {
  authService,
  isValidEmail,
  type AuthResponse,
  type OnboardingConfig,
  type UserRole,
  type ValidatedInvitationPreview,
} from '../services/authService'

const ENGINEERING_DEPARTMENTS = [
  'Computer Science & Engineering',
  'Information Science & Engineering',
  'Artificial Intelligence & Machine Learning',
  'Data Science Engineering',
  'Electronics & Communication Engineering',
  'Electrical & Electronics Engineering',
  'Mechanical Engineering',
  'Civil Engineering',
  'Other',
]

type FacultyOnboardingMode = 'invite' | 'request'

export const SignUpPage: React.FC = () => {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const urlRole = searchParams.get('role')
  const urlToken = searchParams.get('token') || ''

  const [role, setRole] = useState<UserRole>(urlRole === 'faculty' || urlToken ? 'faculty' : 'student')
  const [facultyMode, setFacultyMode] = useState<FacultyOnboardingMode>(urlToken ? 'invite' : 'invite')
  const [configInfo, setConfigInfo] = useState<OnboardingConfig>({
    facultySelfRequestEnabled: true,
    invitationRequiredForDirectSignup: true,
    legacyInviteCodeConfigured: false,
  })

  // Shared core fields
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  // Faculty fields
  const [department, setDepartment] = useState('Computer Science & Engineering')
  const [collegeName, setCollegeName] = useState('')
  const [invitationToken, setInvitationToken] = useState(urlToken)
  const [legacyInviteCode, setLegacyInviteCode] = useState('')
  const [requestReason, setRequestReason] = useState('')

  // Invitation validation preview state
  const [checkingInvite, setCheckingInvite] = useState(false)
  const [invitePreview, setInvitePreview] = useState<ValidatedInvitationPreview | null>(null)
  const [inviteCheckError, setInviteCheckError] = useState<string | null>(null)

  const [errors, setErrors] = useState<{
    fullName?: string
    email?: string
    password?: string
    department?: string
    invitationToken?: string
  }>({})
  const [submitting, setSubmitting] = useState(false)
  const [authResponse, setAuthResponse] = useState<AuthResponse | null>(null)

  useEffect(() => {
    let cancelled = false
    authService.getOnboardingConfig().then((cfg) => {
      if (!cancelled) setConfigInfo(cfg)
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!urlToken.trim()) return
    let cancelled = false
    setCheckingInvite(true)
    authService.validateFacultyInvitation(urlToken).then((res) => {
      if (cancelled) return
      setCheckingInvite(false)
      if (res.valid) {
        setInvitePreview(res.data)
        setInviteCheckError(null)
        if (!email) setEmail(res.data.intendedEmail)
        if (res.data.department) setDepartment(res.data.department)
        if (res.data.institutionName) setCollegeName(res.data.institutionName)
      } else {
        setInvitePreview(null)
        setInviteCheckError(res.message)
      }
    })
    return () => {
      cancelled = true
    }
  }, [urlToken])

  const handleVerifyToken = async () => {
    setInviteCheckError(null)
    setInvitePreview(null)
    if (!invitationToken.trim()) {
      setInviteCheckError('Paste your faculty invitation token first.')
      return
    }
    setCheckingInvite(true)
    try {
      const res = await authService.validateFacultyInvitation(invitationToken, email.trim() || undefined)
      if (res.valid) {
        setInvitePreview(res.data)
        if (!email.trim()) setEmail(res.data.intendedEmail)
        if (res.data.department) setDepartment(res.data.department)
        if (res.data.institutionName) setCollegeName(res.data.institutionName)
      } else {
        setInviteCheckError(res.message)
      }
    } finally {
      setCheckingInvite(false)
    }
  }

  const validateForm = (): boolean => {
    const newErrors: typeof errors = {}

    if (!fullName.trim() || fullName.trim().length < 2) {
      newErrors.fullName = 'Full name must be at least 2 characters.'
    }
    if (!email.trim()) {
      newErrors.email = 'Institutional email is required.'
    } else if (!isValidEmail(email)) {
      newErrors.email = 'Enter a valid institutional email address (e.g. name@college.edu).'
    }
    if (!password) {
      newErrors.password = 'Password is required.'
    } else if (password.length < 8) {
      newErrors.password = 'Password must be at least 8 characters long.'
    } else if (!/[A-Za-z]/.test(password) || !/[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~`]/.test(password)) {
      newErrors.password = 'Include at least one letter and one number or symbol.'
    }

    if (role === 'faculty') {
      if (!department.trim()) {
        newErrors.department = 'Academic department is required.'
      }
      if (facultyMode === 'invite' && !invitationToken.trim() && !legacyInviteCode.trim()) {
        newErrors.invitationToken =
          'Enter an invitation token, or switch to "Request Faculty Access" below.'
      }
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setAuthResponse(null)
    if (!validateForm()) return

    setSubmitting(true)
    try {
      if (role === 'faculty' && facultyMode === 'request') {
        const res = await authService.requestFacultyAccess({
          fullName: fullName.trim(),
          email: email.trim(),
          department: department.trim(),
          password,
          collegeName: collegeName.trim() || undefined,
          reason: requestReason.trim() || undefined,
        })
        setAuthResponse(res)
        return
      }

      const response = await authService.signUp({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        role,
        ...(role === 'faculty'
          ? {
              department: department.trim(),
              college: collegeName.trim() || undefined,
              invitationToken: invitationToken.trim() || undefined,
              inviteCode: legacyInviteCode.trim() || undefined,
            }
          : {}),
      })
      setAuthResponse(response)
      if (response.success) {
        navigate('/dashboard', { replace: true })
      }
    } finally {
      setSubmitting(false)
    }
  }

  const deptOptions =
    department && !ENGINEERING_DEPARTMENTS.includes(department)
      ? [department, ...ENGINEERING_DEPARTMENTS]
      : ENGINEERING_DEPARTMENTS

  return (
    <AuthLayout
      title={role === 'student' ? 'Create Student Account' : 'Faculty Onboarding'}
      subtitle={
        role === 'student'
          ? 'Start in under 30 seconds. Add your College, Department & USN after signing in.'
          : 'Accept a faculty invitation link or request administrator approval to supervise projects.'
      }
      badgeText={role === 'student' ? 'Student Registration' : 'Faculty Registration'}
      footerPrompt={{
        text: 'Already have an academic account?',
        linkText: 'Sign In',
        linkHref: '/signin',
      }}
    >
      {/* Status Banner */}
      {authResponse && (
        <div
          className={`mb-6 p-4 rounded-2xl border text-xs sm:text-sm leading-relaxed flex items-start gap-3 ${
            authResponse.status === 'pending_approval'
              ? 'bg-indigo-50 border-indigo-200 text-indigo-950'
              : authResponse.success
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : authResponse.status === 'database_unavailable'
              ? 'bg-amber-50/90 border-amber-200 text-amber-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {authResponse.status === 'pending_approval' ? (
            <Clock className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
          ) : authResponse.success ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1">
            <p className="font-bold">
              {authResponse.status === 'pending_approval'
                ? 'Faculty Request Pending Administrator Approval'
                : authResponse.success
                ? 'Account Created'
                : authResponse.status === 'database_unavailable'
                ? 'Database Persistence Unavailable'
                : 'Registration Blocked'}
            </p>
            <p className="text-xs opacity-90">{authResponse.message}</p>
            {authResponse.status === 'pending_approval' && (
              <Link
                to="/signin"
                className="inline-flex items-center gap-1 text-xs font-bold text-[#6658FF] hover:underline pt-1"
              >
                <span>Return to Sign In</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        </div>
      )}

      {authResponse?.status === 'pending_approval' ? null : (
        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          {/* Role Selection Cards */}
          <div className="space-y-2">
            <span className="block text-xs font-bold uppercase tracking-wider text-slate-700">
              Select Account Role <span className="text-rose-500">*</span>
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                aria-pressed={role === 'student'}
                onClick={() => {
                  setRole('student')
                  setErrors({})
                  setAuthResponse(null)
                }}
                className={`p-4 rounded-2xl border-2 flex items-center gap-3.5 transition-all cursor-pointer text-left ${
                  role === 'student'
                    ? 'border-[#6658FF] bg-[#6658FF]/5 shadow-xs'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    role === 'student' ? 'bg-[#6658FF] text-white' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#0B192C]">Student</p>
                  <p className="text-xs text-slate-500">Quick 3-field signup</p>
                </div>
              </button>

              <button
                type="button"
                aria-pressed={role === 'faculty'}
                onClick={() => {
                  setRole('faculty')
                  setErrors({})
                  setAuthResponse(null)
                }}
                className={`p-4 rounded-2xl border-2 flex items-center gap-3.5 transition-all cursor-pointer text-left ${
                  role === 'faculty'
                    ? 'border-[#6658FF] bg-[#6658FF]/5 shadow-xs'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    role === 'faculty' ? 'bg-[#6658FF] text-white' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  <BookOpen className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#0B192C]">Faculty</p>
                  <p className="text-xs text-slate-500">Invite or request access</p>
                </div>
              </button>
            </div>
          </div>

          {/* Faculty Onboarding Mode Switcher */}
          {role === 'faculty' && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  aria-pressed={facultyMode === 'invite'}
                  onClick={() => {
                    setFacultyMode('invite')
                    setErrors({})
                    setAuthResponse(null)
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    facultyMode === 'invite'
                      ? 'bg-[#0B192C] text-white'
                      : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  I Have an Invitation
                </button>

                {configInfo.facultySelfRequestEnabled && (
                  <button
                    type="button"
                    aria-pressed={facultyMode === 'request'}
                    onClick={() => {
                      setFacultyMode('request')
                      setErrors({})
                      setAuthResponse(null)
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                      facultyMode === 'request'
                        ? 'bg-[#0B192C] text-white'
                        : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Request Faculty Access
                  </button>
                )}
              </div>

              {facultyMode === 'invite' ? (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label htmlFor="invitationToken" className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                      Faculty Invitation Token <span className="text-rose-500">*</span>
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="relative flex-1">
                        <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="invitationToken"
                          type="text"
                          value={invitationToken}
                          onChange={(e) => {
                            setInvitationToken(e.target.value)
                            setInvitePreview(null)
                            setInviteCheckError(null)
                            if (errors.invitationToken) {
                              setErrors((prev) => ({ ...prev, invitationToken: undefined }))
                            }
                          }}
                          placeholder="Paste invitation token from your administrator"
                          className="w-full py-2.5 pl-10 pr-3 text-sm rounded-xl bg-white border border-slate-200 text-slate-900 focus:outline-none focus:border-[#6658FF] focus:ring-2 focus:ring-[#6658FF]/15"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleVerifyToken()}
                        disabled={checkingInvite || !invitationToken.trim()}
                        className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        {checkingInvite ? 'Checking...' : 'Verify Token'}
                      </button>
                    </div>
                    {errors.invitationToken && (
                      <p className="text-xs font-semibold text-rose-600">{errors.invitationToken}</p>
                    )}
                    {inviteCheckError && (
                      <p className="text-xs font-semibold text-rose-600">{inviteCheckError}</p>
                    )}
                    {invitePreview && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 flex items-start gap-2">
                        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>
                          Verified single-use faculty invitation for <strong>{invitePreview.intendedEmail}</strong>
                          {invitePreview.institutionName ? ` · ${invitePreview.institutionName}` : ''}
                          {invitePreview.department ? ` (${invitePreview.department})` : ''}.
                        </span>
                      </div>
                    )}
                  </div>

                  {!configInfo.facultySelfRequestEnabled && !urlToken && (
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Direct faculty access requests are disabled by institutional policy. Your college administrator must invite you before creating a faculty account.
                    </p>
                  )}

                  {configInfo.legacyInviteCodeConfigured && !invitationToken.trim() && (
                    <AuthInput
                      id="legacyInviteCode"
                      label="Or Department Invite Code"
                      type="password"
                      value={legacyInviteCode}
                      onChange={setLegacyInviteCode}
                      placeholder="Optional configured department code"
                      icon={KeyRound}
                      disabled={submitting}
                    />
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5 text-xs text-indigo-950">
                  No invitation? Submit a faculty access request below. Your account remains inactive until an administrator reviews and approves it.
                </div>
              )}
            </div>
          )}

          {/* Primary Credentials */}
          <AuthInput
            id="fullName"
            label="Full Name"
            type="text"
            value={fullName}
            onChange={(val) => {
              setFullName(val)
              if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: undefined }))
            }}
            placeholder={role === 'faculty' ? 'e.g. Dr. Kavitha Rao' : 'e.g. Ananya Verma'}
            required
            error={errors.fullName}
            icon={User}
            autoComplete="name"
            disabled={submitting}
          />

          <AuthInput
            id="email"
            label="Institutional Email"
            type="email"
            value={email}
            onChange={(val) => {
              setEmail(val)
              if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }))
            }}
            placeholder="name@college.edu"
            required
            error={errors.email}
            icon={Mail}
            autoComplete="email"
            disabled={submitting}
            helperText={role === 'faculty' && invitePreview ? `Must match ${invitePreview.intendedEmail}` : undefined}
          />

          {/* Faculty Department & Optional Institution / Request Reason */}
          {role === 'faculty' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5 text-left">
                  <label htmlFor="department" className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    Academic Department <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="department"
                    value={department}
                    onChange={(e) => {
                      setDepartment(e.target.value)
                      if (errors.department) setErrors((prev) => ({ ...prev, department: undefined }))
                    }}
                    disabled={submitting || Boolean(invitePreview?.department)}
                    className="w-full py-3 px-4 text-sm font-medium rounded-2xl bg-slate-50/70 border border-slate-200/90 text-slate-900 focus:outline-none focus:bg-white focus:border-[#6658FF] focus:ring-4 focus:ring-[#6658FF]/10 cursor-pointer disabled:opacity-70"
                  >
                    {deptOptions.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                  {errors.department && <p className="text-xs font-semibold text-rose-600">{errors.department}</p>}
                </div>

                {(facultyMode === 'request' || Boolean(invitePreview?.institutionName)) && (
                  <AuthInput
                    id="collegeName"
                    label="College / University"
                    type="text"
                    value={collegeName}
                    onChange={setCollegeName}
                    placeholder="e.g. R.V. College of Engineering"
                    icon={Building}
                    disabled={submitting || Boolean(invitePreview?.institutionName)}
                    helperText={invitePreview?.institutionName ? 'Locked by invitation' : 'Optional'}
                  />
                )}
              </div>

              {facultyMode === 'request' && (
                <div className="space-y-1.5 text-left">
                  <label htmlFor="requestReason" className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                    Verification Note for Administrator
                  </label>
                  <textarea
                    id="requestReason"
                    rows={2}
                    value={requestReason}
                    onChange={(e) => setRequestReason(e.target.value)}
                    placeholder="Designation, faculty ID, or course you supervise (optional)"
                    disabled={submitting}
                    className="w-full py-2.5 px-3.5 text-sm rounded-2xl bg-slate-50/70 border border-slate-200/90 text-slate-900 focus:outline-none focus:bg-white focus:border-[#6658FF] focus:ring-4 focus:ring-[#6658FF]/10"
                  />
                </div>
              )}
            </div>
          )}

          <AuthInput
            id="password"
            label="Password"
            type="password"
            value={password}
            onChange={(val) => {
              setPassword(val)
              if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }))
            }}
            placeholder="At least 8 chars (letter + number/symbol)"
            required
            error={errors.password}
            icon={Lock}
            autoComplete="new-password"
            disabled={submitting}
          />

          {role === 'student' && (
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 text-xs text-slate-600 flex items-start gap-2">
              <GraduationCap className="w-4 h-4 text-[#6658FF] shrink-0 mt-0.5" />
              <span>
                You can browse projects and explore AI Mentor immediately after signup. College, Department, and USN are collected cleanly inside your dashboard before registering a team or project.
              </span>
            </div>
          )}

          <div className="pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 px-6 rounded-full font-bold text-sm sm:text-base text-white shadow-md hover:shadow-xl bg-gradient-to-r from-[#2563EB] via-[#4F46E5] to-[#7C3AED] hover:from-[#1D4ED8] hover:via-[#4338CA] hover:to-[#6D28D9] transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <span>
                {submitting
                  ? 'Processing...'
                  : role === 'student'
                  ? 'Create Student Account'
                  : facultyMode === 'request'
                  ? 'Submit Faculty Access Request'
                  : 'Complete Invited Faculty Registration'}
              </span>
              {!submitting && <ArrowRight className="w-4 h-4" />}
            </button>
          </div>
        </form>
      )}
    </AuthLayout>
  )
}

export default SignUpPage
