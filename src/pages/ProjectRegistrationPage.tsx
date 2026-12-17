import React, { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  AlertTriangle,
  Bot,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  FolderPlus,
  Lock,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import AppShell from '../components/layout/AppShell'
import { AcademicProfileCard } from '../components/onboarding/AcademicProfileCard'
import { authService } from '../services/authService'
import {
  repositoryService,
  type IdeaComparisonResponse,
} from '../services/repositoryService'
import {
  lifecycleApiService,
  type AcademicProjectStatus,
  type AcademicProjectType,
  type FacultyGuideDirectoryItem,
  type ProjectTeamItem,
  type RegistrationDetailBundle,
} from '../services/lifecycleApiService'

const STATUS_BADGE: Record<AcademicProjectStatus, { label: string; className: string }> = {
  DRAFT: { label: 'Draft', className: 'bg-slate-100 text-slate-700 border-slate-200' },
  SUBMITTED: { label: 'Submitted for Review', className: 'bg-blue-50 text-blue-700 border-blue-200' },
  UNDER_REVIEW: { label: 'Under Faculty Review', className: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  CHANGES_REQUESTED: { label: 'Changes Requested', className: 'bg-amber-50 text-amber-800 border-amber-300' },
  APPROVED: { label: 'Approved', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  IN_PROGRESS: { label: 'In Progress (Scheduled)', className: 'bg-violet-50 text-violet-700 border-violet-200' },
  COMPLETED: { label: 'Completed', className: 'bg-teal-50 text-teal-700 border-teal-200' },
  REJECTED: { label: 'Rejected', className: 'bg-rose-50 text-rose-700 border-rose-200' },
}

const splitLinesOrCommas = (val: string) =>
  val
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean)

export const ProjectRegistrationPage: React.FC = () => {
  const navigate = useNavigate()
  const [currentUser, setCurrentUser] = useState(() => authService.getCurrentUser())
  const isStudent = currentUser?.role === 'student'
  const needsAcademicProfile = Boolean(
    isStudent && currentUser?.profileStatus && !currentUser.profileStatus.projectEligible
  )

  useEffect(() => {
    const sync = () => setCurrentUser(authService.getCurrentUser())
    window.addEventListener('cph:auth-changed', sync)
    return () => window.removeEventListener('cph:auth-changed', sync)
  }, [])

  const [registrations, setRegistrations] = useState<RegistrationDetailBundle[]>([])
  const [teams, setTeams] = useState<ProjectTeamItem[]>([])
  const [guides, setGuides] = useState<FacultyGuideDirectoryItem[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [showCreateForm, setShowCreateForm] = useState(false)

  // Registration Form State
  const [projectType, setProjectType] = useState<AcademicProjectType>('MINI_PROJECT')
  const [title, setTitle] = useState('')
  const [domain, setDomain] = useState('Web & Full-Stack Engineering')
  const [problemStatement, setProblemStatement] = useState('')
  const [scope, setScope] = useState('')
  const [objectivesText, setObjectivesText] = useState('')
  const [featuresText, setFeaturesText] = useState('')
  const [techText, setTechText] = useState('React, TypeScript, Node.js, MongoDB')
  const [outcomesText, setOutcomesText] = useState('')
  const [academicYear, setAcademicYear] = useState(currentUser?.academicYear || '2026-27')
  const [department, setDepartment] = useState(
    currentUser?.department || 'Computer Science & Engineering'
  )
  const [semester, setSemester] = useState(currentUser?.semesterOrDesignation || '7th Semester')
  const [facultyGuideId, setFacultyGuideId] = useState('')
  const [submitComments, setSubmitComments] = useState('')

  // Team Form State
  const [newTeamName, setNewTeamName] = useState('')
  const [newTeamMax, setNewTeamMax] = useState(4)
  const [inviteIdentifier, setInviteIdentifier] = useState('')

  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [duplicateCheck, setDuplicateCheck] = useState<IdeaComparisonResponse | null>(null)
  const [isScanningDupes, setIsScanningDupes] = useState(false)

  const handleCheckDuplicates = async () => {
    const cleanTitle = title.trim()
    const cleanDesc = `${problemStatement.trim()} ${scope.trim()}`.trim()
    if (cleanTitle.length < 3 || cleanDesc.length < 10) {
      setErrorMsg(
        'Enter at least a project title (3+ chars) and problem/scope description (10+ chars) to scan the repository.'
      )
      return
    }
    setIsScanningDupes(true)
    setErrorMsg(null)
    try {
      const result = await repositoryService.compareIdea({
        title: cleanTitle,
        description: cleanDesc,
        technologies: splitLinesOrCommas(techText),
      })
      setDuplicateCheck(result)
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to run repository duplicate scan.')
    } finally {
      setIsScanningDupes(false)
    }
  }

  const handleRefineWithAIMentor = () => {
    navigate('/ai-mentor', {
      state: {
        initialPrompt: `Help me refine and differentiate my project proposal "${title.trim() || 'Untitled Project'}". Problem statement: ${problemStatement.trim() || 'N/A'}. Tech stack: ${techText}. Please identify duplicate risks, missing core features, and suggest realistic weekly milestones.`,
      },
    })
  }

  const loadData = async (focusProjectId?: string) => {
    setIsLoading(true)
    setErrorMsg(null)
    try {
      const [regList, teamList, guideList] = await Promise.all([
        lifecycleApiService.listMyRegistrations(),
        lifecycleApiService.listMyTeams(),
        lifecycleApiService.listGuides(),
      ])
      setRegistrations(regList)
      setTeams(teamList)
      setGuides(guideList)
      const targetId = focusProjectId || selectedId || regList[0]?.project.id || null
      setSelectedId(targetId)
      const active = regList.find((r) => r.project.id === targetId)
      if (active) {
        hydrateForm(active)
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load academic project workspace.')
    } finally {
      setIsLoading(false)
    }
  }

  const hydrateForm = (bundle: RegistrationDetailBundle) => {
    const p = bundle.project
    setProjectType(p.projectType || 'MINI_PROJECT')
    setTitle(p.title)
    setDomain(p.domain || p.department || '')
    setProblemStatement(p.problemStatement)
    setScope(p.scope || '')
    setObjectivesText((p.objectives || []).join('\n'))
    setFeaturesText((p.features || []).join('\n'))
    setTechText((p.technologyStack || []).map((t) => t.name).join(', '))
    setOutcomesText((p.expectedOutcomes || []).join('\n'))
    setAcademicYear(p.academicYear)
    setDepartment(p.department)
    setSemester(p.semester || '7th Semester')
    setFacultyGuideId(p.facultyGuide?.facultyId || '')
  }

  const resetForm = () => {
    setProjectType('MINI_PROJECT')
    setTitle('')
    setDomain('Web & Full-Stack Engineering')
    setProblemStatement('')
    setScope('')
    setObjectivesText('')
    setFeaturesText('')
    setTechText('React, TypeScript, Node.js, MongoDB')
    setOutcomesText('')
    setAcademicYear('2026-2027')
    setDepartment(currentUser?.department || 'Computer Science & Engineering')
    setSemester('7th Semester')
    setFacultyGuideId('')
    setSubmitComments('')
  }

  useEffect(() => {
    loadData()
  }, [])

  const selected = registrations.find((r) => r.project.id === selectedId) || null
  const pendingInvitations = teams.filter((t) =>
    t.members.some((m) => m.studentId === currentUser?.id && m.invitationStatus === 'PENDING')
  )

  const handleCreate = async (submitImmediately: boolean) => {
    setErrorMsg(null)
    setSuccessMsg(null)
    const objectives = splitLinesOrCommas(objectivesText)
    const proposedFeatures = splitLinesOrCommas(featuresText)
    const technologies = splitLinesOrCommas(techText)
    const expectedOutcomes = splitLinesOrCommas(outcomesText)
    if (
      !title.trim() ||
      problemStatement.trim().length < 10 ||
      !scope.trim() ||
      objectives.length === 0 ||
      proposedFeatures.length === 0 ||
      technologies.length === 0 ||
      expectedOutcomes.length === 0
    ) {
      setErrorMsg(
        'Complete all required fields: Title, Problem Statement (10+ chars), Scope, Objectives, Proposed Features, Technologies, and Expected Outcomes.'
      )
      return
    }
    setIsSaving(true)
    try {
      const created = await lifecycleApiService.createRegistration({
        projectType,
        title: title.trim(),
        problemStatement: problemStatement.trim(),
        objectives,
        proposedFeatures,
        scope: scope.trim(),
        domain: domain.trim(),
        technologies,
        expectedOutcomes,
        academicYear: academicYear.trim(),
        department: department.trim(),
        semester: semester.trim(),
        facultyGuideId: facultyGuideId || undefined,
        submitImmediately,
      })
      setShowCreateForm(false)
      setSuccessMsg(
        submitImmediately
          ? 'Project registration created and submitted for faculty review.'
          : 'Project registration draft saved.'
      )
      await loadData(created.project.id)
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to create project registration.')
    } finally {
      setIsSaving(false)
    }
  }

  const handleUpdateAndOptionallySubmit = async (andSubmit: boolean) => {
    if (!selected) return
    setErrorMsg(null)
    setSuccessMsg(null)
    setIsSaving(true)
    try {
      await lifecycleApiService.updateRegistration(selected.project.id, {
        projectType,
        title: title.trim(),
        problemStatement: problemStatement.trim(),
        objectives: splitLinesOrCommas(objectivesText),
        proposedFeatures: splitLinesOrCommas(featuresText),
        scope: scope.trim(),
        domain: domain.trim(),
        technologies: splitLinesOrCommas(techText),
        expectedOutcomes: splitLinesOrCommas(outcomesText),
        academicYear: academicYear.trim(),
        department: department.trim(),
        semester: semester.trim(),
        facultyGuideId: facultyGuideId || undefined,
      })
      if (andSubmit) {
        await lifecycleApiService.submitRegistration(selected.project.id, {
          facultyGuideId: facultyGuideId || undefined,
          comments: submitComments.trim() || undefined,
        })
        setSubmitComments('')
        setSuccessMsg('Project registration submitted for faculty review.')
      } else {
        setSuccessMsg('Project registration changes saved.')
      }
      await loadData(selected.project.id)
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update registration.')
    } finally {
      setIsSaving(false)
    }
  }

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selected || !newTeamName.trim()) return
    setIsSaving(true)
    setErrorMsg(null)
    try {
      await lifecycleApiService.createTeam({
        projectId: selected.project.id,
        name: newTeamName.trim(),
        maxMembers: newTeamMax,
      })
      setNewTeamName('')
      setSuccessMsg('Project team created.')
      await loadData(selected.project.id)
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to create team.')
    } finally {
      setIsSaving(false)
    }
  }

  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selected?.team || !inviteIdentifier.trim()) return
    setIsSaving(true)
    setErrorMsg(null)
    try {
      await lifecycleApiService.inviteTeamMember(selected.team.id, inviteIdentifier.trim())
      setInviteIdentifier('')
      setSuccessMsg('Team invitation sent.')
      await loadData(selected.project.id)
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to send invitation.')
    } finally {
      setIsSaving(false)
    }
  }

  const handleRespondInvite = async (teamId: string, decision: 'ACCEPT' | 'REJECT') => {
    setIsSaving(true)
    setErrorMsg(null)
    try {
      await lifecycleApiService.respondTeamInvitation(teamId, decision)
      setSuccessMsg(`Team invitation ${decision === 'ACCEPT' ? 'accepted' : 'declined'}.`)
      await loadData()
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to respond to invitation.')
    } finally {
      setIsSaving(false)
    }
  }

  const handleRemoveOrLeave = async (teamId: string, studentId: string) => {
    setIsSaving(true)
    setErrorMsg(null)
    try {
      await lifecycleApiService.removeTeamMember(teamId, studentId)
      setSuccessMsg('Team membership updated.')
      await loadData(selected?.project.id)
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update team membership.')
    } finally {
      setIsSaving(false)
    }
  }

  const currentAcademic = selected?.project.academicStatus || 'DRAFT'
  const isOwner = selected?.project.uploadedBy === currentUser?.id
  const canEditRegistration =
    Boolean(selected && isOwner) && ['DRAFT', 'CHANGES_REQUESTED', 'REJECTED'].includes(currentAcademic)
  const canEditTeam =
    Boolean(selected?.team && selected.team.status === 'ACTIVE' && currentAcademic !== 'APPROVED')

  return (
    <AppShell>
      <div className="space-y-6">
        <section className="cph-card rounded-2xl p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#6658FF] mb-1">
              <FolderPlus className="w-4 h-4" />
              <span>Academic Project Lifecycle</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B192C]">
              Project Registration &amp; Team Workspace
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Register mini or major projects, form authorized student teams, submit proposals for faculty review, and track approval into official schedules.
            </p>
          </div>
          {isStudent && !needsAcademicProfile && (
            <button
              type="button"
              onClick={() => {
                resetForm()
                setShowCreateForm(true)
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#6658FF] hover:bg-[#5547EE] text-white text-sm font-bold shadow-sm transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>New Registration</span>
            </button>
          )}
        </section>

        {isStudent && needsAcademicProfile && (
          <AcademicProfileCard
            user={currentUser}
            title="Academic Profile Required Before Project Registration"
            description="Complete your College / University, Department, USN / Student ID, Semester, and Academic Year to unlock project registration and team invitations."
            defaultExpanded={true}
            onCompleted={(updated) => {
              setCurrentUser(updated)
              if (updated.department) setDepartment(updated.department)
              if (updated.academicYear) setAcademicYear(updated.academicYear)
              if (updated.semesterOrDesignation) setSemester(updated.semesterOrDesignation)
              void loadData()
            }}
          />
        )}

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

        {/* Pending Team Invitations */}
        {pendingInvitations.length > 0 && (
          <section className="bg-amber-50/80 border border-amber-200 rounded-3xl p-5 space-y-3">
            <h2 className="text-sm font-extrabold text-amber-900 flex items-center gap-2">
              <UserPlus className="w-4 h-4" />
              <span>Pending Team Invitations ({pendingInvitations.length})</span>
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {pendingInvitations.map((t) => (
                <div
                  key={t.id}
                  className="bg-white rounded-2xl border border-amber-200 p-4 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-bold text-[#0B192C]">{t.name}</p>
                    <p className="text-xs text-slate-500">
                      Members: {t.members.filter((m) => m.invitationStatus === 'ACCEPTED').length}/{t.maxMembers}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => handleRespondInvite(t.id, 'ACCEPT')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Accept
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => handleRespondInvite(t.id, 'REJECT')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {showCreateForm ? (
          <section className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[#0B192C]">New Academic Project Registration</h2>
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Project Type *</label>
                <select
                  value={projectType}
                  onChange={(e) => setProjectType(e.target.value as AcademicProjectType)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 bg-white"
                >
                  <option value="MINI_PROJECT">Mini-Project</option>
                  <option value="MAJOR_PROJECT">Major / Capstone Project</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Domain *</label>
                <input
                  value={domain}
                  onChange={(e) => setDomain(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  placeholder="e.g., AI / Cloud / IoT"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-600 mb-1">Project Title *</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  placeholder="Enter official project title"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-600 mb-1">Problem Statement *</label>
                <textarea
                  rows={3}
                  value={problemStatement}
                  onChange={(e) => setProblemStatement(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  placeholder="Describe the real-world problem addressed (minimum 10 characters)"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-600 mb-1">Project Scope *</label>
                <textarea
                  rows={2}
                  value={scope}
                  onChange={(e) => setScope(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  placeholder="Boundaries, users, and target environment"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Objectives (one per line or comma-separated) *
                </label>
                <textarea
                  rows={3}
                  value={objectivesText}
                  onChange={(e) => setObjectivesText(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Proposed Features (one per line or comma-separated) *
                </label>
                <textarea
                  rows={3}
                  value={featuresText}
                  onChange={(e) => setFeaturesText(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Technologies *</label>
                <input
                  value={techText}
                  onChange={(e) => setTechText(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Expected Outcomes *
                </label>
                <input
                  value={outcomesText}
                  onChange={(e) => setOutcomesText(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  placeholder="Measurable deliverables & impact"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Department *</label>
                <input
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Academic Year *</label>
                  <input
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Semester</label>
                  <input
                    value={semester}
                    onChange={(e) => setSemester(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Faculty Guide (optional — Admin can also allocate later)
                </label>
                <select
                  value={facultyGuideId}
                  onChange={(e) => setFacultyGuideId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 bg-white"
                >
                  <option value="">Leave unassigned (Pending Admin Guide Allocation)</option>
                  {guides.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.fullName} — {g.department} ({g.designation})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                disabled={isSaving || isScanningDupes}
                onClick={() => void handleCheckDuplicates()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#6658FF]/30 bg-[#6658FF]/5 hover:bg-[#6658FF]/10 text-[#4F46E5] text-sm font-bold cursor-pointer disabled:opacity-50"
              >
                <Search className="w-4 h-4" />
                <span>{isScanningDupes ? 'Scanning Repository...' : 'Check Similar / Duplicate Projects'}</span>
              </button>
              <button
                type="button"
                onClick={handleRefineWithAIMentor}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold cursor-pointer"
              >
                <Bot className="w-4 h-4 text-[#6658FF]" />
                <span>Refine with AI Mentor</span>
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => handleCreate(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-bold cursor-pointer"
              >
                Save Draft
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => handleCreate(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#6658FF] hover:bg-[#5547EE] text-white text-sm font-bold cursor-pointer"
              >
                <Send className="w-4 h-4" />
                Submit for Review
              </button>
            </div>

            {duplicateCheck && (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-slate-900 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    <span>Repository Duplicate &amp; Overlap Intelligence</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => setDuplicateCheck(null)}
                    className="text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
                <p className="text-slate-700 leading-relaxed">{duplicateCheck.summary}</p>
                {duplicateCheck.matches.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {duplicateCheck.matches.slice(0, 4).map((m) => (
                      <div key={m.matchedProject.id} className="rounded-xl bg-white border border-slate-200 p-3 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <Link
                            to={`/explore-projects/${m.matchedProject.id}`}
                            className="font-bold text-[#4F46E5] hover:underline truncate"
                          >
                            {m.matchedProject.title}
                          </Link>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 shrink-0">
                            {m.classification.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <p className="text-slate-600 line-clamp-2">{m.pedagogicalCritique}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        ) : isLoading ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            Loading your academic project workspace...
          </div>
        ) : registrations.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-3">
            <ClipboardCheck className="w-10 h-10 text-[#6658FF] mx-auto" />
            <h2 className="text-lg font-extrabold text-[#0B192C]">No Project Registrations Yet</h2>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Start a mini-project or major-project registration to build your team, submit your proposal to a faculty guide, and unlock your schedule.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Sidebar: Project List */}
            <aside className="lg:col-span-4 space-y-3">
              {registrations.map((bundle) => {
                const st = bundle.project.academicStatus || 'DRAFT'
                const badge = STATUS_BADGE[st]
                const isSelected = bundle.project.id === selected?.project.id
                return (
                  <button
                    key={bundle.project.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(bundle.project.id)
                      hydrateForm(bundle)
                    }}
                    className={`w-full text-left rounded-2xl border p-4 transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-white border-[#6658FF] ring-2 ring-[#6658FF]/20 shadow-xs'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        {bundle.project.projectType === 'MAJOR_PROJECT' ? 'Major Project' : 'Mini Project'}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${badge.className}`}>
                        {badge.label}
                      </span>
                    </div>
                    <p className="text-sm font-extrabold text-[#0B192C] line-clamp-2">{bundle.project.title}</p>
                    <p className="text-xs text-slate-500 mt-1">
                      Guide: {bundle.project.facultyGuide?.name || 'Unassigned'}
                    </p>
                  </button>
                )
              })}
            </aside>

            {/* Right Workspace */}
            {selected && (
              <div className="lg:col-span-8 space-y-6">
                <section className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                            STATUS_BADGE[currentAcademic].className
                          }`}
                        >
                          Academic: {STATUS_BADGE[currentAcademic].label}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
                          <Lock className="w-3 h-3" />
                          Repository: {selected.project.publicationStatus || 'NOT_PUBLISHED'}
                        </span>
                      </div>
                      <h2 className="text-xl font-extrabold text-[#0B192C]">{selected.project.title}</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {selected.project.department} · {selected.project.academicYear} · Guide:{' '}
                        <strong>{selected.project.facultyGuide?.name}</strong>
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {selected.proposal && (
                        <Link
                          to={`/ai-mentor/proposals/${selected.proposal.id}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
                        >
                          <FileText className="w-3.5 h-3.5 text-[#6658FF]" />
                          Proposal Doc
                        </Link>
                      )}
                      {selected.schedule && (
                        <Link
                          to="/academic-schedule"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
                        >
                          <Calendar className="w-3.5 h-3.5" />
                          View Schedule
                        </Link>
                      )}
                    </div>
                  </div>

                  {/* Faculty Feedback Box */}
                  {selected.proposal?.submission?.facultyComments && (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs space-y-1">
                      <p className="font-extrabold text-amber-900 flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4" />
                        Latest Review Feedback
                      </p>
                      <p className="text-amber-950">{selected.proposal.submission.facultyComments}</p>
                    </div>
                  )}

                  {/* Editable Registration Form when DRAFT / CHANGES_REQUESTED / REJECTED */}
                  {canEditRegistration ? (
                    <div className="space-y-4 text-sm border-t border-slate-100 pt-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-slate-600 mb-1">Title</label>
                          <input
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 px-3 py-2"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-600 mb-1">Faculty Guide</label>
                          <select
                            value={facultyGuideId}
                            onChange={(e) => setFacultyGuideId(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 px-3 py-2 bg-white"
                          >
                            <option value="">Unassigned (Pending Admin Allocation)</option>
                            {guides.map((g) => (
                              <option key={g.id} value={g.id}>
                                {g.fullName} ({g.department})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="md:col-span-2">
                          <label className="block text-xs font-bold text-slate-600 mb-1">Problem Statement</label>
                          <textarea
                            rows={2}
                            value={problemStatement}
                            onChange={(e) => setProblemStatement(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 px-3 py-2"
                          />
                        </div>
                        <div className="md:col-span-2">
                          <label className="block text-xs font-bold text-slate-600 mb-1">Scope</label>
                          <input
                            value={scope}
                            onChange={(e) => setScope(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 px-3 py-2"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-600 mb-1">Objectives</label>
                          <textarea
                            rows={2}
                            value={objectivesText}
                            onChange={(e) => setObjectivesText(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 px-3 py-2"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-600 mb-1">Proposed Features</label>
                          <textarea
                            rows={2}
                            value={featuresText}
                            onChange={(e) => setFeaturesText(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 px-3 py-2"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-600 mb-1">Technologies</label>
                          <input
                            value={techText}
                            onChange={(e) => setTechText(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 px-3 py-2"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-600 mb-1">Expected Outcomes</label>
                          <input
                            value={outcomesText}
                            onChange={(e) => setOutcomesText(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 px-3 py-2"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">
                          Submission / Revision Note
                        </label>
                        <input
                          value={submitComments}
                          onChange={(e) => setSubmitComments(e.target.value)}
                          placeholder="Optional note for faculty reviewer"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2"
                        />
                      </div>
                      <div className="flex flex-wrap gap-3">
                        <button
                          type="button"
                          disabled={isSaving || isScanningDupes}
                          onClick={() => void handleCheckDuplicates()}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#6658FF]/30 bg-[#6658FF]/5 text-[#4F46E5] text-xs font-bold hover:bg-[#6658FF]/10 cursor-pointer"
                        >
                          <Search className="w-3.5 h-3.5" />
                          <span>{isScanningDupes ? 'Scanning...' : 'Scan Duplicates'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleRefineWithAIMentor}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                        >
                          <Bot className="w-3.5 h-3.5 text-[#6658FF]" />
                          <span>AI Scope Polish</span>
                        </button>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleUpdateAndOptionallySubmit(false)}
                          className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold hover:bg-slate-50 cursor-pointer"
                        >
                          Save Changes
                        </button>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleUpdateAndOptionallySubmit(true)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6658FF] text-white text-xs font-bold hover:bg-[#5547EE] cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          {currentAcademic === 'DRAFT' ? 'Submit Proposal' : 'Resubmit Revised Proposal'}
                        </button>
                      </div>
                      {duplicateCheck && (
                        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2.5 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-900">Repository Overlap Results</span>
                            <button
                              type="button"
                              onClick={() => setDuplicateCheck(null)}
                              className="text-slate-400 hover:text-slate-700 cursor-pointer"
                            >
                              Close
                            </button>
                          </div>
                          <p className="text-slate-700">{duplicateCheck.summary}</p>
                          {duplicateCheck.matches.slice(0, 3).map((m) => (
                            <div key={m.matchedProject.id} className="p-2.5 rounded-xl bg-white border border-slate-200">
                              <Link
                                to={`/explore-projects/${m.matchedProject.id}`}
                                className="font-bold text-[#4F46E5] hover:underline"
                              >
                                {m.matchedProject.title}
                              </Link>
                              <p className="text-slate-500 mt-0.5">{m.classification.replace(/_/g, ' ')}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs border-t border-slate-100 pt-4">
                      <div>
                        <p className="font-bold text-slate-500 uppercase">Problem Statement</p>
                        <p className="text-slate-700 mt-1">{selected.project.problemStatement}</p>
                      </div>
                      <div>
                        <p className="font-bold text-slate-500 uppercase">Scope &amp; Technologies</p>
                        <p className="text-slate-700 mt-1">{selected.project.scope}</p>
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {selected.project.technologyStack.map((t) => (
                            <span
                              key={t.name}
                              className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-semibold"
                            >
                              {t.name}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </section>

                {/* Team Management Card */}
                <section className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-base font-extrabold text-[#0B192C] flex items-center gap-2">
                      <Users className="w-4 h-4 text-[#6658FF]" />
                      <span>Project Team Management</span>
                    </h3>
                    {selected.team && (
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        {selected.team.status} · Max {selected.team.maxMembers}
                      </span>
                    )}
                  </div>

                  {!selected.team ? (
                    isOwner ? (
                      <form onSubmit={handleCreateTeam} className="flex flex-wrap items-end gap-3">
                        <div className="flex-1 min-w-[200px]">
                          <label className="block text-xs font-bold text-slate-600 mb-1">Team Name</label>
                          <input
                            value={newTeamName}
                            onChange={(e) => setNewTeamName(e.target.value)}
                            placeholder="e.g., Alpha Capstone Team"
                            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                            required
                          />
                        </div>
                        <div className="w-28">
                          <label className="block text-xs font-bold text-slate-600 mb-1">Max Size</label>
                          <input
                            type="number"
                            min={1}
                            max={8}
                            value={newTeamMax}
                            onChange={(e) => setNewTeamMax(Number(e.target.value))}
                            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={isSaving}
                          className="px-4 py-2 rounded-xl bg-[#0B192C] text-white text-xs font-bold hover:bg-slate-800 cursor-pointer"
                        >
                          Create Team
                        </button>
                      </form>
                    ) : (
                      <p className="text-xs text-slate-500">No project team created yet.</p>
                    )
                  ) : (
                    <div className="space-y-4">
                      <div className="space-y-2">
                        {selected.team.members
                          .filter((m) => m.invitationStatus === 'ACCEPTED' || m.invitationStatus === 'PENDING')
                          .map((m) => (
                            <div
                              key={m.studentId}
                              className="flex items-center justify-between rounded-2xl border border-slate-200 px-3.5 py-2.5 text-xs"
                            >
                              <div>
                                <p className="font-bold text-[#0B192C]">
                                  {m.fullName}{' '}
                                  <span className="text-slate-400 font-normal">({m.email})</span>
                                </p>
                                <p className="text-slate-500">
                                  {m.role} · {m.invitationStatus}
                                </p>
                              </div>
                              {canEditTeam &&
                                m.studentId !== selected.team!.ownerId &&
                                (selected.team!.ownerId === currentUser?.id || m.studentId === currentUser?.id) && (
                                  <button
                                    type="button"
                                    disabled={isSaving}
                                    onClick={() => handleRemoveOrLeave(selected.team!.id, m.studentId)}
                                    className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-800 font-bold cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    {m.studentId === currentUser?.id ? 'Leave' : 'Remove'}
                                  </button>
                                )}
                            </div>
                          ))}
                      </div>

                      {canEditTeam && selected.team.ownerId === currentUser?.id && (
                        <form onSubmit={handleInviteMember} className="flex flex-wrap items-center gap-2">
                          <input
                            value={inviteIdentifier}
                            onChange={(e) => setInviteIdentifier(e.target.value)}
                            placeholder="Invite student by email, USN, or user ID"
                            className="flex-1 min-w-[220px] rounded-xl border border-slate-200 px-3 py-2 text-xs"
                          />
                          <button
                            type="submit"
                            disabled={isSaving || !inviteIdentifier.trim()}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6658FF] text-white text-xs font-bold hover:bg-[#5547EE] cursor-pointer"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            Send Invite
                          </button>
                        </form>
                      )}
                    </div>
                  )}
                </section>
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  )
}

export default ProjectRegistrationPage
