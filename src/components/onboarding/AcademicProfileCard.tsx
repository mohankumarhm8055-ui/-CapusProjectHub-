import React, { useEffect, useState } from 'react'
import {
  AlertCircle,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  GraduationCap,
  IdCard,
  Layers,
  Pencil,
} from 'lucide-react'
import { authService } from '../../services/authService'
import type { AuthenticatedUser } from '../../services/sessionService'

const DEPARTMENTS = [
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

const SEMESTERS = [
  '1st Semester',
  '2nd Semester',
  '3rd Semester',
  '4th Semester',
  '5th Semester',
  '6th Semester',
  '7th Semester',
  '8th Semester',
]

const ACADEMIC_YEARS = ['2025-26', '2026-27', '2024-25']

const FIELD_LABELS: Record<string, string> = {
  collegeName: 'College / University',
  department: 'Department',
  usnOrEmployeeId: 'USN / Student ID',
  semesterOrDesignation: 'Current Semester',
  academicYear: 'Academic Year',
}

interface AcademicProfileCardProps {
  user?: AuthenticatedUser | null
  requireAllFields?: boolean
  defaultExpanded?: boolean
  title?: string
  description?: string
  onCompleted?: (updatedUser: AuthenticatedUser) => void
}

export const AcademicProfileCard: React.FC<AcademicProfileCardProps> = ({
  user: propUser,
  requireAllFields = true,
  defaultExpanded,
  title,
  description,
  onCompleted,
}) => {
  const [currentUser, setCurrentUser] = useState<AuthenticatedUser | null>(
    () => propUser || authService.getCurrentUser()
  )

  useEffect(() => {
    if (propUser) {
      setCurrentUser(propUser)
    }
  }, [propUser])

  useEffect(() => {
    const sync = () => {
      const latest = authService.getCurrentUser()
      if (latest) setCurrentUser(latest)
    }
    window.addEventListener('cph:auth-changed', sync)
    return () => window.removeEventListener('cph:auth-changed', sync)
  }, [])

  const isComplete = Boolean(currentUser?.profileStatus?.isComplete)
  const [expanded, setExpanded] = useState<boolean>(
    defaultExpanded !== undefined ? defaultExpanded : !isComplete
  )

  const [collegeName, setCollegeName] = useState(currentUser?.collegeName || '')
  const [department, setDepartment] = useState(currentUser?.department || '')
  const [usn, setUsn] = useState(currentUser?.usnOrEmployeeId || '')
  const [semester, setSemester] = useState(currentUser?.semesterOrDesignation || '')
  const [academicYear, setAcademicYear] = useState(currentUser?.academicYear || '')

  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  useEffect(() => {
    if (!currentUser) return
    setCollegeName(currentUser.collegeName || '')
    setDepartment(currentUser.department || '')
    setUsn(currentUser.usnOrEmployeeId || '')
    setSemester(currentUser.semesterOrDesignation || '')
    setAcademicYear(currentUser.academicYear || '')
  }, [currentUser?.id, currentUser?.collegeName, currentUser?.department, currentUser?.usnOrEmployeeId, currentUser?.semesterOrDesignation, currentUser?.academicYear])

  if (!currentUser || currentUser.role !== 'student') {
    return null
  }

  const profileStatus = currentUser.profileStatus || {
    isComplete: false,
    projectEligible: false,
    completedCount: 0,
    totalCount: 5,
    percentage: 0,
    missingFields: ['collegeName', 'department', 'usnOrEmployeeId', 'semesterOrDesignation', 'academicYear'],
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setSuccessMsg(null)

    if (requireAllFields) {
      if (
        !collegeName.trim() ||
        !department.trim() ||
        !usn.trim() ||
        !semester.trim() ||
        !academicYear.trim()
      ) {
        setErrorMsg(
          'Complete all 5 required academic fields (College, Department, USN / Student ID, Semester, and Academic Year).'
        )
        return
      }
    }

    setSaving(true)
    try {
      const res = await authService.updateAcademicProfile({
        collegeName: collegeName.trim() || undefined,
        department: department.trim() || undefined,
        usnOrEmployeeId: usn.trim() || undefined,
        semesterOrDesignation: semester.trim() || undefined,
        academicYear: academicYear.trim() || undefined,
      })
      if (!res.success || !res.user) {
        setErrorMsg(res.message)
        return
      }
      setCurrentUser(res.user)
      setSuccessMsg(res.message)
      if (res.user.profileStatus?.isComplete) {
        setExpanded(false)
      }
      if (onCompleted) {
        onCompleted(res.user)
      }
    } finally {
      setSaving(false)
    }
  }

  const deptOptions =
    department && !DEPARTMENTS.includes(department) ? [department, ...DEPARTMENTS] : DEPARTMENTS

  const fieldInputClass =
    'w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-zinc-700/90 bg-slate-50/80 dark:bg-zinc-900 text-sm text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:bg-white dark:focus:bg-zinc-950 focus:border-[#6658FF] dark:focus:border-[#7C70FF] focus:ring-2 focus:ring-[#6658FF]/20 dark:focus:ring-[#7C70FF]/25 transition-colors'

  const selectOptionClass = 'bg-white dark:bg-zinc-900 text-slate-900 dark:text-zinc-100'

  return (
    <section
      aria-label="Academic Profile Onboarding"
      className={`rounded-2xl border p-5 sm:p-6 transition-colors ${
        profileStatus.isComplete
          ? 'bg-white dark:bg-[#111114] border-slate-200/90 dark:border-zinc-800 shadow-xs'
          : 'bg-white dark:bg-[#111114] border-[#6658FF]/35 dark:border-[#7C70FF]/40 shadow-sm dark:shadow-none ring-1 ring-[#6658FF]/10 dark:ring-[#7C70FF]/15'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                profileStatus.isComplete
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70'
                  : 'bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/70'
              }`}
            >
              {profileStatus.isComplete ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <GraduationCap className="w-3.5 h-3.5" />
              )}
              <span>
                {profileStatus.isComplete
                  ? 'Academic Profile Verified'
                  : `Profile ${profileStatus.completedCount}/${profileStatus.totalCount} Complete (${profileStatus.percentage}%)`}
              </span>
            </span>
          </div>

          <h2 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-zinc-50 tracking-tight">
            {title ||
              (profileStatus.isComplete
                ? 'Student Academic Profile'
                : 'Complete Your Academic Profile')}
          </h2>

          <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
            {description ||
              (profileStatus.isComplete
                ? `${currentUser.collegeName} · ${currentUser.department} · ${currentUser.usnOrEmployeeId} (${currentUser.semesterOrDesignation}, ${currentUser.academicYear})`
                : 'Add your institution and USN details before registering a capstone project or joining a student team.')}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-900 hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-medium text-slate-700 dark:text-zinc-200 transition-colors cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
            <span>{expanded ? 'Hide Form' : profileStatus.isComplete ? 'Edit Details' : 'Complete Now'}</span>
          </button>
        </div>
      </div>

      {/* Progress Bar & Missing Pills when incomplete */}
      {!profileStatus.isComplete && (
        <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-zinc-800/80 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-medium text-slate-500 dark:text-zinc-400">
              Academic onboarding progress
            </span>
            <span className="font-mono font-semibold cph-tabular text-slate-700 dark:text-zinc-200">
              {profileStatus.completedCount}/{profileStatus.totalCount} fields • {profileStatus.percentage}%
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={profileStatus.percentage}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Academic profile completion progress"
            className="w-full h-2 rounded-full bg-slate-200/80 dark:bg-zinc-800 overflow-hidden"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#6658FF] to-[#8175FF] dark:from-[#7C70FF] dark:to-[#958BFF] transition-all duration-300"
              style={{ width: `${Math.max(profileStatus.percentage, 0)}%` }}
            />
          </div>
          {profileStatus.missingFields.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] pt-0.5">
              <span className="font-medium text-slate-500 dark:text-zinc-400 mr-0.5">
                Missing fields:
              </span>
              {profileStatus.missingFields.map((fieldKey) => (
                <span
                  key={fieldKey}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-slate-100/90 dark:bg-zinc-800/90 border border-slate-200 dark:border-zinc-700/90 text-slate-700 dark:text-zinc-200 font-medium"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 dark:bg-amber-400 shrink-0" />
                  <span>{FIELD_LABELS[fieldKey] || fieldKey}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:text-rose-200 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div
          role="status"
          className="mt-4 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>{successMsg}</span>
        </div>
      )}

      {expanded && (
        <form onSubmit={handleSave} className="mt-5 pt-5 border-t border-slate-200/80 dark:border-zinc-800 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 text-sm">
            <div>
              <label htmlFor="prof-college" className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                College / University <span className="text-rose-500 dark:text-rose-400">*</span>
              </label>
              <div className="relative">
                <Building2 className="w-4 h-4 text-slate-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="prof-college"
                  type="text"
                  value={collegeName}
                  onChange={(e) => setCollegeName(e.target.value)}
                  placeholder="e.g. R.V. College of Engineering"
                  required={requireAllFields}
                  className={fieldInputClass}
                />
              </div>
            </div>

            <div>
              <label htmlFor="prof-dept" className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                Academic Department <span className="text-rose-500 dark:text-rose-400">*</span>
              </label>
              <div className="relative">
                <BookOpen className="w-4 h-4 text-slate-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  id="prof-dept"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  required={requireAllFields}
                  className={fieldInputClass}
                >
                  <option value="" className={selectOptionClass}>Select department...</option>
                  {deptOptions.map((d) => (
                    <option key={d} value={d} className={selectOptionClass}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="prof-usn" className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                USN / Student ID <span className="text-rose-500 dark:text-rose-400">*</span>
              </label>
              <div className="relative">
                <IdCard className="w-4 h-4 text-slate-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="prof-usn"
                  type="text"
                  value={usn}
                  onChange={(e) => setUsn(e.target.value)}
                  placeholder="e.g. 1RV22CS042"
                  required={requireAllFields}
                  className={`${fieldInputClass} uppercase placeholder:normal-case`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="prof-sem" className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                  Current Semester <span className="text-rose-500 dark:text-rose-400">*</span>
                </label>
                <div className="relative">
                  <Layers className="w-4 h-4 text-slate-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    id="prof-sem"
                    value={semester}
                    onChange={(e) => setSemester(e.target.value)}
                    required={requireAllFields}
                    className={fieldInputClass}
                  >
                    <option value="" className={selectOptionClass}>Select semester...</option>
                    {SEMESTERS.map((s) => (
                      <option key={s} value={s} className={selectOptionClass}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="prof-year" className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                  Academic Year <span className="text-rose-500 dark:text-rose-400">*</span>
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-slate-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    id="prof-year"
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    required={requireAllFields}
                    className={fieldInputClass}
                  >
                    <option value="" className={selectOptionClass}>Select year...</option>
                    {ACADEMIC_YEARS.map((y) => (
                      <option key={y} value={y} className={selectOptionClass}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#6658FF] to-[#5546EA] hover:from-[#5749F5] hover:to-[#4738DE] text-white text-xs sm:text-sm font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6658FF]/50"
            >
              <span>{saving ? 'Saving Academic Profile...' : 'Save Academic Profile'}</span>
            </button>
          </div>
        </form>
      )}
    </section>
  )
}

export default AcademicProfileCard
