import React, { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Bot,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  FileText,
  GitBranch,
  Globe,
  History,
  Image as ImageIcon,
  Info,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react'
import {
  intelligenceApiService,
  type EvidenceCategory,
  type EvidenceVerificationStatus,
  type ProjectEvidenceRecord,
  type ProjectIntelligenceBundle,
  type ReadinessRequirementItem,
  type ReadinessStatus,
} from '../../services/intelligenceApiService'

type IntelligenceSubSection = 'INTELLIGENCE' | 'EVIDENCE' | 'READINESS'

interface ProjectIntelligencePanelProps {
  projectId: string
  projectTitle: string
  isFacultyOrAdmin: boolean
  initialSubSection?: IntelligenceSubSection
  onLinksUpdated?: () => Promise<void> | void
}

function verificationBadgeStyle(status: EvidenceVerificationStatus): string {
  switch (status) {
    case 'VERIFIED':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200'
    case 'NEEDS_REVIEW':
      return 'bg-amber-50 text-amber-800 border-amber-200'
    case 'FAILED':
      return 'bg-rose-50 text-rose-700 border-rose-200'
    case 'EXPIRED':
      return 'bg-orange-50 text-orange-800 border-orange-200'
    case 'PENDING':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200'
    case 'NOT_SUBMITTED':
      return 'bg-slate-100 text-slate-600 border-slate-200'
  }
}

function readinessBadgeStyle(status: ReadinessStatus): string {
  switch (status) {
    case 'FACULTY_APPROVED':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200'
    case 'READY_FOR_FACULTY_REVIEW':
      return 'bg-blue-50 text-blue-700 border-blue-200'
    case 'NEEDS_REVIEW':
      return 'bg-amber-50 text-amber-800 border-amber-200'
    case 'IN_PROGRESS':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200'
    case 'NOT_READY':
      return 'bg-rose-50 text-rose-700 border-rose-200'
  }
}

function severityStyle(severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'INFO'): string {
  switch (severity) {
    case 'CRITICAL':
      return 'bg-rose-100 text-rose-800 border-rose-200'
    case 'HIGH':
      return 'bg-orange-100 text-orange-800 border-orange-200'
    case 'MEDIUM':
      return 'bg-amber-100 text-amber-800 border-amber-200'
    case 'INFO':
      return 'bg-slate-100 text-slate-700 border-slate-200'
  }
}

function categoryIcon(category: EvidenceCategory): React.ReactNode {
  switch (category) {
    case 'SOURCE_CODE':
      return <GitBranch className="w-4 h-4 text-[#6658FF]" />
    case 'FRONTEND_DEPLOYMENT':
      return <Globe className="w-4 h-4 text-sky-600" />
    case 'BACKEND_DEPLOYMENT':
      return <Server className="w-4 h-4 text-emerald-600" />
    case 'DOCUMENTATION':
      return <FileText className="w-4 h-4 text-indigo-600" />
    case 'VISUAL':
      return <ImageIcon className="w-4 h-4 text-violet-600" />
  }
}

function RequirementColumnCard({
  title,
  emptyLabel,
  items,
  tone,
}: {
  title: string
  emptyLabel: string
  items: ReadinessRequirementItem[]
  tone: 'emerald' | 'amber' | 'rose' | 'indigo'
}) {
  const toneBorder =
    tone === 'emerald'
      ? 'border-emerald-200 bg-emerald-50/30'
      : tone === 'rose'
      ? 'border-rose-200 bg-rose-50/40'
      : tone === 'amber'
      ? 'border-amber-200 bg-amber-50/30'
      : 'border-slate-200 bg-slate-50/40'

  return (
    <div className={`rounded-2xl border p-4 space-y-3 ${toneBorder}`}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-[#0B192C]">{title}</h3>
        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700">
          {items.length}
        </span>
      </div>
      {items.length === 0 ? (
        <p className="text-xs text-slate-500">{emptyLabel}</p>
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => (
            <div
              key={item.key}
              className="rounded-xl border border-slate-200/90 bg-white p-3 space-y-1.5"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-bold text-slate-900">{item.label}</p>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 shrink-0">
                  {item.status.replace(/_/g, ' ')}
                </span>
              </div>
              <p className="text-xs text-slate-600 break-words">{item.detail}</p>
              {item.supportingEvidence.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {item.supportingEvidence.map((ev, i) => (
                    <span
                      key={i}
                      className="text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-600 break-all"
                    >
                      {ev}
                    </span>
                  ))}
                </div>
              )}
              {item.recommendedAction && (
                <p className="text-[11px] font-medium text-[#4F46E5] pt-0.5">
                  Action: {item.recommendedAction}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export const ProjectIntelligencePanel: React.FC<ProjectIntelligencePanelProps> = ({
  projectId,
  projectTitle,
  isFacultyOrAdmin,
  initialSubSection = 'INTELLIGENCE',
  onLinksUpdated,
}) => {
  const [subSection, setSubSection] = useState<IntelligenceSubSection>(initialSubSection)
  const [data, setData] = useState<ProjectIntelligenceBundle | null>(null)
  const [loading, setLoading] = useState(true)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)

  // Evidence URL input overrides keyed by evidenceKey
  const [urlInputs, setUrlInputs] = useState<Record<string, string>>({})
  const [backendExemptMode, setBackendExemptMode] = useState(false)
  const [backendExemptNote, setBackendExemptNote] = useState('')

  // Faculty manual review state per evidence record ID
  const [reviewOpenId, setReviewOpenId] = useState<string | null>(null)
  const [reviewDecision, setReviewDecision] = useState<'VERIFIED' | 'NEEDS_REVIEW' | 'FAILED'>(
    'VERIFIED'
  )
  const [reviewNotes, setReviewNotes] = useState('')

  // Faculty overall readiness sign-off note
  const [readinessNote, setReadinessNote] = useState('')

  const hydrateInputs = useCallback((bundle: ProjectIntelligenceBundle) => {
    const nextUrls: Record<string, string> = {}
    for (const ev of bundle.evidenceRecords) {
      if (ev.submittedValue && ev.submittedValue.includes('://')) {
        nextUrls[ev.evidenceKey] = ev.submittedValue
      } else if (ev.submittedValue === undefined) {
        nextUrls[ev.evidenceKey] = ''
      }
      if (ev.evidenceKey === 'backend_service') {
        setBackendExemptMode(!ev.isApplicable)
        setBackendExemptNote(ev.applicabilityNote || '')
      }
    }
    setUrlInputs(nextUrls)
  }, [])

  const loadIntelligence = useCallback(
    async (includeAi = false) => {
      setLoading(true)
      setErrorMsg(null)
      try {
        const res = await intelligenceApiService.getBundle(projectId, includeAi)
        setData(res)
        hydrateInputs(res)
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load project intelligence.')
      } finally {
        setLoading(false)
      }
    },
    [projectId, hydrateInputs]
  )

  useEffect(() => {
    void loadIntelligence(false)
  }, [loadIntelligence])

  const handleAnalyzeRefresh = async (includeAiSummary = false) => {
    setBusyKey(includeAiSummary ? 'ai_analyze' : 'analyze')
    setErrorMsg(null)
    setStatusMsg(null)
    try {
      const res = await intelligenceApiService.analyze(projectId, includeAiSummary)
      setData(res)
      hydrateInputs(res)
      setStatusMsg(
        includeAiSummary
          ? 'Cross-stage consistency analysis and advisory synthesis updated.'
          : 'Cross-stage intelligence and readiness evaluation refreshed from live project records.'
      )
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Analysis failed.')
    } finally {
      setBusyKey(null)
    }
  }

  const handleSubmitUrlEvidence = async (ev: ProjectEvidenceRecord) => {
    const val = (urlInputs[ev.evidenceKey] || '').trim()
    setBusyKey(`submit:${ev.evidenceKey}`)
    setErrorMsg(null)
    setStatusMsg(null)
    try {
      const res = await intelligenceApiService.submitAndVerifyEvidence(projectId, {
        category: ev.category,
        evidenceKey: ev.evidenceKey,
        title: ev.title,
        submittedValue: val,
        isApplicable: true,
        runVerification: true,
      })
      setData(res.bundle)
      hydrateInputs(res.bundle)
      setStatusMsg(
        `${ev.title} (${res.record.verificationStatus}): ${res.record.verificationDetails.summary}`
      )
      if (onLinksUpdated) await onLinksUpdated()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit and verify evidence.')
    } finally {
      setBusyKey(null)
    }
  }

  const handleMarkBackendNotApplicable = async () => {
    setBusyKey('backend_exempt')
    setErrorMsg(null)
    setStatusMsg(null)
    try {
      const res = await intelligenceApiService.submitAndVerifyEvidence(projectId, {
        category: 'BACKEND_DEPLOYMENT',
        evidenceKey: 'backend_service',
        title: 'Backend API Deployment URL',
        isApplicable: false,
        applicabilityNote: backendExemptNote,
        runVerification: false,
      })
      setData(res.bundle)
      hydrateInputs(res.bundle)
      setStatusMsg(res.record.verificationDetails.summary)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to document exemption.')
    } finally {
      setBusyKey(null)
    }
  }

  const handleReverifyRecord = async (ev: ProjectEvidenceRecord) => {
    setBusyKey(`verify:${ev.id}`)
    setErrorMsg(null)
    setStatusMsg(null)
    try {
      const res = await intelligenceApiService.verifyRecord(projectId, ev.id)
      setData(res.bundle)
      hydrateInputs(res.bundle)
      setStatusMsg(
        `Re-verified ${ev.title} -> ${res.record.verificationStatus}: ${res.record.verificationDetails.summary}`
      )
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification re-check failed.')
    } finally {
      setBusyKey(null)
    }
  }

  const handleSubmitManualReview = async (evidenceId: string) => {
    setBusyKey(`review:${evidenceId}`)
    setErrorMsg(null)
    setStatusMsg(null)
    try {
      const res = await intelligenceApiService.manualReviewRecord(projectId, evidenceId, {
        decision: reviewDecision,
        notes: reviewNotes,
      })
      setData(res.bundle)
      hydrateInputs(res.bundle)
      setReviewOpenId(null)
      setReviewNotes('')
      setStatusMsg(`Recorded faculty manual review decision: ${res.record.verificationStatus}.`)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to record manual review.')
    } finally {
      setBusyKey(null)
    }
  }

  const handleReadinessDecision = async (decision: 'APPROVE' | 'REVOKE') => {
    setBusyKey(`readiness:${decision}`)
    setErrorMsg(null)
    setStatusMsg(null)
    try {
      const next = await intelligenceApiService.recordReadinessDecision(projectId, {
        decision,
        note: readinessNote,
      })
      setData(next)
      setReadinessNote('')
      setStatusMsg(
        decision === 'APPROVE'
          ? 'Project readiness approved by faculty guide.'
          : 'Faculty readiness sign-off revoked for further updates.'
      )
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update readiness status.')
    } finally {
      setBusyKey(null)
    }
  }

  if (loading && !data) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
        <div className="w-7 h-7 border-2 border-[#6658FF] border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-sm font-semibold text-slate-600">
          Analyzing project lifecycle consistency and evidence verification...
        </p>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="bg-white rounded-2xl border border-rose-200 p-6 space-y-3">
        <p className="text-sm font-semibold text-rose-800">{errorMsg || 'Unable to load engine.'}</p>
        <button
          type="button"
          onClick={() => void loadIntelligence(false)}
          className="px-4 py-2 rounded-xl bg-[#0B192C] text-white text-xs font-bold cursor-pointer"
        >
          Retry Analysis
        </button>
      </div>
    )
  }

  const { intelligence, readiness, evidenceRecords, verificationAttempts } = data
  const urlEditableKeys = new Set([
    'github_repo',
    'frontend_app',
    'backend_service',
    'documentation_url',
  ])

  return (
    <div className="space-y-5 min-w-0">
      {/* Header Banner */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#6658FF]/10 text-[#6658FF] text-xs font-bold">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Intelligence &amp; Evidence Verification Engine</span>
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${readinessBadgeStyle(
                  readiness.readinessStatus
                )}`}
              >
                Readiness: {readiness.readinessStatus.replace(/_/g, ' ')}
              </span>
            </div>
            <h2 className="text-lg font-bold text-[#0B192C] truncate">
              Lifecycle Consistency, Verified Evidence &amp; Readiness for {projectTitle}
            </h2>
            <p className="text-xs text-slate-600">{readiness.explanation}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() => void handleAnalyzeRefresh(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busyKey === 'analyze' ? 'animate-spin' : ''}`} />
              <span>Re-run Consistency Audit</span>
            </button>
            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() => void handleAnalyzeRefresh(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B192C] hover:bg-slate-800 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
            >
              <Bot className="w-3.5 h-3.5" />
              <span>AI Advisory Summary</span>
            </button>
          </div>
        </div>

        {/* Factual Counts Strip (no arbitrary scores/percentages) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 text-xs">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-slate-500 font-semibold">Critical / High Findings</p>
            <p className="text-lg font-black text-[#0B192C] mt-0.5 cph-tabular">
              {intelligence.summaryStats.criticalCount + intelligence.summaryStats.highCount}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-slate-500 font-semibold">Verified Evidence Records</p>
            <p className="text-lg font-black text-emerald-700 mt-0.5 cph-tabular">
              {intelligence.summaryStats.verifiedEvidenceCount} /{' '}
              {intelligence.summaryStats.applicableEvidenceCount}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-slate-500 font-semibold">Missing Requirements</p>
            <p className="text-lg font-black text-amber-700 mt-0.5 cph-tabular">
              {readiness.missingRequirements.length}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-slate-500 font-semibold">Awaiting Guide Review</p>
            <p className="text-lg font-black text-[#6658FF] mt-0.5 cph-tabular">
              {readiness.facultyReviewRequired.length}
            </p>
          </div>
        </div>

        {/* Sub-Section Switcher */}
        <div
          className="flex flex-wrap gap-2 pt-1"
          role="tablist"
          aria-label="Intelligence and evidence sections"
        >
          {(
            [
              {
                id: 'INTELLIGENCE',
                label: `Project Intelligence (${intelligence.findings.length})`,
              },
              {
                id: 'EVIDENCE',
                label: `Evidence Verification (${evidenceRecords.length})`,
              },
              {
                id: 'READINESS',
                label: `Project Readiness`,
              },
            ] as Array<{ id: IntelligenceSubSection; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={subSection === item.id}
              onClick={() => setSubSection(item.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                subSection === item.id
                  ? 'bg-[#6658FF] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </section>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm text-rose-800 flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="break-words">{errorMsg}</span>
        </div>
      )}
      {statusMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm text-emerald-800 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="break-words">{statusMsg}</span>
        </div>
      )}

      {intelligence.aiSummary?.enabled && (
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#0B192C] flex items-center gap-1.5">
              <Bot className="w-4 h-4 text-[#6658FF]" />
              <span>Optional AI Advisory Summary</span>
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                intelligence.aiSummary.isFallback
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              {intelligence.aiSummary.isFallback ? 'Simulated Mock AI (Fallback)' : 'Live AI Provider'}
            </span>
          </div>
          <p className="text-xs text-slate-700 whitespace-pre-wrap">
            {intelligence.aiSummary.advisoryNote}
          </p>
        </div>
      )}

      {/* SUB-VIEW 1: CROSS-STAGE PROJECT INTELLIGENCE */}
      {subSection === 'INTELLIGENCE' && (
        <div className="space-y-5">
          {/* Cross-Stage Consistency Matrix */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <div>
              <h3 className="text-base font-bold text-[#0B192C]">
                Cross-Stage Consistency Matrix
              </h3>
              <p className="text-xs text-slate-500">
                Deterministically compares approved registration &amp; proposal records against tasks,
                milestones, weekly reports, deployment links, and final completion metadata.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {intelligence.stageComparisons.map((cmp) => (
                <div
                  key={cmp.dimension}
                  className="rounded-xl border border-slate-200 p-3.5 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-bold text-slate-900">{cmp.label}</p>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                        cmp.status === 'ALIGNED'
                          ? 'bg-emerald-50 text-emerald-700'
                          : cmp.status === 'DRIFT_DETECTED'
                          ? 'bg-rose-50 text-rose-700'
                          : cmp.status === 'MISSING_EVIDENCE'
                          ? 'bg-amber-50 text-amber-800'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {cmp.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 break-words">{cmp.summary}</p>
                  <p className="text-[11px] text-slate-400 break-words">
                    {cmp.leftStageLabel} ↔ {cmp.rightStageLabel}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Actionable Explainable Findings */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-base font-bold text-[#0B192C]">
              Actionable Intelligence Findings ({intelligence.findings.length})
            </h3>
            {intelligence.findings.length === 0 ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 text-xs text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  All evaluated lifecycle stages, evidence records, and deliverables are consistent with
                  no open findings.
                </span>
              </div>
            ) : (
              <div className="space-y-3">
                {intelligence.findings.map((f) => (
                  <div
                    key={f.findingId}
                    className="rounded-xl border border-slate-200 p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${severityStyle(
                            f.severity
                          )}`}
                        >
                          {f.severity}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                          {f.relatedLifecycleStage.replace(/_/g, ' ')}
                        </span>
                        <h4 className="text-sm font-bold text-[#0B192C]">{f.title}</h4>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${verificationBadgeStyle(
                          f.verificationStatus
                        )}`}
                      >
                        {f.verificationStatus.replace(/_/g, ' ')}
                      </span>
                    </div>

                    <p className="text-xs text-slate-700 break-words">{f.description}</p>
                    <p className="text-xs text-slate-500 break-words">
                      <strong>Reason:</strong> {f.reason}
                    </p>

                    {f.supportingEvidence.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {f.supportingEvidence.map((ev, idx) => (
                          <span
                            key={idx}
                            className="text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-700 break-all"
                          >
                            {ev}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="rounded-lg bg-[#6658FF]/[0.05] border border-[#6658FF]/15 px-3 py-2 text-xs text-[#3730A3]">
                      <strong>Recommended Action:</strong> {f.recommendedAction}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SUB-VIEW 2: EVIDENCE VERIFICATION ENGINE */}
      {subSection === 'EVIDENCE' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 flex items-start gap-2">
            <Info className="w-4 h-4 text-[#6658FF] shrink-0 mt-0.5" />
            <span>
              External verification protects against private-network / metadata SSRF, enforces strict
              timeouts and response caps, distinguishes syntactic checks from HTTP availability, and
              records immutable verification attempts. Faculty retains final manual verification authority.
            </span>
          </div>

          <div className="space-y-4">
            {evidenceRecords.map((ev) => {
              const isUrlEditable = urlEditableKeys.has(ev.evidenceKey)
              const isBackend = ev.evidenceKey === 'backend_service'
              return (
                <section
                  key={ev.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2">
                        {categoryIcon(ev.category)}
                        <h3 className="text-sm font-bold text-[#0B192C]">{ev.title}</h3>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                          {ev.category.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 break-words">
                        {ev.verificationDetails.summary}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <span
                        className={`text-xs font-bold px-2.5 py-1 rounded-full border ${verificationBadgeStyle(
                          ev.verificationStatus
                        )}`}
                      >
                        {ev.verificationStatus.replace(/_/g, ' ')}
                      </span>
                    </div>
                  </div>

                  {/* Submitted Value or File Reference + Metadata */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs bg-slate-50/70 rounded-xl border border-slate-200/80 p-3">
                    <div className="min-w-0">
                      <span className="text-slate-400 font-semibold block">Submitted Value / Artifact</span>
                      {ev.fileReference?.fileName ? (
                        <span className="font-semibold text-slate-800 break-all">
                          {ev.fileReference.fileName} ({ev.fileReference.sourceKind})
                        </span>
                      ) : ev.submittedValue ? (
                        <a
                          href={ev.submittedValue}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-[#6658FF] hover:underline inline-flex items-center gap-1 break-all"
                        >
                          <span>{ev.submittedValue}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      ) : !ev.isApplicable ? (
                        <span className="font-semibold text-slate-700">
                          Marked Not Applicable ({ev.applicabilityNote})
                        </span>
                      ) : (
                        <span className="text-slate-500">Not submitted yet</span>
                      )}
                    </div>

                    <div>
                      <span className="text-slate-400 font-semibold block">Verification Method</span>
                      <span className="font-semibold text-slate-800">
                        {ev.verificationMethod.replace(/_/g, ' ')}
                      </span>
                    </div>

                    <div>
                      <span className="text-slate-400 font-semibold block">Last Verified / Submitted</span>
                      <span className="font-semibold text-slate-800">
                        {ev.verificationTimestamp
                          ? new Date(ev.verificationTimestamp).toLocaleString()
                          : 'Never'}
                      </span>
                    </div>
                  </div>

                  {/* GitHub / HTTP Details & Disclaimers */}
                  {ev.verificationDetails.metadata && (
                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      {Object.entries(ev.verificationDetails.metadata)
                        .filter(([, val]) => val !== undefined && val !== null)
                        .map(([k, val]) => (
                          <span
                            key={k}
                            className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200"
                          >
                            <strong>{k}:</strong> {String(val)}
                          </span>
                        ))}
                    </div>
                  )}

                  {ev.verificationDetails.disclaimers &&
                    ev.verificationDetails.disclaimers.length > 0 && (
                      <div className="text-[11px] text-amber-800 bg-amber-50/60 border border-amber-200/80 rounded-lg px-3 py-1.5">
                        {ev.verificationDetails.disclaimers.join(' ')}
                      </div>
                    )}

                  {ev.reviewerInfo && (
                    <div className="text-xs text-slate-700 bg-indigo-50/50 border border-indigo-200 rounded-xl px-3 py-2">
                      <strong>
                        Faculty Review ({ev.reviewerInfo.decision}) by {ev.reviewerInfo.reviewerName}:
                      </strong>{' '}
                      {ev.reviewerInfo.notes}
                    </div>
                  )}

                  {/* Interactive Submission & Verification Controls */}
                  {isUrlEditable && (
                    <div className="space-y-2.5 pt-1">
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="url"
                          aria-label={`URL for ${ev.title}`}
                          value={urlInputs[ev.evidenceKey] ?? ''}
                          onChange={(e) =>
                            setUrlInputs((prev) => ({
                              ...prev,
                              [ev.evidenceKey]: e.target.value,
                            }))
                          }
                          placeholder={
                            ev.evidenceKey === 'github_repo'
                              ? 'https://github.com/owner/repository'
                              : ev.evidenceKey === 'frontend_app'
                              ? 'https://your-app.netlify.app'
                              : ev.evidenceKey === 'backend_service'
                              ? 'https://your-api.onrender.com'
                              : 'https://docs.example.com'
                          }
                          className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm min-w-0"
                        />
                        <button
                          type="button"
                          disabled={busyKey !== null}
                          onClick={() => void handleSubmitUrlEvidence(ev)}
                          className="px-4 py-2 rounded-xl bg-[#6658FF] hover:bg-[#5346E8] text-white text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          {busyKey === `submit:${ev.evidenceKey}` ? 'Verifying...' : 'Save & Verify'}
                        </button>
                        {ev.submittedValue && ev.isApplicable && (
                          <button
                            type="button"
                            disabled={busyKey !== null}
                            onClick={() => void handleReverifyRecord(ev)}
                            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer disabled:opacity-50 shrink-0"
                          >
                            {busyKey === `verify:${ev.id}` ? 'Checking...' : 'Re-verify'}
                          </button>
                        )}
                      </div>

                      {isBackend && (
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={backendExemptMode}
                              onChange={(e) => setBackendExemptMode(e.target.checked)}
                            />
                            <span>
                              This project does not require a separately deployed backend service
                            </span>
                          </label>
                          {backendExemptMode && (
                            <div className="flex flex-col sm:flex-row gap-2">
                              <input
                                type="text"
                                placeholder="Document architectural reason (e.g. Static client app / Edge functions only)..."
                                value={backendExemptNote}
                                onChange={(e) => setBackendExemptNote(e.target.value)}
                                className="flex-1 px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs min-w-0"
                              />
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() => void handleMarkBackendNotApplicable()}
                                className="px-3.5 py-1.5 rounded-xl bg-[#0B192C] text-white text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
                              >
                                Save Rationale
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {!isUrlEditable && (
                    <div className="flex flex-wrap items-center gap-2 text-xs pt-1">
                      <Link
                        to="/final-completion"
                        className="font-bold text-[#6658FF] hover:underline"
                      >
                        Upload or manage document/visual artifacts in Final Submission &rarr;
                      </Link>
                    </div>
                  )}

                  {/* Faculty Manual Verification Review Controls */}
                  {isFacultyOrAdmin && (
                    <div className="pt-2 border-t border-slate-100">
                      {reviewOpenId !== ev.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            setReviewOpenId(ev.id)
                            setReviewDecision('VERIFIED')
                            setReviewNotes('')
                          }}
                          className="text-xs font-bold text-[#6658FF] hover:underline cursor-pointer"
                        >
                          Record Faculty Manual Verification &rarr;
                        </button>
                      ) : (
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#0B192C]">
                              Faculty Manual Evidence Review
                            </span>
                            <button
                              type="button"
                              onClick={() => setReviewOpenId(null)}
                              className="text-xs text-slate-500 hover:text-slate-700 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <select
                              aria-label="Faculty manual decision"
                              value={reviewDecision}
                              onChange={(e) =>
                                setReviewDecision(
                                  e.target.value as 'VERIFIED' | 'NEEDS_REVIEW' | 'FAILED'
                                )
                              }
                              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
                            >
                              <option value="VERIFIED">VERIFIED (Approved)</option>
                              <option value="NEEDS_REVIEW">NEEDS REVIEW</option>
                              <option value="FAILED">FAILED (Rejected)</option>
                            </select>
                            <input
                              type="text"
                              placeholder="Enter faculty review notes (min 5 chars)..."
                              value={reviewNotes}
                              onChange={(e) => setReviewNotes(e.target.value)}
                              className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs"
                            />
                          </div>
                          <button
                            type="button"
                            disabled={busyKey !== null}
                            onClick={() => void handleSubmitManualReview(ev.id)}
                            className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            Save Manual Verification
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </section>
              )
            })}
          </div>

          {/* Immutable Verification Attempt Audit Log */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-base font-bold text-[#0B192C] flex items-center gap-2">
              <History className="w-4 h-4 text-[#6658FF]" />
              <span>Recent Verification Audit Trail ({verificationAttempts.length})</span>
            </h3>
            {verificationAttempts.length === 0 ? (
              <p className="text-xs text-slate-500">
                No external probes or manual verifications recorded yet.
              </p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {verificationAttempts.map((att) => (
                  <div
                    key={att.id}
                    className="rounded-xl border border-slate-200 p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-bold text-slate-900">
                        {att.evidenceType.replace(/_/g, ' ')} • {att.verificationMethod.replace(/_/g, ' ')}
                      </p>
                      <p className="text-slate-600 break-words">{att.verificationDetails.summary}</p>
                      <p className="text-[11px] text-slate-400 break-all">
                        By {att.submittingUserName} • {new Date(att.verificationTimestamp).toLocaleString()}
                      </p>
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border shrink-0 ${verificationBadgeStyle(
                        att.verificationStatus
                      )}`}
                    >
                      {att.verificationStatus.replace(/_/g, ' ')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SUB-VIEW 3: DETERMINISTIC PROJECT READINESS */}
      {subSection === 'READINESS' && (
        <div className="space-y-5">
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <ClipboardCheck className="w-5 h-5 text-[#6658FF]" />
                  <h3 className="text-base font-bold text-[#0B192C]">
                    Evidence-Based Readiness Determination
                  </h3>
                </div>
                <p className="text-xs text-slate-600">{readiness.explanation}</p>
              </div>
              <span
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold border shrink-0 ${readinessBadgeStyle(
                  readiness.readinessStatus
                )}`}
              >
                {readiness.readinessStatus.replace(/_/g, ' ')}
              </span>
            </div>

            {readiness.facultyApprovedAt && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
                <strong>Faculty Readiness Sign-Off:</strong> Approved by{' '}
                {readiness.facultyApprovedByName} on{' '}
                {new Date(readiness.facultyApprovedAt).toLocaleString()} —{' '}
                {readiness.facultyApprovalNote}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <RequirementColumnCard
                title="Verified & Completed Requirements"
                emptyLabel="No requirements verified yet."
                items={readiness.completedRequirements}
                tone="emerald"
              />
              <RequirementColumnCard
                title="Missing Requirements"
                emptyLabel="Zero missing requirements."
                items={readiness.missingRequirements}
                tone="indigo"
              />
              <RequirementColumnCard
                title="Failed or Expired Verifications"
                emptyLabel="No failed or expired verification blockers."
                items={readiness.failedVerifications}
                tone="rose"
              />
              <RequirementColumnCard
                title="Items Requiring Faculty Review"
                emptyLabel="No pending manual review items."
                items={readiness.facultyReviewRequired}
                tone="amber"
              />
            </div>

            {/* Faculty Final Approval / Revocation Control */}
            {isFacultyOrAdmin && (
              <div className="border-t border-slate-200 pt-4 space-y-3">
                <h4 className="text-sm font-bold text-[#0B192C]">
                  Faculty Guide Readiness Authority
                </h4>
                <p className="text-xs text-slate-500">
                  Deterministic gates prevent approving readiness while failed verifications or
                  mandatory execution requirements remain unresolved.
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    placeholder="Enter faculty evaluation remarks (min 5 chars)..."
                    value={readinessNote}
                    onChange={(e) => setReadinessNote(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm min-w-0"
                  />
                  <button
                    type="button"
                    disabled={busyKey !== null}
                    onClick={() => void handleReadinessDecision('APPROVE')}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    Approve Project Readiness
                  </button>
                  {readiness.readinessStatus === 'FACULTY_APPROVED' && (
                    <button
                      type="button"
                      disabled={busyKey !== null}
                      onClick={() => void handleReadinessDecision('REVOKE')}
                      className="px-4 py-2 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      Revoke Approval
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
