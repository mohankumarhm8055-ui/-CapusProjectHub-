import React, { useState } from 'react'
import { BookOpen, CheckCircle2, Lock, Plus, ShieldAlert, Terminal, Trash2 } from 'lucide-react'
import { StatusPill, type StatusTone } from '../../ui/StatePrimitives'
import {
  continuityApiService,
  validateEnvKeyNameClient,
  type PassportModuleEntry,
  type PassportRunCommand,
  type PassportSignOffStatus,
  type PassportVerificationCommand,
  type ProjectKnowledgePassportRecord,
} from '../../../services/continuityApiService'
import type { WorkspaceBundle } from '../../../services/workspaceApiService'

interface PassportSectionProps {
  projectId: string
  bundle: WorkspaceBundle
  isFacultyOrAdmin: boolean
  passport: ProjectKnowledgePassportRecord | null
  onUpdated: () => Promise<void>
}

function passportTone(status?: PassportSignOffStatus): StatusTone {
  switch (status) {
    case 'FACULTY_VERIFIED':
      return 'success'
    case 'READY_FOR_REVIEW':
      return 'info'
    case 'CHANGES_REQUESTED':
      return 'danger'
    default:
      return 'neutral'
  }
}

export const PassportSection: React.FC<PassportSectionProps> = ({
  projectId,
  bundle,
  isFacultyOrAdmin,
  passport,
  onUpdated,
}) => {
  const [architectureSummary, setArchitectureSummary] = useState(
    passport?.architectureSummary || ''
  )
  const [moduleInventory, setModuleInventory] = useState<PassportModuleEntry[]>(
    passport?.moduleInventory || []
  )
  const [setupPrereqsText, setSetupPrereqsText] = useState(
    (passport?.setupPrerequisites || []).join('\n')
  )
  const [envVariableKeys, setEnvVariableKeys] = useState<string[]>(
    passport?.envVariableKeys || []
  )
  const [newEnvKey, setNewEnvKey] = useState('')
  const [runCommands, setRunCommands] = useState<PassportRunCommand[]>(passport?.runCommands || [])
  const [verificationCommands, setVerificationCommands] = useState<PassportVerificationCommand[]>(
    passport?.verificationCommands || []
  )
  const [knownLimitationsText, setKnownLimitationsText] = useState(
    (passport?.knownLimitations || []).join('\n')
  )
  const [roadmapText, setRoadmapText] = useState(
    (passport?.continuationRoadmap || []).join('\n')
  )
  const [submitForReview, setSubmitForReview] = useState(true)

  const [internalRemarks, setInternalRemarks] = useState(passport?.internalFacultyRemarks || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const passportSyncKey = `${projectId}:${passport?.updatedAt || 'none'}`
  const [prevSyncKey, setPrevSyncKey] = useState(passportSyncKey)
  const [prevProjectId, setPrevProjectId] = useState(projectId)

  if (projectId !== prevProjectId) {
    setPrevProjectId(projectId)
    setError(null)
    setNotice(null)
  }

  if (passportSyncKey !== prevSyncKey) {
    setPrevSyncKey(passportSyncKey)
    setArchitectureSummary(passport?.architectureSummary || '')
    setModuleInventory(passport?.moduleInventory || [])
    setSetupPrereqsText((passport?.setupPrerequisites || []).join('\n'))
    setEnvVariableKeys(passport?.envVariableKeys || [])
    setRunCommands(passport?.runCommands || [])
    setVerificationCommands(passport?.verificationCommands || [])
    setKnownLimitationsText((passport?.knownLimitations || []).join('\n'))
    setRoadmapText((passport?.continuationRoadmap || []).join('\n'))
    setInternalRemarks(passport?.internalFacultyRemarks || '')
  }

  const splitLines = (text: string) =>
    text
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)

  const handleAddEnvKey = () => {
    const validationErr = validateEnvKeyNameClient(newEnvKey)
    if (validationErr) {
      setError(validationErr)
      return
    }
    const clean = newEnvKey.trim()
    if (!envVariableKeys.includes(clean)) {
      setEnvVariableKeys((prev) => [...prev, clean])
    }
    setNewEnvKey('')
    setError(null)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setNotice(null)

    for (const k of envVariableKeys) {
      const keyErr = validateEnvKeyNameClient(k)
      if (keyErr) {
        setError(keyErr)
        return
      }
    }

    setBusy(true)
    try {
      await continuityApiService.upsertPassport(projectId, {
        architectureSummary,
        moduleInventory,
        setupPrerequisites: splitLines(setupPrereqsText),
        envVariableKeys,
        runCommands,
        verificationCommands,
        knownLimitations: splitLines(knownLimitationsText),
        continuationRoadmap: splitLines(roadmapText),
        submitForReview,
      })
      setNotice(
        submitForReview
          ? 'Knowledge Passport saved and marked Ready for Faculty Review.'
          : 'Knowledge Passport draft saved cleanly.'
      )
      await onUpdated()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save Knowledge Passport.')
    } finally {
      setBusy(false)
    }
  }

  const handleFacultyReview = async (decision: 'FACULTY_VERIFIED' | 'CHANGES_REQUESTED') => {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      await continuityApiService.reviewPassport(projectId, {
        decision,
        internalFacultyRemarks: internalRemarks.trim() || undefined,
      })
      setNotice(`Knowledge Passport marked ${decision.replace(/_/g, ' ')}.`)
      await onUpdated()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to review Knowledge Passport.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Inherited Project Context Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Handover Context (From Registered Capstone)
            </p>
            <h3 className="text-base font-bold text-[#0B192C]">{bundle.project.title}</h3>
          </div>
          <StatusPill
            label={
              passport ? `Passport: ${passport.facultySignOffStatus.replace(/_/g, ' ')}` : 'Not Created'
            }
            tone={passportTone(passport?.facultySignOffStatus)}
          />
        </div>
        <p className="text-xs text-slate-700 leading-relaxed">{bundle.project.problemStatement}</p>
        <div className="flex flex-wrap gap-1.5">
          {bundle.project.technologyStack.map((tech, idx) => (
            <span
              key={`${tech.name}-${idx}`}
              className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-medium"
            >
              {tech.name}
            </span>
          ))}
        </div>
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

      <form onSubmit={(e) => void handleSave(e)} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-5">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[#6658FF]" />
          <h3 className="text-base font-bold text-[#0B192C]">Technical Knowledge Passport Editor</h3>
        </div>

        <div>
          <label htmlFor="passport-arch" className="block text-xs font-semibold text-slate-700 mb-1">
            Architecture & Database Overview
          </label>
          <textarea
            id="passport-arch"
            rows={4}
            required
            placeholder="Describe system layers, database schema design, API boundaries, and authentication flow..."
            value={architectureSummary}
            onChange={(e) => setArchitectureSummary(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>

        {/* Main Modules Builder */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">
              Main Modules & Responsibilities ({moduleInventory.length})
            </span>
            <button
              type="button"
              onClick={() =>
                setModuleInventory((prev) => [
                  ...prev,
                  { moduleName: '', responsibility: '', dependencies: [], entryPoints: [] },
                ])
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Module
            </button>
          </div>
          {moduleInventory.map((mod, idx) => (
            <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <input
                  type="text"
                  required
                  placeholder="Module name (e.g. auth-service)"
                  value={mod.moduleName}
                  onChange={(e) =>
                    setModuleInventory((prev) =>
                      prev.map((m, i) => (i === idx ? { ...m, moduleName: e.target.value } : m))
                    )
                  }
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                />
                <button
                  type="button"
                  aria-label={`Remove module ${idx + 1}`}
                  onClick={() => setModuleInventory((prev) => prev.filter((_, i) => i !== idx))}
                  className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <input
                type="text"
                required
                placeholder="Module responsibility"
                value={mod.responsibility}
                onChange={(e) =>
                  setModuleInventory((prev) =>
                    prev.map((m, i) => (i === idx ? { ...m, responsibility: e.target.value } : m))
                  )
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Dependencies (comma-separated)"
                  value={mod.dependencies.join(', ')}
                  onChange={(e) =>
                    setModuleInventory((prev) =>
                      prev.map((m, i) =>
                        i === idx
                          ? {
                              ...m,
                              dependencies: e.target.value
                                .split(',')
                                .map((s) => s.trim())
                                .filter(Boolean),
                            }
                          : m
                      )
                    )
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                />
                <input
                  type="text"
                  placeholder="Entry files (comma-separated)"
                  value={mod.entryPoints.join(', ')}
                  onChange={(e) =>
                    setModuleInventory((prev) =>
                      prev.map((m, i) =>
                        i === idx
                          ? {
                              ...m,
                              entryPoints: e.target.value
                                .split(',')
                                .map((s) => s.trim())
                                .filter(Boolean),
                            }
                          : m
                      )
                    )
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                />
              </div>
            </div>
          ))}
        </div>

        {/* Secret-Safe Environment Variable NAMES */}
        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-3">
          <div className="flex items-start gap-2">
            <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-bold text-amber-950">
                Required Environment Variable NAMES Only (Never Store Values or Secrets)
              </p>
              <p className="text-[11px] text-amber-900">
                Example: <code className="font-mono">PORT</code>, <code className="font-mono">MONGODB_URI</code>,{' '}
                <code className="font-mono">JWT_SECRET</code>. Assignments (`=`), URLs, connection strings, and API keys
                are blocked automatically.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              aria-label="Add environment variable key name"
              placeholder="e.g. MONGODB_URI"
              value={newEnvKey}
              onChange={(e) => setNewEnvKey(e.target.value)}
              className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono"
            />
            <button
              type="button"
              onClick={handleAddEnvKey}
              className="px-3 py-1.5 rounded-lg bg-[#0B192C] text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
            >
              Add Variable Name
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {envVariableKeys.map((key) => (
              <span
                key={key}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-xs font-mono font-semibold text-slate-800"
              >
                {key}
                <button
                  type="button"
                  aria-label={`Remove ${key}`}
                  onClick={() => setEnvVariableKeys((prev) => prev.filter((k) => k !== key))}
                  className="text-rose-600 hover:text-rose-800 cursor-pointer"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        </div>

        {/* Installation Prerequisites */}
        <div>
          <label htmlFor="passport-prereqs" className="block text-xs font-semibold text-slate-700 mb-1">
            Installation Prerequisites (One per line)
          </label>
          <textarea
            id="passport-prereqs"
            rows={2}
            placeholder={'Node.js >= 20\nMongoDB 7+'}
            value={setupPrereqsText}
            onChange={(e) => setSetupPrereqsText(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>

        {/* Run & Verification Commands (Documentation Only) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-[#6658FF]" /> Run Commands (Docs Only)
              </span>
              <button
                type="button"
                onClick={() =>
                  setRunCommands((prev) => [
                    ...prev,
                    { label: '', command: '', workingDirectory: '' },
                  ])
                }
                className="text-xs font-semibold text-[#6658FF] hover:underline cursor-pointer"
              >
                + Add
              </button>
            </div>
            {runCommands.map((cmd, idx) => (
              <div key={idx} className="space-y-1.5 border border-slate-200 rounded-lg p-2 bg-slate-50">
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    required
                    placeholder="Label (e.g. Start backend)"
                    value={cmd.label}
                    onChange={(e) =>
                      setRunCommands((prev) =>
                        prev.map((c, i) => (i === idx ? { ...c, label: e.target.value } : c))
                      )
                    }
                    className="flex-1 px-2 py-1 rounded border border-slate-300 text-xs bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setRunCommands((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-xs text-rose-600 px-1.5 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
                <input
                  type="text"
                  required
                  placeholder="Command (e.g. npm run dev)"
                  value={cmd.command}
                  onChange={(e) =>
                    setRunCommands((prev) =>
                      prev.map((c, i) => (i === idx ? { ...c, command: e.target.value } : c))
                    )
                  }
                  className="w-full px-2 py-1 rounded border border-slate-300 text-xs font-mono bg-white"
                />
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-emerald-600" /> Verification Commands (Docs Only)
              </span>
              <button
                type="button"
                onClick={() =>
                  setVerificationCommands((prev) => [
                    ...prev,
                    { label: '', command: '', expectedOutcome: '' },
                  ])
                }
                className="text-xs font-semibold text-[#6658FF] hover:underline cursor-pointer"
              >
                + Add
              </button>
            </div>
            {verificationCommands.map((cmd, idx) => (
              <div key={idx} className="space-y-1.5 border border-slate-200 rounded-lg p-2 bg-slate-50">
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    required
                    placeholder="Check label"
                    value={cmd.label}
                    onChange={(e) =>
                      setVerificationCommands((prev) =>
                        prev.map((c, i) => (i === idx ? { ...c, label: e.target.value } : c))
                      )
                    }
                    className="flex-1 px-2 py-1 rounded border border-slate-300 text-xs bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setVerificationCommands((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-xs text-rose-600 px-1.5 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
                <input
                  type="text"
                  required
                  placeholder="Command (e.g. npm test)"
                  value={cmd.command}
                  onChange={(e) =>
                    setVerificationCommands((prev) =>
                      prev.map((c, i) => (i === idx ? { ...c, command: e.target.value } : c))
                    )
                  }
                  className="w-full px-2 py-1 rounded border border-slate-300 text-xs font-mono bg-white"
                />
                <input
                  type="text"
                  required
                  placeholder="Expected outcome"
                  value={cmd.expectedOutcome}
                  onChange={(e) =>
                    setVerificationCommands((prev) =>
                      prev.map((c, i) => (i === idx ? { ...c, expectedOutcome: e.target.value } : c))
                    )
                  }
                  className="w-full px-2 py-1 rounded border border-slate-300 text-xs bg-white"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label htmlFor="passport-limits" className="block text-xs font-semibold text-slate-700 mb-1">
              Known Limitations & Troubleshooting (One per line)
            </label>
            <textarea
              id="passport-limits"
              rows={3}
              placeholder="Rate limits reset on server restart; local fallback stores non-persistent data..."
              value={knownLimitationsText}
              onChange={(e) => setKnownLimitationsText(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label htmlFor="passport-roadmap" className="block text-xs font-semibold text-slate-700 mb-1">
              Continuation & Future Roadmap (One per line)
            </label>
            <textarea
              id="passport-roadmap"
              rows={3}
              placeholder="Add MQTT broker adapter; add automated load tests..."
              value={roadmapText}
              onChange={(e) => setRoadmapText(e.target.value)}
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
            <span>Mark Ready for Faculty Review</span>
          </label>
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 rounded-xl bg-[#0B192C] text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            Save Knowledge Passport
          </button>
        </div>
      </form>

      {/* Faculty / Admin Review Section */}
      {isFacultyOrAdmin && passport && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h4 className="text-sm font-bold text-[#0B192C]">Faculty Knowledge Passport Verification</h4>
          <textarea
            rows={2}
            aria-label="Internal faculty remarks for Knowledge Passport"
            placeholder="Optional internal faculty remarks (not exposed to students or public dossier)..."
            value={internalRemarks}
            onChange={(e) => setInternalRemarks(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleFacultyReview('FACULTY_VERIFIED')}
              className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
            >
              Verify Knowledge Passport
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleFacultyReview('CHANGES_REQUESTED')}
              className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 cursor-pointer"
            >
              Request Passport Changes
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
