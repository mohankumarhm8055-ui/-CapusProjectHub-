import React, { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  BookOpen,
  Bot,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Columns3,
  Download,
  ExternalLink,
  FolderKanban,
  GitBranch,
  Globe,
  LayoutDashboard,
  List,
  MessageSquare,
  Plus,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react'
import AppShell from '../components/layout/AppShell'
import { ProjectIntelligencePanel } from '../components/workspace/ProjectIntelligencePanel'
import { ProjectContinuityPanel } from '../components/workspace/continuity/ProjectContinuityPanel'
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
  | 'INTELLIGENCE'
  | 'CONTINUITY'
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

const ALLOWED_TASK_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  BACKLOG: ['BACKLOG', 'TODO', 'IN_PROGRESS', 'BLOCKED'],
  TODO: ['BACKLOG', 'TODO', 'IN_PROGRESS', 'BLOCKED'],
  IN_PROGRESS: ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'BLOCKED', 'COMPLETED'],
  IN_REVIEW: ['IN_PROGRESS', 'IN_REVIEW', 'BLOCKED', 'COMPLETED'],
  BLOCKED: ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'BLOCKED'],
  COMPLETED: ['IN_PROGRESS', 'COMPLETED'],
}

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
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const currentUser = authService.getCurrentUser()

  const tabParam = searchParams.get('tab')?.toLowerCase() || ''
  const [prevTabParam, setPrevTabParam] = useState(tabParam)

  const [projects, setProjects] = useState<WorkspaceSummaryCard[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState<string>(routeProjectId || '')
  const [bundle, setBundle] = useState<WorkspaceBundle | null>(null)
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(
    tabParam === 'continuity' ? 'CONTINUITY' : 'OVERVIEW'
  )

  if (tabParam !== prevTabParam) {
    setPrevTabParam(tabParam)
    if (tabParam === 'continuity') {
      setActiveTab('CONTINUITY')
    }
  }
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
  const [blockedModalTask, setBlockedModalTask] = useState<ProjectTaskItem | null>(null)

  // Development & repository link form state
  const [devGithubUrl, setDevGithubUrl] = useState('')
  const [devDemoUrl, setDevDemoUrl] = useState('')
  const [devBackendUrl, setDevBackendUrl] = useState('')
  const [devDocUrl, setDevDocUrl] = useState('')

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
  const [pendingAiConfirm, setPendingAiConfirm] = useState(false)

  const syncDevLinkForm = useCallback((detail: WorkspaceBundle) => {
    setDevGithubUrl(detail.project.githubUrl || '')
    setDevDemoUrl(detail.project.demoUrl || '')
    setDevBackendUrl(detail.project.backendDeploymentUrl || '')
    setDevDocUrl(detail.project.documentationUrl || '')
  }, [])

  const loadProjects = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const list = await workspaceApiService.listMyWorkspaces()
      setProjects(list)
      const targetId = routeProjectId || list[0]?.projectId || ''
      if (targetId) {
        setSelectedProjectId(targetId)
        const detail = await workspaceApiService.getWorkspace(targetId)
        setBundle(detail)
        syncDevLinkForm(detail)
      } else {
        setBundle(null)
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load project workspace.')
    } finally {
      setLoading(false)
    }
  }, [routeProjectId, syncDevLinkForm])

  useEffect(() => {
    void loadProjects()
  }, [loadProjects])

  const refreshBundle = async (pid = selectedProjectId) => {
    if (!pid) return
    const detail = await workspaceApiService.getWorkspace(pid)
    setBundle(detail)
    syncDevLinkForm(detail)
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
      syncDevLinkForm(detail)
      setActiveTask(null)
      setAiReply(null)
      setPendingAiConfirm(false)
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

  const handleTaskStatusChange = async (
    task: ProjectTaskItem,
    nextStatus: TaskStatus,
    explicitBlockReason?: string
  ) => {
    if (!bundle) return
    if (nextStatus === 'BLOCKED' && !explicitBlockReason?.trim()) {
      setBlockerText('')
      setBlockedModalTask(task)
      return
    }
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      await workspaceApiService.updateTask(bundle.project.id, task.id, {
        status: nextStatus,
        blockedReason: nextStatus === 'BLOCKED' ? explicitBlockReason?.trim() : undefined,
      })
      setBlockedModalTask(null)
      setBlockerText('')
      setNotice(`Task "${task.title}" updated to ${nextStatus.replace(/_/g, ' ')}.`)
      await refreshBundle(bundle.project.id)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Task status transition was rejected.')
    } finally {
      setBusy(false)
    }
  }

  const handleSaveDevelopmentLinks = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!bundle) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      await workspaceApiService.updateDevelopmentLinks(bundle.project.id, {
        githubUrl: devGithubUrl,
        demoUrl: devDemoUrl,
        backendDeploymentUrl: devBackendUrl,
        documentationUrl: devDocUrl,
      })
      setNotice('Repository and deployment links saved to project record.')
      await refreshBundle(bundle.project.id)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to update development links.')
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
      setPendingAiConfirm(false)
      setNotice(`Added ${aiReply.suggestedSubtasks.length} confirmed subtasks to Tasks.`)
      await refreshBundle(bundle.project.id)
      setActiveTab('TASKS')
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to add suggested subtasks.')
    } finally {
      setBusy(false)
    }
  }

  const handleExportTasksCsv = () => {
    if (!bundle) return
    const escapeCsv = (val: string) => `"${String(val ?? '').replace(/"/g, '""')}"`
    const headers = ['Title', 'Status', 'Priority', 'Due Date', 'Est Hours', 'Assignees Count']
    const rows = bundle.tasks.map((t) => [
      escapeCsv(t.title),
      escapeCsv(t.status),
      escapeCsv(t.priority),
      escapeCsv(t.dueDate || 'Unscheduled'),
      escapeCsv(t.estimatedHours != null ? String(t.estimatedHours) : ''),
      escapeCsv(String(t.assignedTo.length)),
    ])
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${bundle.project.id}-tasks.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  const acceptedTeam =
    bundle?.team?.members.filter((m) => m.invitationStatus === 'ACCEPTED') || []
  const isFacultyOrAdmin =
    currentUser?.role === 'faculty' || currentUser?.role === 'admin'
  const resolveMemberNames = (ids: string[]) =>
    ids
      .map((id) => acceptedTeam.find((m) => m.studentId === id)?.fullName)
      .filter((name): name is string => Boolean(name))

  const tabs: Array<{ id: WorkspaceTab; label: string; icon: React.ReactNode }> = [
    { id: 'OVERVIEW', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'INTELLIGENCE', label: 'Intelligence & Evidence', icon: <ShieldCheck className="w-4 h-4" /> },
    { id: 'CONTINUITY', label: 'Project Continuity', icon: <GitBranch className="w-4 h-4" /> },
    { id: 'TASKS', label: 'Tasks', icon: <FolderKanban className="w-4 h-4" /> },
    { id: 'MILESTONES', label: 'Milestones', icon: <Calendar className="w-4 h-4" /> },
    { id: 'TEAM', label: 'Team', icon: <Users className="w-4 h-4" /> },
    { id: 'DISCUSSIONS', label: 'Discussions', icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'LEARNING', label: 'Resources & Dev', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'REVIEWS', label: 'Reviews', icon: <ClipboardCheck className="w-4 h-4" /> },
    { id: 'AI_MENTOR', label: 'AI Mentor', icon: <Bot className="w-4 h-4" /> },
  ]

  return (
    <AppShell>
      <div className="space-y-6 min-w-0 max-w-full overflow-x-hidden">
        {/* Top Workspace Header */}
        <section className="cph-card rounded-2xl p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 min-w-0">
          <div className="space-y-1 min-w-0">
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
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-zinc-50">
              {bundle ? bundle.project.title : 'Academic Project Execution Workspace'}
            </h1>
            <p className="text-sm text-slate-600 dark:text-zinc-400">
              {bundle
                ? `Guide: ${bundle.project.facultyGuide?.name || 'Unassigned'} • ${bundle.project.department} (${bundle.project.academicYear})`
                : 'Select an accessible project to manage tasks, milestones, team discussions, and AI guidance.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
            {projects.length > 0 && (
              <select
                aria-label="Select project workspace"
                value={selectedProjectId}
                onChange={(e) => void handleSelectProject(e.target.value)}
                className="w-full sm:w-auto max-w-full min-w-0 px-3 py-2 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-sm font-medium text-slate-800 dark:text-zinc-100"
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
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-sm font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" /> Refresh
            </button>
          </div>
        </section>

        {error && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-4 py-3 text-sm text-rose-800 dark:text-rose-200 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {notice && (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {/* Workspace Navigation Tabs */}
        {bundle && (
          <nav className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-zinc-800 pb-3" aria-label="Workspace sections">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs sm:text-[13px] font-medium transition-colors duration-75 whitespace-nowrap cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-[#6658FF] dark:bg-[#6D60FF] text-white'
                    : 'bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-300 border border-slate-200 dark:border-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-800'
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
                  <button
                    type="button"
                    onClick={() => setActiveTab('INTELLIGENCE')}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#6658FF] hover:underline pt-1 cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Open Cross-Stage Intelligence, Evidence Verification &amp; Readiness &rarr;</span>
                  </button>
                </div>

                {bundle.schedule && bundle.schedule.activities.length > 0 && (
                  <div className="pt-2 space-y-2.5">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Milestone &amp; Review Stage Timeline
                    </p>
                    <div className="space-y-2">
                      {bundle.schedule.activities.map((act) => {
                        const approved = act.facultyReviewStatus === 'APPROVED'
                        const changes = act.facultyReviewStatus === 'CHANGES_REQUESTED'
                        return (
                          <Link
                            key={act.activityId}
                            to={`/activity-tracker/${bundle.schedule!.id}/activities/${act.activityId}`}
                            className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 hover:border-[#6658FF]/40 bg-white transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                  approved
                                    ? 'bg-emerald-500'
                                    : changes
                                    ? 'bg-amber-500'
                                    : 'bg-[#6658FF]'
                                }`}
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-900 truncate">
                                  Stage #{act.sequenceNumber}: {act.title}
                                </p>
                                <p className="text-[11px] text-slate-500 cph-tabular">
                                  {act.startDate} → {act.deadline}
                                </p>
                              </div>
                            </div>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 shrink-0">
                              {act.facultyReviewStatus.replace(/_/g, ' ')}
                            </span>
                          </Link>
                        )
                      })}
                    </div>
                  </div>
                )}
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

        {/* TAB: INTEGRATED INTELLIGENCE, EVIDENCE VERIFICATION & READINESS */}
        {bundle && activeTab === 'INTELLIGENCE' && (
          <ProjectIntelligencePanel
            projectId={bundle.project.id}
            projectTitle={bundle.project.title}
            isFacultyOrAdmin={isFacultyOrAdmin}
            onLinksUpdated={() => refreshBundle(bundle.project.id)}
          />
        )}

        {/* TAB: PROJECT CONTINUITY & VERIFICATION WORKSPACE */}
        {bundle && activeTab === 'CONTINUITY' && (
          <ProjectContinuityPanel
            projectId={bundle.project.id}
            bundle={bundle}
            currentUserId={currentUser?.id || ''}
            isFacultyOrAdmin={isFacultyOrAdmin}
          />
        )}

        {/* TAB 2: TASKS (Kanban + List + Create + Detail) */}
        {bundle && activeTab === 'TASKS' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-[#0B192C]">Create Project Task</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={bundle.tasks.length === 0}
                    onClick={handleExportTasksCsv}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 disabled:opacity-40 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Export CSV
                  </button>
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
                            {t.assignedTo.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {resolveMemberNames(t.assignedTo).map((name) => (
                                  <span
                                    key={name}
                                    className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700"
                                  >
                                    {name}
                                  </span>
                                ))}
                              </div>
                            )}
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
                                <option
                                  key={s}
                                  value={s}
                                  disabled={!(ALLOWED_TASK_TRANSITIONS[t.status] || []).includes(s)}
                                >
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
              <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
                <table className="w-full min-w-[540px] text-sm text-left">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3">Task</th>
                      <th className="px-4 py-3">Assigned</th>
                      <th className="px-4 py-3">Priority</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {bundle.tasks.map((t) => {
                      const assignees = resolveMemberNames(t.assignedTo)
                      return (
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
                          <td className="px-4 py-3 text-xs text-slate-600">
                            {assignees.length > 0 ? assignees.join(', ') : 'Unassigned'}
                          </td>
                          <td className="px-4 py-3">{t.priority}</td>
                          <td className="px-4 py-3">{t.status.replace(/_/g, ' ')}</td>
                          <td className="px-4 py-3">{t.dueDate || '—'}</td>
                        </tr>
                      )
                    })}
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
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Close
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                      Assigned Team Member
                    </label>
                    <select
                      value={activeTask.assignedTo[0] || ''}
                      disabled={busy}
                      onChange={async (e) => {
                        setBusy(true)
                        setError(null)
                        try {
                          await workspaceApiService.updateTask(bundle.project.id, activeTask.id, {
                            assignedTo: e.target.value ? [e.target.value] : [],
                          })
                          setNotice(`Updated assignee for "${activeTask.title}".`)
                          await refreshBundle(bundle.project.id)
                        } catch (err: unknown) {
                          setError(err instanceof Error ? err.message : 'Failed to update task assignee.')
                        } finally {
                          setBusy(false)
                        }
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                    >
                      <option value="">Unassigned</option>
                      {acceptedTeam.map((m) => (
                        <option key={m.studentId} value={m.studentId}>
                          {m.fullName} ({m.role})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Due Date</label>
                    <input
                      type="date"
                      value={activeTask.dueDate || ''}
                      disabled={busy}
                      onChange={async (e) => {
                        setBusy(true)
                        setError(null)
                        try {
                          await workspaceApiService.updateTask(bundle.project.id, activeTask.id, {
                            dueDate: e.target.value || '',
                          })
                          setNotice(`Updated due date for "${activeTask.title}".`)
                          await refreshBundle(bundle.project.id)
                        } catch (err: unknown) {
                          setError(err instanceof Error ? err.message : 'Failed to update due date.')
                        } finally {
                          setBusy(false)
                        }
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                    />
                  </div>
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

              {bundle.schedule && bundle.schedule.status !== 'PUBLISHED' && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Schedule is currently in <strong>{bundle.schedule.status}</strong> status.{' '}
                    {isFacultyOrAdmin
                      ? 'Publish it in Schedule Manager or Faculty Review so your student team can submit activities and weekly reports.'
                      : 'Your faculty guide must publish the schedule before activity evidence and weekly report submissions unlock.'}
                  </span>
                  {isFacultyOrAdmin && (
                    <Link to="/academic-schedule" className="font-bold text-[#6658FF] hover:underline">
                      Open Schedule Manager &rarr;
                    </Link>
                  )}
                </div>
              )}

              {bundle.schedule?.activities.length ? (
                <div className="space-y-3">
                  {bundle.schedule.activities.map((a) => (
                    <div key={a.activityId} className="p-4 rounded-xl border border-slate-200 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-bold text-slate-900">
                          #{a.sequenceNumber} {a.title}
                        </p>
                        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                          {a.facultyReviewStatus.replace(/_/g, ' ')} • Due {a.deadline}
                        </span>
                      </div>
                      <p className="text-sm text-slate-600">{a.description}</p>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <p className="text-xs text-slate-500">Deliverable: {a.requiredSubmissionDescription}</p>
                        <Link
                          to={`/activity-tracker/${bundle.schedule!.id}/activities/${a.activityId}`}
                          className="text-xs font-bold text-[#6658FF] hover:underline"
                        >
                          {isFacultyOrAdmin ? 'Inspect Evidence' : 'Open Activity Evidence'} &rarr;
                        </Link>
                      </div>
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
                const memberTasks = bundle.tasks.filter((t) => t.assignedTo.includes(m.studentId))
                const assignedCount = memberTasks.length
                const completedCount = memberTasks.filter((t) => t.status === 'COMPLETED').length
                const inProgressCount = memberTasks.filter((t) => t.status === 'IN_PROGRESS' || t.status === 'IN_REVIEW').length
                const pct = assignedCount > 0 ? Math.round((completedCount / assignedCount) * 100) : 0
                return (
                  <div key={m.studentId} className="p-4 rounded-xl border border-slate-200 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-slate-900">{m.fullName}</p>
                        <p className="text-xs text-slate-500">
                          {m.role} • {m.usnOrEmployeeId || m.email || m.studentId}
                        </p>
                      </div>
                      <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 cph-tabular">
                        {completedCount}/{assignedCount} done
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#6658FF] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 cph-tabular">
                      <span>{inProgressCount} active in progress/review</span>
                      <span>{pct}% completion</span>
                    </div>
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
          <div className="space-y-5">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-[#0B192C]">
                    Repository, Deployment URLs &amp; Testing Readiness
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600">
                    Maintain live GitHub, frontend, backend, and documentation URLs alongside verification checkpoints before final submission.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-semibold">
                    Evidence Revisions: {bundle.submissions?.length ?? 0}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-semibold">
                    Weekly Reports: {bundle.weeklyReports?.length ?? 0}
                  </span>
                </div>
              </div>

              <form onSubmit={(e) => void handleSaveDevelopmentLinks(e)} className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs sm:text-sm">
                <div>
                  <label className="font-bold text-slate-600 flex items-center gap-1.5 mb-1">
                    <GitBranch className="w-3.5 h-3.5 text-[#6658FF]" />
                    <span>GitHub Repository URL</span>
                  </label>
                  <input
                    type="url"
                    value={devGithubUrl}
                    onChange={(e) => setDevGithubUrl(e.target.value)}
                    placeholder="https://github.com/org/project"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-600 flex items-center gap-1.5 mb-1">
                    <Globe className="w-3.5 h-3.5 text-[#6658FF]" />
                    <span>Frontend Deployment / Live Demo URL</span>
                  </label>
                  <input
                    type="url"
                    value={devDemoUrl}
                    onChange={(e) => setDevDemoUrl(e.target.value)}
                    placeholder="https://your-app.netlify.app"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-600 flex items-center gap-1.5 mb-1">
                    <Server className="w-3.5 h-3.5 text-[#6658FF]" />
                    <span>Backend API Deployment URL</span>
                  </label>
                  <input
                    type="url"
                    value={devBackendUrl}
                    onChange={(e) => setDevBackendUrl(e.target.value)}
                    placeholder="https://your-api.onrender.com"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-600 flex items-center gap-1.5 mb-1">
                    <ExternalLink className="w-3.5 h-3.5 text-[#6658FF]" />
                    <span>Architecture / Test Documentation URL</span>
                  </label>
                  <input
                    type="url"
                    value={devDocUrl}
                    onChange={(e) => setDevDocUrl(e.target.value)}
                    placeholder="https://docs.example.com/architecture"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm"
                  />
                </div>
                <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Link
                      to="/activity-tracker"
                      className="px-3 py-1.5 rounded-xl border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50"
                    >
                      Upload Testing Evidence &rarr;
                    </Link>
                    <Link
                      to={isFacultyOrAdmin ? '/faculty-final-review' : '/final-completion'}
                      className="px-3 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 font-semibold hover:bg-indigo-100"
                    >
                      Open Final Submission &amp; Publication &rarr;
                    </Link>
                    <button
                      type="button"
                      onClick={() => setActiveTab('INTELLIGENCE')}
                      className="px-3 py-1.5 rounded-xl border border-[#6658FF]/30 bg-[#6658FF]/10 text-[#4F46E5] font-semibold hover:bg-[#6658FF]/15 cursor-pointer"
                    >
                      Verify Links &amp; View Readiness &rarr;
                    </button>
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 rounded-xl bg-[#0B192C] text-white text-xs font-bold hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                  >
                    Save Development Links
                  </button>
                </div>
              </form>
            </div>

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
          <div className="space-y-5">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-[#0B192C]">Proposal, Activity &amp; Task Review Center</h2>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                  Pending Reviews: {bundle.progress.pendingReviews}
                </span>
              </div>
              {bundle.proposal?.submission?.feedbackHistory?.length ? (
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase text-slate-500">Proposal Feedback History</p>
                  {bundle.proposal.submission.feedbackHistory.map((f, idx) => (
                    <div key={idx} className="p-3 rounded-xl border border-slate-200 text-sm">
                      <p className="font-semibold text-slate-900">
                        {f.status.replace(/_/g, ' ')} — {f.facultyName}
                      </p>
                      <p className="text-slate-700">{f.comments}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500">No proposal review history recorded yet.</p>
              )}
            </div>

            {bundle.schedule && bundle.schedule.activities.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-[#0B192C]">Scheduled Milestone Review Status</h3>
                  {isFacultyOrAdmin && (
                    <Link to="/faculty-review" className="text-xs font-bold text-[#6658FF] hover:underline">
                      Open Faculty Review Queue &rarr;
                    </Link>
                  )}
                </div>
                <div className="space-y-2">
                  {bundle.schedule.activities.map((a) => {
                    const sub = bundle.submissions?.find((s) => s.activityId === a.activityId)
                    return (
                      <div
                        key={a.activityId}
                        className="p-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <p className="font-bold text-slate-900">
                            Stage #{a.sequenceNumber}: {a.title}
                          </p>
                          <p className="text-slate-500">
                            {sub
                              ? `Revision #${sub.latestRevisionNumber || 1} submitted by ${sub.lastSubmittedByStudentName || 'Team'}`
                              : 'No evidence submitted yet'}
                          </p>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full font-bold bg-slate-100 text-slate-700">
                          {a.facultyReviewStatus.replace(/_/g, ' ')}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>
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
                    title={
                      aiReply.fallbackReason ||
                      (aiReply.providerMode === 'LIVE'
                        ? `Live external response from ${aiReply.provider}`
                        : 'Deterministic local fallback engine')
                    }
                    className={`text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full border ${
                      aiReply.providerMode === 'LIVE' && !aiReply.isFallback
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    {aiReply.providerMode === 'LIVE'
                      ? aiReply.isFallback
                        ? `Live Failover • ${aiReply.provider}`
                        : `Live AI • ${aiReply.provider}`
                      : aiReply.fallbackReason
                      ? 'Fallback Mode (Upstream Unavailable)'
                      : 'Fallback Mode (Deterministic Mock)'}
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
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-bold text-[#0B192C]">Suggested Subtasks (Preview Only)</p>
                      {!pendingAiConfirm ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setPendingAiConfirm(true)}
                          className="px-3 py-1.5 rounded-xl bg-[#0B192C] text-white text-xs font-semibold cursor-pointer"
                        >
                          Confirm &amp; Add to Tasks
                        </button>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-slate-600">
                            Add {aiReply.suggestedSubtasks.length} tasks?
                          </span>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setPendingAiConfirm(false)}
                            className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleConfirmAISubtasks()}
                            className="px-3 py-1.5 rounded-xl bg-[#6658FF] text-white text-xs font-semibold cursor-pointer"
                          >
                            Add Tasks
                          </button>
                        </div>
                      )}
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
      </div>

      {blockedModalTask && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="blocker-modal-title"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-slate-200 shadow-2xl space-y-4">
            <div className="space-y-1">
              <h2 id="blocker-modal-title" className="text-base font-bold text-[#0B192C]">
                Mark Task as Blocked
              </h2>
              <p className="text-xs text-slate-600">
                Explain why &ldquo;{blockedModalTask.title}&rdquo; is blocked so your team and guide can help unblock it.
              </p>
            </div>
            <textarea
              rows={3}
              value={blockerText}
              onChange={(e) => setBlockerText(e.target.value)}
              placeholder="Describe the dependency or environment blocker (min 5 characters)..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setBlockedModalTask(null)
                  setBlockerText('')
                }}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || blockerText.trim().length < 5}
                onClick={() => void handleTaskStatusChange(blockedModalTask, 'BLOCKED', blockerText)}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                Mark Blocked
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  )
}

export default ProjectWorkspacePage
