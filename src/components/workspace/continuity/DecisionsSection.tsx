import React, { useState } from 'react'
import { CheckCircle2, FileCode2, Search, ShieldAlert } from 'lucide-react'
import { StatusPill, type StatusTone } from '../../ui/StatePrimitives'
import {
  continuityApiService,
  type DecisionReviewStatus,
  type EngineeringDecisionRecord,
} from '../../../services/continuityApiService'

interface DecisionsSectionProps {
  projectId: string
  isFacultyOrAdmin: boolean
  records: EngineeringDecisionRecord[]
  onUpdated: () => Promise<void>
}

function decisionTone(status: DecisionReviewStatus): StatusTone {
  switch (status) {
    case 'FACULTY_VERIFIED':
      return 'success'
    case 'SUBMITTED':
      return 'info'
    case 'CHANGES_REQUESTED':
      return 'danger'
    case 'DRAFT':
      return 'neutral'
  }
}

export const DecisionsSection: React.FC<DecisionsSectionProps> = ({
  projectId,
  isFacultyOrAdmin,
  records,
  onUpdated,
}) => {
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState<'' | DecisionReviewStatus>('')

  const [editingId, setEditingId] = useState<string | null>(null)
  const [decisionKey, setDecisionKey] = useState('')
  const [title, setTitle] = useState('')
  const [problemContext, setProblemContext] = useState('')
  const [alternativesText, setAlternativesText] = useState('')
  const [selectedDecision, setSelectedDecision] = useState('')
  const [rationale, setRationale] = useState('')
  const [tradeOffs, setTradeOffs] = useState('')
  const [lessonsLearned, setLessonsLearned] = useState('')
  const [impactedModulesText, setImpactedModulesText] = useState('')
  const [submitForReview, setSubmitForReview] = useState(true)

  const [publicToggleById, setPublicToggleById] = useState<Record<string, boolean>>({})
  const [internalNoteById, setInternalNoteById] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const resetForm = () => {
    setEditingId(null)
    setDecisionKey('')
    setTitle('')
    setProblemContext('')
    setAlternativesText('')
    setSelectedDecision('')
    setRationale('')
    setTradeOffs('')
    setLessonsLearned('')
    setImpactedModulesText('')
    setSubmitForReview(true)
  }

  const startEdit = (adr: EngineeringDecisionRecord) => {
    setEditingId(adr.id)
    setDecisionKey(adr.decisionKey)
    setTitle(adr.title)
    setProblemContext(adr.problemContext)
    setAlternativesText((adr.alternativesConsidered || []).join(', '))
    setSelectedDecision(adr.selectedDecision)
    setRationale(adr.rationale)
    setTradeOffs(adr.tradeOffs)
    setLessonsLearned(adr.lessonsLearned || '')
    setImpactedModulesText((adr.impactedModules || []).join(', '))
    setSubmitForReview(true)
    setError(null)
    setNotice(null)
  }

  const splitCommaList = (raw: string) =>
    raw
      .split(/[,;\n]/)
      .map((s) => s.trim())
      .filter(Boolean)

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const base = {
        title,
        problemContext,
        alternativesConsidered: splitCommaList(alternativesText),
        selectedDecision,
        rationale,
        tradeOffs,
        lessonsLearned: lessonsLearned.trim() || undefined,
        impactedModules: splitCommaList(impactedModulesText),
        submitForReview,
      }
      if (editingId) {
        await continuityApiService.updateDecision(projectId, editingId, base)
        setNotice(`Updated Engineering Decision "${decisionKey}".`)
      } else {
        await continuityApiService.createDecision(projectId, {
          decisionKey: decisionKey.trim(),
          ...base,
        })
        setNotice(`Recorded Engineering Decision "${decisionKey.trim()}".`)
      }
      resetForm()
      await onUpdated()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save engineering decision.')
    } finally {
      setBusy(false)
    }
  }

  const handleReview = async (
    adr: EngineeringDecisionRecord,
    decision: 'FACULTY_VERIFIED' | 'CHANGES_REQUESTED'
  ) => {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const publicFlag =
        decision === 'FACULTY_VERIFIED'
          ? (publicToggleById[adr.id] ?? true)
          : false
      await continuityApiService.reviewDecision(projectId, adr.id, {
        decision,
        isPublicEligible: publicFlag,
        internalFacultyNotes: internalNoteById[adr.id]?.trim() || undefined,
      })
      setNotice(`Decision "${adr.decisionKey}" marked ${decision.replace(/_/g, ' ')}.`)
      await onUpdated()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to review decision.')
    } finally {
      setBusy(false)
    }
  }

  const filteredRecords = records.filter((r) => {
    if (statusFilter && r.reviewStatus !== statusFilter) return false
    const q = searchTerm.trim().toLowerCase()
    if (!q) return true
    return [
      r.decisionKey,
      r.title,
      r.problemContext,
      r.selectedDecision,
      r.rationale,
      r.tradeOffs,
      r.lessonsLearned,
      ...(r.impactedModules || []),
    ]
      .join(' ')
      .toLowerCase()
      .includes(q)
  })

  return (
    <div className="space-y-6">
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

      {/* ADR Editor */}
      <form onSubmit={(e) => void handleSave(e)} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-[#0B192C] flex items-center gap-2">
            <FileCode2 className="w-4 h-4 text-[#6658FF]" />
            <span>{editingId ? `Update Decision (${decisionKey})` : 'Record Engineering Decision (ADR)'}</span>
          </h3>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label htmlFor="adr-key" className="block text-xs font-semibold text-slate-700 mb-1">
              Decision Key
            </label>
            <input
              id="adr-key"
              type="text"
              required
              disabled={Boolean(editingId)}
              placeholder="e.g. ADR-001"
              value={decisionKey}
              onChange={(e) => setDecisionKey(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm disabled:bg-slate-100"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="adr-title" className="block text-xs font-semibold text-slate-700 mb-1">
              Decision Title
            </label>
            <input
              id="adr-title"
              type="text"
              required
              placeholder="e.g. Use MongoDB hourly buckets instead of raw event docs"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label htmlFor="adr-context" className="block text-xs font-semibold text-slate-700 mb-1">
              Problem or Requirement Context
            </label>
            <textarea
              id="adr-context"
              rows={2}
              required
              placeholder="Why was an architectural decision needed?"
              value={problemContext}
              onChange={(e) => setProblemContext(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label htmlFor="adr-selected" className="block text-xs font-semibold text-slate-700 mb-1">
              Selected Approach
            </label>
            <textarea
              id="adr-selected"
              rows={2}
              required
              placeholder="What engineering solution did the team choose?"
              value={selectedDecision}
              onChange={(e) => setSelectedDecision(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label htmlFor="adr-rationale" className="block text-xs font-semibold text-slate-700 mb-1">
              Reason for Selection
            </label>
            <textarea
              id="adr-rationale"
              rows={2}
              required
              placeholder="Why was this option selected over alternatives?"
              value={rationale}
              onChange={(e) => setRationale(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label htmlFor="adr-tradeoffs" className="block text-xs font-semibold text-slate-700 mb-1">
              Advantages & Trade-offs
            </label>
            <textarea
              id="adr-tradeoffs"
              rows={2}
              required
              placeholder="Known downsides, complexity cost, or operational limits..."
              value={tradeOffs}
              onChange={(e) => setTradeOffs(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label htmlFor="adr-alts" className="block text-xs font-semibold text-slate-700 mb-1">
              Alternatives Considered (Comma-separated)
            </label>
            <input
              id="adr-alts"
              type="text"
              placeholder="PostgreSQL, Flat SQLite, Redis Streams"
              value={alternativesText}
              onChange={(e) => setAlternativesText(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label htmlFor="adr-mods" className="block text-xs font-semibold text-slate-700 mb-1">
              Impacted Modules (Comma-separated)
            </label>
            <input
              id="adr-mods"
              type="text"
              placeholder="ingestion-api, telemetry-worker"
              value={impactedModulesText}
              onChange={(e) => setImpactedModulesText(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label htmlFor="adr-lessons" className="block text-xs font-semibold text-slate-700 mb-1">
              Consequences & Lessons Learned
            </label>
            <input
              id="adr-lessons"
              type="text"
              placeholder="Key takeaway for future teams..."
              value={lessonsLearned}
              onChange={(e) => setLessonsLearned(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={submitForReview}
              onChange={(e) => setSubmitForReview(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Submit for faculty review immediately</span>
          </label>
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 rounded-xl bg-[#0B192C] text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            {editingId ? 'Update Decision' : 'Record Decision'}
          </button>
        </div>
      </form>

      {/* Search & Chronological Decision History */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-base font-bold text-[#0B192C]">
            Decision History ({filteredRecords.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Search engineering decisions"
                placeholder="Search ADRs..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-300 text-xs bg-white"
              />
            </div>
            <select
              aria-label="Filter decisions by review status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as '' | DecisionReviewStatus)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs bg-white"
            >
              <option value="">All Statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="SUBMITTED">Submitted</option>
              <option value="FACULTY_VERIFIED">Faculty Verified</option>
              <option value="CHANGES_REQUESTED">Changes Requested</option>
            </select>
          </div>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
            No engineering decisions match the current filter.
          </div>
        ) : (
          filteredRecords.map((adr) => (
            <article key={adr.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 text-xs font-mono font-bold">
                      {adr.decisionKey}
                    </span>
                    <StatusPill
                      label={adr.reviewStatus.replace(/_/g, ' ')}
                      tone={decisionTone(adr.reviewStatus)}
                    />
                    {adr.reviewStatus === 'FACULTY_VERIFIED' && adr.isPublicEligible && (
                      <StatusPill label="Public Dossier Approved" tone="primary" withDot={false} />
                    )}
                  </div>
                  <h4 className="text-base font-bold text-slate-900">{adr.title}</h4>
                  <p className="text-xs text-slate-500">
                    Recorded by {adr.createdByName} on {new Date(adr.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => startEdit(adr)}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Edit
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <p className="font-bold text-slate-600 uppercase text-[10px]">Problem & Selected Decision</p>
                  <p className="text-slate-800">
                    <strong>Problem:</strong> {adr.problemContext}
                  </p>
                  <p className="text-slate-800">
                    <strong>Decision:</strong> {adr.selectedDecision}
                  </p>
                  {adr.alternativesConsidered.length > 0 && (
                    <p className="text-slate-600">
                      <strong>Alternatives:</strong> {adr.alternativesConsidered.join(', ')}
                    </p>
                  )}
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <p className="font-bold text-slate-600 uppercase text-[10px]">Rationale, Trade-offs & Lessons</p>
                  <p className="text-slate-800">
                    <strong>Rationale:</strong> {adr.rationale}
                  </p>
                  <p className="text-slate-800">
                    <strong>Trade-offs:</strong> {adr.tradeOffs}
                  </p>
                  {adr.lessonsLearned && (
                    <p className="text-slate-700">
                      <strong>Lessons:</strong> {adr.lessonsLearned}
                    </p>
                  )}
                </div>
              </div>

              {adr.impactedModules.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {adr.impactedModules.map((mod) => (
                    <span
                      key={mod}
                      className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-medium"
                    >
                      {mod}
                    </span>
                  ))}
                </div>
              )}

              {isFacultyOrAdmin && (
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={publicToggleById[adr.id] ?? true}
                        onChange={(e) =>
                          setPublicToggleById((prev) => ({ ...prev, [adr.id]: e.target.checked }))
                        }
                        className="rounded border-slate-300"
                      />
                      <span>Include sanitized summary on published dossier (public-eligible)</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleReview(adr, 'FACULTY_VERIFIED')}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                      >
                        Verify Decision
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleReview(adr, 'CHANGES_REQUESTED')}
                        className="px-3 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 cursor-pointer"
                      >
                        Request Changes
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    aria-label={`Internal faculty note for ${adr.decisionKey}`}
                    placeholder="Optional internal faculty note (hidden from students & public dossier)..."
                    value={internalNoteById[adr.id] ?? adr.internalFacultyNotes ?? ''}
                    onChange={(e) =>
                      setInternalNoteById((prev) => ({ ...prev, [adr.id]: e.target.value }))
                    }
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
              )}
            </article>
          ))
        )}
      </div>
    </div>
  )
}
