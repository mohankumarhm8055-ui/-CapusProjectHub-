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

  return (
    <section
      aria-label="Academic Profile Onboarding"
      className={`rounded-2xl border p-5 sm:p-6 transition-all ${
        profileStatus.isComplete
          ? 'bg-white border-slate-200/90 shadow-xs'
          : 'bg-gradient-to-br from-[#F7F6FF] via-white to-[#F2F6FC] border-[#6658FF]/30 shadow-sm'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                profileStatus.isComplete
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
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

          <h2 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-zinc-50">
            {title ||
              (profileStatus.isComplete
                ? 'Student Academic Profile'
                : 'Complete Your Academic Profile')}
          </h2>

          <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400">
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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-medium text-slate-700 dark:text-zinc-200 cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>{expanded ? 'Hide Form' : profileStatus.isComplete ? 'Edit Details' : 'Complete Now'}</span>
          </button>
        </div>
      </div>

      {/* Progress Bar & Missing Pills when incomplete */}
      {!profileStatus.isComplete && (
        <div className="mt-4 space-y-2.5">
          <div className="w-full h-1.5 rounded-full bg-slate-200/80 dark:bg-zinc-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#6658FF] dark:bg-[#7C70FF] transition-all duration-300"
              style={{ width: `${Math.max(profileStatus.percentage, 0)}%` }}
            />
          </div>
          {profileStatus.missingFields.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-medium text-slate-500 dark:text-zinc-400">Missing:</span>
              {profileStatus.missingFields.map((fieldKey) => (
                <span
                  key={fieldKey}
                  className="px-2 py-0.5 rounded-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-300 font-medium"
                >
                  {FIELD_LABELS[fieldKey] || fieldKey}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {expanded && (
        <form onSubmit={handleSave} className="mt-5 pt-5 border-t border-slate-200/80 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div>
              <label htmlFor="prof-college" className="block text-xs font-bold text-slate-700 mb-1">
                College / University <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="prof-college"
                  type="text"
                  value={collegeName}
                  onChange={(e) => setCollegeName(e.target.value)}
                  placeholder="e.g. R.V. College of Engineering"
                  required={requireAllFields}
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#6658FF] focus:ring-2 focus:ring-[#6658FF]/15"
                />
              </div>
            </div>

            <div>
              <label htmlFor="prof-dept" className="block text-xs font-bold text-slate-700 mb-1">
                Academic Department <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <BookOpen className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  id="prof-dept"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  required={requireAllFields}
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#6658FF] focus:ring-2 focus:ring-[#6658FF]/15"
                >
                  <option value="">Select department...</option>
                  {deptOptions.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="prof-usn" className="block text-xs font-bold text-slate-700 mb-1">
                USN / Student ID <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <IdCard className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="prof-usn"
                  type="text"
                  value={usn}
                  onChange={(e) => setUsn(e.target.value)}
                  placeholder="e.g. 1RV22CS042"
                  required={requireAllFields}
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 uppercase placeholder:normal-case focus:outline-none focus:border-[#6658FF] focus:ring-2 focus:ring-[#6658FF]/15"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="prof-sem" className="block text-xs font-bold text-slate-700 mb-1">
                  Current Semester <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Layers className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    id="prof-sem"
                    value={semester}
                    onChange={(e) => setSemester(e.target.value)}
                    required={requireAllFields}
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#6658FF] focus:ring-2 focus:ring-[#6658FF]/15"
                  >
                    <option value="">Select semester...</option>
                    {SEMESTERS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="prof-year" className="block text-xs font-bold text-slate-700 mb-1">
                  Academic Year <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    id="prof-year"
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    required={requireAllFields}
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#6658FF] focus:ring-2 focus:ring-[#6658FF]/15"
                  >
                    <option value="">Select year...</option>
                    {ACADEMIC_YEARS.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#6658FF] hover:bg-[#5547EE] text-white text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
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
