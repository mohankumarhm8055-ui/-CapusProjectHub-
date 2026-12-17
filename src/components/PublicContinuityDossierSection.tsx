import React from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, CheckCircle2, FileCode2, GitFork, Lock, ShieldCheck, Terminal } from 'lucide-react'
import { StatusPill, type StatusTone } from './ui/StatePrimitives'
import type {
  ModificationOutcome,
  PublicContinuityEnvelope,
  ReproductionOutcome,
} from '../services/continuityApiService'

interface PublicContinuityDossierSectionProps {
  projectId: string
  envelope: PublicContinuityEnvelope
  canAttemptReproduction: boolean
}

function outcomeTone(outcome: ReproductionOutcome | ModificationOutcome): StatusTone {
  if (outcome === 'REPRODUCED' || outcome === 'COMPLETED') return 'success'
  if (outcome === 'PARTIALLY_REPRODUCED' || outcome === 'PARTIAL') return 'warning'
  if (outcome === 'FAILED_REPRODUCTION' || outcome === 'FAILED') return 'danger'
  return 'neutral'
}

export const PublicContinuityDossierSection: React.FC<PublicContinuityDossierSectionProps> = ({
  projectId,
  envelope,
  canAttemptReproduction,
}) => {
  const { dossier, verificationSummary } = envelope

  return (
    <section
      aria-label="Published continuity dossier and reproduction outcomes"
      className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-[0_4px_20px_rgba(0,0,0,0.03)] space-y-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#6658FF]/10 text-[#6658FF] border border-[#6658FF]/20">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Project Continuity Dossier</span>
            </span>
            <StatusPill
              label={`Verified Evidence: ${verificationSummary.verifiedEvidenceCount}/${verificationSummary.totalEvidenceCount}`}
              tone="info"
            />
          </div>
          <h3 className="text-xl font-bold text-[#0B192C]">
            Knowledge Passport, Engineering Decisions &amp; Reproduction History
          </h3>
          <p className="text-xs text-slate-500">
            Sanitized, faculty-verified technical handover details. Student contact information and private internal
            remarks are excluded.
          </p>
        </div>

        {canAttemptReproduction && (
          <Link
            to={`/reproductions?targetProjectId=${encodeURIComponent(projectId)}`}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B192C] text-white text-xs font-bold hover:bg-slate-800 transition-colors shrink-0"
          >
            <GitFork className="w-3.5 h-3.5" />
            <span>Attempt Reproduction</span>
          </Link>
        )}
      </div>

      {/* Faculty-Verified Knowledge Passport Summary */}
      <div className="space-y-4">
        <h4 className="text-sm font-bold text-[#0B192C] flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[#6658FF]" />
          <span>Knowledge Passport Summary</span>
        </h4>

        {!dossier.passportAvailable || !dossier.passport ? (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
            A faculty-verified Knowledge Passport summary has not been finalized for public handover yet.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Architecture Overview
              </p>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                {dossier.passport.architectureSummary}
              </p>
            </div>

            {dossier.passport.moduleInventory.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {dossier.passport.moduleInventory.map((mod, idx) => (
                  <div key={`${mod.moduleName}-${idx}`} className="rounded-xl border border-slate-200 p-3 space-y-1">
                    <p className="text-xs font-bold text-slate-900">{mod.moduleName}</p>
                    <p className="text-xs text-slate-600">{mod.responsibility}</p>
                    {mod.entryPoints.length > 0 && (
                      <p className="text-[11px] font-mono text-slate-500">
                        Entry: {mod.entryPoints.join(', ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {dossier.passport.envVariableKeys.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 space-y-2">
                <p className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-amber-700" />
                  <span>Required Environment Variable Names (Secret-Free)</span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {dossier.passport.envVariableKeys.map((k) => (
                    <span
                      key={k}
                      className="px-2 py-0.5 rounded-md bg-white border border-amber-300 text-[11px] font-mono font-bold text-slate-800"
                    >
                      {k}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {(dossier.passport.runCommands.length > 0 || dossier.passport.verificationCommands.length > 0) && (
              <div className="rounded-2xl bg-slate-900 text-slate-100 p-4 font-mono text-xs space-y-2">
                <div className="flex items-center justify-between text-slate-400 border-b border-slate-800 pb-1.5">
                  <span className="text-[11px] font-bold uppercase">Passport Setup &amp; Test Commands</span>
                  <Terminal className="w-3.5 h-3.5" />
                </div>
                {dossier.passport.runCommands.map((cmd, idx) => (
                  <div key={`run-${idx}`} className="text-slate-200">
                    <span className="text-emerald-400">$</span> {cmd.command}{' '}
                    <span className="text-slate-400"># {cmd.label}</span>
                  </div>
                ))}
                {dossier.passport.verificationCommands.map((cmd, idx) => (
                  <div key={`ver-${idx}`} className="text-sky-200">
                    <span className="text-sky-400">$</span> {cmd.command}{' '}
                    <span className="text-slate-400"># {cmd.expectedOutcome}</span>
                  </div>
                ))}
              </div>
            )}

            {(dossier.passport.knownLimitations.length > 0 ||
              dossier.passport.continuationRoadmap.length > 0) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-slate-200 p-3.5 space-y-1.5">
                  <p className="font-bold text-slate-700">Known Limitations</p>
                  {dossier.passport.knownLimitations.length === 0 ? (
                    <p className="text-slate-500">None specified.</p>
                  ) : (
                    <ul className="space-y-1 text-slate-600">
                      {dossier.passport.knownLimitations.map((l, idx) => (
                        <li key={idx}>• {l}</li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="rounded-xl border border-slate-200 p-3.5 space-y-1.5">
                  <p className="font-bold text-slate-700">Continuation Roadmap</p>
                  {dossier.passport.continuationRoadmap.length === 0 ? (
                    <p className="text-slate-500">None specified.</p>
                  ) : (
                    <ul className="space-y-1 text-slate-600">
                      {dossier.passport.continuationRoadmap.map((r, idx) => (
                        <li key={idx}>• {r}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Faculty-Verified Engineering Decision Summaries */}
      <div className="space-y-3 pt-2 border-t border-slate-100">
        <h4 className="text-sm font-bold text-[#0B192C] flex items-center gap-2">
          <FileCode2 className="w-4 h-4 text-[#6658FF]" />
          <span>Approved Engineering Decisions ({dossier.verifiedDecisions.length})</span>
        </h4>
        {dossier.verifiedDecisions.length === 0 ? (
          <p className="text-xs text-slate-500">
            No public-eligible, faculty-verified engineering decisions recorded yet.
          </p>
        ) : (
          <div className="space-y-3">
            {dossier.verifiedDecisions.map((d) => (
              <div key={d.decisionKey} className="rounded-2xl border border-slate-200 p-4 space-y-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-slate-100 font-mono font-bold text-slate-700">
                    {d.decisionKey}
                  </span>
                  <span className="font-bold text-slate-900 text-sm">{d.title}</span>
                  <StatusPill label="Faculty Verified" tone="success" />
                </div>
                <p className="text-slate-700">
                  <strong>Problem:</strong> {d.problemContext}
                </p>
                <p className="text-slate-700">
                  <strong>Selected Approach:</strong> {d.selectedDecision}
                </p>
                <p className="text-slate-600">
                  <strong>Trade-offs:</strong> {d.tradeOffs}
                </p>
                {d.lessonsLearned && (
                  <p className="text-slate-600">
                    <strong>Lessons:</strong> {d.lessonsLearned}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Independent Fresh-Team Reproduction Outcomes */}
      <div className="space-y-3 pt-2 border-t border-slate-100">
        <h4 className="text-sm font-bold text-[#0B192C] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>Verified Fresh-Team Reproduction Outcomes ({dossier.reproductionOutcomes.length})</span>
        </h4>
        {dossier.reproductionOutcomes.length === 0 ? (
          <p className="text-xs text-slate-500">
            No independent team has completed a verified reproduction challenge on this project yet.
          </p>
        ) : (
          <div className="space-y-3">
            {dossier.reproductionOutcomes.map((rep, idx) => (
              <div
                key={`${rep.challengerTeamName}-${idx}`}
                className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">
                    Challenger Team: {rep.challengerTeamName}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    <StatusPill
                      label={`Baseline: ${rep.reproductionOutcome.replace(/_/g, ' ')}`}
                      tone={outcomeTone(rep.reproductionOutcome)}
                    />
                    <StatusPill
                      label={`Modification: ${rep.modificationOutcome.replace(/_/g, ' ')}`}
                      tone={outcomeTone(rep.modificationOutcome)}
                    />
                  </div>
                </div>
                {rep.honestSummary && <p className="text-slate-700">{rep.honestSummary}</p>}
                {rep.technicalBlockers.length > 0 && (
                  <p className="text-amber-800">
                    <strong>Recorded Blockers:</strong> {rep.technicalBlockers.join(' | ')}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
