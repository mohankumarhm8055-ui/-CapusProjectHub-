import React from 'react'
import { Link } from 'react-router-dom'
import {
  X,
  FolderGit2,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Cpu,
  UserCheck,
  ExternalLink,
  ArrowUpRight,
  Layers,
  Loader2,
  RefreshCw,
} from 'lucide-react'
import type { WorkspaceBundle, WorkspaceSummaryCard } from '../../services/workspaceApiService'

interface ProjectContextPanelProps {
  isOpen: boolean
  onClose: () => void
  workspaces: WorkspaceSummaryCard[]
  selectedProjectId: string
  onSelectProject: (projectId: string) => void
  bundle: WorkspaceBundle | null
  isLoading: boolean
  error: string | null
  isAuthenticated: boolean
  onRetryLoad?: () => void
  onQuickAsk: (prompt: string) => void
}

const healthBadgeClass = (health?: string) => {
  switch (health) {
    case 'ON_TRACK':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/70'
    case 'AT_RISK':
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/70'
    default:
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70'
  }
}

export const ProjectContextPanel: React.FC<ProjectContextPanelProps> = ({
  isOpen,
  onClose,
  workspaces,
  selectedProjectId,
  onSelectProject,
  bundle,
  isLoading,
  error,
  isAuthenticated,
  onRetryLoad,
  onQuickAsk,
}) => {
  if (!isOpen) return null

  const blockedTasks = (bundle?.tasks || []).filter((t) => t.status === 'BLOCKED')
  const openTasks = (bundle?.tasks || []).filter((t) => t.status !== 'COMPLETED' && t.status !== 'BLOCKED')
  const pendingMilestones = (bundle?.schedule?.activities || []).filter(
    (a) => a.facultyReviewStatus !== 'APPROVED' && a.activityStatus !== 'COMPLETED'
  )
  const techStack = (bundle?.project.technologyStack || [])
    .map((t) => (typeof t === 'string' ? t : t?.name))
    .filter((name): name is string => Boolean(name && name.trim()))

  return (
    <>
      {/* Backdrop for tablet & mobile slide-over */}
      <div
        className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px] z-30 xl:hidden"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        aria-label="Project Context Panel"
        className="fixed xl:static inset-y-0 right-0 z-40 w-[88vw] max-w-[340px] xl:w-[320px] shrink-0 h-full bg-white dark:bg-zinc-950 border-l border-slate-200 dark:border-zinc-800 flex flex-col overflow-hidden transition-colors"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Layers className="w-4 h-4 text-[#6658FF] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-zinc-100 truncate">
                Project Context
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                Authorized workspace state
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
            aria-label="Close project context panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {/* Workspace Selector */}
          {isAuthenticated && workspaces.length > 0 && (
            <div className="space-y-1.5">
              <label
                htmlFor="ai-context-project-select"
                className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400"
              >
                Linked Workspace
              </label>
              <select
                id="ai-context-project-select"
                value={selectedProjectId}
                onChange={(e) => onSelectProject(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 text-slate-900 dark:text-zinc-100 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#6658FF]/30 focus:border-[#6658FF]"
              >
                {workspaces.map((w) => (
                  <option key={w.projectId} value={w.projectId}>
                    {w.title} ({w.academicStatus.replaceAll('_', ' ')})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Loading State */}
          {isLoading && (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/60 flex items-center gap-2.5 text-slate-600 dark:text-zinc-300">
              <Loader2 className="w-4 h-4 animate-spin text-[#6658FF] shrink-0" />
              <span>Loading authorized workspace telemetry...</span>
            </div>
          )}

          {/* Error State */}
          {!isLoading && error && (
            <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 space-y-2">
              <div className="flex items-start gap-2 text-rose-700 dark:text-rose-300">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <p className="text-[11px] leading-relaxed">{error}</p>
              </div>
              {onRetryLoad && (
                <button
                  type="button"
                  onClick={onRetryLoad}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white dark:bg-zinc-900 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[11px] font-medium hover:bg-rose-50 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Retry</span>
                </button>
              )}
            </div>
          )}

          {/* Unauthenticated or Empty Workspace State */}
          {!isLoading && !error && (!isAuthenticated || workspaces.length === 0) && (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900/50 space-y-3">
              <div className="flex items-start gap-2.5">
                <FolderGit2 className="w-4 h-4 text-slate-500 dark:text-zinc-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold text-slate-800 dark:text-zinc-200">
                    {!isAuthenticated ? 'Sign in to ground chat in your project' : 'No registered project workspace'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed">
                    {!isAuthenticated
                      ? 'Public preview cannot access private student workspaces. Sign in to connect tasks, milestones, and guide status.'
                      : 'Register a project team or proposal first so AI Mentor can inspect your real tasks, deadlines, and blockers.'}
                  </p>
                </div>
              </div>
              <Link
                to={!isAuthenticated ? '/signin' : '/project-registration'}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#6658FF] hover:bg-[#5546ef] text-white text-[11px] font-medium transition-colors"
              >
                <span>{!isAuthenticated ? 'Sign in to CampusProjectHub' : 'Register Project'}</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}

          {/* Real Authorized Workspace Bundle */}
          {!isLoading && bundle && (
            <>
              {/* Current Project & Lifecycle Stage */}
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-900/60 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                      {bundle.project.department || 'Department'} · {bundle.project.academicYear}
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100 leading-snug mt-0.5">
                      {bundle.project.title}
                    </h3>
                  </div>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${healthBadgeClass(
                      bundle.progress.health
                    )}`}
                  >
                    {bundle.progress.health.replaceAll('_', ' ')}
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-600 dark:text-zinc-400">
                      Stage: <strong className="text-slate-900 dark:text-zinc-200">{bundle.progress.academicStatus.replaceAll('_', ' ')}</strong>
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-zinc-100">
                      {bundle.progress.overallProgressPercent}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full bg-[#6658FF] rounded-full transition-all"
                      style={{ width: `${Math.min(100, Math.max(0, bundle.progress.overallProgressPercent))}%` }}
                    />
                  </div>
                </div>

                <div className="pt-1 border-t border-slate-200/80 dark:border-zinc-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
                  <span className="inline-flex items-center gap-1 truncate">
                    <UserCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    Guide: {bundle.project.facultyGuide?.name || 'Unassigned'}
                  </span>
                  <Link
                    to={
                      bundle.project.publicationStatus === 'PUBLISHED' &&
                      !workspaces.some((w) => w.projectId === bundle.project.id)
                        ? `/explore-projects/${encodeURIComponent(bundle.project.id)}`
                        : `/workspace?projectId=${encodeURIComponent(bundle.project.id)}`
                    }
                    className="inline-flex items-center gap-1 text-[#6658FF] dark:text-indigo-400 font-medium hover:underline shrink-0"
                  >
                    <span>
                      {bundle.project.publicationStatus === 'PUBLISHED' &&
                      !workspaces.some((w) => w.projectId === bundle.project.id)
                        ? 'View Dossier'
                        : 'Open'}
                    </span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>
              </div>

              {/* Tasks Summary */}
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-zinc-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800 dark:text-zinc-200 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    Tasks ({bundle.progress.completedTasks}/{bundle.progress.totalTasks})
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                    {bundle.progress.blockedTasks > 0
                      ? `${bundle.progress.blockedTasks} blocked`
                      : `${bundle.progress.inProgressTasks} active`}
                  </span>
                </div>
                {openTasks.length > 0 ? (
                  <ul className="space-y-1.5">
                    {openTasks.slice(0, 3).map((task) => (
                      <li
                        key={task.id}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-zinc-900 border border-slate-200/70 dark:border-zinc-800 flex items-center justify-between gap-2"
                      >
                        <span className="truncate text-slate-700 dark:text-zinc-300">{task.title}</span>
                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 shrink-0">
                          {task.status.replaceAll('_', ' ')}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    {bundle.progress.totalTasks === 0
                      ? 'No workspace tasks created yet.'
                      : blockedTasks.length > 0
                      ? `${blockedTasks.length} blocked task(s) — see Alerts below.`
                      : 'All recorded tasks are completed.'}
                  </p>
                )}
              </div>

              {/* Milestones */}
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-zinc-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800 dark:text-zinc-200 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#6658FF]" />
                    Milestones ({bundle.progress.completedMilestones}/{bundle.progress.totalMilestones})
                  </span>
                </div>
                {bundle.schedule === null ? (
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Official schedule not yet initialized by your faculty guide.
                  </p>
                ) : pendingMilestones.length > 0 ? (
                  <ul className="space-y-1.5">
                    {pendingMilestones.slice(0, 3).map((m) => (
                      <li
                        key={m.activityId}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-zinc-900 border border-slate-200/70 dark:border-zinc-800"
                      >
                        <div className="font-medium text-slate-800 dark:text-zinc-200 truncate">{m.title}</div>
                        <div className="text-[10px] text-slate-500 dark:text-zinc-400">
                          Due {m.deadline || 'TBD'} · {m.facultyReviewStatus.replaceAll('_', ' ')}
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                    All scheduled milestones are approved/completed.
                  </p>
                )}
              </div>

              {/* Detected Blockers */}
              {(blockedTasks.length > 0 || bundle.progress.overdueTasks > 0 || bundle.progress.healthReasons.length > 0) && (
                <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/25 space-y-1.5">
                  <div className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>Blockers & Alerts</span>
                  </div>
                  <ul className="space-y-1 text-[11px] text-amber-900/90 dark:text-amber-200/90">
                    {blockedTasks.slice(0, 3).map((bt) => (
                      <li key={bt.id} className="truncate">
                        • Blocked: {bt.title}
                      </li>
                    ))}
                    {bundle.progress.overdueTasks > 0 && (
                      <li>• {bundle.progress.overdueTasks} overdue task(s)</li>
                    )}
                    {bundle.progress.healthReasons.slice(0, 2).map((hr, idx) => (
                      <li key={idx}>• {hr}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Tech Stack */}
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-zinc-800 space-y-2">
                <div className="font-semibold text-slate-800 dark:text-zinc-200 flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                  <span>Tools & Tech Stack</span>
                </div>
                {techStack.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {techStack.slice(0, 8).map((tech) => (
                      <span
                        key={tech}
                        className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-[11px] text-slate-700 dark:text-zinc-300"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    No technologies listed yet.
                  </p>
                )}
              </div>

              {/* Contextual Mentor Actions */}
              <div className="pt-1 space-y-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                  Quick Engineering Prompts
                </p>
                <div className="grid grid-cols-1 gap-1.5">
                  {(bundle.project.publicationStatus === 'PUBLISHED' &&
                  !workspaces.some((w) => w.projectId === bundle.project.id)
                    ? [
                        {
                          label: 'Explain architecture & modules',
                          prompt: 'Explain the system architecture, modules, and end-to-end workflow of this project.',
                        },
                        {
                          label: 'Database design & setup guide',
                          prompt: 'Explain the database design and how to install and run this project locally.',
                        },
                        {
                          label: 'Improvements & viva questions',
                          prompt: 'What improvements can be made to this project, and what viva questions should I prepare?',
                        },
                      ]
                    : [
                        {
                          label: 'Review my development progress',
                          prompt: 'Review my development progress based on my linked project workspace tasks and milestones.',
                        },
                        {
                          label: 'Explain architecture & database design',
                          prompt: 'Explain our system architecture, module workflow, and recommended database design.',
                        },
                        {
                          label: 'Identify project risks & next steps',
                          prompt: 'Identify project risks and recommend the next development steps for our current milestone.',
                        },
                        {
                          label: 'Security & viva preparation',
                          prompt: 'What security checks, testing cases, and viva questions should we prepare for this project?',
                        },
                      ]
                  ).map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => onQuickAsk(item.prompt)}
                      className="w-full text-left px-2.5 py-2 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 hover:bg-slate-100 dark:bg-zinc-900/70 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-200 text-[11px] font-medium transition-colors flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="truncate">{item.label}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </aside>
    </>
  )
}
