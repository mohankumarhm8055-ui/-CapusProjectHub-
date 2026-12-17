import React, { useCallback, useEffect, useState } from 'react'
import {
  BookOpen,
  ClipboardList,
  FileCode2,
  GitBranch,
  RefreshCw,
  ShieldAlert,
  UserCheck,
} from 'lucide-react'
import {
  continuityApiService,
  type EngineeringDecisionRecord,
  type ModuleUnderstandingRecord,
  type ProjectKnowledgePassportRecord,
  type ProjectVerificationReport,
  type RequirementTraceabilityRecord,
} from '../../../services/continuityApiService'
import { intelligenceApiService, type ProjectEvidenceRecord } from '../../../services/intelligenceApiService'
import type { WorkspaceBundle } from '../../../services/workspaceApiService'
import { TraceabilitySection } from './TraceabilitySection'
import { DecisionsSection } from './DecisionsSection'
import { PassportSection } from './PassportSection'
import { UnderstandingSection } from './UnderstandingSection'
import { VerificationReportSection } from './VerificationReportSection'

type ContinuitySubTab = 'TRACEABILITY' | 'DECISIONS' | 'PASSPORT' | 'UNDERSTANDING' | 'REPORT'

interface ProjectContinuityPanelProps {
  projectId: string
  bundle: WorkspaceBundle
  currentUserId: string
  isFacultyOrAdmin: boolean
}

export const ProjectContinuityPanel: React.FC<ProjectContinuityPanelProps> = ({
  projectId,
  bundle,
  currentUserId,
  isFacultyOrAdmin,
}) => {
  const [subTab, setSubTab] = useState<ContinuitySubTab>('TRACEABILITY')
  const [loading, setLoading] = useState(true)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [traceability, setTraceability] = useState<RequirementTraceabilityRecord[]>([])
  const [decisions, setDecisions] = useState<EngineeringDecisionRecord[]>([])
  const [passport, setPassport] = useState<ProjectKnowledgePassportRecord | null>(null)
  const [understandings, setUnderstandings] = useState<ModuleUnderstandingRecord[]>([])
  const [report, setReport] = useState<ProjectVerificationReport | null>(null)
  const [evidenceRecords, setEvidenceRecords] = useState<ProjectEvidenceRecord[]>([])

  const [prevProjectId, setPrevProjectId] = useState(projectId)
  if (projectId !== prevProjectId) {
    setPrevProjectId(projectId)
    setLoading(true)
    setHasLoaded(false)
    setError(null)
  }

  const fetchContinuitySnapshot = useCallback(async () => {
    const [traceRes, decRes, passRes, undRes, repRes] = await Promise.all([
      continuityApiService.listTraceability(projectId),
      continuityApiService.listDecisions(projectId),
      continuityApiService.getPassport(projectId),
      continuityApiService.listModuleUnderstanding(projectId),
      continuityApiService.getVerificationReport(projectId),
    ])
    let intelEvidence: ProjectEvidenceRecord[] = []
    try {
      const intel = await intelligenceApiService.getBundle(projectId)
      intelEvidence = intel.evidenceRecords || []
    } catch {
      intelEvidence = []
    }
    return { traceRes, decRes, passRes, undRes, repRes, intelEvidence }
  }, [projectId])

  const loadContinuityData = useCallback(async () => {
    if (!projectId) return
    setLoading(true)
    setError(null)
    try {
      const snap = await fetchContinuitySnapshot()
      setTraceability(snap.traceRes)
      setDecisions(snap.decRes)
      setPassport(snap.passRes)
      setUnderstandings(snap.undRes)
      setReport(snap.repRes)
      setEvidenceRecords(snap.intelEvidence)
      setHasLoaded(true)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load Project Continuity data.')
    } finally {
      setLoading(false)
    }
  }, [fetchContinuitySnapshot, projectId])

  useEffect(() => {
    if (!projectId) return
    let cancelled = false
    fetchContinuitySnapshot()
      .then((snap) => {
        if (cancelled) return
        setTraceability(snap.traceRes)
        setDecisions(snap.decRes)
        setPassport(snap.passRes)
        setUnderstandings(snap.undRes)
        setReport(snap.repRes)
        setEvidenceRecords(snap.intelEvidence)
        setError(null)
        setHasLoaded(true)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setError(err instanceof Error ? err.message : 'Failed to load Project Continuity data.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [fetchContinuitySnapshot, projectId])

  const subTabs: Array<{ id: ContinuitySubTab; label: string; icon: React.ReactNode }> = [
    { id: 'TRACEABILITY', label: 'A. Traceability', icon: <GitBranch className="w-3.5 h-3.5" /> },
    { id: 'DECISIONS', label: 'B. Decisions (ADRs)', icon: <FileCode2 className="w-3.5 h-3.5" /> },
    { id: 'PASSPORT', label: 'C. Knowledge Passport', icon: <BookOpen className="w-3.5 h-3.5" /> },
    {
      id: 'UNDERSTANDING',
      label: 'D. Module Understanding',
      icon: <UserCheck className="w-3.5 h-3.5" />,
    },
    { id: 'REPORT', label: 'E. Verification Report', icon: <ClipboardList className="w-3.5 h-3.5" /> },
  ]

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-[#0B192C]">
            Project Continuity &amp; Verification Workspace
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Trace approved objectives to code evidence, document engineering trade-offs, prepare a reproducible
            Knowledge Passport, and record individual module understanding.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadContinuityData()}
          disabled={loading}
          className="self-start lg:self-center inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Continuity</span>
        </button>
      </div>

      {/* 5 Continuity Sub-tabs */}
      <nav
        aria-label="Project continuity sections"
        className="flex flex-wrap gap-2 border-b border-slate-200 pb-3"
      >
        {subTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              subTab === t.id
                ? 'bg-[#6658FF] text-white'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </nav>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && !hasLoaded ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          Loading Project Continuity &amp; Verification workspace...
        </div>
      ) : (
        <>
          {subTab === 'TRACEABILITY' && (
            <TraceabilitySection
              key={projectId}
              projectId={projectId}
              bundle={bundle}
              evidenceRecords={evidenceRecords}
              isFacultyOrAdmin={isFacultyOrAdmin}
              records={traceability}
              onUpdated={loadContinuityData}
            />
          )}
          {subTab === 'DECISIONS' && (
            <DecisionsSection
              key={projectId}
              projectId={projectId}
              isFacultyOrAdmin={isFacultyOrAdmin}
              records={decisions}
              onUpdated={loadContinuityData}
            />
          )}
          {subTab === 'PASSPORT' && (
            <PassportSection
              key={projectId}
              projectId={projectId}
              bundle={bundle}
              isFacultyOrAdmin={isFacultyOrAdmin}
              passport={passport}
              onUpdated={loadContinuityData}
            />
          )}
          {subTab === 'UNDERSTANDING' && (
            <UnderstandingSection
              key={projectId}
              projectId={projectId}
              currentUserId={currentUserId}
              isFacultyOrAdmin={isFacultyOrAdmin}
              passportModules={passport?.moduleInventory || []}
              records={understandings}
              onUpdated={loadContinuityData}
            />
          )}
          {subTab === 'REPORT' && <VerificationReportSection report={report} />}
        </>
      )}
    </div>
  )
}
