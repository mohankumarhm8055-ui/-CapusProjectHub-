import React, { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  BookOpen,
  Bot,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Columns3,
  FolderKanban,
  LayoutDashboard,
  List,
  MessageSquare,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Users,
} from 'lucide-react'
import Navbar from '../components/Navbar'
import { authService } from '../services/authService'
import {
  workspaceApiService,
  type DiscussionThreadType,
  type ProjectHealthStatus,
  type ProjectTaskItem,
  type TaskPriority,
  type TaskStatus,
  type WorkspaceAIMentorReply,
  type WorkspaceBundle,
  type WorkspaceSummaryCard,
} from '../services/workspaceApiService'

type WorkspaceTab =
  | 'OVERVIEW'
  | 'TASKS'
  | 'MILESTONES'
  | 'TEAM'
  | 'DISCUSSIONS'
  | 'LEARNING'
  | 'REVIEWS'
  | 'AI_MENTOR'

const TASK_STATUSES: TaskStatus[] = [
  'BACKLOG',
  'TODO',
  'IN_PROGRESS',
  'IN_REVIEW',
  'BLOCKED',
  'COMPLETED',
]

function healthBadgeClass(health: ProjectHealthStatus): string {
  switch (health) {
    case 'ON_TRACK':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200'
    case 'NEEDS_ATTENTION':
      return 'bg-amber-50 text-amber-800 border-amber-200'
    case 'AT_RISK':
      return 'bg-orange-50 text-orange-800 border-orange-200'
    case 'BLOCKED':
      return 'bg-rose-50 text-rose-700 border-rose-200'
  }
}

function priorityBadgeClass(priority: TaskPriority): string {
  switch (priority) {
    case 'CRITICAL':
      return 'bg-rose-100 text-rose-800'
    case 'HIGH':
      return 'bg-orange-100 text-orange-800'
    case 'MEDIUM':
      return 'bg-sky-100 text-sky-800'
    case 'LOW':
      return 'bg-slate-100 text-slate-700'
  }
}

const ProjectWorkspacePage: React.FC = () => {
  const { projectId: routeProjectId } = useParams<{ projectId?: string }>()
  const navigate = useNavigate()
  const currentUser = authService.getCurrentUser()

  const [projects, setProjects] = useState<WorkspaceSummaryCard[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState<string>(routeProjectId || '')
  const [bundle, setBundle] = useState<WorkspaceBundle | null>(null)
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('OVERVIEW')
  const [taskViewMode, setTaskViewMode] = useState<'KANBAN' | 'LIST'>('KANBAN')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // Task creation & detail state
  const [newTaskTitle, setNewTaskTitle] = useState('')
  const [newTaskDesc, setNewTaskDesc] = useState('')
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority>('MEDIUM')
  const [newTaskDueDate, setNewTaskDueDate] = useState('')
  const [newTaskAssignee, setNewTaskAssignee] = useState('')
  const [newTaskCriteria, setNewTaskCriteria] = useState('')
  const [activeTask, setActiveTask] = useState<ProjectTaskItem | null>(null)
  const [taskCommentText, setTaskCommentText] = useState('')
  const [taskCorrectionFlag, setTaskCorrectionFlag] = useState(false)
  const [blockerText, setBlockerText] = useState('')

  // Discussion state
  const [discTitle, setDiscTitle] = useState('')
  const [discBody, setDiscBody] = useState('')
  const [discType, setDiscType] = useState<DiscussionThreadType>('GENERAL')
  const [replyTexts, setReplyTexts] = useState<Record<string, string>>({})

  // Milestone editor (Faculty/Admin)
  const [msTitle, setMsTitle] = useState('')
  const [msDesc, setMsDesc] = useState('')
  const [msStart, setMsStart] = useState('')
  const [msDeadline, setMsDeadline] = useState('')
  const [msDeliverable, setMsDeliverable] = useState('')

  // AI Mentor state
  const [aiPrompt, setAiPrompt] = useState('')
  const [aiReply, setAiReply] = useState<WorkspaceAIMentorReply | null>(null)

  const loadProjects = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const list = await workspaceApiService.listMyWorkspaces()
      setProjects(list)
      const targetId = routeProjectId || selectedProjectId || list[0]?.projectId || ''
      if (targetId) {
        setSelectedProjectId(targetId)
        const detail = await workspaceApiService.getWorkspace(targetId)
        setBundle(detail)
      } else {
        setBundle(null)
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load project workspace.')
    } finally {
      setLoading(false)
    }
  }, [routeProjectId, selectedProjectId])

  useEffect(() => {
    void loadProjects()
  }, [loadProjects])

  const refreshBundle = async (pid = selectedProjectId) => {
    if (!pid) return
    const detail = await workspaceApiService.getWorkspace(pid)
    setBundle(detail)
    if (activeTask) {
      const refreshedTask = detail.tasks.find((t) => t.id === activeTask.id) || null
      setActiveTask(refreshedTask)
    }
  }

  const handleSelectProject = async (pid: string) => {
    setSelectedProjectId(pid)
    navigate(`/workspace/${pid}`, { replace: true })
    setBusy(true)
    setError(null)
    try {
      const detail = await workspaceApiService.getWorkspace(pid)
      setBundle(detail)
      setActiveTask(null)
      setAiReply(null)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Unable to switch project workspace.')
    } finally {
      setBusy(false)
    }
  }

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!bundle) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const criteria = newTaskCriteria
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((text) => ({ text, met: false }))

      await workspaceApiService.createTask(bundle.project.id, {
        title: newTaskTitle,
        description: newTaskDesc,
        priority: newTaskPriority,
        dueDate: newTaskDueDate || undefined,
        assignedTo: newTaskAssignee ? [newTaskAssignee] : [],
        acceptanceCriteria: criteria,
      })
      setNewTaskTitle('')
      setNewTaskDesc('')
      setNewTaskDueDate('')
      setNewTaskAssignee('')
      setNewTaskCriteria('')
      setNotice('Task created and saved to project workspace.')
      await refreshBundle(bundle.project.id)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to create task.')
    } finally {
      setBusy(false)
    }
  }

  const handleTaskStatusChange = async (task: ProjectTaskItem, nextStatus: TaskStatus) => {
    if (!bundle) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      let reason: string | undefined
      if (nextStatus === 'BLOCKED') {
        reason = blockerText.trim() || window.prompt('Enter blocker reason (min 5 characters):') || ''
        if (!reason.trim()) {
          setBusy(false)
          return
        }
      }
      await workspaceApiService.updateTask(bundle.project.id, task.id, {
        status: nextStatus,
        blockedReason: reason,
      })
      setBlockerText('')
      setNotice(`Task "${task.title}" updated to ${nextStatus.replace(/_/g, ' ')}.`)
      await refreshBundle(bundle.project.id)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Task status transition was rejected.')
    } finally {
      setBusy(false)
    }
  }

  const handleToggleCriterion = async (task: ProjectTaskItem, critId: string) => {
    if (!bundle) return
    setBusy(true)
    setError(null)
    try {
      const updatedCriteria = task.acceptanceCriteria.map((c) =>
        c.id === critId ? { ...c, met: !c.met } : c
      )
      await workspaceApiService.updateTask(bundle.project.id, task.id, {
        acceptanceCriteria: updatedCriteria,
      })
      await refreshBundle(bundle.project.id)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to update acceptance criterion.')
    } finally {
      setBusy(false)
    }
  }

  const handleAddTaskComment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!bundle || !activeTask || !taskCommentText.trim()) return
    setBusy(true)
    setError(null)
    try {
      await workspaceApiService.addTaskComment(bundle.project.id, activeTask.id, {
        body: taskCommentText,
        isCorrectionRequest: taskCorrectionFlag,
      })
      setTaskCommentText('')
      setTaskCorrectionFlag(false)
      setNotice(taskCorrectionFlag ? 'Correction request sent to team.' : 'Comment added.')
      await refreshBundle(bundle.project.id)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to post comment.')
    } finally {
      setBusy(false)
    }
  }

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!bundle || !bundle.schedule) return
    setBusy(true)
    setError(null)
    try {
      const existing = bundle.schedule.activities.map((a) => ({
        activityId: a.activityId,
        title: a.title,
        description: a.description,
        startDate: a.startDate,
        deadline: a.deadline,
        isMandatory: a.isMandatory,
        requiredSubmissionDescription: a.requiredSubmissionDescription,
      }))
      existing.push({
        activityId: `ms-${Date.now()}`,
        title: msTitle,
        description: msDesc,
        startDate: msStart,
        deadline: msDeadline,
        isMandatory: true,
        requiredSubmissionDescription: msDeliverable,
      })
      await workspaceApiService.configureMilestones(bundle.project.id, existing)
      setMsTitle('')
      setMsDesc('')
      setMsStart('')
      setMsDeadline('')
      setMsDeliverable('')
      setNotice('Milestone added to linked Project Schedule.')
      await refreshBundle(bundle.project.id)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to configure milestone.')
    } finally {
      setBusy(false)
    }
  }

  const handleCreateDiscussion = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!bundle) return
    setBusy(true)
    setError(null)
    try {
      await workspaceApiService.createDiscussion(bundle.project.id, {
        threadType: discType,
        title: discTitle,
        body: discBody,
      })
      setDiscTitle('')
      setDiscBody('')
      setNotice('Discussion thread posted.')
      await refreshBundle(bundle.project.id)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to post discussion.')
    } finally {
      setBusy(false)
    }
  }

  const handleReplyDiscussion = async (threadId: string) => {
    if (!bundle || !replyTexts[threadId]?.trim()) return
    setBusy(true)
    setError(null)
    try {
      await workspaceApiService.replyToDiscussion(bundle.project.id, threadId, replyTexts[threadId])
      setReplyTexts((prev) => ({ ...prev, [threadId]: '' }))
      await refreshBundle(bundle.project.id)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to post reply.')
    } finally {
      setBusy(false)
    }
  }

  const handleAskAI = async (mode: WorkspaceAIMentorReply['mode'], customPrompt?: string) => {
    if (!bundle) return
    setBusy(true)
    setError(null)
    try {
      const reply = await workspaceApiService.askAIMentor(bundle.project.id, {
        mode,
        prompt: customPrompt ?? aiPrompt,
      })
      setAiReply(reply)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'AI Mentor request failed.')
    } finally {
      setBusy(false)
    }
  }

  const handleConfirmAISubtasks = async () => {
    if (!bundle || !aiReply?.suggestedSubtasks?.length) return
    if (!window.confirm(`Create ${aiReply.suggestedSubtasks.length} suggested task(s) in this workspace?`)) {
      return
    }
    setBusy(true)
    setError(null)
    try {
      for (const sub of aiReply.suggestedSubtasks) {
        await workspaceApiService.createTask(bundle.project.id, {
          title: sub.title,
          description: sub.description,
          priority: sub.priority,
          estimatedHours: sub.estimatedHours,
          acceptanceCriteria: sub.acceptanceCriteria.map((text) => ({ text, met: false })),
        })
      }
      setNotice(`Added ${aiReply.suggestedSubtasks.length} confirmed subtasks to Tasks.`)
      await refreshBundle(bundle.project.id)
      setActiveTab('TASKS')
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to add suggested subtasks.')
    } finally {
      setBusy(false)
    }
  }

  const acceptedTeam =
    bundle?.team?.members.filter((m) => m.invitationStatus === 'ACCEPTED') || []
  const isFacultyOrAdmin =
    currentUser?.role === 'faculty' || currentUser?.role === 'admin'

  const tabs: Array<{ id: WorkspaceTab; label: string; icon: React.ReactNode }> = [
    { id: 'OVERVIEW', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'TASKS', label: 'Tasks', icon: <FolderKanban className="w-4 h-4" /> },
    { id: 'MILESTONES', label: 'Milestones', icon: <Calendar className="w-4 h-4" /> },
    { id: 'TEAM', label: 'Team', icon: <Users className="w-4 h-4" /> },
    { id: 'DISCUSSIONS', label: 'Discussions', icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'LEARNING', label: 'Resources & Dev', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'REVIEWS', label: 'Reviews', icon: <ClipboardCheck className="w-4 h-4" /> },
    { id: 'AI_MENTOR', label: 'AI Mentor', icon: <Bot className="w-4 h-4" /> },
  ]

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Top Workspace Header */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#0B192C] text-white">
                Project Workspace
              </span>
              {bundle && (
                <>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                    {bundle.project.academicStatus || 'DRAFT'}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                    {bundle.project.publicationStatus || 'NOT_PUBLISHED'}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${healthBadgeClass(
                      bundle.progress.health
                    )}`}
                  >
                    Health: {bundle.progress.health.replace(/_/g, ' ')}
                  </span>
                </>
              )}
            </div>
            <h1 className="text-2xl font-bold text-[#0B192C]">
              {bundle ? bundle.project.title : 'Academic Project Execution Workspace'}
            </h1>
            <p className="text-sm text-slate-600">
              {bundle
                ? `Guide: ${bundle.project.facultyGuide?.name || 'Unassigned'} • ${bundle.project.department} (${bundle.project.academicYear})`
                : 'Select an accessible project to manage tasks, milestones, team discussions, and AI guidance.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {projects.length > 0 && (
              <select
                aria-label="Select project workspace"
                value={selectedProjectId}
                onChange={(e) => void handleSelectProject(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-800"
              >
                {projects.map((p) => (
                  <option key={p.projectId} value={p.projectId}>
                    {p.title} ({p.academicStatus})
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => void refreshBundle()}
              disabled={busy || loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="w-4 h-4" /> Refresh
            </button>
          </div>
        </section>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {notice && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {/* Workspace Navigation Tabs */}
        {bundle && (
          <nav className="flex flex-wrap gap-2 border-b border-slate-200 pb-3" aria-label="Workspace sections">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold transition ${
                  activeTab === tab.id
                    ? 'bg-[#0B192C] text-white'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </nav>
        )}

        {loading && (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            Loading project workspace...
          </div>
        )}

        {!loading && !bundle && (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
            <p className="text-base font-semibold text-slate-800">No project workspace available yet.</p>
            <p className="text-sm text-slate-600">
              Students can register a project in Project Registration, or faculty/admins can open assigned projects.
            </p>
            <Link
              to="/project-registration"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0B192C] text-white text-sm font-semibold"
            >
              Go to Project Registration
            </Link>
          </div>
        )}

        {/* TAB 1: OVERVIEW */}
        {bundle && activeTab === 'OVERVIEW' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              {/* Real Progress Breakdown */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <h2 className="text-lg font-bold text-[#0B192C]">Real Project Progress & Health</h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <p className="text-xs text-slate-500">Overall Progress</p>
                    <p className="text-2xl font-bold text-[#0B192C]">{bundle.progress.overallProgressPercent}%</p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <p className="text-xs text-slate-500">Tasks Completed</p>
                    <p className="text-2xl font-bold text-slate-900">
                      {bundle.progress.completedTasks}/{bundle.progress.totalTasks}
                    </p>
                    <p className="text-xs text-slate-500">{bundle.progress.taskCompletionPercent}%</p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <p className="text-xs text-slate-500">Milestones</p>
                    <p className="text-2xl font-bold text-slate-900">
                      {bundle.progress.completedMilestones}/{bundle.progress.totalMilestones}
                    </p>
                    <p className="text-xs text-slate-500">{bundle.progress.milestoneCompletionPercent}%</p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <p className="text-xs text-slate-500">Blocked / Overdue</p>
                    <p className="text-2xl font-bold text-rose-700">
                      {bundle.progress.blockedTasks} / {bundle.progress.overdueTasks}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Health Explanation ({bundle.progress.health.replace(/_/g, ' ')})
                  </p>
                  <ul className="list-disc list-inside text-sm text-slate-700 space-y-1">
                    {bundle.progress.healthReasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                  <p className="text-sm font-semibold text-[#0B192C] pt-1">
                    Recommended Next Action: {bundle.progress.recommendedNextAction}
                  </p>
                </div>
              </div>

              {/* Project Scope & Problem Statement */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h2 className="text-lg font-bold text-[#0B192C]">Problem Statement & Objectives</h2>
                <p className="text-sm text-slate-700">{bundle.project.problemStatement}</p>
                <div>
                  <p className="text-xs font-bold uppercase text-slate-500 mb-1">Objectives</p>
                  <ul className="list-disc list-inside text-sm text-slate-700 space-y-1">
                    {bundle.project.objectives.map((o, idx) => (
                      <li key={idx}>{o}</li>
                    ))}
                  </ul>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {bundle.project.technologyStack.map((t, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-medium"
                    >
                      {t.name}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Sidebar: Upcoming Deadlines & Activity Feed */}
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h3 className="text-base font-bold text-[#0B192C]">Upcoming & Overdue Deadlines</h3>
                {bundle.progress.upcomingDeadlines.length === 0 ? (
                  <p className="text-sm text-slate-500">No upcoming deadlines in the next 7 days.</p>
                ) : (
                  <ul className="space-y-2">
                    {bundle.progress.upcomingDeadlines.map((d) => (
                      <li
                        key={`${d.kind}-${d.id}`}
                        className="p-2.5 rounded-xl border border-slate-200 text-sm flex items-start justify-between gap-2"
                      >
                        <div>
                          <span className="text-[11px] font-bold uppercase text-slate-500">{d.kind}</span>
                          <p className="font-semibold text-slate-800">{d.title}</p>
                        </div>
                        <span
                          className={`text-xs font-semibold shrink-0 ${
                            d.isOverdue ? 'text-rose-700' : 'text-slate-600'
                          }`}
                        >
                          {d.dueDate}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h3 className="text-base font-bold text-[#0B192C]">Recent Project Activity</h3>
                {bundle.auditHistory.length === 0 ? (
                  <p className="text-sm text-slate-500">No activity recorded yet.</p>
                ) : (
                  <ul className="space-y-2 max-h-80 overflow-y-auto">
                    {bundle.auditHistory.slice(0, 12).map((a, idx) => (
                      <li key={a.id || idx} className="text-xs border-l-2 border-slate-300 pl-3 py-1">
                        <p className="font-semibold text-slate-800">{a.action.replace(/_/g, ' ')}</p>
                        {a.notes && <p className="text-slate-600">{a.notes}</p>}
                        <p className="text-slate-400">
                          {a.actorName || a.actorRole} • {new Date(a.timestamp).toLocaleString()}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: TASKS (Kanban + List + Create + Detail) */}
        {bundle && activeTab === 'TASKS' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-[#0B192C]">Create Project Task</h2>
                <div className="inline-flex rounded-xl border border-slate-300 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setTaskViewMode('KANBAN')}
                    className={`px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1 ${
                      taskViewMode === 'KANBAN' ? 'bg-[#0B192C] text-white' : 'bg-white text-slate-700'
                    }`}
                  >
                    <Columns3 className="w-3.5 h-3.5" /> Kanban
                  </button>
                  <button
                    type="button"
                    onClick={() => setTaskViewMode('LIST')}
                    className={`px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1 ${
                      taskViewMode === 'LIST' ? 'bg-[#0B192C] text-white' : 'bg-white text-slate-700'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" /> List
                  </button>
                </div>
              </div>

              <form onSubmit={(e) => void handleCreateTask(e)} className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Task title (e.g. Implement JWT auth middleware)"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-sm md:col-span-2"
                />
                <select
                  value={newTaskPriority}
                  onChange={(e) => setNewTaskPriority(e.target.value as TaskPriority)}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="LOW">LOW Priority</option>
                  <option value="MEDIUM">MEDIUM Priority</option>
                  <option value="HIGH">HIGH Priority</option>
                  <option value="CRITICAL">CRITICAL Priority</option>
                </select>
                <input
                  type="text"
                  placeholder="Description"
                  value={newTaskDesc}
                  onChange={(e) => setNewTaskDesc(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
                <select
                  value={newTaskAssignee}
                  onChange={(e) => setNewTaskAssignee(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="">Assign to accepted member (optional)</option>
                  {acceptedTeam.map((m) => (
                    <option key={m.studentId} value={m.studentId}>
                      {m.fullName} ({m.role})
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={newTaskDueDate}
                  onChange={(e) => setNewTaskDueDate(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
                <textarea
                  rows={2}
                  placeholder="Acceptance criteria (one per line)"
                  value={newTaskCriteria}
                  onChange={(e) => setNewTaskCriteria(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-sm md:col-span-2"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B192C] text-white text-sm font-semibold hover:bg-slate-800"
                >
                  <Plus className="w-4 h-4" /> Add Task
                </button>
              </form>
            </div>

            {taskViewMode === 'KANBAN' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
                {TASK_STATUSES.map((colStatus) => {
                  const colTasks = bundle.tasks.filter((t) => t.status === colStatus)
                  return (
                    <div key={colStatus} className="bg-white rounded-2xl border border-slate-200 p-3 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase text-slate-600">
                          {colStatus.replace(/_/g, ' ')}
                        </span>
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                          {colTasks.length}
                        </span>
                      </div>
                      <div className="space-y-2.5">
                        {colTasks.map((t) => (
                          <div
                            key={t.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => setActiveTask(t)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault()
                                setActiveTask(t)
                              }
                            }}
                            className={`p-3 rounded-xl border cursor-pointer space-y-2 transition focus:outline-none focus:ring-2 focus:ring-[#0B192C]/40 ${
                              activeTask?.id === t.id
                                ? 'border-[#0B192C] bg-slate-50'
                                : 'border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${priorityBadgeClass(
                                  t.priority
                                )}`}
                              >
                                {t.priority}
                              </span>
                              {t.dueDate && <span className="text-[11px] text-slate-500">{t.dueDate}</span>}
                            </div>
                            <p className="text-sm font-semibold text-slate-900">{t.title}</p>
                            {t.blockedReason && t.status === 'BLOCKED' && (
                              <p className="text-xs text-rose-700 flex items-center gap-1">
                                <AlertTriangle className="w-3 h-3 shrink-0" /> {t.blockedReason}
                              </p>
                            )}
                            <select
                              aria-label={`Change status for ${t.title}`}
                              value={t.status}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => void handleTaskStatusChange(t, e.target.value as TaskStatus)}
                              className="w-full px-2 py-1 rounded-lg border border-slate-200 text-xs bg-white"
                            >
                              {TASK_STATUSES.map((s) => (
                                <option key={s} value={s}>
                                  {s.replace(/_/g, ' ')}
                                </option>
                              ))}
                            </select>
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3">Task</th>
                      <th className="px-4 py-3">Priority</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {bundle.tasks.map((t) => (
                      <tr
                        key={t.id}
                        tabIndex={0}
                        onClick={() => setActiveTask(t)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            setActiveTask(t)
                          }
                        }}
                        className="hover:bg-slate-50 cursor-pointer focus:outline-none focus:bg-slate-100"
                      >
                        <td className="px-4 py-3 font-semibold">{t.title}</td>
                        <td className="px-4 py-3">{t.priority}</td>
                        <td className="px-4 py-3">{t.status.replace(/_/g, ' ')}</td>
                        <td className="px-4 py-3">{t.dueDate || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Selected Task Detail Drawer */}
            {activeTask && (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-lg font-bold text-[#0B192C]">{activeTask.title}</h3>
                    <p className="text-sm text-slate-600">{activeTask.description || 'No description provided.'}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTask(null)}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                  >
                    Close
                  </button>
                </div>

                {activeTask.acceptanceCriteria.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase text-slate-500">Acceptance Criteria</p>
                    {activeTask.acceptanceCriteria.map((c) => (
                      <label key={c.id} className="flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={c.met}
                          onChange={() => void handleToggleCriterion(activeTask, c.id)}
                        />
                        <span className={c.met ? 'line-through text-slate-400' : ''}>{c.text}</span>
                      </label>
                    ))}
                  </div>
                )}

                <div className="space-y-2 border-t border-slate-200 pt-4">
                  <p className="text-xs font-bold uppercase text-slate-500">Task Comments & Corrections</p>
                  {activeTask.comments.map((c) => (
                    <div
                      key={c.id}
                      className={`p-3 rounded-xl text-sm border ${
                        c.isCorrectionRequest
                          ? 'bg-amber-50 border-amber-200 text-amber-900'
                          : 'bg-slate-50 border-slate-200 text-slate-800'
                      }`}
                    >
                      <p className="text-xs font-bold">
                        {c.authorName} ({c.authorRole}){c.isCorrectionRequest ? ' — CORRECTION REQUEST' : ''}
                      </p>
                      <p>{c.body}</p>
                    </div>
                  ))}
                  <form onSubmit={(e) => void handleAddTaskComment(e)} className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      required
                      placeholder="Add progress comment or review note..."
                      value={taskCommentText}
                      onChange={(e) => setTaskCommentText(e.target.value)}
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                    {isFacultyOrAdmin && (
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 px-2">
                        <input
                          type="checkbox"
                          checked={taskCorrectionFlag}
                          onChange={(e) => setTaskCorrectionFlag(e.target.checked)}
                        />
                        Request Correction
                      </label>
                    )}
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-4 py-2 rounded-xl bg-[#0B192C] text-white text-sm font-semibold"
                    >
                      Post
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: MILESTONES */}
        {bundle && activeTab === 'MILESTONES' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-[#0B192C]">Project Milestones & Academic Schedule</h2>
                  <p className="text-sm text-slate-600">
                    {bundle.schedule
                      ? `Linked Schedule: ${bundle.schedule.templateName} (${bundle.schedule.status})`
                      : 'Schedule not yet initialized by faculty guide.'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    to="/activity-tracker"
                    className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Activity Submissions
                  </Link>
                  <Link
                    to="/weekly-reports"
                    className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Weekly Reports
                  </Link>
                  <Link
                    to="/final-completion"
                    className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Final Submission
                  </Link>
                </div>
              </div>

              {bundle.schedule?.activities.length ? (
                <div className="space-y-3">
                  {bundle.schedule.activities.map((a) => (
                    <div key={a.activityId} className="p-4 rounded-xl border border-slate-200 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-bold text-slate-900">
                          #{a.sequenceNumber} {a.title}
                        </p>
                        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                          {a.facultyReviewStatus} • Due {a.deadline}
                        </span>
                      </div>
                      <p className="text-sm text-slate-600">{a.description}</p>
                      <p className="text-xs text-slate-500">Deliverable: {a.requiredSubmissionDescription}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500">No schedule milestones available yet.</p>
              )}

              {isFacultyOrAdmin && bundle.schedule && (
                <form onSubmit={(e) => void handleAddMilestone(e)} className="border-t border-slate-200 pt-4 space-y-3">
                  <h3 className="text-sm font-bold text-[#0B192C]">Add Milestone to Schedule (Faculty / Admin)</h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <input
                      type="text"
                      required
                      placeholder="Milestone title"
                      value={msTitle}
                      onChange={(e) => setMsTitle(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                    <input
                      type="date"
                      required
                      value={msStart}
                      onChange={(e) => setMsStart(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                    <input
                      type="date"
                      required
                      value={msDeadline}
                      onChange={(e) => setMsDeadline(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Description"
                      value={msDesc}
                      onChange={(e) => setMsDesc(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-300 text-sm md:col-span-2"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Required deliverable (e.g. Architecture PDF)"
                      value={msDeliverable}
                      onChange={(e) => setMsDeliverable(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 rounded-xl bg-[#0B192C] text-white text-sm font-semibold"
                  >
                    Save Milestone
                  </button>
                </form>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: TEAM */}
        {bundle && activeTab === 'TEAM' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-[#0B192C]">
                  {bundle.team ? bundle.team.name : 'Project Team'}
                </h2>
                <p className="text-sm text-slate-600">
                  Assigned Faculty Guide: {bundle.project.facultyGuide?.name || 'Unassigned'}
                </p>
              </div>
              <Link
                to="/project-registration"
                className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Manage Invitations
              </Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {acceptedTeam.map((m) => {
                const assignedCount = bundle.tasks.filter((t) => t.assignedTo.includes(m.studentId)).length
                return (
                  <div key={m.studentId} className="p-4 rounded-xl border border-slate-200 flex items-center justify-between">
                    <div>
                      <p className="font-bold text-slate-900">{m.fullName}</p>
                      <p className="text-xs text-slate-500">
                        {m.role} • {m.usnOrEmployeeId || m.email || m.studentId}
                      </p>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                      {assignedCount} task(s)
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* TAB 5: DISCUSSIONS */}
        {bundle && activeTab === 'DISCUSSIONS' && (
          <div className="space-y-6">
            <form
              onSubmit={(e) => void handleCreateDiscussion(e)}
              className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3"
            >
              <h2 className="text-lg font-bold text-[#0B192C]">Start Project Discussion</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Thread title"
                  value={discTitle}
                  onChange={(e) => setDiscTitle(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-sm md:col-span-2"
                />
                <select
                  value={discType}
                  onChange={(e) => setDiscType(e.target.value as DiscussionThreadType)}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="GENERAL">General Discussion</option>
                  <option value="QUESTION">Student Question</option>
                  <option value="FEEDBACK">Feedback</option>
                  {isFacultyOrAdmin && <option value="ANNOUNCEMENT">Faculty Announcement</option>}
                </select>
              </div>
              <textarea
                rows={3}
                required
                placeholder="Write message for your team and assigned guide..."
                value={discBody}
                onChange={(e) => setDiscBody(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-[#0B192C] text-white text-sm font-semibold"
              >
                Post Thread
              </button>
            </form>

            <div className="space-y-4">
              {bundle.discussions.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                  No discussions yet. Start a scoped thread with your team and guide.
                </div>
              ) : (
                bundle.discussions.map((d) => {
                  const isUnread = currentUser ? !d.readBy.includes(currentUser.id) : false
                  return (
                    <div key={d.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 mr-2">
                            {d.threadType}
                          </span>
                          {isUnread && (
                            <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                              UNREAD
                            </span>
                          )}
                          <h3 className="text-base font-bold text-slate-900 mt-1">{d.title}</h3>
                          <p className="text-xs text-slate-500">
                            {d.authorName} ({d.authorRole}) • {new Date(d.createdAt).toLocaleString()}
                          </p>
                        </div>
                        {isUnread && (
                          <button
                            type="button"
                            onClick={() => void workspaceApiService.markDiscussionRead(bundle.project.id, d.id).then(() => refreshBundle(bundle.project.id))}
                            className="text-xs font-semibold text-[#0B192C] underline"
                          >
                            Mark as Read
                          </button>
                        )}
                      </div>
                      <p className="text-sm text-slate-700">{d.body}</p>
                      {d.replies.length > 0 && (
                        <div className="space-y-2 border-l-2 border-slate-200 pl-3">
                          {d.replies.map((r) => (
                            <div key={r.id} className="text-sm">
                              <span className="font-semibold text-slate-900">{r.authorName}: </span>
                              <span className="text-slate-700">{r.body}</span>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="flex gap-2 pt-1">
                        <input
                          type="text"
                          placeholder="Write a reply..."
                          value={replyTexts[d.id] || ''}
                          onChange={(e) => setReplyTexts((prev) => ({ ...prev, [d.id]: e.target.value }))}
                          className="flex-1 px-3 py-1.5 rounded-xl border border-slate-300 text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => void handleReplyDiscussion(d.id)}
                          className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
                        >
                          Reply
                        </button>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 6: RESOURCES & DEVELOPMENT LEARNING */}
        {bundle && activeTab === 'LEARNING' && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h2 className="text-lg font-bold text-[#0B192C]">
                Contextual Software Development Practices ({bundle.project.academicStatus || 'ACTIVE'})
              </h2>
              <p className="text-sm text-slate-600">
                Industry practices prioritized for your current project stage and technology stack.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {bundle.learningConcepts.map((c) => (
                <div key={c.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2">
                  <span className="text-[11px] font-bold uppercase text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-full">
                    {c.category.replace(/_/g, ' ')}
                  </span>
                  <h3 className="text-base font-bold text-[#0B192C]">{c.term}</h3>
                  <p className="text-sm text-slate-700"><strong>Definition:</strong> {c.definition}</p>
                  <p className="text-sm text-slate-700"><strong>Why it matters:</strong> {c.whyItMatters}</p>
                  <p className="text-sm text-slate-700"><strong>In your project:</strong> {c.whereUsedInProject}</p>
                  <p className="text-sm text-slate-700"><strong>Example:</strong> {c.practicalExample}</p>
                  <p className="text-xs text-rose-700"><strong>Common mistake:</strong> {c.commonMistakes}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 7: REVIEWS */}
        {bundle && activeTab === 'REVIEWS' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#0B192C]">Proposal & Task Review History</h2>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                Pending Reviews: {bundle.progress.pendingReviews}
              </span>
            </div>
            {bundle.proposal?.submission?.feedbackHistory?.length ? (
              <div className="space-y-2">
                {bundle.proposal.submission.feedbackHistory.map((f, idx) => (
                  <div key={idx} className="p-3 rounded-xl border border-slate-200 text-sm">
                    <p className="font-semibold text-slate-900">
                      {f.status} — {f.facultyName}
                    </p>
                    <p className="text-slate-700">{f.comments}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500">No proposal review history recorded yet.</p>
            )}
          </div>
        )}

        {/* TAB 8: PROJECT-AWARE AI MENTOR */}
        {bundle && activeTab === 'AI_MENTOR' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-[#0B192C] flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-amber-500" /> Project-Aware AI Mentor
                  </h2>
                  <p className="text-xs text-slate-600">
                    Grounded in your real project tasks, milestones, stack, and faculty feedback. Never modifies records without confirmation.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleAskAI('WEEKLY_REVIEW')}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-semibold text-slate-800 hover:bg-slate-200"
                  >
                    Weekly Review
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleAskAI('QUALITY_CHECK')}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-semibold text-slate-800 hover:bg-slate-200"
                  >
                    Quality Check
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleAskAI('TECH_GUIDANCE')}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-semibold text-slate-800 hover:bg-slate-200"
                  >
                    Tech Stack Guidance
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleAskAI('TASK_BREAKDOWN', aiPrompt || bundle.project.title)}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-semibold text-slate-800 hover:bg-slate-200"
                  >
                    Suggest Task Breakdown
                  </button>
                </div>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Ask about a blocker, task breakdown, testing, or architecture..."
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleAskAI('QA')}
                  className="px-4 py-2 rounded-xl bg-[#0B192C] text-white text-sm font-semibold"
                >
                  Ask AI Mentor
                </button>
              </div>
            </div>

            {aiReply && (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                    AI-Generated ({aiReply.mode.replace(/_/g, ' ')}) • {aiReply.provider}
                  </span>
                  <span
                    className={`text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full border ${
                      aiReply.isFallback
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    }`}
                  >
                    {aiReply.providerMode === 'LIVE' ? 'Live AI Provider' : 'Deterministic Fallback'}
                  </span>
                </div>
                <p className="text-sm font-medium text-slate-900">{aiReply.summary}</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                    <p className="text-xs font-bold uppercase text-slate-500">Verified Project Facts</p>
                    <ul className="list-disc list-inside text-xs text-slate-700 space-y-1">
                      {aiReply.groundedFacts.map((f, idx) => (
                        <li key={idx}>{f}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-1">
                    <p className="text-xs font-bold uppercase text-amber-800">AI Recommendations</p>
                    <ul className="list-disc list-inside text-xs text-amber-900 space-y-1">
                      {aiReply.recommendations.map((r, idx) => (
                        <li key={idx}>{r}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {aiReply.suggestedSubtasks && aiReply.suggestedSubtasks.length > 0 && (
                  <div className="border-t border-slate-200 pt-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-bold text-[#0B192C]">Suggested Subtasks (Preview Only)</p>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleConfirmAISubtasks()}
                        className="px-3 py-1.5 rounded-xl bg-[#0B192C] text-white text-xs font-semibold"
                      >
                        Confirm & Add to Tasks
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {aiReply.suggestedSubtasks.map((s, idx) => (
                        <div key={idx} className="p-3 rounded-xl border border-slate-200 text-xs space-y-1">
                          <p className="font-bold text-slate-900">{s.title}</p>
                          <p className="text-slate-600">{s.description}</p>
                          <p className="text-slate-500">Est: {s.estimatedHours}h • {s.priority}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <p className="text-xs text-slate-500 italic">{aiReply.limitationsNote}</p>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  )
}

export default ProjectWorkspacePage
