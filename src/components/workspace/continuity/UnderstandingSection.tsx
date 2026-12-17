import React, { useState } from 'react'
import { CheckCircle2, Lock, ShieldAlert, UserCheck } from 'lucide-react'
import { StatusPill, type StatusTone } from '../../ui/StatePrimitives'
import {
  continuityApiService,
  type FacultyUnderstandingAssessment,
  type ModuleUnderstandingRecord,
  type ModuleUnderstandingStatus,
} from '../../../services/continuityApiService'
import type { PassportModuleEntry } from '../../../services/continuityApiService'

interface UnderstandingSectionProps {
  projectId: string
  currentUserId: string
  isFacultyOrAdmin: boolean
  passportModules: PassportModuleEntry[]
  records: ModuleUnderstandingRecord[]
  onUpdated: () => Promise<void>
}

function statusTone(status: ModuleUnderstandingStatus): StatusTone {
  switch (status) {
    case 'REVIEWED':
      return 'success'
    case 'SUBMITTED':
      return 'info'
    case 'NEEDS_CLARIFICATION':
      return 'danger'
    case 'DRAFT':
      return 'neutral'
  }
}

export const UnderstandingSection: React.FC<UnderstandingSectionProps> = ({
  projectId,
  currentUserId,
  isFacultyOrAdmin,
  passportModules,
  records,
  onUpdated,
}) => {
  const [moduleKey, setModuleKey] = useState('')
  const [moduleName, setModuleName] = useState('')
  const [studentExplanation, setStudentExplanation] = useState('')
  const [designChoicesAndEdgeCases, setDesignChoicesAndEdgeCases] = useState('')
  const [walkthroughReference, setWalkthroughReference] = useState('')
  const [submitForReview, setSubmitForReview] = useState(true)

  const [feedbackById, setFeedbackById] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const loadForEdit = (rec: ModuleUnderstandingRecord) => {
    setModuleKey(rec.moduleKey)
    setModuleName(rec.moduleName)
    setStudentExplanation(rec.studentExplanation)
    setDesignChoicesAndEdgeCases(rec.designChoicesAndEdgeCases)
    setWalkthroughReference(rec.walkthroughReference || '')
    setSubmitForReview(true)
    setError(null)
    setNotice(null)
  }

  const pickPassportModule = (name: string) => {
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
    setModuleKey(slug || 'core-module')
    setModuleName(name)
  }

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      await continuityApiService.upsertOwnModuleUnderstanding(projectId, moduleKey.trim(), {
        moduleName: moduleName.trim(),
        studentExplanation,
        designChoicesAndEdgeCases,
        walkthroughReference: walkthroughReference.trim() || undefined,
        submitForReview,
      })
      setNotice(
        submitForReview
          ? `Submitted your understanding record for module "${moduleName.trim()}".`
          : `Saved draft for module "${moduleName.trim()}".`
      )
      setModuleKey('')
      setModuleName('')
      setStudentExplanation('')
      setDesignChoicesAndEdgeCases('')
      setWalkthroughReference('')
      await onUpdated()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save module understanding.')
    } finally {
      setBusy(false)
    }
  }

  const handleFacultyReview = async (
    recordId: string,
    assessment: FacultyUnderstandingAssessment
  ) => {
    const feedback = (feedbackById[recordId] || '').trim()
    if (feedback.length < 5) {
      setError('Provide clear faculty feedback (at least 5 characters) before saving evaluation.')
      return
    }
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      await continuityApiService.reviewModuleUnderstanding(projectId, recordId, {
        facultyUnderstandingStatus: assessment,
        facultyFeedback: feedback,
      })
      setNotice(`Recorded module understanding evaluation: ${assessment.replace(/_/g, ' ')}.`)
      setFeedbackById((prev) => ({ ...prev, [recordId]: '' }))
      await onUpdated()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to submit faculty review.')
    } finally {
      setBusy(false)
    }
  }

  const visibleOwnRecords = isFacultyOrAdmin
    ? records
    : records.filter((r) => r.studentId === currentUserId)

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 flex items-start gap-2.5 text-xs text-indigo-950">
        <Lock className="w-4 h-4 text-[#6658FF] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>Individual Privacy Enforced:</strong> Explanations here record your personal technical grasp of your
          assigned modules (architecture, design trade-offs, technical challenges, and testing approach). Students can
          view and author only their own records; your project faculty guide reviews each contributor individually.
        </p>
      </div>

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

      {/* Authorship strictly for the owning student */}
      {!isFacultyOrAdmin ? (
        <form
          onSubmit={(e) => void handleStudentSubmit(e)}
          className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[#0B192C] flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[#6658FF]" />
              <span>Document Your Module Understanding</span>
            </h3>
            {passportModules.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-500">Quick-fill module:</span>
                {passportModules.map((m) => (
                  <button
                    key={m.moduleName}
                    type="button"
                    onClick={() => pickPassportModule(m.moduleName)}
                    className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-[#6658FF]/10 text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    {m.moduleName}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label htmlFor="und-mod-key" className="block text-xs font-semibold text-slate-700 mb-1">
                Module Key
              </label>
              <input
                id="und-mod-key"
                type="text"
                required
                placeholder="e.g. ingestion-api"
                value={moduleKey}
                onChange={(e) => setModuleKey(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label htmlFor="und-mod-name" className="block text-xs font-semibold text-slate-700 mb-1">
                Module Display Name
              </label>
              <input
                id="und-mod-name"
                type="text"
                required
                placeholder="e.g. Telemetry Ingestion API"
                value={moduleName}
                onChange={(e) => setModuleName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="und-explanation" className="block text-xs font-semibold text-slate-700 mb-1">
              Implementation & Dependencies Explanation (Min 15 characters)
            </label>
            <textarea
              id="und-explanation"
              rows={3}
              required
              placeholder="Explain how your module works, what services/models it depends on, and data flow..."
              value={studentExplanation}
              onChange={(e) => setStudentExplanation(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label htmlFor="und-challenges" className="block text-xs font-semibold text-slate-700 mb-1">
              Technical Challenges, Edge Cases & Testing Approach (Min 10 characters)
            </label>
            <textarea
              id="und-challenges"
              rows={3}
              required
              placeholder="Describe bugs/challenges you resolved and how you verified edge cases..."
              value={designChoicesAndEdgeCases}
              onChange={(e) => setDesignChoicesAndEdgeCases(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label htmlFor="und-walkthrough" className="block text-xs font-semibold text-slate-700 mb-1">
              Testing / Code Walkthrough Reference (Relative path or public URL, optional)
            </label>
            <input
              id="und-walkthrough"
              type="text"
              placeholder="e.g. docs/walkthrough.md#ingestion or https://..."
              value={walkthroughReference}
              onChange={(e) => setWalkthroughReference(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={submitForReview}
                onChange={(e) => setSubmitForReview(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Submit to faculty guide for review</span>
            </label>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-xl bg-[#0B192C] text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              Save My Module Explanation
            </button>
          </div>
        </form>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 text-xs text-slate-600">
          Faculty and administrators review student-authored module explanations below and record qualitative feedback.
        </div>
      )}

      {/* Records List */}
      <div className="space-y-3">
        <h3 className="text-base font-bold text-[#0B192C]">
          {isFacultyOrAdmin
            ? `Team Member Module Explanations (${visibleOwnRecords.length})`
            : `Your Recorded Module Explanations (${visibleOwnRecords.length})`}
        </h3>
        {visibleOwnRecords.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
            {isFacultyOrAdmin
              ? 'No student team members have submitted module understanding records yet.'
              : 'You have not documented your assigned technical modules yet.'}
          </div>
        ) : (
          visibleOwnRecords.map((rec) => (
            <article key={rec.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-mono font-bold">
                      {rec.moduleKey}
                    </span>
                    <StatusPill label={rec.status.replace(/_/g, ' ')} tone={statusTone(rec.status)} />
                    {rec.facultyUnderstandingStatus && (
                      <StatusPill
                        label={`Assessment: ${rec.facultyUnderstandingStatus.replace(/_/g, ' ')}`}
                        tone={
                          rec.facultyUnderstandingStatus === 'DEMONSTRATED'
                            ? 'success'
                            : rec.facultyUnderstandingStatus === 'PARTIAL'
                            ? 'warning'
                            : 'danger'
                        }
                      />
                    )}
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">
                    {rec.moduleName} {isFacultyOrAdmin ? `— ${rec.studentName}` : ''}
                  </h4>
                </div>
                {!isFacultyOrAdmin && rec.studentId === currentUserId && (
                  <button
                    type="button"
                    onClick={() => loadForEdit(rec)}
                    className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Edit My Entry
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <p className="font-bold text-slate-600 uppercase text-[10px]">Implementation & Dependencies</p>
                  <p className="text-slate-800 whitespace-pre-wrap">{rec.studentExplanation}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <p className="font-bold text-slate-600 uppercase text-[10px]">Challenges, Edge Cases & Testing</p>
                  <p className="text-slate-800 whitespace-pre-wrap">{rec.designChoicesAndEdgeCases}</p>
                </div>
              </div>

              {rec.walkthroughReference && (
                <p className="text-xs text-slate-600">
                  <strong>Walkthrough Reference:</strong>{' '}
                  <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">{rec.walkthroughReference}</code>
                </p>
              )}

              {rec.facultyFeedback && (
                <p className="text-xs text-indigo-900 bg-indigo-50/70 border border-indigo-200 rounded-xl px-3 py-2">
                  <strong>Faculty Review Feedback ({rec.reviewedByFacultyName || 'Guide'}):</strong>{' '}
                  {rec.facultyFeedback}
                </p>
              )}

              {isFacultyOrAdmin && (
                <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    aria-label={`Faculty evaluation comment for ${rec.studentName} - ${rec.moduleKey}`}
                    placeholder="Record qualitative guide feedback (min 5 chars)..."
                    value={feedbackById[rec.id] || ''}
                    onChange={(e) =>
                      setFeedbackById((prev) => ({ ...prev, [rec.id]: e.target.value }))
                    }
                    className="flex-1 px-3 py-1.5 rounded-xl border border-slate-300 text-xs"
                  />
                  <div className="flex flex-wrap gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleFacultyReview(rec.id, 'DEMONSTRATED')}
                      className="px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                    >
                      Demonstrated
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleFacultyReview(rec.id, 'PARTIAL')}
                      className="px-2.5 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 cursor-pointer"
                    >
                      Partial
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleFacultyReview(rec.id, 'NEEDS_FOLLOW_UP')}
                      className="px-2.5 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer"
                    >
                      Needs Follow-Up
                    </button>
                  </div>
                </div>
              )}
            </article>
          ))
        )}
      </div>
    </div>
  )
}
