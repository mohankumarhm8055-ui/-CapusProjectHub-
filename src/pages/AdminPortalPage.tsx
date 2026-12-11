import React, { useEffect, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  History,
  Lock,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react'
import Footer from '../components/Footer'
import Navbar from '../components/Navbar'
import { authService } from '../services/authService'
import {
  lifecycleApiService,
  type AdminOverviewResponse,
  type AdminUserItem,
  type FacultyGuideDirectoryItem,
  type RegistrationDetailBundle,
} from '../services/lifecycleApiService'

type AdminTab = 'DASHBOARD' | 'USERS' | 'PROJECTS' | 'AUDIT'

export const AdminPortalPage: React.FC = () => {
  const currentUser = authService.getCurrentUser()
  const isAdmin = currentUser?.role === 'admin'

  const [tab, setTab] = useState<AdminTab>('DASHBOARD')
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null)
  const [guides, setGuides] = useState<FacultyGuideDirectoryItem[]>([])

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

  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const loadOverview = async () => {
    if (!isAdmin) {
      setIsLoading(false)
      return
    }
    setIsLoading(true)
    setErrorMsg(null)
    try {
      const [ov, gList] = await Promise.all([
        lifecycleApiService.getAdminOverview(),
        lifecycleApiService.listGuides(),
      ])
      setOverview(ov)
      setGuides(gList)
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
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
        <Navbar />
        <main className="flex-1 max-w-3xl mx-auto px-4 py-16 text-center space-y-3">
          <ShieldAlert className="w-12 h-12 text-rose-500 mx-auto" />
          <h1 className="text-2xl font-extrabold text-[#0B192C]">Administrator Access Required</h1>
          <p className="text-sm text-slate-600">
            This portal is restricted to verified institutional administrators.
          </p>
        </main>
        <Footer />
      </div>
    )
  }

  const handleToggleUserStatus = async (user: AdminUserItem) => {
    if (user.id === currentUser?.id) {
      setErrorMsg('You cannot deactivate your own active administrator session.')
      return
    }
    const actionLabel = user.isActive ? 'deactivate' : 'activate'
    if (!window.confirm(`Confirm: ${actionLabel} account for ${user.fullName} (${user.email})?`)) {
      return
    }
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

  const handleAssignGuide = async (bundle: RegistrationDetailBundle) => {
    const nextGuideId =
      guideDraftByProject[bundle.project.id] ?? bundle.project.facultyGuide?.facultyId ?? ''
    if (!nextGuideId) {
      setErrorMsg('Select a faculty guide before confirming assignment.')
      return
    }
    const guideObj = guides.find((g) => g.id === nextGuideId)
    if (
      !window.confirm(
        `Confirm guide allocation: Assign "${guideObj?.fullName || nextGuideId}" to "${bundle.project.title}"?`
      )
    ) {
      return
    }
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
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Navbar />
      <main className="flex-1 py-8 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <section className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#6658FF] mb-1">
              <ShieldCheck className="w-4 h-4" />
              <span>Institutional Administration</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B192C]">
              CampusProjectHub Admin Portal
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Monitor registered academic projects, manage student and faculty accounts, allocate project guides, and inspect audit trails.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'DASHBOARD', label: 'Dashboard' },
                { id: 'USERS', label: 'Users' },
                { id: 'PROJECTS', label: 'Projects & Guides' },
                { id: 'AUDIT', label: 'Audit & Actions' },
              ] as Array<{ id: AdminTab; label: string }>
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  tab === t.id
                    ? 'bg-[#0B192C] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </section>

        {errorMsg && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {isLoading || !overview ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            Loading live institutional data...
          </div>
        ) : (
          <>
            {tab === 'DASHBOARD' && (
              <section className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white rounded-2xl border border-slate-200 p-5">
                    <p className="text-xs font-bold text-slate-500 uppercase">Registered Users</p>
                    <p className="text-2xl font-extrabold text-[#0B192C] mt-1">
                      {overview.stats.totalUsers}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      {overview.stats.studentsCount} Students · {overview.stats.facultyCount} Faculty
                    </p>
                  </div>
                  <div className="bg-white rounded-2xl border border-slate-200 p-5">
                    <p className="text-xs font-bold text-slate-500 uppercase">Registered Projects</p>
                    <p className="text-2xl font-extrabold text-[#0B192C] mt-1">
                      {overview.stats.totalRegistrations}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      {overview.stats.byAcademicStatus.IN_PROGRESS} In Progress ·{' '}
                      {overview.stats.byAcademicStatus.COMPLETED} Completed
                    </p>
                  </div>
                  <div className="bg-white rounded-2xl border border-slate-200 p-5">
                    <p className="text-xs font-bold text-slate-500 uppercase">Pending Approvals</p>
                    <p className="text-2xl font-extrabold text-blue-700 mt-1">
                      {overview.stats.pendingApprovalsCount}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      {overview.stats.byAcademicStatus.CHANGES_REQUESTED} Changes Requested
                    </p>
                  </div>
                  <div className="bg-white rounded-2xl border border-slate-200 p-5">
                    <p className="text-xs font-bold text-slate-500 uppercase">Pending Admin Actions</p>
                    <p className="text-2xl font-extrabold text-amber-700 mt-1">
                      {overview.stats.unassignedGuideCount + overview.stats.approvedAwaitingScheduleCount}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      {overview.stats.unassignedGuideCount} Unassigned Guides ·{' '}
                      {overview.stats.approvedAwaitingScheduleCount} Awaiting Schedule
                    </p>
                  </div>
                </div>

                <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-3">
                  <h2 className="text-base font-extrabold text-[#0B192C]">
                    Academic Lifecycle Breakdown
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    {Object.entries(overview.stats.byAcademicStatus).map(([status, count]) => (
                      <div key={status} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 flex items-center justify-between">
                        <span className="font-bold text-slate-600">{status.replace(/_/g, ' ')}</span>
                        <span className="font-extrabold text-[#0B192C]">{count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {tab === 'USERS' && (
              <section className="bg-white rounded-3xl border border-slate-200 p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 flex-1">
                    <div className="relative flex-1 min-w-[200px] max-w-sm">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        placeholder="Search by name, email, USN/ID..."
                        className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-xs"
                      />
                    </div>
                    <select
                      value={userRoleFilter}
                      onChange={(e) => setUserRoleFilter(e.target.value as any)}
                      className="rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white font-semibold"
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
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#6658FF] text-white text-xs font-bold hover:bg-[#5547EE] cursor-pointer"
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
            )}

            {tab === 'PROJECTS' && (
              <section className="space-y-4">
                {overview.registrations.length === 0 ? (
                  <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                    No student project registrations have been created yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-7 space-y-3">
                      {overview.registrations.map((bundle) => {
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
              <section className="bg-white rounded-3xl border border-slate-200 p-6 space-y-4">
                <h2 className="text-base font-extrabold text-[#0B192C] flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-[#6658FF]" />
                  <span>Recent Lifecycle &amp; Administrative Activity</span>
                </h2>
                {overview.recentAuditLogs.length === 0 ? (
                  <p className="text-xs text-slate-500">No lifecycle audit events recorded yet.</p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {overview.recentAuditLogs.map((log, idx) => (
                      <div
                        key={`${log.projectId}-${idx}`}
                        className="rounded-2xl border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <p className="font-bold text-[#0B192C]">
                            {log.action} — {log.projectTitle || log.projectId}
                          </p>
                          <p className="text-slate-600">{log.notes || 'Status transition recorded'}</p>
                        </div>
                        <span className="text-[11px] text-slate-400">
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
      </main>
      <Footer />
    </div>
  )
}

export default AdminPortalPage
