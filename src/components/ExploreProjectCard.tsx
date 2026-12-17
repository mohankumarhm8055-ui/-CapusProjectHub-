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
  ArrowRight,
  Bookmark,
  Layers,
  Sparkles,
} from 'lucide-react'
import type { Project } from '../types/project'
import { getAvatarFallback, getProjectCoverFallback } from '../utils/visualFallbacks'

interface ExploreProjectCardProps {
  project: Project
  index: number
  isSelectedForCompare?: boolean
  onToggleCompare?: (project: Project) => void
  onToggleBookmark?: (project: Project) => void
}

export const ExploreProjectCard: React.FC<ExploreProjectCardProps> = ({
  project,
  index,
  isSelectedForCompare = false,
  onToggleCompare,
  onToggleBookmark,
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.45,
        delay: (index % 6) * 0.08,
        ease: [0.22, 1, 0.36, 1],
      }}
      className="group relative flex flex-col justify-between cph-card cph-card-hover rounded-xl overflow-hidden"
    >
      <div>
        {/* Project Thumbnail Image Container */}
        <Link
          to={`/explore-projects/${project.id}`}
          className="block relative w-full h-48 sm:h-52 overflow-hidden bg-slate-100 dark:bg-zinc-900 cursor-pointer"
        >
          <img
            src={project.coverImage}
            alt={project.title}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
            loading="lazy"
            onError={(e) => {
              e.currentTarget.onerror = null
              e.currentTarget.src = getProjectCoverFallback(project.title, project.category)
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent" />

          {/* Category Overlay Badge */}
          <div className="absolute top-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md text-[11px] font-semibold text-[#5B4DF5] dark:text-indigo-300 border border-slate-200/70 dark:border-zinc-700/70">
            <Tag className="w-3 h-3" />
            <span>{project.category}</span>
          </div>

          {/* Academic Year Badge */}
          <div className="absolute top-3 right-3 flex items-center gap-1 px-2 py-1 rounded-md bg-slate-950/75 backdrop-blur-md text-[11px] font-mono font-medium text-white">
            <Calendar className="w-3 h-3 text-slate-300" />
            <span>{project.academicYear}</span>
          </div>

          {/* Faculty Approval / Verification Status Pill */}
          <div className="absolute bottom-3 left-3.5 flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/90 backdrop-blur-sm text-[11px] font-bold text-white shadow-xs">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>
              {(project as any).verificationStatus === 'VERIFIED_HISTORICAL'
                ? 'Verified Historical'
                : (project as any).verificationStatus === 'FACULTY_APPROVED' || project.approvalStatus === 'Faculty Approved'
                ? 'Faculty Approved'
                : project.approvalStatus || 'Verified'}
            </span>
          </div>

          {/* Source Status Label */}
          <div className="absolute bottom-3 right-3.5 flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-sm text-[10px] font-mono text-white/90">
            <Sparkles className="w-3 h-3 text-[#6658FF]" />
            <span>
              {(project as any).sourceType === 'ADMIN_IMPORTED_HISTORICAL'
                ? 'Historical Archive'
                : (project as any).sourceType === 'STUDENT_SUBMISSION'
                ? 'Student Capstone'
                : 'Academic Repository'}
            </span>
          </div>
        </Link>

        {/* Content Body */}
        <div className="p-5">
          {/* Title */}
          <Link to={`/explore-projects/${project.id}`}>
            <h3 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-zinc-100 tracking-tight group-hover:text-[#5B4DF5] dark:group-hover:text-[#A59EFF] transition-colors duration-200 line-clamp-1">
              {project.title}
            </h3>
          </Link>

          {/* Short Description */}
          <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-zinc-400 font-normal leading-relaxed line-clamp-2">
            {project.description}
          </p>

          {/* Technology Stack Badges */}
          <div className="mt-3.5 flex flex-wrap gap-1.5">
            {project.technologies.slice(0, 4).map((tech) => (
              <span
                key={tech.name}
                className="px-2 py-0.5 rounded-md text-[11px] font-mono font-medium bg-slate-100 dark:bg-zinc-800/90 text-slate-700 dark:text-zinc-300 border border-slate-200/80 dark:border-zinc-700 transition-colors"
              >
                {tech.name}
              </span>
            ))}
            {project.technologies.length > 4 && (
              <span className="px-2 py-0.5 rounded-md text-[11px] font-mono text-slate-500 dark:text-zinc-400 bg-slate-50 dark:bg-zinc-900 border border-slate-200/60 dark:border-zinc-800">
                +{project.technologies.length - 4} more
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Card Footer: Team members, Likes, Comments, View Details */}
      <div className="px-5 py-3.5 border-t border-slate-100 dark:border-zinc-800/90 flex items-center justify-between bg-slate-50/60 dark:bg-zinc-900/50 mt-auto">
        {/* Overlapping Team Avatars */}
        <div className="flex items-center gap-2">
          <div className="flex -space-x-2 overflow-hidden">
            {project.teamMembers.map((member) => (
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
          <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 flex items-center gap-1 cph-tabular">
            <Users className="w-3 h-3 text-slate-400 dark:text-zinc-500" />
            <span>{project.teamMembers.length}</span>
          </span>
        </div>

        {/* Social stats & Action Buttons */}
        <div className="flex items-center gap-2.5">
          {onToggleCompare && (
            <button
              type="button"
              onClick={() => onToggleCompare(project)}
              title={isSelectedForCompare ? 'Remove from comparison' : 'Select to compare projects'}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                isSelectedForCompare
                  ? 'bg-[#6658FF] text-white border-[#6658FF]'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-[#6658FF]/40 hover:text-[#6658FF]'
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
              title={project.isBookmarked ? 'Remove bookmark' : 'Bookmark project'}
              className={`flex items-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                project.isBookmarked ? 'text-[#6658FF]' : 'text-slate-400 hover:text-[#6658FF]'
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${project.isBookmarked ? 'fill-[#6658FF]' : ''}`} />
            </button>
          ) : project.isBookmarked ? (
            <span
              title="Saved in your bookmarks"
              className="flex items-center gap-1 text-[11px] font-semibold text-[#6658FF]"
            >
              <Bookmark className="w-3.5 h-3.5 fill-[#6658FF]" />
            </span>
          ) : null}
          <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-500">
            <Heart className={`w-3.5 h-3.5 ${project.isLiked ? 'text-rose-500 fill-rose-500' : 'text-rose-500 fill-rose-500/20'}`} />
            <span>{project.likesCount}</span>
          </span>

          <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-500">
            <MessageSquare className="w-3.5 h-3.5 text-blue-500 fill-blue-500/20" />
            <span>{project.commentsCount}</span>
          </span>

          <Link
            to={`/explore-projects/${project.id}`}
            className="inline-flex items-center gap-1 text-xs font-bold text-[#6658FF] group-hover:text-[#4F46E5] group-hover:translate-x-0.5 transition-all"
          >
            <span>View</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </motion.div>
  )
}

export default ExploreProjectCard
