import React from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, ClipboardCheck, ShieldCheck } from 'lucide-react'
import { StatusPill, type StatusTone } from '../../ui/StatePrimitives'
import type {
  ModificationOutcome,
  ProjectVerificationReport,
  ReproductionOutcome,
} from '../../../services/continuityApiService'

interface VerificationReportSectionProps {
  report: ProjectVerificationReport | null
}

function outcomeTone(outcome: ReproductionOutcome | ModificationOutcome): StatusTone {
  if (outcome === 'REPRODUCED' || outcome === 'COMPLETED') return 'success'
  if (outcome === 'PARTIALLY_REPRODUCED' || outcome === 'PARTIAL') return 'warning'
  if (outcome === 'FAILED_REPRODUCTION' || outcome === 'FAILED') return 'danger'
  return 'neutral'
}

export const VerificationReportSection: React.FC<VerificationReportSectionProps> = ({ report }) => {
  if (!report) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
        Consolidated verification report is unavailable for this project right now.
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Factual Verification Report
          </p>
          <h3 className="text-base font-bold text-[#0B192C]">{report.projectTitle}</h3>
          <p className="text-xs text-slate-600">
            Aggregates real backend verification records across evidence, traceability, ADRs, Knowledge Passport,
            understanding, and reproduction history. No estimated percentages are invented.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <StatusPill label={`Readiness: ${report.readinessStatus.replace(/_/g, ' ')}`} tone="info" />
          <StatusPill
            label={`Publication: ${(report.publicationStatus || 'NOT_PUBLISHED').replace(/_/g, ' ')}`}
            tone={report.publicationStatus === 'PUBLISHED' ? 'success' : 'neutral'}
          />
        </div>
      </div>

      {/* Factual Counts Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1">
          <p className="text-xs text-slate-500 font-medium">Evidence Intelligence</p>
          <p className="text-xl font-bold text-[#0B192C] cph-tabular">
            {report.evidenceSummary.verifiedCount}/{report.evidenceSummary.totalRecords}
          </p>
          <p className="text-[11px] text-slate-500">
            Verified records ({report.evidenceSummary.failedCount} failed)
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1">
          <p className="text-xs text-slate-500 font-medium">Traceability Matrix</p>
          <p className="text-xl font-bold text-[#0B192C] cph-tabular">
            {report.traceabilitySummary.verifiedCount}/{report.traceabilitySummary.totalObjectives}
          </p>
          <p className="text-[11px] text-slate-500">
            Faculty verified ({report.traceabilitySummary.gapCount} flagged gap)
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1">
          <p className="text-xs text-slate-500 font-medium">Engineering Decisions</p>
          <p className="text-xl font-bold text-[#0B192C] cph-tabular">
            {report.decisionsSummary.facultyVerifiedCount}/{report.decisionsSummary.totalDecisions}
          </p>
          <p className="text-[11px] text-slate-500">
            Verified ({report.decisionsSummary.publicEligibleVerifiedCount} public-eligible)
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1">
          <p className="text-xs text-slate-500 font-medium">Knowledge Passport</p>
          <p className="text-sm font-bold text-[#0B192C] pt-1">
            {report.passportSummary.signOffStatus.replace(/_/g, ' ')}
          </p>
          <p className="text-[11px] text-slate-500">
            {report.passportSummary.envVariableKeysCount} documented env key names
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1">
          <p className="text-xs text-slate-500 font-medium">Module Understanding</p>
          <p className="text-xl font-bold text-[#0B192C] cph-tabular">
            {report.moduleUnderstandingSummary.demonstratedCount}/
            {report.moduleUnderstandingSummary.visibleRecordsCount}
          </p>
          <p className="text-[11px] text-slate-500">Demonstrated (visible scope)</p>
        </div>
      </div>

      {/* Incomplete / Actionable Blockers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h4 className="text-sm font-bold text-[#0B192C] flex items-center gap-2">
            {report.unresolvedReasons.length === 0 ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-600" />
            )}
            <span>Unresolved Continuity & Verification Items</span>
          </h4>
          {report.unresolvedReasons.length === 0 ? (
            <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl p-3">
              All continuity documentation, traceability objectives, and Knowledge Passport checks currently pass.
            </p>
          ) : (
            <ul className="space-y-2">
              {report.unresolvedReasons.map((reason, idx) => (
                <li
                  key={idx}
                  className="text-xs text-amber-900 bg-amber-50/70 border border-amber-200 rounded-xl px-3 py-2"
                >
                  • {reason}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h4 className="text-sm font-bold text-[#0B192C] flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-[#6658FF]" />
            <span>Documented Known Limitations</span>
          </h4>
          {report.passportSummary.knownLimitations.length === 0 ? (
            <p className="text-xs text-slate-500">No known limitations recorded in the Knowledge Passport yet.</p>
          ) : (
            <ul className="space-y-2">
              {report.passportSummary.knownLimitations.map((lim, idx) => (
                <li
                  key={idx}
                  className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                >
                  • {lim}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Independent Fresh-Team Reproduction Outcomes */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-bold text-[#0B192C] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#6658FF]" />
            <span>Independent Fresh-Team Reproduction History ({report.reproductionOutcomes.length})</span>
          </h4>
          <Link to="/reproductions" className="text-xs font-semibold text-[#6658FF] hover:underline">
            Open Reproduction Challenges &rarr;
          </Link>
        </div>

        {report.reproductionOutcomes.length === 0 ? (
          <p className="text-xs text-slate-500">
            No completed independent reproduction challenges have been verified for this project yet.
          </p>
        ) : (
          <div className="space-y-2.5">
            {report.reproductionOutcomes.map((item) => (
              <div
                key={item.challengeId}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">
                    Challenger Team: {item.challengerTeamName}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    <StatusPill
                      label={`Baseline: ${item.reproductionOutcome.replace(/_/g, ' ')}`}
                      tone={outcomeTone(item.reproductionOutcome)}
                    />
                    <StatusPill
                      label={`Modification: ${item.modificationOutcome.replace(/_/g, ' ')}`}
                      tone={outcomeTone(item.modificationOutcome)}
                    />
                  </div>
                </div>
                {item.honestSummary && <p className="text-xs text-slate-700">{item.honestSummary}</p>}
                {item.verifiedAt && (
                  <p className="text-[11px] text-slate-500">
                    Verified {new Date(item.verifiedAt).toLocaleString()}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
