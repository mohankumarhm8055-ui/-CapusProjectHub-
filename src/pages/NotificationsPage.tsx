import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  Bell,
  Calendar,
  Check,
  CheckCheck,
  ClipboardList,
  Clock,
  FileCheck,
  Megaphone,
  MessageSquare,
  Play,
  Send,
  Settings,
  Trash2,
  UserCheck,
} from 'lucide-react'
import AppShell from '../components/layout/AppShell'
import { authService } from '../services/authService'
import {
  scheduleApiService,
  type ProjectSchedule,
} from '../services/scheduleApiService'
import {
  formatRelativeTime,
  notificationApiService,
  type AcademicNotificationItem,
  type NotificationCategory,
  type UserNotificationPreferences,
} from '../services/notificationApiService'

const CATEGORY_TABS: Array<{ value: NotificationCategory | ''; label: string }> = [
  { value: '', label: 'All' },
  { value: 'ACTIVITY', label: 'Activities' },
  { value: 'WEEKLY_REPORT', label: 'Weekly Reports' },
  { value: 'SUBMISSION', label: 'Submissions' },
  { value: 'REVIEW', label: 'Reviews' },
  { value: 'SCHEDULE', label: 'Schedule' },
  { value: 'PUBLICATION', label: 'Publication' },
  { value: 'MENTORSHIP', label: 'Mentorship' },
]

function categoryIcon(cat?: NotificationCategory) {
  switch (cat) {
    case 'ACTIVITY':
      return <Clock className="w-4 h-4 text-amber-600 shrink-0" />
    case 'WEEKLY_REPORT':
      return <ClipboardList className="w-4 h-4 text-[#6658FF] shrink-0" />
    case 'SUBMISSION':
      return <FileCheck className="w-4 h-4 text-blue-600 shrink-0" />
    case 'REVIEW':
      return <MessageSquare className="w-4 h-4 text-emerald-600 shrink-0" />
    case 'SCHEDULE':
      return <Calendar className="w-4 h-4 text-indigo-600 shrink-0" />
    case 'PUBLICATION':
      return <FileCheck className="w-4 h-4 text-teal-600 shrink-0" />
    default:
      return <UserCheck className="w-4 h-4 text-slate-500 shrink-0" />
  }
}

export const NotificationsPage: React.FC = () => {
  const navigate = useNavigate()
  const currentUser = authService.getCurrentUser()
  const isFacultyOrAdmin = currentUser?.role === 'faculty' || currentUser?.role === 'admin'

  const [items, setItems] = useState<AcademicNotificationItem[]>([])
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalCount, setTotalCount] = useState(0)
  const [unreadCount, setUnreadCount] = useState(0)
  const [category, setCategory] = useState<NotificationCategory | ''>('')
  const [unreadOnly, setUnreadOnly] = useState(false)

  const [showPrefs, setShowPrefs] = useState(false)
  const [prefs, setPrefs] = useState<UserNotificationPreferences | null>(null)
  const [showBroadcast, setShowBroadcast] = useState(false)
  const [broadcastSchedules, setBroadcastSchedules] = useState<ProjectSchedule[]>([])
  const [bcastScheduleId, setBcastScheduleId] = useState('ALL')
  const [bcastTitle, setBcastTitle] = useState('')
  const [bcastMessage, setBcastMessage] = useState('')
  const [bcastBusy, setBcastBusy] = useState(false)
  const [bcastFeedback, setBcastFeedback] = useState<string | null>(null)
  const [deliverySummary, setDeliverySummary] = useState<{
    emailConfigured: boolean
    lastRunAt?: string
  } | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const loadNotifications = async (targetPage = page) => {
    setIsLoading(true)
    setErrorMsg(null)
    try {
      const res = await notificationApiService.listNotifications({
        page: targetPage,
        limit: 12,
        unreadOnly,
        category,
      })
      setItems(res.items)
      setPage(res.page)
      setTotalPages(res.totalPages)
      setTotalCount(res.totalCount)
      setUnreadCount(res.unreadCount)
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load notifications.')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadNotifications(1)
  }, [category, unreadOnly])

  const handleTogglePrefs = async () => {
    const next = !showPrefs
    setShowPrefs(next)
    if (next && !prefs) {
      try {
        const p = await notificationApiService.getPreferences()
        setPrefs(p)
      } catch (err: any) {
        setErrorMsg(err?.message || 'Failed to load preferences.')
      }
    }
  }

  const handlePrefChange = async (
    key: keyof Pick<
      UserNotificationPreferences,
      | 'inAppEnabled'
      | 'emailEnabled'
      | 'activityReminders'
      | 'weeklyReportReminders'
      | 'submissionUpdates'
      | 'reviewUpdates'
      | 'scheduleUpdates'
    >
  ) => {
    if (!prefs) return
    try {
      const updated = await notificationApiService.updatePreferences({ [key]: !prefs[key] })
      setPrefs(updated)
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save notification preference.')
    }
  }

  const handleMarkRead = async (item: AcademicNotificationItem) => {
    if (item.read) return
    await notificationApiService.markRead(item.id).catch(() => {})
    setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, read: true } : x)))
    setUnreadCount((c) => Math.max(0, c - 1))
  }

  const handleMarkAllRead = async () => {
    await notificationApiService.markAllRead().catch(() => {})
    setItems((prev) => prev.map((x) => ({ ...x, read: true })))
    setUnreadCount(0)
  }

  const handleClearHistory = async () => {
    await notificationApiService.clearHistory().catch(() => {})
    await loadNotifications(1)
  }

  const handleToggleBroadcastPanel = async () => {
    const next = !showBroadcast
    setShowBroadcast(next)
    if (next && isFacultyOrAdmin && broadcastSchedules.length === 0) {
      try {
        const [scheds, status] = await Promise.all([
          scheduleApiService.listMySchedules(),
          notificationApiService.getDeliveryStatus(),
        ])
        setBroadcastSchedules(scheds.filter((s) => s.status === 'PUBLISHED'))
        setDeliverySummary({
          emailConfigured: status.emailChannel.configured,
          lastRunAt: status.latestReminderRun?.startedAt,
        })
      } catch {
        // Ignore non-fatal preload error
      }
    }
  }

  const handleRunReminders = async () => {
    setBcastBusy(true)
    setErrorMsg(null)
    setBcastFeedback(null)
    try {
      const res = await notificationApiService.runRemindersNow()
      setBcastFeedback(
        `Reminder engine evaluated ${res.schedulesEvaluated} schedule(s): ${res.notificationsCreated} new alerts sent, ${res.deduplicatedCount} deduplicated.`
      )
      await loadNotifications(1)
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to run reminder sweep.')
    } finally {
      setBcastBusy(false)
    }
  }

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!bcastTitle.trim() || !bcastMessage.trim()) return
    setBcastBusy(true)
    setErrorMsg(null)
    setBcastFeedback(null)
    try {
      const res = await notificationApiService.broadcastAnnouncement({
        scheduleId: bcastScheduleId,
        title: bcastTitle.trim(),
        message: bcastMessage.trim(),
        category: 'SCHEDULE',
      })
      setBcastFeedback(
        `Broadcast delivered to ${res.dispatchedCount}/${res.recipientCount} student recipient(s) across ${res.targetedSchedules} team schedule(s).`
      )
      setBcastTitle('')
      setBcastMessage('')
      await loadNotifications(1)
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to send announcement.')
    } finally {
      setBcastBusy(false)
    }
  }

  return (
    <AppShell maxWidthClass="max-w-5xl">
      <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-[#6658FF]/10 text-[#6658FF] border border-[#6658FF]/20 mb-2">
                <Bell className="w-3.5 h-3.5" />
                <span>Academic Notification Centre</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#0B192C] tracking-tight">
                Notifications
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                {unreadCount} unread • {totalCount} total alerts matching filter
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isFacultyOrAdmin && (
                <button
                  type="button"
                  onClick={() => void handleToggleBroadcastPanel()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#6658FF] hover:bg-[#5346E8] text-white text-xs font-bold cursor-pointer"
                >
                  <Megaphone className="w-3.5 h-3.5" />
                  <span>Broadcast &amp; Reminders</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleTogglePrefs}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Preferences</span>
              </button>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-[#6658FF] cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Mark All Read</span>
                </button>
              )}
              {totalCount > 0 && (
                <button
                  type="button"
                  onClick={handleClearHistory}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 text-xs font-bold text-slate-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear History</span>
                </button>
              )}
            </div>
          </div>

          {errorMsg && (
            <div role="alert" className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Optional Faculty / Admin Broadcast & Reminder Dispatch */}
          {isFacultyOrAdmin && showBroadcast && (
            <section className="cph-card rounded-2xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Team Announcement &amp; Reminder Dispatch
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Broadcast announcements to supervised student teams or run the overdue deadline sweep.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {deliverySummary && (
                    <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
                      Email SMTP: {deliverySummary.emailConfigured ? 'Active' : 'In-App Only'}
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={bcastBusy}
                    onClick={() => void handleRunReminders()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5 text-[#6658FF]" />
                    <span>Run Reminder Sweep</span>
                  </button>
                </div>
              </div>

              {bcastFeedback && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
                  {bcastFeedback}
                </div>
              )}

              <form onSubmit={(e) => void handleSendBroadcast(e)} className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Target Schedule</label>
                  <select
                    value={bcastScheduleId}
                    onChange={(e) => setBcastScheduleId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 bg-white"
                  >
                    <option value="ALL">All My Supervised Teams</option>
                    {broadcastSchedules.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.projectTitle} ({s.academicYear})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="block font-bold text-slate-600 mb-1">Announcement Title</label>
                  <input
                    value={bcastTitle}
                    onChange={(e) => setBcastTitle(e.target.value)}
                    placeholder="e.g., Architecture Review Preparation Reminder"
                    required
                    className="w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </div>
                <div className="md:col-span-3 flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-end">
                  <div className="flex-1">
                    <label className="block font-bold text-slate-600 mb-1">Message to Assigned Team Members</label>
                    <input
                      value={bcastMessage}
                      onChange={(e) => setBcastMessage(e.target.value)}
                      placeholder="Upload updated UML diagrams and weekly log before Friday 5 PM..."
                      required
                      className="w-full rounded-xl border border-slate-200 px-3 py-2"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={bcastBusy || !bcastTitle.trim() || !bcastMessage.trim()}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#6658FF] hover:bg-[#5346E8] text-white font-bold cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send Announcement</span>
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* Optional Notification Preferences Drawer */}
          {showPrefs && prefs && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h2 className="text-sm font-bold text-[#0B192C]">Notification Preferences</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 text-xs">
                {(
                  [
                    ['inAppEnabled', 'In-App Notifications'],
                    ['emailEnabled', 'Email Alerts (when SMTP configured)'],
                    ['activityReminders', 'Activity Deadline Reminders'],
                    ['weeklyReportReminders', 'Weekly Report Reminders'],
                    ['submissionUpdates', 'Submission Alerts'],
                    ['reviewUpdates', 'Faculty Review Updates'],
                    ['scheduleUpdates', 'Schedule Changes'],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(prefs[key])}
                      onChange={() => handlePrefChange(key)}
                      className="rounded accent-[#6658FF]"
                    />
                    <span className="font-medium text-slate-700">{label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {CATEGORY_TABS.map((t) => (
                <button
                  key={t.value || 'all'}
                  type="button"
                  onClick={() => setCategory(t.value)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer ${
                    category === t.value
                      ? 'bg-[#6658FF] text-white border-[#6658FF]'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={unreadOnly}
                onChange={(e) => setUnreadOnly(e.target.checked)}
                className="rounded accent-[#6658FF]"
              />
              <span>Unread only</span>
            </label>
          </div>

          {/* Notification List */}
          <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden shadow-xs">
            {isLoading ? (
              <div className="p-12 text-center text-sm text-slate-500">Loading notifications...</div>
            ) : items.length === 0 ? (
              <div className="p-12 text-center text-sm text-slate-500">
                No notifications match your current filter.
              </div>
            ) : (
              items.map((item) => (
                <div
                  key={item.id}
                  className={`p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    item.read ? 'bg-white' : 'bg-indigo-50/35'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="mt-0.5 p-2 rounded-xl bg-slate-50 border border-slate-200/80">
                      {categoryIcon(item.category)}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className={`text-xs sm:text-sm ${item.read ? 'font-semibold text-slate-700' : 'font-bold text-[#0B192C]'}`}>
                          {item.title}
                        </h3>
                        {!item.read && (
                          <span className="px-2 py-0.5 rounded-full bg-[#6658FF] text-white text-[10px] font-bold">
                            Unread
                          </span>
                        )}
                        <span className="text-[11px] text-slate-400">
                          {formatRelativeTime(item.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{item.message}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    {!item.read && (
                      <button
                        type="button"
                        onClick={() => handleMarkRead(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-600 cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                        <span>Mark Read</span>
                      </button>
                    )}
                    {item.actionUrl && (
                      <button
                        type="button"
                        onClick={async () => {
                          await handleMarkRead(item)
                          navigate(item.actionUrl!)
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#6658FF] hover:bg-[#5546FF] text-white text-[11px] font-bold cursor-pointer"
                      >
                        Open &rarr;
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>
                Page {page} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => loadNotifications(page - 1)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => loadNotifications(page + 1)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
      </div>
    </AppShell>
  )
}

export default NotificationsPage
