import React, { useState } from 'react'
import { CheckCircle2, ExternalLink, GitBranch, Link2, ShieldAlert } from 'lucide-react'
import { StatusPill, type StatusTone } from '../../ui/StatePrimitives'
import {
  continuityApiService,
  type RequirementTraceabilityRecord,
  type TraceabilityCoverageStatus,
} from '../../../services/continuityApiService'
import type { ProjectEvidenceRecord } from '../../../services/intelligenceApiService'
import type { WorkspaceBundle } from '../../../services/workspaceApiService'

interface TraceabilitySectionProps {
  projectId: string
  bundle: WorkspaceBundle
  evidenceRecords: ProjectEvidenceRecord[]
  isFacultyOrAdmin: boolean
  records: RequirementTraceabilityRecord[]
  onUpdated: () => Promise<void>
}

function coverageStatusMeta(rec: RequirementTraceabilityRecord): { label: string; tone: StatusTone } {
  const status: TraceabilityCoverageStatus = rec.coverageStatus
  if (rec.facultyVerificationStatus === 'VERIFIED' || status === 'FACULTY_VERIFIED') {
    return { label: 'Faculty verified', tone: 'success' }
  }
  if (rec.facultyVerificationStatus === 'NEEDS_CORRECTION' || status === 'GAP_IDENTIFIED') {
    return { label: 'Needs correction', tone: 'danger' }
  }
  if (status === 'LINKED') {
    return { label: 'Evidence submitted', tone: 'info' }
  }
  if (status === 'PARTIAL') {
    return { label: 'Partial links', tone: 'warning' }
  }
  return { label: 'Not linked', tone: 'neutral' }
}

export const TraceabilitySection: React.FC<TraceabilitySectionProps> = ({
  projectId,
  bundle,
  evidenceRecords,
  isFacultyOrAdmin,
  records,
  onUpdated,
}) => {
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [objectiveKey, setObjectiveKey] = useState('')
  const [objectiveText, setObjectiveText] = useState('')
  const [targetModule, setTargetModule] = useState('')
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([])
  const [selectedSubmissionIds, setSelectedSubmissionIds] = useState<string[]>([])
  const [selectedEvidenceKeys, setSelectedEvidenceKeys] = useState<string[]>([])
  const [testEvidenceNote, setTestEvidenceNote] = useState('')
  const [demonstrationUrl, setDemonstrationUrl] = useState('')
  const [deploymentEvidenceUrl, setDeploymentEvidenceUrl] = useState('')

  const [reviewNotesByKey, setReviewNotesByKey] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const resetForm = () => {
    setEditingKey(null)
    setObjectiveKey('')
    setObjectiveText('')
    setTargetModule('')
    setSelectedTaskIds([])
    setSelectedSubmissionIds([])
    setSelectedEvidenceKeys([])
    setTestEvidenceNote('')
    setDemonstrationUrl('')
    setDeploymentEvidenceUrl('')
  }

  const startEdit = (rec: RequirementTraceabilityRecord) => {
    setEditingKey(rec.objectiveKey)
    setObjectiveKey(rec.objectiveKey)
    setObjectiveText(rec.objectiveText)
    setTargetModule(rec.targetModule || '')
    setSelectedTaskIds(rec.linkedTaskIds || [])
    setSelectedSubmissionIds(rec.linkedSubmissionIds || [])
    setSelectedEvidenceKeys(rec.linkedEvidenceKeys || [])
    setTestEvidenceNote(rec.testEvidenceNote || '')
    setDemonstrationUrl(rec.demonstrationUrl || '')
    setDeploymentEvidenceUrl(rec.deploymentEvidenceUrl || '')
    setError(null)
    setNotice(null)
  }

  const toggleId = (list: string[], id: string, setter: (next: string[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id])
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const payload = {
        objectiveText,
        targetModule: targetModule.trim() || undefined,
        linkedTaskIds: selectedTaskIds,
        linkedSubmissionIds: selectedSubmissionIds,
        linkedEvidenceKeys: selectedEvidenceKeys,
        testEvidenceNote: testEvidenceNote.trim() || undefined,
        demonstrationUrl: demonstrationUrl.trim() || undefined,
        deploymentEvidenceUrl: deploymentEvidenceUrl.trim() || undefined,
      }
      if (editingKey) {
        await continuityApiService.upsertTraceability(projectId, editingKey, payload)
        setNotice(`Updated objective "${editingKey}".`)
      } else {
        await continuityApiService.createTraceability(projectId, {
          objectiveKey: objectiveKey.trim(),
          ...payload,
        })
        setNotice(`Created requirement objective "${objectiveKey.trim()}".`)
      }
      resetForm()
      await onUpdated()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save requirement objective.')
    } finally {
      setBusy(false)
    }
  }

  const handleReview = async (key: string, status: 'VERIFIED' | 'NEEDS_CORRECTION') => {
    const note = (reviewNotesByKey[key] || '').trim()
    if (note.length < 5) {
      setError('Enter review feedback (at least 5 characters) before verifying or requesting corrections.')
      return
    }
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      await continuityApiService.reviewTraceability(projectId, key, { status, note })
      setNotice(`Objective "${key}" marked ${status.replace(/_/g, ' ')}.`)
      setReviewNotesByKey((prev) => ({ ...prev, [key]: '' }))
      await onUpdated()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to submit traceability review.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-700 leading-relaxed">
        <strong>Honest Traceability Policy:</strong> Connect each approved project objective to real workspace tasks,
        scheduled activity submissions, and intelligence evidence records. Submitting links records student evidence
        but only your assigned faculty guide or administrator can mark an objective <strong>Faculty verified</strong>.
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

      {/* Create / Edit Objective Form */}
      <form onSubmit={(e) => void handleSave(e)} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-[#0B192C] flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-[#6658FF]" />
            <span>{editingKey ? `Edit Objective (${editingKey})` : 'Map Requirement Objective to Implementation'}</span>
          </h3>
          {editingKey && (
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
            <label htmlFor="trace-obj-key" className="block text-xs font-semibold text-slate-700 mb-1">
              Objective Key
            </label>
            <input
              id="trace-obj-key"
              type="text"
              required
              disabled={Boolean(editingKey)}
              placeholder="e.g. OBJ-AUTH-RBAC"
              value={objectiveKey}
              onChange={(e) => setObjectiveKey(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm disabled:bg-slate-100"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="trace-obj-text" className="block text-xs font-semibold text-slate-700 mb-1">
              Approved Objective Statement
            </label>
            <input
              id="trace-obj-text"
              type="text"
              required
              placeholder="Describe the objective to trace..."
              value={objectiveText}
              onChange={(e) => setObjectiveText(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label htmlFor="trace-target-mod" className="block text-xs font-semibold text-slate-700 mb-1">
              Target Module (Optional)
            </label>
            <input
              id="trace-target-mod"
              type="text"
              placeholder="e.g. auth-middleware"
              value={targetModule}
              onChange={(e) => setTargetModule(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label htmlFor="trace-demo-url" className="block text-xs font-semibold text-slate-700 mb-1">
              Demonstration URL (HTTPS/HTTP)
            </label>
            <input
              id="trace-demo-url"
              type="url"
              placeholder="https://..."
              value={demonstrationUrl}
              onChange={(e) => setDemonstrationUrl(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label htmlFor="trace-deploy-url" className="block text-xs font-semibold text-slate-700 mb-1">
              Deployment Evidence URL
            </label>
            <input
              id="trace-deploy-url"
              type="url"
              placeholder="https://..."
              value={deploymentEvidenceUrl}
              onChange={(e) => setDeploymentEvidenceUrl(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        </div>

        {/* Real Tasks, Submissions & Evidence Pickers */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-1">
          <div className="rounded-xl border border-slate-200 p-3 space-y-2">
            <p className="text-xs font-bold text-slate-700">Linked Workspace Tasks ({selectedTaskIds.length})</p>
            {bundle.tasks.length === 0 ? (
              <p className="text-xs text-slate-500">No workspace tasks created yet.</p>
            ) : (
              <div className="max-h-36 overflow-y-auto space-y-1.5">
                {bundle.tasks.map((task) => (
                  <label key={task.id} className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedTaskIds.includes(task.id)}
                      onChange={() => toggleId(selectedTaskIds, task.id, setSelectedTaskIds)}
                      className="mt-0.5 rounded border-slate-300"
                    />
                    <span className="truncate">
                      {task.title} <span className="text-slate-400">({task.status})</span>
                    </span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 p-3 space-y-2">
            <p className="text-xs font-bold text-slate-700">
              Linked Activity Submissions ({selectedSubmissionIds.length})
            </p>
            {(bundle.submissions || []).length === 0 ? (
              <p className="text-xs text-slate-500">No activity submissions recorded yet.</p>
            ) : (
              <div className="max-h-36 overflow-y-auto space-y-1.5">
                {(bundle.submissions || []).map((sub) => (
                  <label key={sub.id} className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedSubmissionIds.includes(sub.id)}
                      onChange={() => toggleId(selectedSubmissionIds, sub.id, setSelectedSubmissionIds)}
                      className="mt-0.5 rounded border-slate-300"
                    />
                    <span className="truncate">
                      {sub.activityTitle} <span className="text-slate-400">({sub.status})</span>
                    </span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 p-3 space-y-2">
            <p className="text-xs font-bold text-slate-700">
              Linked Evidence Keys ({selectedEvidenceKeys.length})
            </p>
            {evidenceRecords.length === 0 ? (
              <p className="text-xs text-slate-500">Submit evidence in the Intelligence tab first to link it here.</p>
            ) : (
              <div className="max-h-36 overflow-y-auto space-y-1.5">
                {evidenceRecords.map((ev) => (
                  <label key={ev.id} className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedEvidenceKeys.includes(ev.evidenceKey)}
                      onChange={() =>
                        toggleId(selectedEvidenceKeys, ev.evidenceKey, setSelectedEvidenceKeys)
                      }
                      className="mt-0.5 rounded border-slate-300"
                    />
                    <span className="truncate">
                      {ev.title} <span className="text-slate-400">({ev.verificationStatus})</span>
                    </span>
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>

        <div>
          <label htmlFor="trace-test-note" className="block text-xs font-semibold text-slate-700 mb-1">
            Verification / Test Evidence Notes
          </label>
          <textarea
            id="trace-test-note"
            rows={2}
            placeholder="Summarize automated or manual test coverage supporting this objective..."
            value={testEvidenceNote}
            onChange={(e) => setTestEvidenceNote(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B192C] text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            <Link2 className="w-4 h-4" />
            <span>{editingKey ? 'Update Traceability Mapping' : 'Save Requirement Mapping'}</span>
          </button>
        </div>
      </form>

      {/* Traceability Matrix List */}
      <div className="space-y-3">
        <h3 className="text-base font-bold text-[#0B192C]">
          Traceability Matrix ({records.length})
        </h3>
        {records.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
            No objectives mapped yet. Create your first requirement traceability entry above.
          </div>
        ) : (
          records.map((rec) => {
            const meta = coverageStatusMeta(rec)
            const hasGap =
              rec.linkedTaskIds.length === 0 &&
              rec.linkedSubmissionIds.length === 0 &&
              rec.linkedEvidenceKeys.length === 0
            return (
              <div key={rec.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-mono font-bold">
                        {rec.objectiveKey}
                      </span>
                      <StatusPill label={meta.label} tone={meta.tone} />
                      <StatusPill
                        label={`Provenance: ${rec.provenance.replace(/_/g, ' ')}`}
                        tone="neutral"
                        withDot={false}
                      />
                    </div>
                    <p className="text-sm font-bold text-slate-900">{rec.objectiveText}</p>
                    {rec.targetModule && (
                      <p className="text-xs text-slate-500">Module: {rec.targetModule}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => startEdit(rec)}
                    className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Edit Links
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                    <p className="font-semibold text-slate-600 mb-1">Tasks ({rec.linkedTaskIds.length})</p>
                    {rec.linkedTaskIds.length === 0 ? (
                      <span className="text-amber-700">Missing task links</span>
                    ) : (
                      <ul className="space-y-0.5 text-slate-800">
                        {rec.linkedTaskIds.map((tid) => (
                          <li key={tid} className="truncate">
                            • {bundle.tasks.find((t) => t.id === tid)?.title || tid}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                    <p className="font-semibold text-slate-600 mb-1">
                      Submissions ({rec.linkedSubmissionIds.length})
                    </p>
                    {rec.linkedSubmissionIds.length === 0 ? (
                      <span className="text-slate-500">None linked</span>
                    ) : (
                      <ul className="space-y-0.5 text-slate-800">
                        {rec.linkedSubmissionIds.map((sid) => (
                          <li key={sid} className="truncate">
                            • {bundle.submissions?.find((s) => s.id === sid)?.activityTitle || sid}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                    <p className="font-semibold text-slate-600 mb-1">
                      Evidence Keys ({rec.linkedEvidenceKeys.length})
                    </p>
                    {rec.linkedEvidenceKeys.length === 0 ? (
                      <span className="text-amber-700">Missing evidence link</span>
                    ) : (
                      <ul className="space-y-0.5 text-slate-800">
                        {rec.linkedEvidenceKeys.map((ek) => (
                          <li key={ek} className="truncate">
                            • {evLabel(evidenceRecords, ek)}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                {hasGap && (
                  <p className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                    Gap identified: no tasks, activity submissions, or verified evidence are linked to this objective yet.
                  </p>
                )}

                {rec.testEvidenceNote && (
                  <p className="text-xs text-slate-700 bg-slate-50 rounded-xl px-3 py-2 border border-slate-200">
                    <strong>Test Notes:</strong> {rec.testEvidenceNote}
                  </p>
                )}

                {(rec.demonstrationUrl || rec.deploymentEvidenceUrl) && (
                  <div className="flex flex-wrap gap-3 text-xs">
                    {rec.demonstrationUrl && (
                      <a
                        href={rec.demonstrationUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#6658FF] font-semibold hover:underline"
                      >
                        Demo Link <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {rec.deploymentEvidenceUrl && (
                      <a
                        href={rec.deploymentEvidenceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#6658FF] font-semibold hover:underline"
                      >
                        Deployment Evidence <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                )}

                {rec.facultyReviewNote && (
                  <p className="text-xs text-indigo-900 bg-indigo-50/70 border border-indigo-200 rounded-xl px-3 py-2">
                    <strong>Faculty Review Feedback ({rec.reviewedByFacultyName || 'Guide'}):</strong>{' '}
                    {rec.facultyReviewNote}
                  </p>
                )}

                {isFacultyOrAdmin && (
                  <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      aria-label={`Review feedback for ${rec.objectiveKey}`}
                      placeholder="Faculty verification comment (min 5 chars)..."
                      value={reviewNotesByKey[rec.objectiveKey] || ''}
                      onChange={(e) =>
                        setReviewNotesByKey((prev) => ({ ...prev, [rec.objectiveKey]: e.target.value }))
                      }
                      className="flex-1 px-3 py-1.5 rounded-xl border border-slate-300 text-xs"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleReview(rec.objectiveKey, 'VERIFIED')}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                      >
                        Mark Faculty Verified
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleReview(rec.objectiveKey, 'NEEDS_CORRECTION')}
                        className="px-3 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 cursor-pointer"
                      >
                        Needs Correction
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}

function evLabel(records: ProjectEvidenceRecord[], key: string): string {
  const found = records.find((e) => e.evidenceKey === key)
  return found ? `${found.title} (${found.verificationStatus})` : key
}
