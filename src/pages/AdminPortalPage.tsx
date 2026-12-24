import React, { useEffect, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Copy,
  History,
  KeyRound,
  Lock,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react'
import AppShell from '../components/layout/AppShell'
import { AdminRepositoryManager } from '../components/admin/AdminRepositoryManager'
import { authService } from '../services/authService'
import {
  lifecycleApiService,
  type AdminOverviewResponse,
  type AdminUserItem,
  type FacultyGuideDirectoryItem,
  type FacultyInvitationItem,
  type RegistrationDetailBundle,
} from '../services/lifecycleApiService'

type AdminTab = 'DASHBOARD' | 'REPOSITORY' | 'USERS' | 'PROJECTS' | 'AUDIT'

export const AdminPortalPage: React.FC = () => {
  const currentUser = authService.getCurrentUser()
  const isAdmin = currentUser?.role === 'admin'

  const [tab, setTab] = useState<AdminTab>('DASHBOARD')
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null)
  const [guides, setGuides] = useState<FacultyGuideDirectoryItem[]>([])
  const [invitations, setInvitations] = useState<FacultyInvitationItem[]>([])
  const [facultyRequests, setFacultyRequests] = useState<AdminUserItem[]>([])

  // Faculty Invitation Generator State
  const [showInviteForm, setShowInviteForm] = useState(false)
  const [invEmail, setInvEmail] = useState('')
  const [invDept, setInvDept] = useState('Computer Science & Engineering')
  const [invInstitution, setInvInstitution] = useState('')
  const [invExpiryHours, setInvExpiryHours] = useState(72)
  const [issuedInviteToken, setIssuedInviteToken] = useState<{
    intendedEmail: string
    token: string
    invitePath: string
  } | null>(null)

  // User Management Filters & Provision Modal State
  const [userSearch, setUserSearch] = useState('')
  const [userRoleFilter, setUserRoleFilter] = useState<'ALL' | 'student' | 'faculty' | 'admin'>('ALL')
  const [showProvisionForm, setShowProvisionForm] = useState(false)
  const [newEmail, setNewEmail] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newFullName, setNewFullName] = useState('')
  const [newRole, setNewRole] = useState<'student' | 'faculty' | 'admin'>('faculty')
  const [newDepartment, setNewDepartment] = useState('Computer Science & Engineering')
  const [newUsnOrEmp, setNewUsnOrEmp] = useState('')

  // Project Management State
  const [selectedProject, setSelectedProject] = useState<RegistrationDetailBundle | null>(null)
  const [guideDraftByProject, setGuideDraftByProject] = useState<Record<string, string>>({})
  const [guideReason, setGuideReason] = useState('')
  const [onlyUnassignedGuides, setOnlyUnassignedGuides] = useState(false)
  const [openAddProjectNonce, setOpenAddProjectNonce] = useState(0)

  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string
    message: string
    confirmLabel: string
    tone: 'primary' | 'danger'
    onConfirm: () => Promise<void>
  } | null>(null)

  const loadOverview = async (silent = false) => {
    if (!isAdmin) {
      setIsLoading(false)
      return
    }
    if (!silent) {
      setIsLoading(true)
    }
    setErrorMsg(null)
    try {
      const [ov, gList, invRes, reqRes] = await Promise.all([
        lifecycleApiService.getAdminOverview(),
        lifecycleApiService.listGuides(),
        lifecycleApiService
          .listFacultyInvitations()
          .then((data) => ({ data, error: null as string | null }))
          .catch((err: any) => ({
            data: [] as FacultyInvitationItem[],
            error: err?.message || 'Failed to load faculty invitations.',
          })),
        lifecycleApiService
          .listFacultyRequests()
          .then((data) => ({ data, error: null as string | null }))
          .catch((err: any) => ({
            data: [] as AdminUserItem[],
            error: err?.message || 'Failed to load faculty access requests.',
          })),
      ])
      setOverview(ov)
      setGuides(gList)
      setInvitations(invRes.data)
      setFacultyRequests(reqRes.data)
      const onboardingLoadErr = invRes.error || reqRes.error
      if (onboardingLoadErr) {
        setErrorMsg(
          onboardingLoadErr.includes('(404)')
            ? 'Faculty invitation endpoints returned HTTP 404 from the connected backend server. Restart or deploy the latest backend build so /api/auth/admin/faculty-invitations is active.'
            : onboardingLoadErr
        )
      }
      if (selectedProject) {
        const refreshed = ov.registrations.find((r) => r.project.id === selectedProject.project.id) || null
        setSelectedProject(refreshed)
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load admin portal.')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadOverview()
  }, [])

  if (!isAdmin) {
    return (
      <AppShell>
        <div className="max-w-xl mx-auto my-12 p-8 cph-card rounded-2xl text-center space-y-3">
          <ShieldAlert className="w-12 h-12 text-rose-500 mx-auto" />
          <h1 className="text-2xl font-extrabold text-[#0B192C]">Administrator Access Required</h1>
          <p className="text-sm text-slate-600">
            This portal is restricted to verified institutional administrators.
          </p>
        </div>
      </AppShell>
    )
  }

  const handleToggleUserStatus = (user: AdminUserItem) => {
    if (user.id === currentUser?.id) {
      setErrorMsg('You cannot deactivate your own active administrator session.')
      return
    }
    const actionLabel = user.isActive ? 'deactivate' : 'activate'
    setConfirmDialog({
      title: `${user.isActive ? 'Deactivate' : 'Activate'} Account`,
      message: `Confirm that you want to ${actionLabel} the account for ${user.fullName} (${user.email}).`,
      confirmLabel: user.isActive ? 'Deactivate User' : 'Activate User',
      tone: user.isActive ? 'danger' : 'primary',
      onConfirm: async () => {
        setIsSaving(true)
        setErrorMsg(null)
        setSuccessMsg(null)
        try {
          await lifecycleApiService.adminUpdateUserStatus(user.id, !user.isActive)
          setSuccessMsg(`Updated ${user.fullName} account status to ${!user.isActive ? 'Active' : 'Inactive'}.`)
          await loadOverview()
        } catch (err: any) {
          setErrorMsg(err?.message || 'Failed to update account status.')
        } finally {
          setIsSaving(false)
        }
      },
    })
  }

  const handleProvisionUser = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSaving(true)
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      await lifecycleApiService.adminProvisionUser({
        email: newEmail.trim(),
        password: newPassword,
        fullName: newFullName.trim(),
        role: newRole,
        department: newDepartment.trim(),
        usnOrEmployeeId: newUsnOrEmp.trim() || undefined,
      })
      setNewEmail('')
      setNewPassword('')
      setNewFullName('')
      setNewUsnOrEmp('')
      setShowProvisionForm(false)
      setSuccessMsg(`Provisioned ${newRole} account successfully.`)
      await loadOverview()
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to provision account.')
    } finally {
      setIsSaving(false)
    }
  }

  const handleAssignGuide = (bundle: RegistrationDetailBundle) => {
    const nextGuideId =
      guideDraftByProject[bundle.project.id] ?? bundle.project.facultyGuide?.facultyId ?? ''
    if (!nextGuideId) {
      setErrorMsg('Select a faculty guide before confirming assignment.')
      return
    }
    const guideObj = guides.find((g) => g.id === nextGuideId)
    setConfirmDialog({
      title: 'Confirm Guide Allocation',
      message: `Assign "${guideObj?.fullName || nextGuideId}" as supervised faculty guide for "${bundle.project.title}"?`,
      confirmLabel: 'Confirm Allocation',
      tone: 'primary',
      onConfirm: async () => {
        setIsSaving(true)
        setErrorMsg(null)
        setSuccessMsg(null)
        try {
          await lifecycleApiService.assignGuide(bundle.project.id, {
            facultyGuideId: nextGuideId,
            reason: guideReason.trim() || 'Administrative faculty guide allocation.',
          })
          setGuideReason('')
          setSuccessMsg(`Assigned ${guideObj?.fullName || 'faculty guide'} to "${bundle.project.title}".`)
          await loadOverview()
        } catch (err: any) {
          setErrorMsg(err?.message || 'Failed to assign faculty guide.')
        } finally {
          setIsSaving(false)
        }
      },
    })
  }

  const handleCreateInvitation = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSaving(true)
    setErrorMsg(null)
    setSuccessMsg(null)
    setIssuedInviteToken(null)
    try {
      const res = await lifecycleApiService.createFacultyInvitation({
        intendedEmail: invEmail.trim(),
        department: invDept.trim() || undefined,
        institutionName: invInstitution.trim() || undefined,
        expiresInHours: invExpiryHours,
      })
      setIssuedInviteToken({
        intendedEmail: res.invitation.intendedEmail,
        token: res.invitationToken,
        invitePath: res.invitePath,
      })
      setInvEmail('')
      setInvInstitution('')
      setShowInviteForm(false)
      setSuccessMsg(`Issued secure single-use invitation for ${res.invitation.intendedEmail}.`)
      await loadOverview()
    } catch (err: any) {
      const msg = err?.message || 'Failed to create faculty invitation.'
      setErrorMsg(
        msg.includes('(404)')
          ? 'Faculty invitation endpoint (/api/auth/admin/faculty-invitations) returned HTTP 404 from the connected backend server. Restart your local backend server or deploy the latest backend build.'
          : msg
      )
    } finally {
      setIsSaving(false)
    }
  }

  const handleRevokeInvitation = (inv: FacultyInvitationItem) => {
    setConfirmDialog({
      title: 'Revoke Faculty Invitation',
      message: `Revoke the active invitation for ${inv.intendedEmail}? That token will immediately stop working.`,
      confirmLabel: 'Revoke Invitation',
      tone: 'danger',
      onConfirm: async () => {
        setIsSaving(true)
        setErrorMsg(null)
        setSuccessMsg(null)
        try {
          await lifecycleApiService.revokeFacultyInvitation(inv.id, 'Revoked via Admin Portal')
          setSuccessMsg(`Revoked invitation for ${inv.intendedEmail}.`)
          await loadOverview()
        } catch (err: any) {
          setErrorMsg(err?.message || 'Failed to revoke invitation.')
        } finally {
          setIsSaving(false)
        }
      },
    })
  }

  const handleReviewFacultyRequest = async (
    reqUser: AdminUserItem,
    decision: 'APPROVE' | 'REJECT'
  ) => {
    setIsSaving(true)
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      await lifecycleApiService.reviewFacultyRequest(
        reqUser.id,
        decision,
        decision === 'REJECT' ? 'Declined by institutional administrator.' : undefined
      )
      setSuccessMsg(
        decision === 'APPROVE'
          ? `Approved faculty access for ${reqUser.fullName}.`
          : `Declined faculty request from ${reqUser.fullName}.`
      )
      await loadOverview()
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to review faculty access request.')
    } finally {
      setIsSaving(false)
    }
  }

  const filteredUsers = (overview?.users || []).filter((u) => {
    if (userRoleFilter !== 'ALL' && u.role !== userRoleFilter) return false
    if (userSearch.trim()) {
      const q = userSearch.toLowerCase()
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.usnOrEmployeeId || '').toLowerCase().includes(q) ||
        (u.department || '').toLowerCase().includes(q)
      )
    }
    return true
  })

  return (
    <AppShell>
      <div className="space-y-6">
        <section className="cph-card rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5B4DF5] dark:text-[#9D95FF] mb-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Institutional Administration</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-zinc-50">
                CampusProjectHub Admin Portal
              </h1>
              <p className="text-sm text-slate-600 dark:text-zinc-400 mt-1 max-w-2xl">
                Monitor registered academic projects, manage student and faculty accounts, allocate project guides, and inspect audit trails.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setTab('REPOSITORY')
                  setOpenAddProjectNonce((n) => n + 1)
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#6658FF] hover:bg-[#5346E8] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Add New Project</span>
              </button>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-zinc-800/80">
            <div className="inline-flex flex-wrap sm:flex-nowrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 max-w-full overflow-x-auto cph-thin-scroll">
              {(
                [
                  { id: 'DASHBOARD', label: 'Dashboard' },
                  { id: 'REPOSITORY', label: 'Manage Repository' },
                  { id: 'USERS', label: 'Users' },
                  { id: 'PROJECTS', label: 'Projects & Guides' },
                  { id: 'AUDIT', label: 'Audit & Actions' },
                ] as Array<{ id: AdminTab; label: string }>
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    tab === t.id
                      ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-50 shadow-2xs border border-slate-200/80 dark:border-zinc-700'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 border border-transparent'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-4 py-3 text-sm text-rose-800 dark:text-rose-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {isLoading || !overview ? (
          <div className="cph-card rounded-xl p-10 text-center text-sm text-slate-500 dark:text-zinc-400">
            Loading live institutional data...
          </div>
        ) : (
          <>
            {tab === 'DASHBOARD' && (
              <section className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="cph-card rounded-xl p-5">
                    <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">Registered Users</p>
                    <p className="text-2xl font-semibold text-slate-900 dark:text-zinc-50 mt-1 cph-tabular">
                      {overview.stats.totalUsers}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                      {overview.stats.studentsCount} Students · {overview.stats.facultyCount} Faculty
                    </p>
                  </div>
                  <div className="cph-card rounded-xl p-5">
                    <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">Registered Projects</p>
                    <p className="text-2xl font-semibold text-slate-900 dark:text-zinc-50 mt-1 cph-tabular">
                      {overview.stats.totalRegistrations}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                      {overview.stats.byAcademicStatus.IN_PROGRESS} In Progress ·{' '}
                      {overview.stats.byAcademicStatus.COMPLETED} Completed
                    </p>
                  </div>
                  <div className="cph-card rounded-xl p-5">
                    <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">Pending Approvals</p>
                    <p className="text-2xl font-semibold text-[#5B4DF5] dark:text-[#9D95FF] mt-1 cph-tabular">
                      {overview.stats.pendingApprovalsCount}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                      {overview.stats.byAcademicStatus.CHANGES_REQUESTED} Changes Requested
                    </p>
                  </div>
                  <div className="cph-card rounded-xl p-5">
                    <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">Pending Admin Actions</p>
                    <p className="text-2xl font-semibold text-amber-600 dark:text-amber-400 mt-1 cph-tabular">
                      {overview.stats.unassignedGuideCount + overview.stats.approvedAwaitingScheduleCount}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                      {overview.stats.unassignedGuideCount} Unassigned Guides ·{' '}
                      {overview.stats.approvedAwaitingScheduleCount} Awaiting Schedule
                    </p>
                  </div>
                </div>

                    <div className="cph-card rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                          Manage Repository & Direct Project Publishing
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                          Create, preview, edit, publish, unpublish, or archive official projects in the Student Project Repository.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setTab('REPOSITORY')}
                          className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-slate-800 dark:text-zinc-100 hover:border-[#6658FF] cursor-pointer"
                        >
                          Manage Repository
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTab('REPOSITORY')
                            setOpenAddProjectNonce((n) => n + 1)
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#6658FF] hover:bg-[#5346E8] text-white text-xs font-semibold cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add New Project</span>
                        </button>
                      </div>
                    </div>

                    <div className="cph-card rounded-xl p-5 sm:p-6 space-y-3">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                    Academic Lifecycle Breakdown
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    {Object.entries(overview.stats.byAcademicStatus).map(([status, count]) => (
                      <div key={status} className="rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900/60 px-3 py-2.5 flex items-center justify-between">
                        <span className="font-medium text-slate-600 dark:text-zinc-400">{status.replace(/_/g, ' ')}</span>
                        <span className="font-semibold text-slate-900 dark:text-zinc-100 cph-tabular">{count}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Live Faculty Supervision Workload */}
                <div className="cph-card rounded-xl p-5 sm:p-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                      Faculty Guide Supervision Workload
                    </h2>
                    <span className="text-xs text-slate-500 dark:text-zinc-400">
                      {guides.length} active faculty guide(s)
                    </span>
                  </div>
                  {guides.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-zinc-400">No active faculty accounts available yet.</p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                      {guides.map((g) => {
                        const assignedRegs = overview.registrations.filter(
                          (r) => r.project.facultyGuide?.facultyId === g.id
                        )
                        const activeRegs = assignedRegs.filter((r) =>
                          ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'IN_PROGRESS'].includes(
                            r.project.academicStatus || ''
                          )
                        )
                        return (
                          <div
                            key={g.id}
                            className="rounded-lg border border-slate-200 dark:border-zinc-800 p-3.5 bg-slate-50/70 dark:bg-zinc-900/50 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="font-semibold text-slate-900 dark:text-zinc-100 truncate">{g.fullName}</p>
                              <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-500/15 text-[#5B4DF5] dark:text-indigo-300 cph-tabular">
                                {assignedRegs.length} team(s)
                              </span>
                            </div>
                            <p className="text-slate-500 dark:text-zinc-400 truncate">{g.department}</p>
                            <p className="text-[11px] text-slate-600 dark:text-zinc-400">
                              {activeRegs.length} active in lifecycle
                            </p>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </section>
            )}

            {tab === 'REPOSITORY' && (
              <AdminRepositoryManager
                openFormNonce={openAddProjectNonce}
                onStatsChanged={() => loadOverview(true)}
              />
            )}

            {tab === 'USERS' && (
              <div className="space-y-6">
              {/* Pending Faculty Access Requests */}
              {facultyRequests.some((r) => r.approvalStatus === 'PENDING_APPROVAL') && (
                <section className="bg-amber-50/70 rounded-3xl border border-amber-200 p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-extrabold text-[#0B192C]">
                        Pending Faculty Access Requests (
                        {facultyRequests.filter((r) => r.approvalStatus === 'PENDING_APPROVAL').length})
                      </h2>
                      <p className="text-xs text-slate-600">
                        Applicants remain inactive and cannot sign in or supervise projects until approved.
                      </p>
                    </div>
                  </div>
                  <div className="space-y-3">
                    {facultyRequests
                      .filter((r) => r.approvalStatus === 'PENDING_APPROVAL')
                      .map((r) => (
                        <div
                          key={r.id}
                          className="rounded-2xl border border-amber-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                        >
                          <div className="space-y-1">
                            <p className="font-bold text-sm text-[#0B192C]">
                              {r.fullName}{' '}
                              <span className="text-xs font-medium text-slate-500">({r.email})</span>
                            </p>
                            <p className="text-slate-600">
                              {r.department || 'Engineering'}
                              {r.collegeName ? ` · ${r.collegeName}` : ''}
                            </p>
                            {r.requestedReason && (
                              <p className="text-slate-500 italic">Note: &ldquo;{r.requestedReason}&rdquo;</p>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() => void handleReviewFacultyRequest(r, 'APPROVE')}
                              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer disabled:opacity-50"
                            >
                              Approve Faculty
                            </button>
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() => void handleReviewFacultyRequest(r, 'REJECT')}
                              className="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold cursor-pointer disabled:opacity-50"
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                </section>
              )}

              {/* Cryptographic Faculty Invitations */}
              <section className="cph-card rounded-xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-[#6658FF] dark:text-[#8E83FF]" />
                      <span>Faculty Invitations</span>
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      Issue single-use, email-bound invitation tokens (stored hashed server-side with automatic expiry).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowInviteForm((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#6658FF] hover:bg-[#5346E8] text-white text-xs font-semibold cursor-pointer transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Invite Faculty
                  </button>
                </div>

                {issuedInviteToken && (
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 space-y-2 text-xs text-emerald-950">
                    <p className="font-bold">
                      One-Time Invitation Issued for {issuedInviteToken.intendedEmail} (not stored in plaintext — copy now):
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        readOnly
                        aria-label="Generated faculty invitation link"
                        value={`${window.location.origin}${issuedInviteToken.invitePath}`}
                        className="flex-1 rounded-xl border border-emerald-200 bg-white px-3 py-2 font-mono text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(issuedInviteToken.token)
                          setSuccessMsg('Copied raw invitation token to clipboard.')
                        }}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-700 text-white font-bold cursor-pointer shrink-0"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Copy Token
                      </button>
                    </div>
                  </div>
                )}

                {showInviteForm && (
                  <form
                    onSubmit={handleCreateInvitation}
                    className="rounded-2xl border border-slate-200 bg-slate-50 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs"
                  >
                    <input
                      type="email"
                      value={invEmail}
                      onChange={(e) => setInvEmail(e.target.value)}
                      placeholder="Faculty Email *"
                      required
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2"
                    />
                    <input
                      value={invDept}
                      onChange={(e) => setInvDept(e.target.value)}
                      placeholder="Department"
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2"
                    />
                    <input
                      value={invInstitution}
                      onChange={(e) => setInvInstitution(e.target.value)}
                      placeholder="Institution Restriction (optional)"
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2"
                    />
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min={1}
                        max={720}
                        value={invExpiryHours}
                        onChange={(e) => setInvExpiryHours(Number(e.target.value) || 72)}
                        title="Expiry in hours"
                        className="w-20 rounded-xl border border-slate-200 bg-white px-2.5 py-2"
                      />
                      <button
                        type="submit"
                        disabled={isSaving}
                        className="flex-1 px-3.5 py-2 rounded-xl bg-[#6658FF] text-white font-bold cursor-pointer"
                      >
                        Generate
                      </button>
                    </div>
                  </form>
                )}

                {invitations.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500 uppercase">
                          <th className="py-2 pr-4">Intended Faculty</th>
                          <th className="py-2 pr-4">Scope</th>
                          <th className="py-2 pr-4">Token</th>
                          <th className="py-2 pr-4">Status</th>
                          <th className="py-2 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {invitations.map((inv) => (
                          <tr key={inv.id}>
                            <td className="py-2.5 pr-4 font-semibold text-slate-800">{inv.intendedEmail}</td>
                            <td className="py-2.5 pr-4 text-slate-600">
                              {inv.department || 'Any Dept'}
                              {inv.institutionName ? ` · ${inv.institutionName}` : ''}
                            </td>
                            <td className="py-2.5 pr-4 font-mono text-slate-500">{inv.tokenPreview}</td>
                            <td className="py-2.5 pr-4">
                              <span
                                className={`px-2 py-0.5 rounded-full font-bold ${
                                  inv.status === 'ACTIVE'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : inv.status === 'CONSUMED'
                                    ? 'bg-indigo-50 text-indigo-700'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {inv.status}
                              </span>
                            </td>
                            <td className="py-2.5 text-right">
                              {inv.status === 'ACTIVE' ? (
                                <button
                                  type="button"
                                  onClick={() => handleRevokeInvitation(inv)}
                                  className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-700 font-bold hover:bg-rose-50 cursor-pointer"
                                >
                                  Revoke
                                </button>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="cph-card rounded-xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 flex-1">
                    <div className="relative flex-1 min-w-[200px] max-w-sm">
                      <Search className="w-4 h-4 text-slate-400 dark:text-zinc-500 absolute left-3 top-2.5" />
                      <input
                        aria-label="Search users"
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        placeholder="Search by name, email, USN/ID..."
                        className="w-full rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-zinc-100"
                      />
                    </div>
                    <select
                      aria-label="Filter users by role"
                      value={userRoleFilter}
                      onChange={(e) => setUserRoleFilter(e.target.value as any)}
                      className="rounded-lg border border-slate-200 dark:border-zinc-800 px-3 py-2 text-xs bg-white dark:bg-zinc-900 text-slate-800 dark:text-zinc-100 font-medium"
                    >
                      <option value="ALL">All Roles</option>
                      <option value="student">Students</option>
                      <option value="faculty">Faculty</option>
                      <option value="admin">Admins</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowProvisionForm((p) => !p)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#6658FF] text-white text-xs font-semibold hover:bg-[#5346E8] cursor-pointer transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Provision Account
                  </button>
                </div>

                {showProvisionForm && (
                  <form
                    onSubmit={handleProvisionUser}
                    className="rounded-2xl border border-slate-200 bg-slate-50 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs"
                  >
                    <input
                      value={newFullName}
                      onChange={(e) => setNewFullName(e.target.value)}
                      placeholder="Full Name *"
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2"
                      required
                    />
                    <input
                      type="email"
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder="Institutional Email *"
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2"
                      required
                    />
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Initial Password (min 8 chars) *"
                      minLength={8}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2"
                      required
                    />
                    <select
                      value={newRole}
                      onChange={(e) => setNewRole(e.target.value as any)}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2"
                    >
                      <option value="faculty">Faculty</option>
                      <option value="student">Student</option>
                      <option value="admin">Admin</option>
                    </select>
                    <input
                      value={newDepartment}
                      onChange={(e) => setNewDepartment(e.target.value)}
                      placeholder="Department"
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2"
                    />
                    <div className="flex gap-2">
                      <input
                        value={newUsnOrEmp}
                        onChange={(e) => setNewUsnOrEmp(e.target.value)}
                        placeholder="USN / Emp ID"
                        className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2"
                      />
                      <button
                        type="submit"
                        disabled={isSaving}
                        className="px-4 py-2 rounded-xl bg-[#0B192C] text-white font-bold cursor-pointer"
                      >
                        Create
                      </button>
                    </div>
                  </form>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 uppercase">
                        <th className="py-2.5 pr-4">User</th>
                        <th className="py-2.5 pr-4">Role</th>
                        <th className="py-2.5 pr-4">Department</th>
                        <th className="py-2.5 pr-4">Status</th>
                        <th className="py-2.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredUsers.map((u) => (
                        <tr key={u.id}>
                          <td className="py-3 pr-4">
                            <p className="font-bold text-[#0B192C]">{u.fullName}</p>
                            <p className="text-slate-500">
                              {u.email}
                              {u.usnOrEmployeeId ? ` · ${u.usnOrEmployeeId}` : ''}
                            </p>
                          </td>
                          <td className="py-3 pr-4 uppercase font-bold text-slate-600">{u.role}</td>
                          <td className="py-3 pr-4 text-slate-600">{u.department || '—'}</td>
                          <td className="py-3 pr-4">
                            <span
                              className={`px-2 py-0.5 rounded-full font-bold ${
                                u.isActive
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-rose-50 text-rose-700'
                              }`}
                            >
                              {u.isActive ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td className="py-3 text-right">
                            <button
                              type="button"
                              disabled={isSaving || u.id === currentUser?.id}
                              onClick={() => handleToggleUserStatus(u)}
                              className="px-3 py-1 rounded-lg border border-slate-200 font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                            >
                              {u.isActive ? 'Deactivate' : 'Activate'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
              </div>
            )}

            {tab === 'PROJECTS' && (
              <section className="space-y-4">
                {overview.registrations.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-2xl border border-slate-200 px-4 py-3 text-xs">
                    <span className="font-semibold text-slate-600">
                      Showing{' '}
                      {
                        overview.registrations.filter(
                          (b) =>
                            !onlyUnassignedGuides ||
                            !b.project.facultyGuide?.facultyId ||
                            b.project.facultyGuide.facultyId === 'faculty-guide-default'
                        ).length
                      }{' '}
                      of {overview.registrations.length} registrations
                    </span>
                    <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={onlyUnassignedGuides}
                        onChange={(e) => setOnlyUnassignedGuides(e.target.checked)}
                        className="rounded accent-[#6658FF]"
                      />
                      <span>Needs Guide Allocation Only</span>
                    </label>
                  </div>
                )}

                {overview.registrations.length === 0 ? (
                  <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                    No student project registrations have been created yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-7 space-y-3">
                      {overview.registrations
                        .filter(
                          (b) =>
                            !onlyUnassignedGuides ||
                            !b.project.facultyGuide?.facultyId ||
                            b.project.facultyGuide.facultyId === 'faculty-guide-default'
                        )
                        .map((bundle) => {
                        const selectedGuideValue =
                          guideDraftByProject[bundle.project.id] ??
                          bundle.project.facultyGuide?.facultyId ??
                          ''
                        return (
                          <div
                            key={bundle.project.id}
                            className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-2 text-[11px] font-bold">
                                  <span className="text-[#6658FF] uppercase">
                                    {bundle.project.projectType || 'MINI_PROJECT'}
                                  </span>
                                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                                    Academic: {bundle.project.academicStatus}
                                  </span>
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                                    <Lock className="w-3 h-3" />
                                    {bundle.project.publicationStatus || 'NOT_PUBLISHED'}
                                  </span>
                                </div>
                                <h3 className="text-base font-extrabold text-[#0B192C] mt-1">
                                  {bundle.project.title}
                                </h3>
                                <p className="text-xs text-slate-500">
                                  {bundle.project.department} · Team:{' '}
                                  {bundle.team?.name || 'No team'} ({bundle.project.teamMembers.length} members)
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => setSelectedProject(bundle)}
                                className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                              >
                                Inspect
                              </button>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
                              <UserCheck className="w-4 h-4 text-[#6658FF]" />
                              <select
                                aria-label={`Select faculty guide for ${bundle.project.title}`}
                                value={selectedGuideValue}
                                onChange={(e) =>
                                  setGuideDraftByProject((prev) => ({
                                    ...prev,
                                    [bundle.project.id]: e.target.value,
                                  }))
                                }
                                className="flex-1 min-w-[200px] rounded-xl border border-slate-200 px-3 py-1.5 bg-white"
                              >
                                <option value="">-- Select Faculty Guide --</option>
                                {guides.map((g) => (
                                  <option key={g.id} value={g.id}>
                                    {g.fullName} ({g.department})
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={isSaving || !selectedGuideValue}
                                onClick={() => handleAssignGuide(bundle)}
                                className="px-3.5 py-1.5 rounded-xl bg-[#0B192C] text-white font-bold hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                              >
                                Assign Guide
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>

                    <aside className="lg:col-span-5">
                      {selectedProject ? (
                        <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-4 text-xs">
                          <h3 className="text-base font-extrabold text-[#0B192C]">
                            {selectedProject.project.title}
                          </h3>
                          <p className="text-slate-600">{selectedProject.project.problemStatement}</p>
                          <div>
                            <p className="font-bold text-slate-500 uppercase mb-1 flex items-center gap-1">
                              <Users className="w-3.5 h-3.5" /> Team Members
                            </p>
                            <ul className="space-y-1">
                              {selectedProject.project.teamMembers.map((m, i) => (
                                <li key={`${m.name}-${i}`} className="text-slate-700">
                                  • {m.name} ({m.role || 'Member'})
                                </li>
                              ))}
                            </ul>
                          </div>
                          <div>
                            <p className="font-bold text-slate-500 uppercase mb-1 flex items-center gap-1">
                              <History className="w-3.5 h-3.5" /> Lifecycle History
                            </p>
                            <div className="space-y-1.5 max-h-60 overflow-y-auto">
                              {(selectedProject.auditHistory || []).map((log, i) => (
                                <div key={`${log.timestamp}-${i}`} className="rounded-lg bg-slate-50 p-2 border border-slate-100">
                                  <p className="font-bold text-[#0B192C]">{log.action}</p>
                                  {log.notes && <p className="text-slate-600">{log.notes}</p>}
                                  <p className="text-[10px] text-slate-400">
                                    {log.actorName || log.actorRole} · {new Date(log.timestamp).toLocaleString()}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                          Select a registered project to inspect its team details and lifecycle history.
                        </div>
                      )}
                    </aside>
                  </div>
                )}
              </section>
            )}

            {tab === 'AUDIT' && (
              <section className="cph-card rounded-xl p-5 sm:p-6 space-y-4">
                <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-[#6658FF] dark:text-[#8E83FF]" />
                  <span>Recent Lifecycle &amp; Administrative Activity</span>
                </h2>
                {overview.recentAuditLogs.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-zinc-400">No lifecycle audit events recorded yet.</p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {overview.recentAuditLogs.map((log, idx) => (
                      <div
                        key={`${log.projectId}-${idx}`}
                        className="rounded-lg border border-slate-200 dark:border-zinc-800 px-4 py-3 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-zinc-100">
                            {log.action} — {log.projectTitle || log.projectId}
                          </p>
                          <p className="text-slate-600 dark:text-zinc-400">{log.notes || 'Status transition recorded'}</p>
                        </div>
                        <span className="text-[11px] text-slate-400 dark:text-zinc-500 cph-tabular">
                          {log.actorName || log.actorRole} · {new Date(log.timestamp).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </div>
      {confirmDialog && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-confirm-title"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-slate-200 shadow-2xl space-y-4">
            <div className="space-y-1.5">
              <h2 id="admin-confirm-title" className="text-base font-extrabold text-[#0B192C]">
                {confirmDialog.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{confirmDialog.message}</p>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setConfirmDialog(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={async () => {
                  const fn = confirmDialog.onConfirm
                  setConfirmDialog(null)
                  await fn()
                }}
                className={`px-4 py-2 rounded-xl text-xs font-bold text-white cursor-pointer disabled:opacity-50 ${
                  confirmDialog.tone === 'danger'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-[#0B192C] hover:bg-slate-800'
                }`}
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  )
}

export default AdminPortalPage
