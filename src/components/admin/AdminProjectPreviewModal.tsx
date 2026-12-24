import React from 'react'
import { createPortal } from 'react-dom'
import {
  X,
  Globe,
  ExternalLink,
  CheckCircle2,
  Target,
  Sparkles,
  Calendar,
  Building2,
  Lock,
  ShieldCheck,
  Code2,
  Wrench,
  Users,
  GraduationCap,
  GitBranch,
  AlertTriangle,
} from 'lucide-react'
import type { ExternalProjectAttribution } from '../../services/repositoryService'
import { getProjectCoverFallback } from '../../utils/visualFallbacks'
import { RepositoryAssetImage } from '../common/RepositoryAssetImage'

export interface AdminPreviewData {
  title: string
  shortDescription: string
  detailedDescription: string
  category: string
  department: string
  academicYear: string
  displayType?: string
  visibility: 'PUBLIC' | 'AUTHENTICATED_ONLY'
  programmingLanguages: string[]
  technologies: string[]
  objectives: string[]
  features: string[]
  outcomes: string[]
  githubUrl?: string
  liveUrl?: string
  mentorName?: string
  contributors: string[]
  externalAttribution?: Partial<ExternalProjectAttribution>
  thumbnailSrc?: string
  statusLabel: string
}

interface AdminProjectPreviewModalProps {
  isOpen: boolean
  data: AdminPreviewData | null
  onClose: () => void
  onPublishFromPreview?: () => void
  isSaving?: boolean
}

export const AdminProjectPreviewModal: React.FC<AdminProjectPreviewModalProps> = ({
  isOpen,
  data,
  onClose,
  onPublishFromPreview,
  isSaving = false,
}) => {
  if (!isOpen || !data) return null

  const fallbackCover = getProjectCoverFallback(data.title || 'Project Preview', data.category)
  const coverSrc = data.thumbnailSrc || fallbackCover

  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs overflow-y-auto p-4 sm:p-6 flex justify-center items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-preview-heading"
    >
      <div className="bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-2xl max-w-4xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[88vh] my-auto">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-3 bg-slate-50/80 dark:bg-zinc-900/70">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#6658FF]/10 text-[#5B4DF5] dark:text-[#A59EFF] border border-[#6658FF]/25">
              <ShieldCheck className="w-3.5 h-3.5" />
              Repository Preview
            </span>
            <h2
              id="admin-preview-heading"
              className="text-sm sm:text-base font-semibold text-slate-900 dark:text-zinc-100 truncate"
            >
              {data.title || 'Untitled Project'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close project preview"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-slate-200/60 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-6">
          {/* Cover + Primary Info */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5">
              <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-zinc-800 bg-slate-100 dark:bg-zinc-900 aspect-[16/10]">
                <RepositoryAssetImage
                  src={coverSrc}
                  fallbackSrc={fallbackCover}
                  alt={data.title || 'Project Thumbnail'}
                  className="w-full h-full object-cover"
                  loading="eager"
                />
                <span className="absolute top-3 right-3 px-2 py-0.5 rounded-md bg-slate-950/75 text-white text-[11px] font-mono inline-flex items-center gap-1">
                  <Calendar className="w-3 h-3" />
                  {data.academicYear || '2026–27'}
                </span>
                <span className="absolute bottom-3 left-3 px-2.5 py-0.5 rounded-full bg-slate-900/85 text-white text-[11px] font-semibold">
                  {data.statusLabel}
                </span>
                {data.liveUrl && (
                  <span className="absolute bottom-3 right-3 px-2.5 py-0.5 rounded-full bg-sky-600/90 text-white text-[11px] font-semibold inline-flex items-center gap-1">
                    <Globe className="w-3 h-3" />
                    Deployed
                  </span>
                )}
              </div>
            </div>

            <div className="lg:col-span-7 space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="px-2.5 py-0.5 rounded-full font-semibold bg-[#6658FF]/10 text-[#5B4DF5] dark:text-[#A59EFF] border border-[#6658FF]/25">
                  {data.category}
                </span>
                {data.displayType && (
                  <span className="px-2.5 py-0.5 rounded-full font-mono bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-500/30">
                    {data.displayType}
                  </span>
                )}
                {data.externalAttribution?.isExternal && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-semibold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30">
                    <GitBranch className="w-3 h-3" />
                    External / Open-Source
                  </span>
                )}
                {data.externalAttribution?.isExternal && (
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-semibold border ${
                      data.externalAttribution.licenseStatus === 'VERIFIED'
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                        : 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
                    }`}
                  >
                    {data.externalAttribution.licenseStatus === 'VERIFIED' ? (
                      <>
                        <CheckCircle2 className="w-3 h-3" />
                        {data.externalAttribution.licenseName}
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-3 h-3" />
                        License Flagged for Review
                      </>
                    )}
                  </span>
                )}
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-medium border ${
                    data.visibility === 'AUTHENTICATED_ONLY'
                      ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
                      : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                  }`}
                >
                  {data.visibility === 'AUTHENTICATED_ONLY' ? (
                    <>
                      <Lock className="w-3 h-3" />
                      Signed-In Campus Only
                    </>
                  ) : (
                    <>
                      <Globe className="w-3 h-3" />
                      Public Repository
                    </>
                  )}
                </span>
              </div>

              <h3 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-zinc-50 leading-snug">
                {data.title || 'Project Title Preview'}
              </h3>

              <p className="text-sm text-slate-600 dark:text-zinc-300 leading-relaxed">
                {data.shortDescription || 'Short summary appears on explore project cards.'}
              </p>

              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-zinc-400 pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-[#6658FF]" />
                  {data.department}
                </span>
                {data.mentorName && (
                  <span className="inline-flex items-center gap-1.5">
                    <GraduationCap className="w-3.5 h-3.5 text-[#6658FF]" />
                    Mentor: {data.mentorName}
                  </span>
                )}
                {data.contributors.length > 0 && (
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#6658FF]" />
                    {data.contributors.join(', ')}
                  </span>
                )}
              </div>

              {(data.githubUrl || data.liveUrl) && (
                <div className="flex flex-wrap gap-2.5 pt-2">
                  {data.githubUrl && (
                    <a
                      href={data.githubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-slate-800 dark:text-zinc-100 hover:border-slate-400"
                    >
                      <span>GitHub Repository</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {data.liveUrl && (
                    <a
                      href={data.liveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#6658FF] text-xs font-semibold text-white"
                    >
                      <Globe className="w-3.5 h-3.5" />
                      <span>Live Demo</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              )}

              {data.externalAttribution?.isExternal && (
                <div className="rounded-xl border border-indigo-200/90 dark:border-indigo-500/30 bg-indigo-50/60 dark:bg-indigo-500/10 p-3 text-xs text-slate-700 dark:text-zinc-300 space-y-1">
                  <p>
                    <strong className="text-indigo-900 dark:text-indigo-200">Attribution:</strong>{' '}
                    Originally created by {data.externalAttribution.originalAuthor || 'Original Creator'} (not developed by CampusProjectHub).
                  </p>
                  {data.externalAttribution.licenseNotes && (
                    <p className="text-[11px] text-slate-600 dark:text-zinc-400">
                      {data.externalAttribution.licenseNotes}
                    </p>
                  )}
                  {!data.liveUrl && data.externalAttribution.liveDemoNotes && (
                    <p className="text-[11px] text-amber-800 dark:text-amber-300">
                      <strong>Demo Status:</strong> {data.externalAttribution.liveDemoNotes}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Detailed Description */}
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 p-4 sm:p-5 bg-slate-50/70 dark:bg-zinc-900/40 space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              Detailed Project Description
            </h4>
            <div className="space-y-2.5 text-sm text-slate-700 dark:text-zinc-300 leading-relaxed">
              {(data.detailedDescription || 'Detailed overview will appear here.')
                .split(/\n\n+/)
                .map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
            </div>
          </div>

          {/* Languages & Technologies */}
          {(data.programmingLanguages.length > 0 || data.technologies.length > 0) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {data.programmingLanguages.length > 0 && (
                <div className="rounded-xl border border-slate-200 dark:border-zinc-800 p-4 space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
                    <Code2 className="w-3.5 h-3.5 text-[#6658FF]" />
                    Programming Languages
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {data.programmingLanguages.map((lang) => (
                      <span
                        key={lang}
                        className="px-2.5 py-1 rounded-lg text-xs font-mono font-semibold bg-[#6658FF]/10 text-[#5B4DF5] dark:text-[#A59EFF] border border-[#6658FF]/20"
                      >
                        {lang}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {data.technologies.length > 0 && (
                <div className="rounded-xl border border-slate-200 dark:border-zinc-800 p-4 space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
                    <Wrench className="w-3.5 h-3.5 text-[#6658FF]" />
                    Technologies & Tools
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {data.technologies.map((tech) => (
                      <span
                        key={tech}
                        className="px-2.5 py-1 rounded-lg text-xs font-mono font-medium bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 border border-slate-200 dark:border-zinc-700"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Objectives, Key Features & Outcomes */}
          {(data.objectives.length > 0 || data.features.length > 0 || data.outcomes.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {data.objectives.length > 0 && (
                <div className="rounded-xl border border-slate-200 dark:border-zinc-800 p-4 space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
                    <Target className="w-3.5 h-3.5 text-emerald-600" />
                    Objectives
                  </h4>
                  <ul className="space-y-1.5 text-xs text-slate-700 dark:text-zinc-300">
                    {data.objectives.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {data.features.length > 0 && (
                <div className="rounded-xl border border-slate-200 dark:border-zinc-800 p-4 space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#6658FF]" />
                    Key Features
                  </h4>
                  <ul className="space-y-1.5 text-xs text-slate-700 dark:text-zinc-300">
                    {data.features.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#6658FF] shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {data.outcomes.length > 0 && (
                <div className="rounded-xl border border-slate-200 dark:border-zinc-800 p-4 space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-sky-600" />
                    Project Outcomes
                  </h4>
                  <ul className="space-y-1.5 text-xs text-slate-700 dark:text-zinc-300">
                    {data.outcomes.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-sky-500 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-4 border-t border-slate-200 dark:border-zinc-800 flex flex-wrap items-center justify-end gap-2.5 bg-slate-50/80 dark:bg-zinc-900/70">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            Back to Editor
          </button>
          {onPublishFromPreview && (
            <button
              type="button"
              disabled={isSaving}
              onClick={onPublishFromPreview}
              className="px-4 py-2 rounded-xl bg-[#6658FF] hover:bg-[#5346E8] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {isSaving ? 'Publishing...' : 'Publish to Student Repository'}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  )
}

export default AdminProjectPreviewModal
