import React, { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ExternalLink, Layers, Sparkles, Terminal, Users, X } from 'lucide-react'
import type { Project } from '../types/project'

interface ProjectCompareModalProps {
  projects: Project[]
  onClose: () => void
  onRemoveProject: (id: string) => void
}

export const ProjectCompareModal: React.FC<ProjectCompareModalProps> = ({
  projects,
  onClose,
  onRemoveProject,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  if (projects.length === 0) return null

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Compare selected repository projects"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl max-h-[88vh] bg-white rounded-3xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#6658FF]" />
              <span>Side-by-Side Repository Comparison ({projects.length})</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Compare architecture stacks, domain scope, team structure, and live deployments across verified capstones.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close project comparison"
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-auto p-6">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="py-3 px-3 font-bold uppercase tracking-wider text-slate-400 w-40 align-top">
                    Dimension
                  </th>
                  {projects.map((proj) => (
                    <th key={proj.id} className="py-3 px-4 align-top">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          to={`/explore-projects/${proj.id}`}
                          className="text-sm font-bold text-[#4F46E5] hover:underline leading-snug"
                        >
                          {proj.title}
                        </Link>
                        <button
                          type="button"
                          onClick={() => onRemoveProject(proj.id)}
                          aria-label={`Remove ${proj.title} from comparison`}
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-[11px] font-normal text-slate-500 mt-1">
                        {proj.category} · {proj.academicYear}
                      </p>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-3 px-3 font-bold text-slate-600">Department &amp; Status</td>
                  {projects.map((proj) => (
                    <td key={proj.id} className="py-3 px-4 text-slate-700">
                      <p className="font-semibold">{proj.department}</p>
                      <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {proj.approvalStatus}
                      </span>
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="py-3 px-3 font-bold text-slate-600">Problem Statement</td>
                  {projects.map((proj) => (
                    <td key={proj.id} className="py-3 px-4 text-slate-700 leading-relaxed">
                      {proj.problemStatement || proj.description}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="py-3 px-3 font-bold text-slate-600">Proposed Solution</td>
                  {projects.map((proj) => (
                    <td key={proj.id} className="py-3 px-4 text-slate-700 leading-relaxed">
                      {proj.proposedSolution || 'Documented inside detailed capstone dossier.'}
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="py-3 px-3 font-bold text-slate-600">Technology Stack</td>
                  {projects.map((proj) => (
                    <td key={proj.id} className="py-3 px-4">
                      <div className="flex flex-wrap gap-1.5">
                        {proj.technologies.map((tech) => (
                          <span
                            key={tech.name}
                            className="px-2 py-0.5 rounded-md font-mono font-semibold bg-slate-100 text-slate-700 border border-slate-200"
                          >
                            {tech.name}
                          </span>
                        ))}
                      </div>
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="py-3 px-3 font-bold text-slate-600">Guide &amp; Team</td>
                  {projects.map((proj) => (
                    <td key={proj.id} className="py-3 px-4 text-slate-700 space-y-1">
                      <p className="font-semibold">{proj.facultyGuide.name}</p>
                      <p className="text-slate-500 flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" />
                        <span>{proj.teamMembers.length} member(s)</span>
                      </p>
                    </td>
                  ))}
                </tr>

                <tr>
                  <td className="py-3 px-3 font-bold text-slate-600">Community &amp; Links</td>
                  {projects.map((proj) => (
                    <td key={proj.id} className="py-3 px-4 space-y-2">
                      <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Sparkles className="w-3 h-3 text-rose-500" />
                          {proj.likesCount} likes
                        </span>
                        <span>{proj.commentsCount} comments</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {proj.githubUrl && (
                          <a
                            href={proj.githubUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 font-semibold text-slate-700 hover:border-slate-400"
                          >
                            GitHub <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        {proj.liveDemoUrl && (
                          <a
                            href={proj.liveDemoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#6658FF]/10 font-semibold text-[#4F46E5]"
                          >
                            Frontend <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        {proj.backendDeploymentUrl && (
                          <a
                            href={proj.backendDeploymentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 font-semibold text-emerald-800"
                          >
                            <Terminal className="w-3 h-3" />
                            Backend API <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}

export default ProjectCompareModal
