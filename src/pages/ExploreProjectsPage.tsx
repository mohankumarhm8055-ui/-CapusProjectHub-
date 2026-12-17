import React, { useState, useEffect, useMemo } from 'react'
import { motion } from 'framer-motion'
import {
  Search,
  SlidersHorizontal,
  Compass,
  RotateCcw,
  ArrowUpDown,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react'
import Navbar from '../components/Navbar'
import Footer from '../components/Footer'
import ExploreProjectCard from '../components/ExploreProjectCard'
import IdeaSimilarityModal from '../components/ai-mentor/IdeaSimilarityModal'
import ProjectCompareModal from '../components/ProjectCompareModal'
import { DEMO_PROJECTS } from '../data/mockProjects'
import { repositoryService, type RepositoryProject } from '../services/repositoryService'
import { authService } from '../services/authService'
import { resolveBackendAssetUrl } from '../services/sessionService'
import { getAvatarFallback, getProjectCoverFallback } from '../utils/visualFallbacks'
import type { Project, ProjectDifficulty } from '../types/project'

interface ExploreProjectsPageProps {
  onSignInClick?: () => void
  onSignUpClick?: () => void
}

const CATEGORIES = [
  'All Projects',
  'Artificial Intelligence',
  'Machine Learning',
  'Web Development',
  'Data Science',
  'Full Stack Development',
] as const

const DEPARTMENTS = [
  'All Departments',
  'Computer Science & Engineering',
  'Information Science & Engineering',
  'Data Science & Artificial Intelligence',
  'Electrical and Electronics Engineering',
  'Electronics and Communication Engineering',
] as const

const ACADEMIC_YEARS = ['All Years', '2025–26', '2024–25', '2023-2024'] as const

const NATURAL_LANGUAGE_SUGGESTIONS = [
  'Projects developed using machine learning',
  'Previous projects related to college attendance',
  'Projects using React and MongoDB',
  'Show projects related to CampusProjectHub',
  'What projects have seniors developed using IoT?',
]

export const ExploreProjectsPage: React.FC<ExploreProjectsPageProps> = ({
  onSignInClick,
  onSignUpClick,
}) => {
  // Filters & State
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string>('All Projects')
  const [selectedDepartment, setSelectedDepartment] = useState<string>('All Departments')
  const [selectedYear, setSelectedYear] = useState<string>('All Years')
  const [selectedSourceType, setSelectedSourceType] = useState<string>('All Sources')
  const [approvedOnly, setApprovedOnly] = useState(false)
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false)
  const [sortBy, setSortBy] = useState<'latest' | 'mostLiked' | 'mostDiscussed'>('latest')
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false)

  // Real backend repository state
  const [liveProjects, setLiveProjects] = useState<RepositoryProject[]>([])
  const [isBackendConnected, setIsBackendConnected] = useState<boolean>(false)
  const [repoNotice, setRepoNotice] = useState<string | null>(null)
  const [totalCount, setTotalCount] = useState<number>(0)
  const [currentPage, setCurrentPage] = useState<number>(1)
  const [totalPages, setTotalPages] = useState<number>(1)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [isIdeaModalOpen, setIsIdeaModalOpen] = useState<boolean>(false)
  const [compareProjects, setCompareProjects] = useState<Project[]>([])
  const [compareOpen, setCompareOpen] = useState<boolean>(false)

  const handleToggleCompare = (project: Project) => {
    setCompareProjects((prev) => {
      if (prev.some((p) => p.id === project.id)) {
        return prev.filter((p) => p.id !== project.id)
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), project]
      }
      return [...prev, project]
    })
  }

  const handleCardBookmark = async (project: Project) => {
    if (!authService.getCurrentUser()) {
      if (onSignInClick) onSignInClick()
      return
    }
    if (!isBackendConnected) return
    try {
      const summary = await repositoryService.toggleBookmark(project.id)
      setLiveProjects((prev) =>
        prev.map((p) =>
          p.id === project.id
            ? {
                ...p,
                isBookmarked: summary.isBookmarked,
                bookmarksCount: summary.bookmarksCount,
                likesCount: summary.likesCount,
                isLiked: summary.isLiked,
              }
            : p
        )
      )
    } catch {
      // Ignore transient toggle failure cleanly
    }
  }

  // Fetch from real backend repository
  useEffect(() => {
    let isCancelled = false
    const fetchRepoProjects = async () => {
      try {
        setIsLoading(true)
        const res = await repositoryService.searchProjects({
          query: searchQuery.trim() || undefined,
          department: selectedDepartment !== 'All Departments' ? selectedDepartment : undefined,
          academicYear: selectedYear !== 'All Years' ? selectedYear : undefined,
          category: selectedCategory !== 'All Projects' ? selectedCategory : undefined,
          sourceType:
            selectedSourceType === 'Historical Archives'
              ? 'ADMIN_IMPORTED_HISTORICAL'
              : selectedSourceType === 'Student Capstones'
              ? 'STUDENT_SUBMISSION'
              : undefined,
          verificationStatus: approvedOnly ? 'FACULTY_APPROVED' : undefined,
          page: currentPage,
          limit: 9,
          naturalLanguage: true,
          sortBy,
          bookmarkedOnly,
        })

        if (!isCancelled) {
          setIsBackendConnected(true)
          setRepoNotice(null)
          setLiveProjects(res.projects)
          setTotalCount(res.totalCount)
          setTotalPages(res.totalPages)
        }
      } catch (err: any) {
        if (!isCancelled) {
          setIsBackendConnected(false)
          setLiveProjects([])
          setRepoNotice(
            err?.message || 'Live repository server unreachable. Showing curated offline sample catalog below.'
          )
        }
      } finally {
        if (!isCancelled) setIsLoading(false)
      }
    }

    const timer = setTimeout(fetchRepoProjects, 250)
    return () => {
      isCancelled = true
      clearTimeout(timer)
    }
  }, [
    searchQuery,
    selectedCategory,
    selectedDepartment,
    selectedYear,
    selectedSourceType,
    approvedOnly,
    bookmarkedOnly,
    sortBy,
    currentPage,
  ])

  // Map live repository projects or fallback to DEMO_PROJECTS ONLY when backend is unavailable
  const displayedProjects: Project[] = useMemo(() => {
    let mapped: Project[] = []
    if (isBackendConnected) {
      mapped = liveProjects.map((p) => ({
        id: p.id,
        title: p.title,
        slug: p.slug,
        description: p.abstract || p.problemStatement,
        abstract: p.abstract,
        problemStatement: p.problemStatement,
        objectives: p.objectives || [],
        proposedSolution: p.proposedSolution || p.solution || '',
        coverImage: p.screenshots?.[0]?.url
          ? resolveBackendAssetUrl(p.screenshots[0].url)
          : getProjectCoverFallback(p.title, p.category || p.department),
        screenshots: (p.screenshots || []).map((s, idx) => ({
          id: String(idx),
          url: resolveBackendAssetUrl(s.url),
          caption: s.caption || '',
        })),
        category: (p.category as any) || p.department || 'Software Engineering',
        department: p.department,
        academicYear: p.academicYear,
        difficulty: 'Intermediate' as ProjectDifficulty,
        status: p.reviewStatus === 'APPROVED' ? 'Completed' : 'Under Review',
        technologies: (p.technologyStack || []).map((t) => ({ name: t.name, category: 'Frontend' as const })),
        requirements: {
          hardware: [],
          software: [],
          languages: [],
          frameworks: [],
          database: [],
          environment: [],
          installation: [],
          prerequisites: [],
        },
        learningOutcomes: p.learningOutcomes || [],
        futureEnhancements: p.futureEnhancements || [],
        challenges: p.challenges || [],
        teamMembers: (p.teamMembers || []).map((m, idx) => ({
          id: m.studentId || String(idx),
          studentId: m.studentId,
          name: m.name,
          profileImage: getAvatarFallback(m.name),
          role: m.role || 'Contributor',
          department: m.department || p.department,
          semester: p.semester || 'Recorded in Dossier',
          responsibilities: [],
          isLeader: m.isLeader || false,
          isAvailableForMentoring: m.isAvailableForMentoring === true,
          showPublicPhone: false,
          showPublicEmail: false,
        })),
        facultyGuide: {
          id: 'faculty-1',
          name: p.facultyGuide?.name || 'Assigned Faculty',
          designation: p.facultyGuide?.designation || 'Faculty Mentor',
          department: p.facultyGuide?.department || p.department,
          profileImage: getAvatarFallback(p.facultyGuide?.name || 'Faculty Guide'),
        },
        approvalStatus:
          p.verificationStatus === 'VERIFIED_HISTORICAL'
            ? 'Faculty Approved'
            : p.verificationStatus === 'FACULTY_APPROVED'
            ? 'Faculty Approved'
            : 'Pending Review',
        likesCount: (p as any).likesCount ?? 0,
        bookmarksCount: (p as any).bookmarksCount ?? 0,
        commentsCount: (p as any).commentsCount ?? 0,
        isLiked: Boolean((p as any).isLiked),
        isBookmarked: Boolean((p as any).isBookmarked),
        githubUrl: p.githubUrl,
        liveDemoUrl: p.demoUrl,
        backendDeploymentUrl: p.backendDeploymentUrl,
        createdAt: p.createdAt || '2025-01-01T00:00:00.000Z',
        sourceType: p.sourceType,
        verificationStatus: p.verificationStatus,
      } as any))
    } else {
      mapped = DEMO_PROJECTS.filter((p) => {
        if (selectedCategory !== 'All Projects' && p.category !== selectedCategory) return false
        if (selectedDepartment !== 'All Departments' && p.department !== selectedDepartment) return false
        if (selectedYear !== 'All Years' && p.academicYear !== selectedYear) return false
        if (approvedOnly && p.approvalStatus !== 'Faculty Approved') return false
        const query = searchQuery.trim().toLowerCase()
        if (query) {
          const matchesTitle = p.title.toLowerCase().includes(query)
          const matchesDesc = p.description.toLowerCase().includes(query)
          const matchesTech = p.technologies.some((t) => t.name.toLowerCase().includes(query))
          if (!matchesTitle && !matchesDesc && !matchesTech) return false
        }
        return true
      })
    }

    if (sortBy === 'mostLiked') {
      return [...mapped].sort((a, b) => (b.likesCount || 0) - (a.likesCount || 0))
    }
    if (sortBy === 'mostDiscussed') {
      return [...mapped].sort((a, b) => (b.commentsCount || 0) - (a.commentsCount || 0))
    }
    return [...mapped].sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    )
  }, [
    isBackendConnected,
    liveProjects,
    selectedCategory,
    selectedDepartment,
    selectedYear,
    approvedOnly,
    searchQuery,
    sortBy,
  ])

  const handleResetFilters = () => {
    setSearchQuery('')
    setSelectedCategory('All Projects')
    setSelectedDepartment('All Departments')
    setSelectedYear('All Years')
    setSelectedSourceType('All Sources')
    setApprovedOnly(false)
    setBookmarkedOnly(false)
    setSortBy('latest')
    setCurrentPage(1)
  }

  const hasActiveFilters =
    searchQuery ||
    selectedCategory !== 'All Projects' ||
    selectedDepartment !== 'All Departments' ||
    selectedYear !== 'All Years' ||
    selectedSourceType !== 'All Sources' ||
    approvedOnly ||
    bookmarkedOnly

  return (
    <div className="min-h-screen bg-[var(--cph-canvas)] text-[var(--cph-text)] antialiased flex flex-col justify-between selection:bg-[#6658FF]/20 selection:text-[#6658FF]">
      <div>
        <Navbar onSignInClick={onSignInClick} onSignUpClick={onSignUpClick} />

        {/* Explore Projects Header Hero */}
        <div className="relative bg-gradient-to-b from-white via-slate-50 to-[#F8FAFC] dark:from-zinc-950 dark:via-zinc-950 dark:to-[#09090B] border-b border-slate-200/80 dark:border-zinc-800 pt-12 pb-16 sm:py-20 overflow-hidden">
          <div className="absolute top-0 right-1/4 w-96 h-96 bg-[#6658FF]/5 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-1/4 w-96 h-96 bg-blue-500/5 rounded-full blur-3xl pointer-events-none" />

          <div className="relative max-w-7xl mx-auto px-5 sm:px-8 lg:px-14 text-center">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1 mb-4 rounded-full bg-[#6658FF]/10 text-[#6658FF] border border-[#6658FF]/20 text-xs font-bold tracking-widest uppercase"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>COLLEGE PROJECT REPOSITORY & INTELLIGENCE</span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.08 }}
              className="text-3xl sm:text-5xl lg:text-6xl font-black text-[#0B192C] tracking-tight leading-tight"
            >
              Discover Verified College Projects.
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.16 }}
              className="mt-4 text-base sm:text-lg text-slate-600 max-w-2xl mx-auto leading-relaxed font-medium"
            >
              Search authorized historical archives and faculty-approved student capstones with AI-powered similarity analysis.
            </motion.p>

            {/* AI Idea Scanner Banner Trigger */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.22 }}
              className="mt-6 flex flex-wrap items-center justify-center gap-3"
            >
              <button
                onClick={() => setIsIdeaModalOpen(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-r from-indigo-600 to-purple-600 text-white text-xs font-bold shadow-md hover:shadow-indigo-500/25 hover:scale-[1.02] transition-all cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>AI Project Idea Similarity Scanner</span>
              </button>
            </motion.div>
          </div>
        </div>

        {/* Discovery & Search Controls */}
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-14 -mt-8 relative z-20">
          <div className="cph-card rounded-xl p-5 sm:p-6 space-y-4">
            {/* Top Search Bar & Sort Selector */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  aria-label="Search published projects"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value)
                    setCurrentPage(1)
                  }}
                  placeholder="Ask in natural language (e.g. 'Projects using React and MongoDB' or 'attendance system')..."
                  className="w-full pl-11 pr-12 py-3 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#6658FF]/40 focus:border-[#6658FF] placeholder:text-slate-400 shadow-xs"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              {/* Action Buttons: Sort & Advanced Filters Toggle */}
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700">
                  <ArrowUpDown className="w-3.5 h-3.5 text-[#6658FF]" />
                  <span className="hidden sm:inline text-slate-400">Sort:</span>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as any)}
                    aria-label="Sort projects"
                    className="bg-transparent focus:outline-none cursor-pointer font-bold text-[#0B192C]"
                  >
                    <option value="latest">Latest</option>
                    <option value="mostLiked">Most Liked</option>
                    <option value="mostDiscussed">Most Discussed</option>
                  </select>
                </div>

                <button
                  onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer border ${
                    showAdvancedFilters || hasActiveFilters
                      ? 'bg-[#6658FF]/10 text-[#6658FF] border-[#6658FF]/30'
                      : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Filters</span>
                  {hasActiveFilters && <span className="w-2 h-2 rounded-full bg-[#6658FF]" />}
                </button>
              </div>
            </div>

            {/* Natural Language Search Chips */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider shrink-0 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-indigo-500" />
                Try:
              </span>
              {NATURAL_LANGUAGE_SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  onClick={() => {
                    setSearchQuery(suggestion)
                    setCurrentPage(1)
                  }}
                  className="px-2.5 py-1 rounded-full text-[11px] bg-slate-100 hover:bg-indigo-50 hover:text-indigo-600 text-slate-600 border border-slate-200/80 transition-colors shrink-0 cursor-pointer"
                >
                  {suggestion}
                </button>
              ))}
            </div>

            {/* Category Filter Pills */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
              {CATEGORIES.map((cat) => {
                const isSelected = selectedCategory === cat
                return (
                  <button
                    key={cat}
                    onClick={() => {
                      setSelectedCategory(cat)
                      setCurrentPage(1)
                    }}
                    className={`text-xs px-3.5 py-1.5 rounded-full font-medium transition-all duration-200 cursor-pointer border ${
                      isSelected
                        ? 'bg-[#6658FF] text-white border-[#6658FF] shadow-xs'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-[#6658FF]/40 hover:bg-slate-50'
                    }`}
                  >
                    {cat}
                  </button>
                )
              })}
            </div>

            {/* Advanced Filters Expandable Drawer */}
            {showAdvancedFilters && (
              <div className="pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                {/* Department Filter */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Department
                  </label>
                  <select
                    value={selectedDepartment}
                    onChange={(e) => {
                      setSelectedDepartment(e.target.value)
                      setCurrentPage(1)
                    }}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#6658FF]"
                  >
                    {DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Academic Year Filter */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Academic Year
                  </label>
                  <select
                    value={selectedYear}
                    onChange={(e) => {
                      setSelectedYear(e.target.value)
                      setCurrentPage(1)
                    }}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#6658FF]"
                  >
                    {ACADEMIC_YEARS.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Source Type Filter */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Repository Source
                  </label>
                  <select
                    value={selectedSourceType}
                    onChange={(e) => {
                      setSelectedSourceType(e.target.value)
                      setCurrentPage(1)
                    }}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#6658FF]"
                  >
                    <option value="All Sources">All Sources</option>
                    <option value="Historical Archives">Historical Archives (Admin)</option>
                    <option value="Student Capstones">Student Capstones (Faculty Approved)</option>
                  </select>
                </div>

                {/* Verification & Bookmarked Toggles */}
                <div className="flex flex-col gap-2 justify-end">
                  <label className="flex items-center gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-100 transition-colors">
                    <input
                      type="checkbox"
                      checked={approvedOnly}
                      onChange={(e) => {
                        setApprovedOnly(e.target.checked)
                        setCurrentPage(1)
                      }}
                      className="rounded text-[#6658FF] focus:ring-[#6658FF] w-4 h-4 cursor-pointer"
                    />
                    <span className="font-semibold text-slate-700 flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                      Faculty Approved Only
                    </span>
                  </label>

                  {authService.getCurrentUser() && (
                    <label className="flex items-center gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-100 transition-colors">
                      <input
                        type="checkbox"
                        checked={bookmarkedOnly}
                        onChange={(e) => {
                          setBookmarkedOnly(e.target.checked)
                          setCurrentPage(1)
                        }}
                        className="rounded text-[#6658FF] focus:ring-[#6658FF] w-4 h-4 cursor-pointer"
                      />
                      <span className="font-semibold text-slate-700">
                        Bookmarked by Me
                      </span>
                    </label>
                  )}
                </div>
              </div>
            )}

            {/* Results Count & Reset row */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-1">
              <span className="flex items-center gap-1.5 font-mono">
                <span className={`w-2 h-2 rounded-full ${isBackendConnected ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                Showing <strong>{displayedProjects.length}</strong> of{' '}
                {isBackendConnected ? totalCount : displayedProjects.length}{' '}
                {isBackendConnected ? 'Live Repository Records' : 'Sample Catalog Records'}
                {isLoading && <span className="text-indigo-600 font-sans ml-2 animate-pulse">Updating...</span>}
              </span>

              {hasActiveFilters && (
                <button
                  onClick={handleResetFilters}
                  className="flex items-center gap-1 text-[#6658FF] hover:underline font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset All Filters</span>
                </button>
              )}
            </div>

            {repoNotice && (
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center justify-between gap-2">
                <span>{repoNotice}</span>
              </div>
            )}
          </div>
        </div>

        {/* Project Gallery Grid */}
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-14 py-12 sm:py-16">
          {isLoading && displayedProjects.length === 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-80 rounded-3xl bg-white border border-slate-200 p-6 animate-pulse space-y-4">
                  <div className="h-36 bg-slate-100 rounded-2xl" />
                  <div className="h-4 bg-slate-100 rounded w-3/4" />
                  <div className="h-3 bg-slate-100 rounded w-full" />
                  <div className="h-3 bg-slate-100 rounded w-2/3" />
                </div>
              ))}
            </div>
          ) : displayedProjects.length > 0 ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
                {displayedProjects.map((project, idx) => (
                  <ExploreProjectCard
                    key={project.id}
                    project={project}
                    index={idx}
                    isSelectedForCompare={compareProjects.some((c) => c.id === project.id)}
                    onToggleCompare={handleToggleCompare}
                    onToggleBookmark={isBackendConnected ? (p) => void handleCardBookmark(p) : undefined}
                  />
                ))}
              </div>

              {/* Pagination Controls */}
              {totalPages > 1 && (
                <div className="mt-12 flex items-center justify-center gap-3">
                  <button
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="p-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-mono font-semibold text-slate-600">
                    Page {currentPage} of {totalPages}
                  </span>
                  <button
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="p-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="text-center py-20 px-4 bg-white rounded-3xl border border-slate-200/80 shadow-xs max-w-xl mx-auto">
              <div className="w-14 h-14 rounded-2xl bg-[#6658FF]/10 text-[#6658FF] flex items-center justify-center mx-auto mb-4">
                <Compass className="w-7 h-7" />
              </div>
              <h3 className="text-xl font-bold text-[#0B192C]">No projects matched your criteria</h3>
              <p className="mt-2 text-xs sm:text-sm text-slate-500 leading-relaxed">
                Try loosening your search terms or testing your idea in the AI Idea Similarity Scanner.
              </p>
              <div className="mt-5 flex items-center justify-center gap-3">
                <button
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold text-white bg-gradient-to-r from-[#2563EB] to-[#6658FF] transition-all cursor-pointer shadow-xs"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset All Filters</span>
                </button>
                <button
                  onClick={() => setIsIdeaModalOpen(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 transition-all cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Scan Idea Similarity</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Floating Project Comparison Bar */}
      {compareProjects.length > 0 && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 px-4 py-3 rounded-2xl bg-[#0B192C] text-white shadow-2xl border border-slate-700 flex flex-wrap items-center gap-3">
          <span className="text-xs font-bold">
            Selected to compare: {compareProjects.length}/3
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCompareOpen(true)}
              className="px-3.5 py-1.5 rounded-xl bg-[#6658FF] hover:bg-[#5346E8] text-xs font-bold cursor-pointer"
            >
              Compare Side by Side
            </button>
            <button
              type="button"
              onClick={() => setCompareProjects([])}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {compareOpen && (
        <ProjectCompareModal
          projects={compareProjects}
          onClose={() => setCompareOpen(false)}
          onRemoveProject={(id) =>
            setCompareProjects((prev) => prev.filter((p) => p.id !== id))
          }
        />
      )}

      {/* AI Idea Similarity Scanner Modal */}
      <IdeaSimilarityModal
        isOpen={isIdeaModalOpen}
        onClose={() => setIsIdeaModalOpen(false)}
        initialTitle={searchQuery}
      />

      <Footer onSignInClick={onSignInClick} onSignUpClick={onSignUpClick} />
    </div>
  )
}

export default ExploreProjectsPage
