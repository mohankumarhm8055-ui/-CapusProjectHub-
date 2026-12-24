import React from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Calendar,
  Tag,
  Users,
  Heart,
  MessageSquare,
  CheckCircle2,
  Clock,
  ArrowRight,
  Bookmark,
  Layers,
  Archive,
  GraduationCap,
  ShieldCheck,
  Lock,
  GitBranch,
  ExternalLink,
  Globe,
  AlertTriangle,
  Code2,
} from 'lucide-react'
import type { Project } from '../types/project'
import { getAvatarFallback, getProjectCoverFallback } from '../utils/visualFallbacks'
import { RepositoryAssetImage } from './common/RepositoryAssetImage'

interface ExploreProjectCardProps {
  project: Project
  index: number
  isSampleCatalog?: boolean
  isSelectedForCompare?: boolean
  onToggleCompare?: (project: Project) => void
  onToggleBookmark?: (project: Project) => void
}

export const ExploreProjectCard: React.FC<ExploreProjectCardProps> = ({
  project,
  index,
  isSampleCatalog = false,
  isSelectedForCompare = false,
  onToggleCompare,
  onToggleBookmark,
}) => {
  const rawVerification = (project as any).verificationStatus
  const isExternal = project.externalAttribution?.isExternal === true
  const isAdminPublished = project.originType === 'ADMIN_PUBLISHED' && !isExternal
  const isVerified =
    isExternal ||
    isAdminPublished ||
    rawVerification === 'VERIFIED_HISTORICAL' ||
    rawVerification === 'FACULTY_APPROVED' ||
    project.approvalStatus === 'Faculty Approved'

  const verificationLabel = isExternal
    ? 'External / Open-Source'
    : isAdminPublished
    ? 'Admin Published'
    : rawVerification === 'VERIFIED_HISTORICAL'
    ? 'Verified Archive'
    : rawVerification === 'FACULTY_APPROVED' || project.approvalStatus === 'Faculty Approved'
    ? 'Faculty Approved'
    : project.approvalStatus || 'Pending Review'

  const sourceLabel = isSampleCatalog
    ? 'Sample Preview'
    : isExternal
    ? 'Open-Source Reference'
    : isAdminPublished
    ? 'Official Release'
    : (project as any).sourceType === 'ADMIN_IMPORTED_HISTORICAL'
    ? 'Historical Archive'
    : (project as any).sourceType === 'STUDENT_SUBMISSION'
    ? 'Student Capstone'
    : 'Academic Repository'

  return (
    <motion.article
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.25,
        delay: Math.min(index, 5) * 0.03,
        ease: [0.16, 1, 0.3, 1],
      }}
      className="group flex flex-col justify-between cph-card cph-card-hover rounded-2xl overflow-hidden"
    >
      <div className="flex flex-col flex-1">
        {/* Compact Project Cover Media */}
        <Link
          to={`/explore-projects/${project.id}`}
          className="block relative w-full h-40 sm:h-44 overflow-hidden bg-slate-100 dark:bg-zinc-900 cursor-pointer"
        >
          <RepositoryAssetImage
            src={project.coverImage}
            fallbackSrc={getProjectCoverFallback(project.title, project.category)}
            alt={project.title}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
            loading="lazy"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/15 to-transparent" />

          {/* Academic Year Pill */}
          <div className="absolute top-3 right-3 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-950/75 backdrop-blur-md border border-white/10 text-[11px] font-mono font-medium text-white">
            <Calendar className="w-3 h-3 text-slate-300" />
            <span>{project.academicYear}</span>
          </div>

          {/* Honest Verification Badge */}
          <div
            className={`absolute bottom-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full backdrop-blur-sm text-[11px] font-semibold shadow-xs ${
              isSampleCatalog
                ? 'bg-amber-500/90 text-white'
                : isExternal
                ? 'bg-indigo-600/90 text-white border border-indigo-300/30'
                : isVerified
                ? 'bg-emerald-600/90 text-white'
                : 'bg-slate-800/90 text-slate-100 border border-white/15'
            }`}
          >
            {isExternal ? (
              <GitBranch className="w-3 h-3 shrink-0" />
            ) : isVerified ? (
              <CheckCircle2 className="w-3 h-3 shrink-0" />
            ) : (
              <Clock className="w-3 h-3 shrink-0" />
            )}
            <span>{isSampleCatalog ? 'Sample Catalog' : verificationLabel}</span>
          </div>
        </Link>

        {/* Card Content Body */}
        <div className="p-4 sm:p-5 flex-1 flex flex-col">
          {/* Structured Category & Source Meta Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#6658FF]/10 dark:bg-[#7C70FF]/15 text-[#5B4DF5] dark:text-[#A59EFF] border border-[#6658FF]/20 dark:border-[#7C70FF]/25 text-[11px] font-semibold truncate max-w-[65%]">
              <Tag className="w-3 h-3 shrink-0" />
              <span className="truncate">{project.category}</span>
            </span>

            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-zinc-400 shrink-0">
              {project.visibility === 'AUTHENTICATED_ONLY' && (
                <span
                  title="Visible to authenticated campus users"
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/30 text-[10px] font-semibold"
                >
                  <Lock className="w-2.5 h-2.5" />
                  <span>Campus Only</span>
                </span>
              )}
              {isExternal ? (
                <GitBranch className="w-3 h-3 text-indigo-500 dark:text-indigo-400" />
              ) : isAdminPublished ? (
                <ShieldCheck className="w-3 h-3 text-[#6658FF] dark:text-[#9D95FF]" />
              ) : (project as any).sourceType === 'ADMIN_IMPORTED_HISTORICAL' ? (
                <Archive className="w-3 h-3 text-slate-400 dark:text-zinc-500" />
              ) : (
                <GraduationCap className="w-3 h-3 text-slate-400 dark:text-zinc-500" />
              )}
              <span>{sourceLabel}</span>
            </span>
          </div>

          {/* Title & Attribution/Department */}
          <Link to={`/explore-projects/${project.id}`} className="block">
            <h3 className="text-base font-semibold text-slate-900 dark:text-zinc-50 tracking-tight leading-snug group-hover:text-[#5B4DF5] dark:group-hover:text-[#A59EFF] transition-colors line-clamp-2">
              {project.title}
            </h3>
          </Link>

          <p className="mt-1 text-[11px] font-medium text-slate-500 dark:text-zinc-400 truncate">
            {isExternal && project.externalAttribution
              ? `By ${project.externalAttribution.originalAuthor}${
                  project.externalAttribution.originalAuthorHandle
                    ? ` (@${project.externalAttribution.originalAuthorHandle.replace(/^@/, '')})`
                    : ''
                } · Not by CampusProjectHub`
              : project.department}
          </p>

          {isExternal && project.externalAttribution && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {project.externalAttribution.licenseStatus === 'VERIFIED' ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 text-[10px] font-semibold">
                  <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />
                  <span>{project.externalAttribution.licenseName}</span>
                </span>
              ) : (
                <span
                  title={project.externalAttribution.licenseNotes || 'License unverified — flagged for review'}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 text-[10px] font-semibold"
                >
                  <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                  <span>License Review Required</span>
                </span>
              )}
            </div>
          )}

          {/* Short Description */}
          <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-zinc-400 font-normal leading-relaxed line-clamp-2">
            {project.description}
          </p>

          {/* Technology Stack Badges */}
          {project.technologies.length > 0 && (
            <div className="mt-auto pt-3.5 flex flex-wrap gap-1.5">
              {project.technologies.slice(0, 4).map((tech) => (
                <span
                  key={tech.name}
                  className="px-2 py-0.5 rounded-md text-[11px] font-mono font-medium bg-slate-100 dark:bg-zinc-800/90 text-slate-700 dark:text-zinc-300 border border-slate-200/80 dark:border-zinc-700/80"
                >
                  {tech.name}
                </span>
              ))}
              {project.technologies.length > 4 && (
                <span className="px-2 py-0.5 rounded-md text-[11px] font-mono text-slate-500 dark:text-zinc-400 bg-slate-50 dark:bg-zinc-900 border border-slate-200/70 dark:border-zinc-800">
                  +{project.technologies.length - 4}
                </span>
              )}
            </div>
          )}

          {/* Separate GitHub Repository & Live Demo Buttons */}
          {(project.githubUrl || project.liveDemoUrl || (isExternal && project.externalAttribution?.liveDemoStatus === 'UNAVAILABLE')) && (
            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-zinc-800/80 flex flex-wrap items-center gap-2">
              {project.githubUrl && (
                <a
                  href={project.githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 hover:border-[#6658FF]/50 hover:text-[#5B4DF5] dark:hover:text-[#A59EFF] transition-colors"
                >
                  <Code2 className="w-3 h-3 shrink-0" />
                  <span>GitHub Repository</span>
                  <ExternalLink className="w-2.5 h-2.5 opacity-65 shrink-0" />
                </a>
              )}
              {project.liveDemoUrl ? (
                <a
                  href={project.liveDemoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#6658FF]/10 dark:bg-[#7C70FF]/20 border border-[#6658FF]/25 dark:border-[#7C70FF]/30 text-[11px] font-semibold text-[#5B4DF5] dark:text-[#B8B2FF] hover:bg-[#6658FF]/15 transition-colors"
                >
                  <Globe className="w-3 h-3 shrink-0" />
                  <span>Live Demo</span>
                  <ExternalLink className="w-2.5 h-2.5 opacity-75 shrink-0" />
                </a>
              ) : isExternal ? (
                <span
                  title={project.externalAttribution?.liveDemoNotes || 'Live demo unavailable'}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-zinc-800/80 border border-slate-200/80 dark:border-zinc-700/70 text-[11px] font-medium text-slate-500 dark:text-zinc-400"
                >
                  <Globe className="w-3 h-3 opacity-55 shrink-0" />
                  <span>Demo Unavailable</span>
                </span>
              ) : null}
            </div>
          )}
        </div>
      </div>

      {/* Card Footer */}
      <div className="px-4 sm:px-5 py-3 border-t border-slate-100 dark:border-zinc-800/90 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-zinc-900/55">
        {/* Team Avatars */}
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex -space-x-2 overflow-hidden shrink-0">
            {project.teamMembers.slice(0, 4).map((member) => (
              <img
                key={member.id}
                src={member.profileImage}
                alt={member.name}
                title={`${member.name} (${member.role})`}
                className="inline-block h-6 w-6 rounded-full ring-2 ring-white dark:ring-zinc-900 object-cover"
                onError={(e) => {
                  e.currentTarget.onerror = null
                  e.currentTarget.src = getAvatarFallback(member.name)
                }}
              />
            ))}
          </div>
          <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 inline-flex items-center gap-1 cph-tabular shrink-0">
            <Users className="w-3 h-3 text-slate-400 dark:text-zinc-500" />
            <span>{project.teamMembers.length}</span>
          </span>
        </div>

        {/* Actions & Actual Engagement Stats */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {onToggleCompare && (
            <button
              type="button"
              onClick={() => onToggleCompare(project)}
              title={isSelectedForCompare ? 'Remove from comparison' : 'Select to compare projects'}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                isSelectedForCompare
                  ? 'bg-[#6658FF] dark:bg-[#7C70FF] text-white border-[#6658FF] dark:border-[#7C70FF]'
                  : 'bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-300 border-slate-200 dark:border-zinc-700 hover:border-[#6658FF]/45 dark:hover:border-[#7C70FF]/55 hover:text-[#6658FF] dark:hover:text-[#A59EFF]'
              }`}
            >
              <Layers className="w-3 h-3" />
              <span>{isSelectedForCompare ? 'Compared' : 'Compare'}</span>
            </button>
          )}
          {onToggleBookmark ? (
            <button
              type="button"
              onClick={() => onToggleBookmark(project)}
              aria-label={project.isBookmarked ? 'Remove bookmark' : 'Bookmark project'}
              title={project.isBookmarked ? 'Remove bookmark' : 'Bookmark project'}
              className={`flex items-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                project.isBookmarked
                  ? 'text-[#6658FF] dark:text-[#9D94FF]'
                  : 'text-slate-400 dark:text-zinc-500 hover:text-[#6658FF] dark:hover:text-[#9D94FF]'
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${project.isBookmarked ? 'fill-current' : ''}`} />
            </button>
          ) : project.isBookmarked ? (
            <span
              title="Saved in your bookmarks"
              className="flex items-center gap-1 text-[11px] font-semibold text-[#6658FF] dark:text-[#9D94FF]"
            >
              <Bookmark className="w-3.5 h-3.5 fill-current" />
            </span>
          ) : null}

          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-zinc-400 cph-tabular">
            <Heart
              className={`w-3.5 h-3.5 ${
                project.isLiked
                  ? 'text-rose-500 fill-rose-500'
                  : 'text-rose-500/80 fill-rose-500/15'
              }`}
            />
            <span>{project.likesCount}</span>
          </span>

          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-zinc-400 cph-tabular">
            <MessageSquare className="w-3.5 h-3.5 text-sky-500/80 fill-sky-500/15" />
            <span>{project.commentsCount}</span>
          </span>

          <Link
            to={`/explore-projects/${project.id}`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#5B4DF5] dark:text-[#9D94FF] hover:text-[#4338CA] dark:hover:text-[#C4BEFF] group-hover:translate-x-0.5 transition-all"
          >
            <span>View</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </motion.article>
  )
}

export default ExploreProjectCard
