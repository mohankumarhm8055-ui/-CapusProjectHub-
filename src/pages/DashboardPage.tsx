import React, { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Bot,
  Calendar,
  CheckCircle2,
  CheckSquare,
  Clock,
  Compass,
  FolderGit2,
  FolderKanban,
  Layers,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react'
import AppShell from '../components/layout/AppShell'
import { AcademicProfileCard } from '../components/onboarding/AcademicProfileCard'
import { authService } from '../services/authService'
import {
  EmptyState,
  ErrorState,
  MetricTile,
  PageHeader,
  SaaSCard,
  SkeletonDashboardGrid,
  StatusPill,
  type StatusTone,
} from '../components/ui/StatePrimitives'
import { lifecycleApiService } from '../services/lifecycleApiService'
import {
  workspaceApiService,
  type ProjectHealthStatus,
  type RoleDashboardPayload,
} from '../services/workspaceApiService'

function healthToTone(health: ProjectHealthStatus): StatusTone {
  switch (health) {
    case 'ON_TRACK':
      return 'success'
    case 'NEEDS_ATTENTION':
      return 'warning'
    case 'AT_RISK':
      return 'warning'
    case 'BLOCKED':
      return 'danger'
  }
}

function statusToTone(status: string): StatusTone {
  switch (status) {
    case 'APPROVED':
    case 'COMPLETED':
    case 'PUBLISHED':
      return 'success'
    case 'IN_PROGRESS':
    case 'SUBMITTED':
    case 'UNDER_REVIEW':
      return 'primary'
    case 'CHANGES_REQUESTED':
    case 'CORRECTIONS_REQUIRED':
      return 'warning'
    case 'REJECTED':
      return 'danger'
    default:
      return 'neutral'
  }
}

const DashboardPage: React.FC = () => {
  const [data, setData] = useState<RoleDashboardPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [inviteBusyId, setInviteBusyId] = useState<string | null>(null)
  const [actionMessage, setActionMessage] = useState('')

  const loadDashboard = useCallback(async (withSpinner = true) => {
    if (withSpinner) setLoading(true)
    setError('')
    try {
      const payload = await workspaceApiService.getDashboard()
      setData(payload)
    } catch (err: any) {
      setError(err?.message || 'Unable to load dashboard.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    workspaceApiService
      .getDashboard()
      .then((payload) => {
        if (!cancelled) setData(payload)
      })
      .catch((err: any) => {
        if (!cancelled) setError(err?.message || 'Unable to load dashboard.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const handleRespondInvite = async (teamId: string, decision: 'ACCEPT' | 'REJECT') => {
    setInviteBusyId(teamId)
    setError('')
    setActionMessage('')
    try {
      await lifecycleApiService.respondTeamInvitation(teamId, decision)
      setActionMessage(
        decision === 'ACCEPT'
          ? 'Team invitation accepted. Your project workspace is now unlocked.'
          : 'Team invitation declined.'
      )
      await loadDashboard()
    } catch (err: any) {
      setError(err?.message || 'Failed to update team invitation.')
    } finally {
      setInviteBusyId(null)
    }
  }

  const role = data?.user.role || 'student'
  const isFaculty = role === 'faculty'
  const isAdmin = role === 'admin'

  const roleSubtitle = isAdmin
    ? 'Monitor institutional project registrations, guide assignments, pending approvals, and active workspaces.'
    : isFaculty
    ? 'Supervise assigned teams, review submitted proposals and evidence, and guide milestone execution.'
    : 'Track project registrations, team invitations, sprint tasks, deadlines, and guide reviews from one hub.'

  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader
          eyebrow={`${role.toUpperCase()} COMMAND CENTER`}
          title={data ? `Welcome back, ${data.user.fullName}` : 'Academic Command Center'}
          subtitle={roleSubtitle}
          badge={
            data?.user.department ? (
              <StatusPill label={data.user.department} tone="primary" />
            ) : undefined
          }
          actions={
            <>
              <button
                type="button"
                onClick={() => void loadDashboard()}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-medium text-slate-700 dark:text-zinc-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>

              {isAdmin ? (
                <Link
                  to="/admin"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#6658FF] hover:bg-[#5346E8] text-xs font-semibold text-white transition-colors"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Open Admin Portal</span>
                </Link>
              ) : isFaculty ? (
                <Link
                  to="/faculty-review"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#6658FF] hover:bg-[#5346E8] text-xs font-semibold text-white transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Review Queue</span>
                </Link>
              ) : (
                <Link
                  to="/project-registration"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#6658FF] hover:bg-[#5346E8] text-xs font-semibold text-white transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Register Project</span>
                </Link>
              )}
            </>
          }
        />

        {error && <ErrorState message={error} onRetry={() => void loadDashboard()} />}

        {actionMessage && (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-900 dark:text-emerald-200 flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{actionMessage}</span>
          </div>
        )}

        {loading && !data ? (
          <SkeletonDashboardGrid />
        ) : data ? (
          <>
            {!isAdmin && !isFaculty && (
              <AcademicProfileCard
                user={authService.getCurrentUser()}
                onCompleted={() => void loadDashboard(false)}
              />
            )}
            {/* Top Role-Aware Metrics */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {isAdmin && data.adminSummary ? (
                <>
                  <MetricTile
                    label="Total Registrations"
                    value={data.adminSummary.totalRegistrations}
                    hint={`${data.adminSummary.pendingApprovalsCount} pending faculty decision`}
                    icon={<FolderGit2 className="w-4 h-4" />}
                    tone="primary"
                    to="/admin"
                  />
                  <MetricTile
                    label="Unassigned Guides"
                    value={data.adminSummary.unassignedGuideCount}
                    hint={
                      data.adminSummary.unassignedGuideCount > 0
                        ? 'Needs faculty allocation'
                        : 'All registrations have a guide'
                    }
                    icon={<Users className="w-4 h-4" />}
                    tone={data.adminSummary.unassignedGuideCount > 0 ? 'warning' : 'success'}
                    to="/admin"
                  />
                  <MetricTile
                    label="Awaiting Schedule"
                    value={data.adminSummary.approvedAwaitingScheduleCount}
                    hint="Approved projects ready for milestones"
                    icon={<Calendar className="w-4 h-4" />}
                    tone="neutral"
                    to="/academic-schedule"
                  />
                  <MetricTile
                    label="Institutional Users"
                    value={data.adminSummary.totalUsers}
                    hint={`${data.adminSummary.studentsCount} students · ${data.adminSummary.facultyCount} faculty`}
                    icon={<ShieldCheck className="w-4 h-4" />}
                    tone="success"
                    to="/admin"
                  />
                </>
              ) : (
                <>
                  <MetricTile
                    label={isFaculty ? 'Supervised Projects' : 'My Projects'}
                    value={data.metrics.totalProjects}
                    hint={`${data.metrics.activeProjects} active in lifecycle`}
                    icon={<FolderKanban className="w-4 h-4" />}
                    tone="primary"
                    to="/workspace"
                  />
                  <MetricTile
                    label="Tasks Progress"
                    value={`${data.metrics.completedTasks}/${data.metrics.totalTasks}`}
                    hint={
                      data.metrics.totalTasks > 0
                        ? `${Math.round(
                            (data.metrics.completedTasks / data.metrics.totalTasks) * 100
                          )}% workspace tasks completed`
                        : 'No workspace tasks created yet'
                    }
                    icon={<CheckSquare className="w-4 h-4" />}
                    tone="success"
                    to="/workspace"
                  />
                  <MetricTile
                    label={isFaculty ? 'Review Requests' : 'Pending Actions'}
                    value={data.metrics.pendingReviews}
                    hint={
                      isFaculty
                        ? 'Proposals, activities & final submissions'
                        : `${data.pendingInvitations.length} team invite(s) · reviews`
                    }
                    icon={<Sparkles className="w-4 h-4" />}
                    tone={data.metrics.pendingReviews > 0 ? 'warning' : 'neutral'}
                    to={isFaculty ? '/faculty-review' : '/project-registration'}
                  />
                  <MetricTile
                    label="Overdue & Alerts"
                    value={data.metrics.overdueItems + data.metrics.unreadNotifications}
                    hint={`${data.metrics.overdueItems} overdue · ${data.metrics.unreadNotifications} unread alerts`}
                    icon={<Clock className="w-4 h-4" />}
                    tone={data.metrics.overdueItems > 0 ? 'danger' : 'neutral'}
                    to="/notifications"
                  />
                </>
              )}
            </div>

            {/* Main Two-Column Executive Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
              {/* Primary Workspace & Action Stream (Left 2 cols) */}
              <div className="lg:col-span-2 space-y-6">
                {/* Student Pending Team Invitations */}
                {data.pendingInvitations.length > 0 && (
                  <SaaSCard
                    title="Pending Team Invitations"
                    subtitle="Respond to project team requests to join collaborative workspaces."
                    headerAction={
                      <StatusPill
                        label={`${data.pendingInvitations.length} waiting`}
                        tone="primary"
                      />
                    }
                  >
                    <div className="space-y-3">
                      {data.pendingInvitations.map((inv) => (
                        <div
                          key={inv.teamId}
                          className="p-4 rounded-xl border border-indigo-200/80 dark:border-indigo-500/30 bg-indigo-50/40 dark:bg-indigo-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <UserPlus className="w-4 h-4 text-[#6658FF] dark:text-[#8E83FF] shrink-0" />
                              <p className="text-sm font-semibold text-slate-900 dark:text-zinc-100 truncate">
                                {inv.teamName}
                              </p>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-zinc-400 mt-1 truncate">
                              Project: <span className="font-semibold text-slate-800 dark:text-zinc-200">{inv.projectTitle}</span> ·{' '}
                              {inv.acceptedCount}/{inv.maxMembers} members accepted
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={inviteBusyId === inv.teamId}
                              onClick={() => void handleRespondInvite(inv.teamId, 'ACCEPT')}
                              className="px-3.5 py-1.5 rounded-lg bg-[#6658FF] hover:bg-[#5346E8] text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-50"
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              disabled={inviteBusyId === inv.teamId}
                              onClick={() => void handleRespondInvite(inv.teamId, 'REJECT')}
                              className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-medium text-slate-700 dark:text-zinc-200 transition-colors cursor-pointer disabled:opacity-50"
                            >
                              Decline
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </SaaSCard>
                )}

                {/* Faculty / Admin Priority Review Queue */}
                {(isFaculty || isAdmin) && (
                  <SaaSCard
                    title="Priority Review Queue"
                    subtitle="Items awaiting guide decision, schedule setup, or final completion sign-off."
                    headerAction={
                      <Link
                        to="/faculty-review"
                        className="text-xs font-semibold text-[#6658FF] hover:underline inline-flex items-center gap-1"
                      >
                        <span>Full Review Portal</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    }
                  >
                    {data.pendingReviewQueue.length === 0 ? (
                      <EmptyState
                        compact
                        icon={<CheckCircle2 className="w-5 h-5 text-emerald-600" />}
                        title="Review queue is clear"
                        description="All assigned proposals, activity evidence, and final completions are up to date."
                      />
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-zinc-800/80 -my-2">
                        {data.pendingReviewQueue.map((item, idx) => (
                          <div
                            key={`${item.kind}-${item.projectId}-${idx}`}
                            className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <StatusPill
                                  label={item.status.replaceAll('_', ' ')}
                                  tone={item.priority === 'HIGH' ? 'warning' : 'primary'}
                                />
                                <p className="text-sm font-semibold text-slate-900 dark:text-zinc-100 truncate">
                                  {item.title}
                                </p>
                              </div>
                              <p className="text-xs text-slate-500 dark:text-zinc-400 truncate">{item.subtitle}</p>
                            </div>
                            <Link
                              to={item.to}
                              className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-[#6658FF]/40 hover:text-[#6658FF] dark:hover:text-[#A59EFF] text-xs font-medium text-slate-700 dark:text-zinc-200 transition-colors shrink-0"
                            >
                              <span>Inspect</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </Link>
                          </div>
                        ))}
                      </div>
                    )}
                  </SaaSCard>
                )}

                {/* Active Project Workspaces */}
                <SaaSCard
                  title={isFaculty || isAdmin ? 'Supervised Project Workspaces' : 'My Active Projects'}
                  subtitle="Click any project to enter its task board, milestone tracker, discussions, and AI Mentor."
                  headerAction={
                    <Link
                      to="/workspace"
                      className="text-xs font-semibold text-[#6658FF] hover:underline inline-flex items-center gap-1"
                    >
                      <span>Open Workspace</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  }
                >
                  {data.projects.length === 0 ? (
                    <EmptyState
                      icon={<Layers className="w-5 h-5" />}
                      title={
                        isFaculty
                          ? 'No assigned project teams yet'
                          : 'Start your first academic project'
                      }
                      description={
                        isFaculty
                          ? 'Teams allocated to you or submitting proposals directly to you will appear here automatically.'
                          : 'Create a mini or major project draft, form your team of up to 4 members, and validate uniqueness with the AI Mentor.'
                      }
                      action={
                        !isFaculty ? (
                          <>
                            <Link
                              to="/project-registration"
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6658FF] hover:bg-[#5346E8] text-xs font-semibold text-white shadow-xs transition-colors"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Create Project Registration</span>
                            </Link>
                            <Link
                              to="/explore-projects"
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-semibold text-slate-700 dark:text-zinc-200 transition-colors"
                            >
                              <Compass className="w-3.5 h-3.5" />
                              <span>Browse Past Projects</span>
                            </Link>
                          </>
                        ) : undefined
                      }
                    />
                  ) : (
                    <div className="space-y-3">
                      {data.projects.map((proj) => (
                        <div
                          key={proj.projectId}
                          className="p-4 rounded-xl border border-slate-200/90 dark:border-zinc-800 hover:border-[#6658FF]/35 dark:hover:border-[#7C70FF]/40 bg-white dark:bg-zinc-900/50 transition-colors space-y-3"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <Link
                                  to={`/workspace/${proj.projectId}`}
                                  className="text-sm font-semibold text-slate-900 dark:text-zinc-100 hover:text-[#6658FF] dark:hover:text-[#A59EFF] transition-colors truncate"
                                >
                                  {proj.title}
                                </Link>
                                <StatusPill
                                  label={proj.academicStatus.replaceAll('_', ' ')}
                                  tone={statusToTone(proj.academicStatus)}
                                />
                                <StatusPill
                                  label={proj.progress.health.replaceAll('_', ' ')}
                                  tone={healthToTone(proj.progress.health)}
                                />
                              </div>
                              <p className="text-xs text-slate-500 dark:text-zinc-400">
                                {proj.projectType.replace('_', ' ')} · Guide:{' '}
                                <span className="font-medium text-slate-700 dark:text-zinc-200">
                                  {proj.facultyGuideName}
                                </span>
                              </p>
                            </div>

                            <div className="text-right shrink-0">
                              <p className="text-sm font-semibold text-slate-900 dark:text-zinc-100 cph-tabular">
                                {proj.progress.overallProgressPercent}%
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-zinc-400 cph-tabular">
                                {proj.progress.completedTasks}/{proj.progress.totalTasks} tasks ·{' '}
                                {proj.progress.completedMilestones}/{proj.progress.totalMilestones}{' '}
                                milestones
                              </p>
                            </div>
                          </div>

                          {/* Progress bar */}
                          <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#6658FF] dark:bg-[#7C70FF] transition-all duration-300"
                              style={{
                                width: `${Math.min(100, Math.max(0, proj.progress.overallProgressPercent))}%`,
                              }}
                            />
                          </div>

                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-xs">
                            <p className="text-slate-600 dark:text-zinc-400 truncate">
                              <span className="font-semibold text-slate-800 dark:text-zinc-200">Next:</span>{' '}
                              {proj.progress.recommendedNextAction}
                            </p>

                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <Link
                                to={`/workspace/${proj.projectId}`}
                                className="px-2.5 py-1 rounded-md bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 text-[#5B4DF5] dark:text-indigo-300 font-medium transition-colors"
                              >
                                Workspace
                              </Link>
                              {proj.scheduleId && (
                                <>
                                  <Link
                                    to={`/activity-tracker/${proj.scheduleId}`}
                                    className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-300 font-medium transition-colors"
                                  >
                                    Activities
                                  </Link>
                                  <Link
                                    to={`/weekly-reports/${proj.scheduleId}`}
                                    className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-300 font-medium transition-colors"
                                  >
                                    Weekly
                                  </Link>
                                  <Link
                                    to={
                                      isFaculty || isAdmin
                                        ? `/faculty-final-review/${proj.scheduleId}`
                                        : `/final-completion/${proj.scheduleId}`
                                    }
                                    className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-300 font-medium transition-colors"
                                  >
                                    Final
                                  </Link>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </SaaSCard>
              </div>

              {/* Right Column: Deadlines, Notifications & Quick Lifecycle Tools */}
              <div className="space-y-6">
                <SaaSCard
                  title="Upcoming Deadlines"
                  subtitle="Next tasks and scheduled milestone cutoffs"
                >
                  {data.upcomingDeadlines.length === 0 ? (
                    <EmptyState
                      compact
                      icon={<Calendar className="w-5 h-5" />}
                      title="No upcoming deadlines"
                      description="Deadlines from initialized schedules and workspace tasks will show here."
                    />
                  ) : (
                    <div className="space-y-2">
                      {data.upcomingDeadlines.map((item) => (
                        <Link
                          key={`${item.kind}-${item.id}`}
                          to={item.to}
                          className={`block p-3 rounded-lg border transition-colors ${
                            item.isOverdue
                              ? 'border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10 hover:bg-rose-50 dark:hover:bg-rose-500/15'
                              : 'border-slate-200/80 dark:border-zinc-800 bg-slate-50/60 dark:bg-zinc-900/50 hover:bg-white dark:hover:bg-zinc-900 hover:border-[#6658FF]/30'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100 leading-snug">
                              {item.title}
                            </p>
                            {item.isOverdue && (
                              <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-2 mt-1.5 text-[11px] text-slate-500 dark:text-zinc-400">
                            <span className="truncate">{item.projectTitle}</span>
                            <span
                              className={`font-medium shrink-0 cph-tabular ${
                                item.isOverdue ? 'text-rose-700 dark:text-rose-300' : 'text-slate-600 dark:text-zinc-300'
                              }`}
                            >
                              {item.dueDate}
                            </span>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </SaaSCard>

                <SaaSCard
                  title="Recent Notifications"
                  headerAction={
                    <Link
                      to="/notifications"
                      className="text-xs font-semibold text-[#6658FF] hover:underline"
                    >
                      View all
                    </Link>
                  }
                >
                  {data.recentNotifications.length === 0 ? (
                    <EmptyState
                      compact
                      icon={<Bell className="w-5 h-5" />}
                      title="No notifications yet"
                      description="Approval updates, guide assignments, and deadline reminders will appear here."
                    />
                  ) : (
                    <div className="space-y-2">
                      {data.recentNotifications.slice(0, 5).map((notif) => (
                        <Link
                          key={notif.id}
                          to={notif.link || '/notifications'}
                          className={`block p-3 rounded-lg border transition-colors ${
                            notif.isRead
                              ? 'border-slate-200/70 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 hover:bg-slate-50 dark:hover:bg-zinc-900'
                              : 'border-indigo-200 dark:border-indigo-500/30 bg-indigo-50/40 dark:bg-indigo-500/10 hover:bg-indigo-50/70 dark:hover:bg-indigo-500/15'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
                              {notif.title}
                            </p>
                            {!notif.isRead && (
                              <span
                                className="w-2 h-2 rounded-full bg-[#6658FF] dark:bg-[#8E83FF] shrink-0"
                                aria-label="Unread notification"
                              />
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1 line-clamp-2 leading-relaxed">
                            {notif.message}
                          </p>
                        </Link>
                      ))}
                    </div>
                  )}
                </SaaSCard>

                <SaaSCard title="Quick Tools">
                  <div className="grid grid-cols-1 gap-2">
                    <Link
                      to="/ai-mentor"
                      className="flex items-center justify-between gap-2 p-3 rounded-lg border border-slate-200/85 dark:border-zinc-800 hover:border-[#6658FF]/40 hover:bg-slate-50 dark:hover:bg-zinc-900 transition-colors"
                    >
                      <span className="flex items-center gap-2.5 text-xs font-medium text-slate-800 dark:text-zinc-200">
                        <Bot className="w-4 h-4 text-[#6658FF] dark:text-[#8E83FF]" />
                        <span>AI Mentor &amp; Duplicate Check</span>
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
                    </Link>

                    <Link
                      to="/explore-projects"
                      className="flex items-center justify-between gap-2 p-3 rounded-lg border border-slate-200/85 dark:border-zinc-800 hover:border-[#6658FF]/40 hover:bg-slate-50 dark:hover:bg-zinc-900 transition-colors"
                    >
                      <span className="flex items-center gap-2.5 text-xs font-medium text-slate-800 dark:text-zinc-200">
                        <Compass className="w-4 h-4 text-[#6658FF] dark:text-[#8E83FF]" />
                        <span>Central Project Repository</span>
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
                    </Link>
                  </div>
                </SaaSCard>
              </div>
            </div>
          </>
        ) : null}
      </div>
    </AppShell>
  )
}

export default DashboardPage
