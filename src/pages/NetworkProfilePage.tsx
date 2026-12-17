import React, { useEffect, useMemo, useState } from 'react'
import {
  Ban,
  BookOpen,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  Inbox,
  MessageSquare,
  Plus,
  Search,
  Send,
  Shield,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react'
import AppShell from '../components/layout/AppShell'
import {
  EmptyState,
  ErrorState,
  PageHeader,
  SaaSCard,
  SkeletonListRows,
  StatusPill,
} from '../components/ui/StatePrimitives'
import { RequestGuidanceModal } from '../components/connections/RequestGuidanceModal'
import { AcademicProfileCard } from '../components/onboarding/AcademicProfileCard'
import {
  connectionService,
  type IConnectionRequest,
  type IMentorshipMessage,
  type IPublicStudentProfile,
  type IStudentProfile,
} from '../services/connectionService'
import { getCurrentAuthUser } from '../services/sessionService'

type NetworkTab = 'DIRECTORY' | 'CONNECTIONS' | 'PROFILE'

const PURPOSE_LABELS: Record<string, string> = {
  UNDERSTAND_PROJECT: 'Project Concept',
  LEARN_TECH_STACK: 'Tech Stack',
  UNDERSTAND_ARCHITECTURE: 'System Architecture',
  ACCESS_DOCUMENTATION: 'Documentation & Viva',
  EXPLORE_ENHANCEMENTS: 'Future Enhancements',
  SEEK_MENTORSHIP: 'General Mentorship',
  DISCUSS_EXTENSION: 'Extension / Collaboration',
}

export const NetworkProfilePage: React.FC = () => {
  const [currentUser, setCurrentUser] = useState(() => getCurrentAuthUser())
  const currentUserId = currentUser?.id || ''

  const [tab, setTab] = useState<NetworkTab>('DIRECTORY')
  const [mentors, setMentors] = useState<IPublicStudentProfile[]>([])
  const [connections, setConnections] = useState<IConnectionRequest[]>([])
  const [selectedConnId, setSelectedConnId] = useState<string>('')
  const [messages, setMessages] = useState<IMentorshipMessage[]>([])
  const [profile, setProfile] = useState<IStudentProfile | null>(null)

  const [mentorSearch, setMentorSearch] = useState('')
  const [deptFilter, setDeptFilter] = useState('All')
  const [newMessageText, setNewMessageText] = useState('')
  const [newSkill, setNewSkill] = useState('')

  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [guidanceTarget, setGuidanceTarget] = useState<{
    seniorId: string
    seniorName: string
    projectId: string
    projectTitle: string
  } | null>(null)

  const reloadAll = async () => {
    setError(null)
    try {
      const [mList, reqs, myProf] = await Promise.all([
        connectionService.listMentors(),
        connectionService.listRequests(),
        connectionService.getMyProfile(),
      ])
      setMentors(mList)
      setConnections(reqs)
      setProfile(myProf)
      const firstAccepted = reqs.find((r) => r.status === 'ACCEPTED')
      if (firstAccepted) {
        setSelectedConnId((prev) => prev || firstAccepted.id)
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load mentorship network.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    Promise.all([
      connectionService.listMentors(),
      connectionService.listRequests(),
      connectionService.getMyProfile(),
    ])
      .then(([mList, reqs, myProf]) => {
        if (cancelled) return
        setMentors(mList)
        setConnections(reqs)
        setProfile(myProf)
        const firstAccepted = reqs.find((r) => r.status === 'ACCEPTED')
        if (firstAccepted) setSelectedConnId(firstAccepted.id)
      })
      .catch((err: any) => {
        if (!cancelled) setError(err?.message || 'Unable to load mentorship network.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!selectedConnId) return
    let cancelled = false
    connectionService
      .getMessages(selectedConnId)
      .then((msgs) => {
        if (!cancelled) setMessages(msgs)
        return connectionService.markMessagesRead(selectedConnId)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [selectedConnId])

  const filteredMentors = useMemo(() => {
    const q = mentorSearch.trim().toLowerCase()
    return mentors.filter((m) => {
      if (deptFilter !== 'All' && !m.department.toLowerCase().includes(deptFilter.toLowerCase())) {
        return false
      }
      if (!q) return true
      const hay = `${m.displayName} ${m.department} ${m.bio || ''} ${m.skills.join(' ')}`.toLowerCase()
      return hay.includes(q)
    })
  }, [deptFilter, mentorSearch, mentors])

  const mentorDepartments = useMemo(() => {
    const set = new Set<string>(['All'])
    mentors.forEach((m) => {
      if (m.department) set.add(m.department)
    })
    return Array.from(set)
  }, [mentors])

  const acceptedConnections = connections.filter((c) => c.status === 'ACCEPTED')
  const incomingPending = connections.filter(
    (c) => c.status === 'PENDING' && c.seniorId === currentUserId
  )
  const outgoingPending = connections.filter(
    (c) => c.status === 'PENDING' && c.juniorId === currentUserId
  )
  const selectedConnection =
    acceptedConnections.find((c) => c.id === selectedConnId) || null

  const handleStatusAction = async (
    id: string,
    action: 'accept' | 'decline' | 'cancel' | 'block'
  ) => {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      if (action === 'accept') await connectionService.acceptRequest(id)
      else if (action === 'decline') await connectionService.declineRequest(id)
      else if (action === 'cancel') await connectionService.cancelRequest(id)
      else await connectionService.blockConnection(id)
      setNotice(`Connection request updated (${action}).`)
      await reloadAll()
    } catch (err: any) {
      setError(err?.message || 'Unable to update connection status.')
    } finally {
      setBusy(false)
    }
  }

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedConnection || !newMessageText.trim()) return
    setBusy(true)
    setError(null)
    try {
      const sent = await connectionService.sendMessage(
        selectedConnection.id,
        newMessageText.trim()
      )
      setMessages((prev) => [...prev, sent])
      setNewMessageText('')
    } catch (err: any) {
      setError(err?.message || 'Unable to send message.')
    } finally {
      setBusy(false)
    }
  }

  const handleAddSkill = () => {
    const clean = newSkill.trim()
    if (!clean || !profile || profile.skills.includes(clean)) return
    setProfile({ ...profile, skills: [...profile.skills, clean] })
    setNewSkill('')
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const updated = await connectionService.updateMyProfile({
        displayName: profile.displayName,
        department: profile.department,
        graduationYear: profile.graduationYear,
        isAvailableForMentoring: profile.isAvailableForMentoring,
        skills: profile.skills,
        bio: profile.bio,
        allowContactMethod: profile.allowContactMethod,
      })
      setProfile(updated)
      setNotice('Academic mentoring profile saved.')
      await reloadAll()
    } catch (err: any) {
      setError(err?.message || 'Unable to save mentoring profile.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader
          eyebrow="KNOWLEDGE SHARING NETWORK"
          title="Senior Mentorship & Academic Profile"
          subtitle="Connect with seniors across completed capstones, exchange architecture guidance securely in-app, and configure your public mentoring availability."
          badge={
            <StatusPill
              label={
                profile?.isAvailableForMentoring ? 'Mentoring Opt-In Active' : 'Learner Mode'
              }
              tone={profile?.isAvailableForMentoring ? 'success' : 'neutral'}
            />
          }
          actions={
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 gap-1">
              {(
                [
                  { id: 'DIRECTORY', label: `Mentor Directory (${mentors.length})`, icon: Users },
                  {
                    id: 'CONNECTIONS',
                    label: `Chats & Requests (${acceptedConnections.length + incomingPending.length})`,
                    icon: MessageSquare,
                  },
                  { id: 'PROFILE', label: 'My Profile', icon: UserCheck },
                ] as const
              ).map((item) => {
                const Icon = item.icon
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      tab === item.id
                        ? 'bg-[#6658FF] text-white'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                  </button>
                )
              })}
            </div>
          }
        />

        {error && <ErrorState message={error} onRetry={() => void reloadAll()} />}

        {notice && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {loading ? (
          <SkeletonListRows rows={4} />
        ) : (
          <>
            {tab === 'DIRECTORY' && (
              <div className="space-y-5">
                <SaaSCard>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    <div className="md:col-span-2 relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        value={mentorSearch}
                        onChange={(e) => setMentorSearch(e.target.value)}
                        placeholder="Search verified senior mentors by skill, technology, bio, or name..."
                        className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#6658FF]/30"
                      />
                    </div>
                    <select
                      value={deptFilter}
                      onChange={(e) => setDeptFilter(e.target.value)}
                      className="rounded-xl border border-slate-200 px-3 py-2 bg-slate-50 font-semibold text-slate-700"
                    >
                      {mentorDepartments.map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </select>
                  </div>
                </SaaSCard>

                {filteredMentors.length === 0 ? (
                  <EmptyState
                    icon={<Users className="w-5 h-5" />}
                    title="No mentors matched your filter"
                    description="Adjust your department or skill keyword filter, or enable mentoring in your own profile to help juniors."
                  />
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredMentors.map((mentor) => (
                      <SaaSCard key={mentor.studentId} hoverable className="flex flex-col">
                        <div className="space-y-3 flex-1 flex flex-col justify-between">
                          <div className="space-y-2.5">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <h3 className="text-sm font-bold text-slate-900">
                                  {mentor.displayName}
                                </h3>
                                <p className="text-xs text-slate-500">
                                  {mentor.department} · Class of {mentor.graduationYear}
                                </p>
                              </div>
                              <StatusPill label="Available" tone="success" />
                            </div>
                            <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                              {mentor.bio ||
                                'Completed institutional capstone mentor available for technical architecture Q&A.'}
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {mentor.skills.slice(0, 6).map((skill) => (
                                <span
                                  key={skill}
                                  className="px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-slate-100 text-slate-700 border border-slate-200"
                                >
                                  {skill}
                                </span>
                              ))}
                            </div>
                          </div>

                          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                              <Shield className="w-3 h-3" />
                              In-App Privacy Protected
                            </span>
                            {mentor.studentId !== currentUserId && (
                              <button
                                type="button"
                                onClick={() =>
                                  setGuidanceTarget({
                                    seniorId: mentor.studentId,
                                    seniorName: mentor.displayName,
                                    projectId: `mentor-dir-${mentor.studentId}`,
                                    projectTitle: `${mentor.department} Technical Mentorship`,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#6658FF] hover:bg-[#5346E8] text-white text-xs font-semibold cursor-pointer"
                              >
                                <BookOpen className="w-3.5 h-3.5" />
                                <span>Request Guidance</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </SaaSCard>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'CONNECTIONS' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-5 space-y-5">
                  <SaaSCard title={`Incoming Requests (${incomingPending.length})`}>
                    {incomingPending.length === 0 ? (
                      <EmptyState
                        compact
                        icon={<Inbox className="w-5 h-5" />}
                        title="No incoming mentorship requests"
                        description="Juniors requesting project guidance from you appear here."
                      />
                    ) : (
                      <div className="space-y-3">
                        {incomingPending.map((req) => (
                          <div
                            key={req.id}
                            className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/50 space-y-2 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-slate-900">{req.juniorName}</span>
                              <StatusPill
                                label={PURPOSE_LABELS[req.purpose] || req.purpose}
                                tone="primary"
                              />
                            </div>
                            <p className="text-slate-600 font-medium">{req.projectTitle}</p>
                            <p className="text-slate-600 bg-white p-2.5 rounded-lg border border-slate-200">
                              "{req.note}"
                            </p>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleStatusAction(req.id, 'accept')}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700 cursor-pointer inline-flex items-center gap-1"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Accept
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleStatusAction(req.id, 'decline')}
                                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer inline-flex items-center gap-1"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Decline
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </SaaSCard>

                  <SaaSCard title={`Sent Requests (${outgoingPending.length})`}>
                    {outgoingPending.length === 0 ? (
                      <p className="text-xs text-slate-500">No pending outgoing requests.</p>
                    ) : (
                      <div className="space-y-2.5">
                        {outgoingPending.map((req) => (
                          <div
                            key={req.id}
                            className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 truncate">{req.seniorName}</p>
                              <p className="text-slate-500 truncate flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {req.projectTitle}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleStatusAction(req.id, 'cancel')}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 text-rose-700 hover:bg-rose-50 font-semibold cursor-pointer shrink-0"
                            >
                              Cancel
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </SaaSCard>
                </div>

                <div className="lg:col-span-7">
                  <SaaSCard title="Active Mentorship Channels" subtitle="Real-time in-app guidance messaging">
                    {acceptedConnections.length === 0 ? (
                      <EmptyState
                        icon={<MessageSquare className="w-5 h-5" />}
                        title="No active chat channels yet"
                        description="Accept an incoming guidance request or message a senior from the Mentor Directory."
                      />
                    ) : (
                      <div className="space-y-4">
                        <div className="flex flex-wrap gap-2">
                          {acceptedConnections.map((conn) => {
                            const peerName =
                              conn.juniorId === currentUserId ? conn.seniorName : conn.juniorName
                            const active = conn.id === selectedConnection?.id
                            return (
                              <button
                                key={conn.id}
                                type="button"
                                onClick={() => setSelectedConnId(conn.id)}
                                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                                  active
                                    ? 'bg-[#6658FF]/10 border-[#6658FF] text-[#4F46E5]'
                                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                {peerName}
                              </button>
                            )
                          })}
                        </div>

                        {selectedConnection && (
                          <div className="border border-slate-200 rounded-2xl overflow-hidden">
                            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
                              <div>
                                <p className="font-bold text-slate-900">
                                  {selectedConnection.projectTitle}
                                </p>
                                <p className="text-slate-500">
                                  {PURPOSE_LABELS[selectedConnection.purpose] ||
                                    selectedConnection.purpose}
                                </p>
                              </div>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void handleStatusAction(selectedConnection.id, 'block')
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-slate-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                              >
                                <Ban className="w-3 h-3" />
                                Block
                              </button>
                            </div>

                            <div className="p-4 h-72 overflow-y-auto space-y-2.5 bg-white">
                              {messages.length === 0 ? (
                                <p className="text-xs text-slate-400 text-center py-10">
                                  Connection accepted! Send the first message below.
                                </p>
                              ) : (
                                messages.map((msg) => {
                                  const mine = msg.senderId === currentUserId
                                  return (
                                    <div
                                      key={msg.id}
                                      className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
                                    >
                                      <div
                                        className={`max-w-[78%] px-3.5 py-2 rounded-2xl text-xs space-y-1 ${
                                          mine
                                            ? 'bg-[#6658FF] text-white'
                                            : 'bg-slate-100 text-slate-800'
                                        }`}
                                      >
                                        <p>{msg.content}</p>
                                        <div className="flex items-center justify-end gap-1 text-[10px] opacity-75">
                                          <span>
                                            {new Date(msg.createdAt).toLocaleTimeString([], {
                                              hour: '2-digit',
                                              minute: '2-digit',
                                            })}
                                          </span>
                                          {mine && msg.read && <CheckCheck className="w-3 h-3" />}
                                        </div>
                                      </div>
                                    </div>
                                  )
                                })
                              )}
                            </div>

                            <form
                              onSubmit={(e) => void handleSendMessage(e)}
                              className="p-3 bg-slate-50 border-t border-slate-200 flex items-center gap-2"
                            >
                              <input
                                value={newMessageText}
                                onChange={(e) => setNewMessageText(e.target.value)}
                                placeholder="Write a mentorship question or guidance message..."
                                className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#6658FF]/30"
                              />
                              <button
                                type="submit"
                                disabled={busy || !newMessageText.trim()}
                                className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-[#6658FF] text-white text-xs font-bold hover:bg-[#5346E8] cursor-pointer disabled:opacity-50"
                              >
                                <Send className="w-3.5 h-3.5" />
                                Send
                              </button>
                            </form>
                          </div>
                        )}
                      </div>
                    )}
                  </SaaSCard>
                </div>
              </div>
            )}

            {tab === 'PROFILE' && profile && (
              <div className="space-y-5">
                {currentUser?.role === 'student' && (
                  <AcademicProfileCard
                    user={currentUser}
                    onCompleted={(updated) => {
                      setCurrentUser(updated)
                      setNotice('Academic profile updated across your student record.')
                      void reloadAll()
                    }}
                  />
                )}
                <SaaSCard
                  title="My Academic & Mentoring Profile"
                  subtitle="Private email and phone remain hidden unless you explicitly allow sharing upon accepting a connection."
                >
                <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-5 text-xs">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block font-bold text-slate-600 mb-1">Display Name</label>
                      <input
                        value={profile.displayName}
                        onChange={(e) => setProfile({ ...profile, displayName: e.target.value })}
                        required
                        className="w-full rounded-xl border border-slate-200 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-600 mb-1">Department</label>
                      <input
                        value={profile.department}
                        onChange={(e) => setProfile({ ...profile, department: e.target.value })}
                        required
                        className="w-full rounded-xl border border-slate-200 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-600 mb-1">Graduation Year</label>
                      <input
                        value={String(profile.graduationYear || '')}
                        onChange={(e) => setProfile({ ...profile, graduationYear: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-600 mb-1">Technical Bio</label>
                    <textarea
                      rows={3}
                      value={profile.bio || ''}
                      onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
                      placeholder="Summarize your capstone architecture experience and topics you can mentor..."
                      className="w-full rounded-xl border border-slate-200 px-3 py-2"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="block font-bold text-slate-600">Skills &amp; Technologies</label>
                    <div className="flex flex-wrap gap-1.5">
                      {profile.skills.map((skill) => (
                        <span
                          key={skill}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#6658FF]/10 text-[#4F46E5] font-semibold"
                        >
                          <span>{skill}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setProfile({
                                ...profile,
                                skills: profile.skills.filter((s) => s !== skill),
                              })
                            }
                            aria-label={`Remove ${skill}`}
                            className="hover:text-rose-600 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center gap-2 max-w-md">
                      <input
                        value={newSkill}
                        onChange={(e) => setNewSkill(e.target.value)}
                        placeholder="Add skill (e.g., Docker, PyTorch, React)..."
                        className="flex-1 rounded-xl border border-slate-200 px-3 py-2"
                      />
                      <button
                        type="button"
                        onClick={handleAddSkill}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 font-semibold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                    <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={profile.isAvailableForMentoring}
                        onChange={(e) =>
                          setProfile({ ...profile, isAvailableForMentoring: e.target.checked })
                        }
                        className="mt-0.5 rounded accent-[#6658FF]"
                      />
                      <div>
                        <span className="font-bold text-slate-900 block">
                          Available for Junior Mentoring
                        </span>
                        <span className="text-slate-500">
                          List your profile in the verified Mentor Directory so juniors can request architecture guidance.
                        </span>
                      </div>
                    </label>

                    <div>
                      <label className="block font-bold text-slate-600 mb-1">
                        Contact Privacy Preference
                      </label>
                      <select
                        value={profile.allowContactMethod || 'IN_APP_ONLY'}
                        onChange={(e) =>
                          setProfile({
                            ...profile,
                            allowContactMethod: e.target.value as 'IN_APP_ONLY' | 'EMAIL_ON_ACCEPT',
                          })
                        }
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 bg-white font-semibold"
                      >
                        <option value="IN_APP_ONLY">In-App Mentorship Chat Only (Most Private)</option>
                        <option value="EMAIL_ON_ACCEPT">Share Official Email Upon Acceptance</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-5 py-2.5 rounded-xl bg-[#6658FF] hover:bg-[#5346E8] text-white font-bold cursor-pointer disabled:opacity-50"
                    >
                      {busy ? 'Saving...' : 'Save Academic Profile'}
                    </button>
                  </div>
                </form>
                </SaaSCard>
              </div>
            )}
          </>
        )}
      </div>

      {guidanceTarget && (
        <RequestGuidanceModal
          isOpen={true}
          onClose={() => setGuidanceTarget(null)}
          projectId={guidanceTarget.projectId}
          projectTitle={guidanceTarget.projectTitle}
          seniorId={guidanceTarget.seniorId}
          seniorName={guidanceTarget.seniorName}
          onSuccess={() => {
            setGuidanceTarget(null)
            setNotice('Mentorship guidance request dispatched securely.')
            void reloadAll()
          }}
        />
      )}
    </AppShell>
  )
}

export default NetworkProfilePage
