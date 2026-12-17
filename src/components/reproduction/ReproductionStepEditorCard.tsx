import React, { useState } from 'react'
import { CheckCircle2, Lock, ShieldAlert } from 'lucide-react'
import { StatusPill, type StatusTone } from '../ui/StatePrimitives'
import type {
  ReproductionStepCategory,
  ReproductionStepEntry,
  ReproductionStepOutcome,
} from '../../services/continuityApiService'

interface ReproductionStepEditorCardProps {
  stepNumber: number
  stepKey: string
  category: ReproductionStepCategory
  defaultTitle: string
  guidanceTitle: string
  guidanceDescription: string
  existingStep?: ReproductionStepEntry
  canEdit: boolean
  isLockedByApproval?: boolean
  lockReason?: string
  extraReference?: React.ReactNode
  onSaveStep: (payload: {
    stepKey: string
    category: ReproductionStepCategory
    title: string
    outcome: ReproductionStepOutcome
    evidenceSummary: string
    blockerNote?: string
    evidenceUrl?: string
  }) => Promise<void>
}

function stepTone(outcome?: ReproductionStepOutcome): StatusTone {
  switch (outcome) {
    case 'PASS':
      return 'success'
    case 'BLOCKED':
      return 'warning'
    case 'FAIL':
      return 'danger'
    default:
      return 'neutral'
  }
}

export const ReproductionStepEditorCard: React.FC<ReproductionStepEditorCardProps> = ({
  stepNumber,
  stepKey,
  category,
  defaultTitle,
  guidanceTitle,
  guidanceDescription,
  existingStep,
  canEdit,
  isLockedByApproval = false,
  lockReason,
  extraReference,
  onSaveStep,
}) => {
  const [title, setTitle] = useState(existingStep?.title || defaultTitle)
  const [outcome, setOutcome] = useState<ReproductionStepOutcome>(existingStep?.outcome || 'PASS')
  const [evidenceSummary, setEvidenceSummary] = useState(existingStep?.evidenceSummary || '')
  const [blockerNote, setBlockerNote] = useState(existingStep?.blockerNote || '')
  const [evidenceUrl, setEvidenceUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedBanner, setSavedBanner] = useState<string | null>(null)

  const syncSig = `${stepKey}:${existingStep?.recordedAt || 'empty'}:${defaultTitle}`
  const [prevSyncSig, setPrevSyncSig] = useState(syncSig)
  const [prevStepKey, setPrevStepKey] = useState(stepKey)

  if (stepKey !== prevStepKey) {
    setPrevStepKey(stepKey)
    setError(null)
    setSavedBanner(null)
  }

  if (syncSig !== prevSyncSig) {
    setPrevSyncSig(syncSig)
    setTitle(existingStep?.title || defaultTitle)
    setOutcome(existingStep?.outcome || 'PASS')
    setEvidenceSummary(existingStep?.evidenceSummary || '')
    setBlockerNote(existingStep?.blockerNote || '')
    setEvidenceUrl('')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setSavedBanner(null)
    try {
      await onSaveStep({
        stepKey,
        category,
        title: title.trim() || defaultTitle,
        outcome,
        evidenceSummary: evidenceSummary.trim(),
        blockerNote: blockerNote.trim() || undefined,
        evidenceUrl: evidenceUrl.trim() || undefined,
      })
      setSavedBanner(`Step ${stepNumber} saved (${outcome}).`)
      setEvidenceUrl('')
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : `Failed to save Step ${stepNumber}.`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-[#6658FF]">
            Step {stepNumber} — {guidanceTitle}
          </p>
          <p className="text-xs text-slate-600 leading-relaxed">{guidanceDescription}</p>
        </div>
        <StatusPill
          label={existingStep ? `Recorded: ${existingStep.outcome}` : 'Not Recorded'}
          tone={stepTone(existingStep?.outcome)}
        />
      </div>

      {extraReference}

      {isLockedByApproval && lockReason && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900 flex items-center gap-2">
          <Lock className="w-4 h-4 shrink-0 text-amber-700" />
          <span>{lockReason}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {savedBanner && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedBanner}</span>
        </div>
      )}

      {existingStep && (
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1 text-xs">
          <p className="font-semibold text-slate-900">{existingStep.title}</p>
          <p className="text-slate-700 whitespace-pre-wrap">{existingStep.evidenceSummary}</p>
          {existingStep.blockerNote && (
            <p className="text-amber-800 font-medium">Blocker: {existingStep.blockerNote}</p>
          )}
          <p className="text-[11px] text-slate-400">
            Last updated {new Date(existingStep.recordedAt).toLocaleString()}
          </p>
        </div>
      )}

      {canEdit ? (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3 pt-1 border-t border-slate-100">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor={`title-${stepKey}`} className="block text-xs font-semibold text-slate-700 mb-1">
                Step Summary Title
              </label>
              <input
                id={`title-${stepKey}`}
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label htmlFor={`outcome-${stepKey}`} className="block text-xs font-semibold text-slate-700 mb-1">
                Step Outcome
              </label>
              <select
                id={`outcome-${stepKey}`}
                value={outcome}
                onChange={(e) => setOutcome(e.target.value as ReproductionStepOutcome)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="PASS" disabled={isLockedByApproval}>
                  PASS {isLockedByApproval ? '(Requires Modification Approval)' : ''}
                </option>
                <option value="BLOCKED">BLOCKED</option>
                <option value="FAIL">FAIL</option>
                <option value="PENDING">PENDING</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor={`ev-${stepKey}`} className="block text-xs font-semibold text-slate-700 mb-1">
              Observed Results, Logs &amp; Verification Notes (Min 5 characters)
            </label>
            <textarea
              id={`ev-${stepKey}`}
              rows={3}
              required
              placeholder="Document exact commands run locally, observed behavior, test failures, or configuration outcomes..."
              value={evidenceSummary}
              onChange={(e) => setEvidenceSummary(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor={`blk-${stepKey}`} className="block text-xs font-semibold text-slate-700 mb-1">
                Encountered Blocker / Issue (Optional)
              </label>
              <input
                id={`blk-${stepKey}`}
                type="text"
                placeholder="Missing env var doc, seed failure, broken migration..."
                value={blockerNote}
                onChange={(e) => setBlockerNote(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label htmlFor={`url-${stepKey}`} className="block text-xs font-semibold text-slate-700 mb-1">
                Screenshot / Evidence URL (HTTPS/HTTP, optional)
              </label>
              <input
                id={`url-${stepKey}`}
                type="url"
                placeholder="https://..."
                value={evidenceUrl}
                onChange={(e) => setEvidenceUrl(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-xl bg-[#0B192C] text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Saving Step...' : `Save Step ${stepNumber}`}
            </button>
          </div>
        </form>
      ) : (
        <p className="text-xs text-slate-500">
          Step editing is restricted to active challenger team members while the challenge is editable.
        </p>
      )}
    </div>
  )
}
