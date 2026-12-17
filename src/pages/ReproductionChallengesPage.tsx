import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  GitFork,
  Lock,
  MessageSquare,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from 'lucide-react'
import AppShell from '../components/layout/AppShell'
import { PageHeader, StatusPill, type StatusTone } from '../components/ui/StatePrimitives'
import { ReproductionStepEditorCard } from '../components/reproduction/ReproductionStepEditorCard'
import { authService } from '../services/authService'
import {
  continuityApiService,
  type HonestReproductionReport,
  type ModificationOutcome,
  type PublicContinuityEnvelope,
  type ReproductionChallengeRecord,
  type ReproductionOutcome,
  type ReproductionWorkflowStatus,
} from '../services/continuityApiService'
import {
  lifecycleApiService,
  type FacultyGuideDirectoryItem,
  type ProjectTeamItem,
} from '../services/lifecycleApiService'
import { repositoryService, type RepositoryProject } from '../services/repositoryService'

type ReproductionStepTab = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8

function workflowTone(status: ReproductionWorkflowStatus): StatusTone {
  switch (status) {
    case 'VERIFIED':
      return 'success'
    case 'SUBMITTED_FOR_REVIEW':
      return 'info'
    case 'MODIFICATION_PROPOSED':
      return 'primary'
    case 'NEEDS_REWORK':
      return 'warning'
    case 'FAILED':
      return 'danger'
    default:
      return 'neutral'
  }
}

function outcomeTone(outcome: ReproductionOutcome | ModificationOutcome): StatusTone {
  if (outcome === 'REPRODUCED' || outcome === 'COMPLETED') return 'success'
  if (outcome === 'PARTIALLY_REPRODUCED' || outcome === 'PARTIAL') return 'warning'
  if (outcome === 'FAILED_REPRODUCTION' || outcome === 'FAILED') return 'danger'
  return 'neutral'
}

export const ReproductionChallengesPage: React.FC = () => {
  const { challengeId: routeChallengeId } = useParams<{ challengeId?: string }>()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const currentUser = authService.getCurrentUser()
  const preselectedTargetId = searchParams.get('targetProjectId') || ''

  const isAdmin = currentUser?.role === 'admin'
  const isFaculty = currentUser?.role === 'faculty'
  const isStudent = currentUser?.role === 'student'

  const [challenges, setChallenges] = useState<ReproductionChallengeRecord[]>([])
  const [selectedChallengeId, setSelectedChallengeId] = useState<string>(routeChallengeId || '')
  const [selectedDetail, setSelectedDetail] = useState<{
    challenge: ReproductionChallengeRecord
    report: HonestReproductionReport
  } | null>(null)
  const [targetDossier, setTargetDossier] = useState<PublicContinuityEnvelope | null>(null)
  const [targetRepoProject, setTargetRepoProject] = useState<RepositoryProject | null>(null)

  // Discovery / starter data
  const [publishedCatalog, setPublishedCatalog] = useState<RepositoryProject[]>([])
  const [myTeams, setMyTeams] = useState<ProjectTeamItem[]>([])
  const [guides, setGuides] = useState<FacultyGuideDirectoryItem[]>([])
  const [starterTargetId, setStarterTargetId] = useState(preselectedTargetId)
  const [starterTeamId, setStarterTeamId] = useState('')
  const [needsSupervisorOnly, setNeedsSupervisorOnly] = useState(false)

  const [activeStep, setActiveStep] = useState<ReproductionStepTab>(1)
  const [loadingList, setLoadingList] = useState(true)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // Step 6 & 8 form state
  const [modTitle, setModTitle] = useState('')
  const [modSpec, setModSpec] = useState('')
  const [submitBlockersText, setSubmitBlockersText] = useState('')

  // Supervision, context & Admin assignment forms
  const [modReviewNote, setModReviewNote] = useState('')
  const [contextNoteText, setContextNoteText] = useState('')
  const [assignFacultyId, setAssignFacultyId] = useState('')
  const [finalDecision, setFinalDecision] = useState<'VERIFIED' | 'NEEDS_REWORK' | 'FAILED'>('VERIFIED')
  const [finalReproOutcome, setFinalReproOutcome] = useState<ReproductionOutcome>('NOT_EVALUATED')
  const [finalModOutcome, setFinalModOutcome] = useState<ModificationOutcome>('NOT_PROPOSED')
  const [finalHonestSummary, setFinalHonestSummary] = useState('')
  const [internalSupervisorNotes, setInternalSupervisorNotes] = useState('')

  const fetchChallengesSnapshot = useCallback(async () => {
    const rows = await continuityApiService.listReproductions(
      isAdmin && needsSupervisorOnly ? { needsSupervisor: true } : undefined
    )

    let eligibleTeams: ProjectTeamItem[] = []
    let publishedOnly: RepositoryProject[] = []
    let guideRows: FacultyGuideDirectoryItem[] = []

    if (isStudent) {
      const [teamsRes, pubRes] = await Promise.all([
        lifecycleApiService.listMyTeams().catch(() => [] as ProjectTeamItem[]),
        repositoryService
          .searchProjects({ limit: 40 })
          .then((r) => r.projects)
          .catch(() => [] as RepositoryProject[]),
      ])
      eligibleTeams = teamsRes.filter(
        (t) =>
          t.status !== 'DISBANDED' &&
          (t.ownerId === currentUser?.id ||
            t.members.some((m) => m.studentId === currentUser?.id && m.invitationStatus === 'ACCEPTED'))
      )
      publishedOnly = pubRes.filter(
        (p) =>
          p.publicationStatus === 'PUBLISHED' ||
          p.verificationStatus === 'VERIFIED_HISTORICAL' ||
          p.verificationStatus === 'FACULTY_APPROVED'
      )
      if (preselectedTargetId && !publishedOnly.some((p) => p.id === preselectedTargetId)) {
        const preloaded = await repositoryService.getProjectById(preselectedTargetId).catch(() => null)
        if (preloaded) {
          publishedOnly.unshift(preloaded)
        }
      }
    } else if (isAdmin) {
      guideRows = await lifecycleApiService.listGuides().catch(() => [] as FacultyGuideDirectoryItem[])
    }

    return { rows, eligibleTeams, publishedOnly, guideRows }
  }, [
    currentUser?.id,
    isAdmin,
    isStudent,
    needsSupervisorOnly,
    preselectedTargetId,
  ])

  const applyChallengesSnapshot = useCallback(
    (snap: Awaited<ReturnType<typeof fetchChallengesSnapshot>>) => {
      setChallenges(snap.rows)
      setSelectedChallengeId((prev) => {
        if (routeChallengeId) return routeChallengeId
        if (!prev && snap.rows.length > 0 && !preselectedTargetId) return snap.rows[0].id
        return prev
      })
      if (isStudent) {
        setMyTeams(snap.eligibleTeams)
        if (snap.eligibleTeams.length > 0) {
          setStarterTeamId((prev) => prev || snap.eligibleTeams[0].id)
        }
        setPublishedCatalog(snap.publishedOnly)
        if (preselectedTargetId) {
          setStarterTargetId(preselectedTargetId)
        } else if (snap.publishedOnly.length > 0) {
          setStarterTargetId((prev) => prev || snap.publishedOnly[0].id)
        }
      } else if (isAdmin) {
        setGuides(snap.guideRows)
      }
    },
    [isAdmin, isStudent, preselectedTargetId, routeChallengeId]
  )

  const loadChallenges = useCallback(async () => {
    setLoadingList(true)
    setError(null)
    try {
      const snap = await fetchChallengesSnapshot()
      applyChallengesSnapshot(snap)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load reproduction challenges.')
    } finally {
      setLoadingList(false)
    }
  }, [applyChallengesSnapshot, fetchChallengesSnapshot])

  const fetchSelectedChallengeSnapshot = useCallback(async (cid: string) => {
    const detail = await continuityApiService.getReproductionById(cid)
    const [dossier, repoProj] = await Promise.all([
      continuityApiService
        .getPublicContinuityDossier(detail.challenge.targetProjectId)
        .catch(() => null),
      repositoryService.getProjectById(detail.challenge.targetProjectId).catch(() => null),
    ])
    return { detail, dossier, repoProj }
  }, [])

  const applySelectedChallengeSnapshot = useCallback(
    (snap: Awaited<ReturnType<typeof fetchSelectedChallengeSnapshot>>) => {
      const { detail, dossier, repoProj } = snap
      setSelectedDetail(detail)
      setFinalReproOutcome(detail.challenge.reproductionOutcome)
      setFinalModOutcome(detail.challenge.modificationOutcome)
      setFinalHonestSummary(detail.challenge.honestSummary || detail.report.summaryStatement)
      setInternalSupervisorNotes(detail.challenge.internalSupervisorNotes || '')
      setTargetDossier(dossier)
      setTargetRepoProject(repoProj)
    },
    []
  )

  const loadSelectedChallenge = useCallback(
    async (cid: string) => {
      if (!cid) {
        setSelectedDetail(null)
        setTargetDossier(null)
        setTargetRepoProject(null)
        return
      }
      setLoadingDetail(true)
      setError(null)
      try {
        const snap = await fetchSelectedChallengeSnapshot(cid)
        applySelectedChallengeSnapshot(snap)
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to load selected challenge.')
      } finally {
        setLoadingDetail(false)
      }
    },
    [applySelectedChallengeSnapshot, fetchSelectedChallengeSnapshot]
  )

  const [prevSelectedCid, setPrevSelectedCid] = useState(selectedChallengeId)
  if (selectedChallengeId !== prevSelectedCid) {
    setPrevSelectedCid(selectedChallengeId)
    if (!selectedChallengeId) {
      setSelectedDetail(null)
      setTargetDossier(null)
      setTargetRepoProject(null)
      setLoadingDetail(false)
    } else {
      setLoadingDetail(true)
    }
  }

  useEffect(() => {
    let cancelled = false
    fetchChallengesSnapshot()
      .then((snap) => {
        if (!cancelled) {
          applyChallengesSnapshot(snap)
          setError(null)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load reproduction challenges.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingList(false)
      })
    return () => {
      cancelled = true
    }
  }, [applyChallengesSnapshot, fetchChallengesSnapshot])

  useEffect(() => {
    if (!selectedChallengeId) return
    let cancelled = false
    fetchSelectedChallengeSnapshot(selectedChallengeId)
      .then((snap) => {
        if (!cancelled) {
          applySelectedChallengeSnapshot(snap)
          setError(null)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load selected challenge.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false)
      })
    return () => {
      cancelled = true
    }
  }, [applySelectedChallengeSnapshot, fetchSelectedChallengeSnapshot, selectedChallengeId])

  const handleStartChallenge = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!starterTargetId || !starterTeamId) {
      setError('Select both a published target project and an active challenger team.')
      return
    }
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const created = await continuityApiService.startReproduction({
        targetProjectId: starterTargetId,
        challengerTeamId: starterTeamId,
      })
      setNotice(
        created.supervisorResolutionStatus === 'NEEDS_ADMIN_ASSIGNMENT'
          ? `Challenge started for "${created.targetProjectTitle}". An administrator must assign an independent supervising faculty reviewer.`
          : `Challenge started for "${created.targetProjectTitle}" under ${created.supervisingFacultyName || 'your team guide'}.`
      )
      await loadChallenges()
      setSelectedChallengeId(created.id)
      navigate(`/reproductions/${created.id}`, { replace: true })
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not start Fresh-Team Reproduction Challenge.')
    } finally {
      setBusy(false)
    }
  }

  const handleProposeModification = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedDetail) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      await continuityApiService.proposeModification(selectedDetail.challenge.id, {
        title: modTitle,
        specification: modSpec,
      })
      setModTitle('')
      setModSpec('')
      setNotice('Proposed small scope modification submitted for independent supervisor approval.')
      await loadSelectedChallenge(selectedDetail.challenge.id)
      await loadChallenges()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to submit modification proposal.')
    } finally {
      setBusy(false)
    }
  }

  const handleReviewModification = async (decision: 'APPROVED' | 'REJECTED') => {
    if (!selectedDetail) return
    if (modReviewNote.trim().length < 5) {
      setError('Enter review feedback (at least 5 characters) before approving or rejecting.')
      return
    }
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      await continuityApiService.reviewProposedModification(selectedDetail.challenge.id, {
        decision,
        reviewNote: modReviewNote.trim(),
      })
      setModReviewNote('')
      setNotice(`Modification proposal ${decision.toLowerCase()}.`)
      await loadSelectedChallenge(selectedDetail.challenge.id)
      await loadChallenges()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to review modification proposal.')
    } finally {
      setBusy(false)
    }
  }

  const handleAddContextNote = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedDetail) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      await continuityApiService.addContextNote(selectedDetail.challenge.id, {
        note: contextNoteText,
      })
      setContextNoteText('')
      setNotice('Technical context note added.')
      await loadSelectedChallenge(selectedDetail.challenge.id)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to post context note.')
    } finally {
      setBusy(false)
    }
  }

  const handleSubmitChallenge = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedDetail) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const extraBlockers = submitBlockersText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
      await continuityApiService.submitReproduction(selectedDetail.challenge.id, {
        technicalBlockers: extraBlockers,
      })
      setSubmitBlockersText('')
      setNotice('Reproduction challenge submitted for independent supervision review.')
      await loadSelectedChallenge(selectedDetail.challenge.id)
      await loadChallenges()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to submit challenge.')
    } finally {
      setBusy(false)
    }
  }

  const handleAssignSupervisor = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedDetail || !assignFacultyId) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      await continuityApiService.assignSupervisor(selectedDetail.challenge.id, {
        facultyId: assignFacultyId,
      })
      setAssignFacultyId('')
      setNotice('Independent supervising faculty assigned cleanly.')
      await loadSelectedChallenge(selectedDetail.challenge.id)
      await loadChallenges()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to assign supervisor.')
    } finally {
      setBusy(false)
    }
  }

  const handleFinalReview = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedDetail) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      await continuityApiService.reviewReproduction(selectedDetail.challenge.id, {
        decision: finalDecision,
        reproductionOutcome: finalReproOutcome,
        modificationOutcome: finalModOutcome,
        honestSummary: finalHonestSummary.trim() || undefined,
        internalSupervisorNotes: internalSupervisorNotes.trim() || undefined,
      })
      setNotice(
        `Saved final evaluation (${finalDecision}): Baseline ${finalReproOutcome} / Modification ${finalModOutcome}.`
      )
      await loadSelectedChallenge(selectedDetail.challenge.id)
      await loadChallenges()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to submit final reproduction review.')
    } finally {
      setBusy(false)
    }
  }

  const challenge = selectedDetail?.challenge
  const report = selectedDetail?.report
  const stepsByKey = useMemo(() => {
    const map = new Map<string, ReproductionChallengeRecord['steps'][number]>()
    for (const st of challenge?.steps || []) {
      map.set(st.stepKey, st)
      map.set(st.category, st)
    }
    return map
  }, [challenge?.steps])

  const isChallengeEditableByStudent = Boolean(
    isStudent &&
      challenge &&
      challenge.status !== 'SUBMITTED_FOR_REVIEW' &&
      challenge.status !== 'VERIFIED' &&
      challenge.status !== 'FAILED'
  )

  const isOriginalGuideViewer = Boolean(
    isFaculty &&
      challenge?.originalProjectGuideId &&
      currentUser?.id === challenge.originalProjectGuideId
  )
  const canSuperviseChallenge = Boolean(
    challenge &&
      (isAdmin ||
        (isFaculty &&
          challenge.supervisorResolutionStatus !== 'NEEDS_ADMIN_ASSIGNMENT' &&
          challenge.supervisingFacultyId === currentUser?.id &&
          !isOriginalGuideViewer))
  )

  const stepTabs: Array<{ num: ReproductionStepTab; label: string }> = [
    { num: 1, label: '1. Understand' },
    { num: 2, label: '2. Env Setup' },
    { num: 3, label: '3. Config' },
    { num: 4, label: '4. Startup' },
    { num: 5, label: '5. Testing' },
    { num: 6, label: '6. Mod Proposal' },
    { num: 7, label: '7. Mod Impl' },
    { num: 8, label: '8. Submit & Review' },
  ]

  return (
    <AppShell>
      <div className="space-y-6 min-w-0 max-w-full overflow-x-hidden">
        <PageHeader
          eyebrow="Project Continuity & Verification"
          title="Fresh-Team Reproduction Challenges"
          subtitle="Verify whether published projects can actually be understood, set up, tested, and extended by an independent student team under impartial faculty supervision."
          breadcrumb={[
            { label: 'Dashboard', to: '/dashboard' },
            { label: 'Reproduction Challenges' },
          ]}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && (
                <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={needsSupervisorOnly}
                    onChange={(e) => setNeedsSupervisorOnly(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>Needs Admin Supervisor Only</span>
                </label>
              )}
              <button
                type="button"
                onClick={() => void loadChallenges()}
                disabled={loadingList}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          }
        />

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

        {/* Start New Challenge Panel (Students) */}
        {isStudent && (
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#0B192C] flex items-center gap-2">
                  <GitFork className="w-4 h-4 text-[#6658FF]" />
                  <span>Attempt a Fresh-Team Reproduction Challenge</span>
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Select an eligible published capstone project and an active challenger team with zero member overlap.
                </p>
              </div>
              <Link
                to="/explore-projects"
                className="text-xs font-semibold text-[#6658FF] hover:underline"
              >
                Browse Published Repository &rarr;
              </Link>
            </div>

            {myTeams.length === 0 ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-3">
                <span>
                  Create or join an active student team in Projects &amp; Teams before initiating a reproduction challenge.
                </span>
                <Link
                  to="/project-registration"
                  className="px-3 py-1.5 rounded-lg bg-[#0B192C] text-white font-semibold"
                >
                  Open Projects &amp; Teams
                </Link>
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleStartChallenge(e)}
                className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end"
              >
                <div>
                  <label htmlFor="repro-target-select" className="block text-xs font-semibold text-slate-700 mb-1">
                    Eligible Published Target Project
                  </label>
                  <select
                    id="repro-target-select"
                    value={starterTargetId}
                    onChange={(e) => setStarterTargetId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="">Select published project...</option>
                    {publishedCatalog.map((proj) => (
                      <option key={proj.id} value={proj.id}>
                        {proj.title} ({proj.department})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="repro-team-select" className="block text-xs font-semibold text-slate-700 mb-1">
                    Your Challenger Team
                  </label>
                  <select
                    id="repro-team-select"
                    value={starterTeamId}
                    onChange={(e) => setStarterTeamId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    {myTeams.map((team) => (
                      <option key={team.id} value={team.id}>
                        {team.name} {team.facultyGuideName ? `(Guide: ${team.facultyGuideName})` : '(No Guide)'}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={busy || !starterTargetId || !starterTeamId}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B192C] text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Start Challenge</span>
                </button>
              </form>
            )}
          </section>
        )}

        {/* Split Layout: Challenge Queue + Active 8-Step Guided Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Accessible Challenges List */}
          <aside className="lg:col-span-4 space-y-3">
            <h2 className="text-sm font-bold text-[#0B192C] uppercase tracking-wider">
              {isAdmin
                ? `All Institutional Challenges (${challenges.length})`
                : isFaculty
                ? `Supervision & Context Queue (${challenges.length})`
                : `Your Team Challenges (${challenges.length})`}
            </h2>

            {loadingList ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 text-xs text-slate-500">
                Loading challenges...
              </div>
            ) : challenges.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 text-xs text-slate-500 space-y-2">
                <p className="font-semibold text-slate-700">No reproduction challenges yet.</p>
                <p>
                  {isStudent
                    ? 'Select a published project above or click "Attempt Reproduction" on any published dossier.'
                    : 'Challenges assigned to your supervision or original projects will appear here.'}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {challenges.map((c) => {
                  const isActive = c.id === selectedChallengeId
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setSelectedChallengeId(c.id)
                        navigate(`/reproductions/${c.id}`, { replace: true })
                      }}
                      className={`w-full text-left rounded-2xl border p-4 space-y-2 transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-white border-[#6658FF] ring-2 ring-[#6658FF]/15'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <StatusPill label={c.status.replace(/_/g, ' ')} tone={workflowTone(c.status)} />
                        {c.supervisorResolutionStatus === 'NEEDS_ADMIN_ASSIGNMENT' && (
                          <StatusPill label="Needs Admin Supervisor" tone="warning" />
                        )}
                      </div>
                      <p className="text-sm font-bold text-slate-900">{c.targetProjectTitle}</p>
                      <p className="text-xs text-slate-500">Team: {c.challengerTeamName}</p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <StatusPill
                          label={`Repro: ${c.reproductionOutcome.replace(/_/g, ' ')}`}
                          tone={outcomeTone(c.reproductionOutcome)}
                          withDot={false}
                        />
                        <StatusPill
                          label={`Mod: ${c.modificationOutcome.replace(/_/g, ' ')}`}
                          tone={outcomeTone(c.modificationOutcome)}
                          withDot={false}
                        />
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </aside>

          {/* Right Column: Active Reproduction Workspace */}
          <div className="lg:col-span-8 space-y-5">
            {loadingDetail && !selectedDetail ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
                Loading Reproduction Challenge workspace...
              </div>
            ) : !challenge || !report ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
                Select a Fresh-Team Reproduction Challenge from the queue to inspect steps, documentation, or submit
                evaluations.
              </div>
            ) : (
              <>
                {/* Header & Independent Outcomes Banner */}
                <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusPill
                          label={challenge.status.replace(/_/g, ' ')}
                          tone={workflowTone(challenge.status)}
                        />
                        <StatusPill
                          label={
                            challenge.supervisorResolutionStatus === 'NEEDS_ADMIN_ASSIGNMENT'
                              ? 'Awaiting Admin Supervisor'
                              : `Supervisor: ${challenge.supervisingFacultyName || challenge.supervisingFacultyId}`
                          }
                          tone={
                            challenge.supervisorResolutionStatus === 'NEEDS_ADMIN_ASSIGNMENT'
                              ? 'warning'
                              : 'info'
                          }
                        />
                      </div>
                      <h2 className="text-xl font-bold text-[#0B192C]">
                        {challenge.targetProjectTitle}
                      </h2>
                      <p className="text-xs text-slate-600">
                        Challenger Team: <strong>{challenge.challengerTeamName}</strong>
                      </p>
                    </div>

                    <Link
                      to={`/explore-projects/${encodeURIComponent(challenge.targetProjectId)}`}
                      className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0"
                    >
                      View Published Dossier &rarr;
                    </Link>
                  </div>

                  {/* Strict Independent Two-Outcome Separation */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Baseline Reproduction Outcome
                      </p>
                      <StatusPill
                        label={challenge.reproductionOutcome.replace(/_/g, ' ')}
                        tone={outcomeTone(challenge.reproductionOutcome)}
                      />
                      <p className="text-xs text-slate-600 pt-1 cph-tabular">
                        {report.coreStepsPassed}/4 core stages passed ({report.coreStepsFailedOrBlocked} failed or
                        blocked)
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Approved Modification Outcome
                      </p>
                      <StatusPill
                        label={challenge.modificationOutcome.replace(/_/g, ' ')}
                        tone={outcomeTone(challenge.modificationOutcome)}
                      />
                      <p className="text-xs text-slate-600 pt-1">
                        {challenge.proposedModification
                          ? `Proposal: ${challenge.proposedModification.approvalStatus}`
                          : 'No small modification proposed yet'}
                      </p>
                    </div>
                  </div>

                  {challenge.supervisorResolutionStatus === 'NEEDS_ADMIN_ASSIGNMENT' && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>
                        <strong>Pending Independent Supervisor:</strong>{' '}
                        {challenge.supervisorConflictReason ||
                          'An administrator must assign an independent faculty guide before modifications or final verification can be approved.'}
                      </span>
                    </div>
                  )}

                  {isOriginalGuideViewer && !isAdmin && (
                    <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5 text-xs text-indigo-950 flex items-start gap-2">
                      <Lock className="w-4 h-4 text-[#6658FF] shrink-0 mt-0.5" />
                      <span>
                        <strong>Original Project Guide Mode:</strong> You can post technical context notes to help the
                        challenger team understand setup requirements, but you cannot approve modifications or verify
                        this independent challenge.
                      </span>
                    </div>
                  )}
                </section>

                {/* Admin Conflict Resolution Card */}
                {isAdmin && (
                  <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                    <h3 className="text-sm font-bold text-[#0B192C] flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-[#6658FF]" />
                      <span>Administrator Independent Supervisor Assignment</span>
                    </h3>
                    <form onSubmit={(e) => void handleAssignSupervisor(e)} className="flex flex-wrap gap-2">
                      <select
                        aria-label="Assign independent supervising faculty"
                        value={assignFacultyId}
                        onChange={(e) => setAssignFacultyId(e.target.value)}
                        className="flex-1 min-w-[220px] px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                      >
                        <option value="">Select independent faculty reviewer...</option>
                        {guides.map((g) => {
                          const isOrig = g.id === challenge.originalProjectGuideId
                          return (
                            <option key={g.id} value={g.id} disabled={isOrig}>
                              {g.fullName} ({g.department}){' '}
                              {isOrig ? '— Original Project Guide (Ineligible)' : ''}
                            </option>
                          )
                        })}
                      </select>
                      <button
                        type="submit"
                        disabled={busy || !assignFacultyId}
                        className="px-4 py-2 rounded-xl bg-[#0B192C] text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                      >
                        Assign Independent Supervisor
                      </button>
                    </form>
                  </section>
                )}

                {/* 8-Step Navigation Bar */}
                <nav
                  aria-label="Reproduction workflow steps"
                  className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3"
                >
                  {stepTabs.map((t) => (
                    <button
                      key={t.num}
                      type="button"
                      onClick={() => setActiveStep(t.num)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        activeStep === t.num
                          ? 'bg-[#6658FF] text-white'
                          : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </nav>

                {/* Step 1 — Understand the Project */}
                {activeStep === 1 && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-5">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-[#6658FF]">
                        Step 1 — Understand the Published Project
                      </p>
                      <h3 className="text-base font-bold text-[#0B192C] mt-0.5">
                        {targetRepoProject?.title || challenge.targetProjectTitle}
                      </h3>
                      <p className="text-xs text-slate-600 mt-1">
                        {targetRepoProject?.abstract ||
                          targetRepoProject?.problemStatement ||
                          'Study the sanitized Knowledge Passport, architecture modules, and approved engineering decisions below.'}
                      </p>
                    </div>

                    {targetRepoProject?.technologyStack && targetRepoProject.technologyStack.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {targetRepoProject.technologyStack.map((t, idx) => (
                          <span
                            key={`${t.name}-${idx}`}
                            className="px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-medium"
                          >
                            {t.name}
                          </span>
                        ))}
                      </div>
                    )}

                    {targetDossier?.dossier.passportAvailable && targetDossier.dossier.passport ? (
                      <div className="space-y-4">
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1">
                          <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                            <BookOpen className="w-3.5 h-3.5 text-[#6658FF]" /> Architecture &amp; Handover Summary
                          </p>
                          <p className="text-xs text-slate-700 leading-relaxed">
                            {targetDossier.dossier.passport.architectureSummary}
                          </p>
                        </div>

                        {targetDossier.dossier.passport.moduleInventory.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {targetDossier.dossier.passport.moduleInventory.map((m, idx) => (
                              <div key={idx} className="rounded-xl border border-slate-200 p-3 text-xs space-y-1">
                                <p className="font-bold text-slate-900">{m.moduleName}</p>
                                <p className="text-slate-600">{m.responsibility}</p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                        This published project has no verified Knowledge Passport summary yet; document any missing
                        setup knowledge you encounter cleanly in Steps 2–5.
                      </div>
                    )}

                    {targetDossier && targetDossier.dossier.verifiedDecisions.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-bold text-slate-700 uppercase">
                          Approved Engineering Decisions
                        </p>
                        {targetDossier.dossier.verifiedDecisions.map((d) => (
                          <div key={d.decisionKey} className="rounded-xl border border-slate-200 p-3 text-xs space-y-1">
                            <p className="font-bold text-slate-900">
                              {d.decisionKey}: {d.title}
                            </p>
                            <p className="text-slate-700">{d.selectedDecision}</p>
                            <p className="text-slate-500">Trade-offs: {d.tradeOffs}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Step 2 — Environment Setup */}
                {activeStep === 2 && (
                  <ReproductionStepEditorCard
                    key={`${challenge.id}:step-2-env-setup`}
                    stepNumber={2}
                    stepKey="step-2-env-setup"
                    category="ENVIRONMENT_SETUP"
                    defaultTitle="Local runtime and dependency setup"
                    guidanceTitle="Environment Setup (Guided Local Documentation)"
                    guidanceDescription="Prepare your team's local runtime using the installation prerequisites below and record setup results honestly. Never store secrets."
                    existingStep={stepsByKey.get('step-2-env-setup') || stepsByKey.get('ENVIRONMENT_SETUP')}
                    canEdit={isChallengeEditableByStudent}
                    extraReference={
                      targetDossier?.dossier.passport?.setupPrerequisites?.length ? (
                        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
                          <p className="font-bold text-slate-700">Documented Prerequisites:</p>
                          <ul className="list-disc list-inside text-slate-600">
                            {targetDossier.dossier.passport.setupPrerequisites.map((p, idx) => (
                              <li key={idx}>{p}</li>
                            ))}
                          </ul>
                        </div>
                      ) : null
                    }
                    onSaveStep={async (payload) => {
                      await continuityApiService.recordReproductionStep(challenge.id, payload)
                      await loadSelectedChallenge(challenge.id)
                      await loadChallenges()
                    }}
                  />
                )}

                {/* Step 3 — Configuration */}
                {activeStep === 3 && (
                  <ReproductionStepEditorCard
                    key={`${challenge.id}:step-3-configuration`}
                    stepNumber={3}
                    stepKey="step-3-configuration"
                    category="CONFIGURATION"
                    defaultTitle="Configure documented environment keys and database"
                    guidanceTitle="Configuration (Environment Key Names Only)"
                    guidanceDescription="Configure your own local environment files referencing only the required environment variable names below. Document missing configuration keys."
                    existingStep={stepsByKey.get('step-3-configuration') || stepsByKey.get('CONFIGURATION')}
                    canEdit={isChallengeEditableByStudent}
                    extraReference={
                      targetDossier?.dossier.passport?.envVariableKeys?.length ? (
                        <div className="rounded-xl bg-amber-50/50 border border-amber-200 p-3 text-xs space-y-1.5">
                          <p className="font-bold text-amber-950">Documented Required Env Key Names:</p>
                          <div className="flex flex-wrap gap-1.5">
                            {targetDossier.dossier.passport.envVariableKeys.map((k) => (
                              <span
                                key={k}
                                className="px-2 py-0.5 rounded bg-white border border-amber-300 font-mono font-bold text-slate-800"
                              >
                                {k}
                              </span>
                            ))}
                          </div>
                        </div>
                      ) : null
                    }
                    onSaveStep={async (payload) => {
                      await continuityApiService.recordReproductionStep(challenge.id, payload)
                      await loadSelectedChallenge(challenge.id)
                      await loadChallenges()
                    }}
                  />
                )}

                {/* Step 4 — Application Startup */}
                {activeStep === 4 && (
                  <ReproductionStepEditorCard
                    key={`${challenge.id}:step-4-app-startup`}
                    stepNumber={4}
                    stepKey="step-4-app-startup"
                    category="APP_STARTUP"
                    defaultTitle="Start application services and verify runtime"
                    guidanceTitle="Application Startup & Health Verification"
                    guidanceDescription="Start the project locally using the documented commands below and record whether the backend and frontend boot cleanly."
                    existingStep={stepsByKey.get('step-4-app-startup') || stepsByKey.get('APP_STARTUP')}
                    canEdit={isChallengeEditableByStudent}
                    extraReference={
                      targetDossier?.dossier.passport?.runCommands?.length ? (
                        <div className="rounded-xl bg-slate-900 text-slate-100 p-3 font-mono text-xs space-y-1">
                          <p className="text-slate-400 text-[10px] uppercase font-bold flex items-center gap-1">
                            <Terminal className="w-3 h-3" /> Reference Run Commands (Docs Only)
                          </p>
                          {targetDossier.dossier.passport.runCommands.map((cmd, idx) => (
                            <div key={idx}>
                              <span className="text-emerald-400">$</span> {cmd.command} ({cmd.label})
                            </div>
                          ))}
                        </div>
                      ) : null
                    }
                    onSaveStep={async (payload) => {
                      await continuityApiService.recordReproductionStep(challenge.id, payload)
                      await loadSelectedChallenge(challenge.id)
                      await loadChallenges()
                    }}
                  />
                )}

                {/* Step 5 — Testing */}
                {activeStep === 5 && (
                  <ReproductionStepEditorCard
                    key={`${challenge.id}:step-5-testing`}
                    stepNumber={5}
                    stepKey="step-5-testing"
                    category="TEST_EXECUTION"
                    defaultTitle="Execute test suite and smoke verification checks"
                    guidanceTitle="Verification & Test Execution Results"
                    guidanceDescription="Record actual test suites executed in your local environment, passed vs failed counts, and incomplete test instructions."
                    existingStep={stepsByKey.get('step-5-testing') || stepsByKey.get('TEST_EXECUTION')}
                    canEdit={isChallengeEditableByStudent}
                    extraReference={
                      targetDossier?.dossier.passport?.verificationCommands?.length ? (
                        <div className="rounded-xl bg-slate-900 text-slate-100 p-3 font-mono text-xs space-y-1">
                          <p className="text-slate-400 text-[10px] uppercase font-bold">
                            Documented Verification Checks
                          </p>
                          {targetDossier.dossier.passport.verificationCommands.map((cmd, idx) => (
                            <div key={idx}>
                              <span className="text-sky-400">$</span> {cmd.command} — expected: {cmd.expectedOutcome}
                            </div>
                          ))}
                        </div>
                      ) : null
                    }
                    onSaveStep={async (payload) => {
                      await continuityApiService.recordReproductionStep(challenge.id, payload)
                      await loadSelectedChallenge(challenge.id)
                      await loadChallenges()
                    }}
                  />
                )}

                {/* Step 6 — Small Modification Proposal */}
                {activeStep === 6 && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-[#6658FF]">
                          Step 6 — Approved Modification Proposal
                        </p>
                        <p className="text-xs text-slate-600 mt-1">
                          Propose one small, well-scoped enhancement to demonstrate real architectural comprehension.
                          Only an independent supervising reviewer or Admin may approve it.
                        </p>
                      </div>
                      {challenge.proposedModification && (
                        <StatusPill
                          label={`Proposal: ${challenge.proposedModification.approvalStatus}`}
                          tone={
                            challenge.proposedModification.approvalStatus === 'APPROVED'
                              ? 'success'
                              : challenge.proposedModification.approvalStatus === 'REJECTED'
                              ? 'danger'
                              : 'warning'
                          }
                        />
                      )}
                    </div>

                    {challenge.proposedModification && (
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-1.5 text-xs">
                        <p className="text-sm font-bold text-slate-900">
                          {challenge.proposedModification.title}
                        </p>
                        <p className="text-slate-700 whitespace-pre-wrap">
                          {challenge.proposedModification.specification}
                        </p>
                        {challenge.proposedModification.reviewNote && (
                          <p className="text-indigo-900 bg-indigo-50 border border-indigo-200 rounded-lg px-3 py-2 mt-2">
                            <strong>Supervisor Review ({challenge.proposedModification.approvedByFacultyName}):</strong>{' '}
                            {challenge.proposedModification.reviewNote}
                          </p>
                        )}
                      </div>
                    )}

                    {isChallengeEditableByStudent && (
                      <form onSubmit={(e) => void handleProposeModification(e)} className="space-y-3">
                        <div>
                          <label htmlFor="mod-prop-title" className="block text-xs font-semibold text-slate-700 mb-1">
                            Modification Title
                          </label>
                          <input
                            id="mod-prop-title"
                            type="text"
                            required
                            placeholder="e.g. Add compact JSON summary query option"
                            value={modTitle}
                            onChange={(e) => setModTitle(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                          />
                        </div>
                        <div>
                          <label htmlFor="mod-prop-spec" className="block text-xs font-semibold text-slate-700 mb-1">
                            Problem Addressed &amp; Intended Change Specification (Min 15 chars)
                          </label>
                          <textarea
                            id="mod-prop-spec"
                            rows={3}
                            required
                            placeholder="Explain why this change improves the project and exactly which modules/tests will change..."
                            value={modSpec}
                            onChange={(e) => setModSpec(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                          />
                        </div>
                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={busy}
                            className="px-4 py-2 rounded-xl bg-[#0B192C] text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                          >
                            Submit Modification Proposal
                          </button>
                        </div>
                      </form>
                    )}

                    {canSuperviseChallenge && challenge.proposedModification && (
                      <div className="pt-3 border-t border-slate-200 space-y-2.5">
                        <h4 className="text-xs font-bold uppercase text-slate-700">
                          Independent Supervisor Modification Decision
                        </h4>
                        <input
                          type="text"
                          aria-label="Supervisor modification review comment"
                          placeholder="Review note (min 5 characters)..."
                          value={modReviewNote}
                          onChange={(e) => setModReviewNote(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                        />
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleReviewModification('APPROVED')}
                            className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                          >
                            Approve Modification Scope
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleReviewModification('REJECTED')}
                            className="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer"
                          >
                            Reject Modification Scope
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Step 7 — Modification Implementation */}
                {activeStep === 7 && (
                  <ReproductionStepEditorCard
                    key={`${challenge.id}:step-7-modification`}
                    stepNumber={7}
                    stepKey="step-7-modification"
                    category="APPROVED_MODIFICATION"
                    defaultTitle="Implement and verify approved small modification"
                    guidanceTitle="Modification Implementation & Evidence"
                    guidanceDescription="Document what was changed locally and how tests behave. Completing baseline reproduction succeeds independently even if modification encounters failures."
                    existingStep={
                      stepsByKey.get('step-7-modification') || stepsByKey.get('APPROVED_MODIFICATION')
                    }
                    canEdit={isChallengeEditableByStudent}
                    isLockedByApproval={challenge.proposedModification?.approvalStatus !== 'APPROVED'}
                    lockReason="Marking modification PASS requires prior independent supervisor approval of your Step 6 proposal."
                    onSaveStep={async (payload) => {
                      await continuityApiService.recordReproductionStep(challenge.id, payload)
                      await loadSelectedChallenge(challenge.id)
                      await loadChallenges()
                    }}
                  />
                )}

                {/* Step 8 — Final Submission, Supervisor Evaluation & Technical Context Notes */}
                {activeStep === 8 && (
                  <div className="space-y-5">
                    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                      <h3 className="text-base font-bold text-[#0B192C] flex items-center gap-2">
                        <ClipboardCheck className="w-4 h-4 text-[#6658FF]" />
                        <span>Step 8 — Honest Reproduction Summary &amp; Final Review</span>
                      </h3>
                      <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3">
                        {report.summaryStatement}
                      </p>

                      {report.blockers.length > 0 && (
                        <div className="space-y-1">
                          <p className="text-xs font-bold text-amber-800">Recorded Blockers:</p>
                          <ul className="list-disc list-inside text-xs text-amber-900">
                            {report.blockers.map((b, idx) => (
                              <li key={idx}>{b}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {isChallengeEditableByStudent && (
                        <form onSubmit={(e) => void handleSubmitChallenge(e)} className="space-y-3 pt-2 border-t border-slate-100">
                          <div>
                            <label htmlFor="final-blockers" className="block text-xs font-semibold text-slate-700 mb-1">
                              Additional Technical Blockers Observed (Optional, one per line)
                            </label>
                            <textarea
                              id="final-blockers"
                              rows={2}
                              placeholder="Document any remaining setup/test gaps encountered..."
                              value={submitBlockersText}
                              onChange={(e) => setSubmitBlockersText(e.target.value)}
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={busy}
                            className="px-4 py-2 rounded-xl bg-[#0B192C] text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                          >
                            Submit Reproduction Report for Independent Review
                          </button>
                        </form>
                      )}
                    </div>

                    {/* Independent Supervisor Final Review Form */}
                    {canSuperviseChallenge && (
                      <form
                        onSubmit={(e) => void handleFinalReview(e)}
                        className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4"
                      >
                        <h4 className="text-sm font-bold text-[#0B192C] flex items-center gap-2">
                          <ShieldCheck className="w-4 h-4 text-emerald-600" />
                          <span>Independent Supervisor Verification &amp; Separate Outcomes</span>
                        </h4>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <div>
                            <label htmlFor="fin-decision" className="block text-xs font-semibold text-slate-700 mb-1">
                              Challenge Decision
                            </label>
                            <select
                              id="fin-decision"
                              value={finalDecision}
                              onChange={(e) =>
                                setFinalDecision(e.target.value as 'VERIFIED' | 'NEEDS_REWORK' | 'FAILED')
                              }
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                            >
                              <option value="VERIFIED">VERIFIED (Finalize Outcomes)</option>
                              <option value="NEEDS_REWORK">NEEDS REWORK</option>
                              <option value="FAILED">FAILED</option>
                            </select>
                          </div>
                          <div>
                            <label htmlFor="fin-repro" className="block text-xs font-semibold text-slate-700 mb-1">
                              Baseline Reproduction Outcome
                            </label>
                            <select
                              id="fin-repro"
                              value={finalReproOutcome}
                              onChange={(e) => setFinalReproOutcome(e.target.value as ReproductionOutcome)}
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                            >
                              <option value="REPRODUCED">REPRODUCED</option>
                              <option value="PARTIALLY_REPRODUCED">PARTIALLY REPRODUCED</option>
                              <option value="FAILED_REPRODUCTION">FAILED REPRODUCTION</option>
                              <option value="NOT_EVALUATED">NOT EVALUATED</option>
                            </select>
                          </div>
                          <div>
                            <label htmlFor="fin-mod" className="block text-xs font-semibold text-slate-700 mb-1">
                              Approved Modification Outcome
                            </label>
                            <select
                              id="fin-mod"
                              value={finalModOutcome}
                              onChange={(e) => setFinalModOutcome(e.target.value as ModificationOutcome)}
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                            >
                              <option value="NOT_PROPOSED">NOT PROPOSED</option>
                              <option value="NOT_ATTEMPTED">NOT ATTEMPTED</option>
                              <option value="COMPLETED">COMPLETED</option>
                              <option value="PARTIAL">PARTIAL</option>
                              <option value="FAILED">FAILED</option>
                            </select>
                          </div>
                        </div>

                        <div>
                          <label htmlFor="fin-summary" className="block text-xs font-semibold text-slate-700 mb-1">
                            Honest Public Summary Statement
                          </label>
                          <textarea
                            id="fin-summary"
                            rows={2}
                            value={finalHonestSummary}
                            onChange={(e) => setFinalHonestSummary(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                          />
                        </div>

                        <div>
                          <label htmlFor="fin-internal" className="block text-xs font-semibold text-slate-700 mb-1">
                            Internal Supervisor Notes (Private — never exposed to students, original guide, or public)
                          </label>
                          <textarea
                            id="fin-internal"
                            rows={2}
                            value={internalSupervisorNotes}
                            onChange={(e) => setInternalSupervisorNotes(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                          />
                        </div>

                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={busy}
                            className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
                          >
                            Record Final Independent Outcomes
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}

                {/* Technical Context Notes (Visible across workflow; Original Guide / Supervisor / Admin can clarify) */}
                <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#0B192C] flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-[#6658FF]" />
                    <span>Technical Context Notes ({challenge.contextNotes.length})</span>
                  </h3>

                  {challenge.contextNotes.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No technical context notes posted yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {challenge.contextNotes.map((cn) => (
                        <div key={cn.id} className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-slate-900">
                              {cn.authorName} ({cn.roleLabel.replace(/_/g, ' ')})
                            </span>
                            <span className="text-[11px] text-slate-400">
                              {new Date(cn.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <p className="text-slate-700">{cn.note}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {(isAdmin || isFaculty) && (
                    <form onSubmit={(e) => void handleAddContextNote(e)} className="flex flex-col sm:flex-row gap-2 pt-2">
                      <input
                        type="text"
                        required
                        aria-label="Add technical context clarification note"
                        placeholder="Add technical clarification context (original guide notes help challengers without granting approval authority)..."
                        value={contextNoteText}
                        onChange={(e) => setContextNoteText(e.target.value)}
                        className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={busy}
                        className="px-4 py-2 rounded-xl bg-[#0B192C] text-white text-xs font-semibold hover:bg-slate-800 shrink-0 cursor-pointer"
                      >
                        Post Context Note
                      </button>
                    </form>
                  )}
                </section>
              </>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  )
}

export default ReproductionChallengesPage
