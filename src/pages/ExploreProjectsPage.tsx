import React, { useState, useEffect, useMemo, useRef } from 'react'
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
  RefreshCw,
  AlertTriangle,
  X,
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
  'Deep Learning',
  'NLP',
  'Data Science',
  'Data Analytics',
  'Web Development',
  'Full Stack Development',
  'Cybersecurity',
  'IoT & Embedded Systems',
  'Mobile Application',
] as const

const DEPARTMENTS = [
  'All Departments',
  'Computer Science & Engineering',
  'Information Science & Engineering',
  'Data Science & Artificial Intelligence',
  'Electrical and Electronics Engineering',
  'Electronics and Communication Engineering',
] as const

const ACADEMIC_YEARS = ['All Years', '2026–27', '2025–26', '2024–25', '2023-2024'] as const

const NATURAL_LANGUAGE_SUGGESTIONS = [
  'Projects developed using machine learning',
  'Previous projects related to college attendance',
  'Projects using React and MongoDB',
  'Show projects related to CampusProjectHub',
  'What projects have seniors developed using IoT?',
]

type LoadState = 'initial-loading' | 'loaded' | 'refreshing' | 'error'

export const ExploreProjectsPage: React.FC<ExploreProjectsPageProps> = ({
  onSignInClick,
  onSignUpClick,
}) => {
  // Filters & State
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string>('All Projects')
  const [selectedDepartment, setSelectedDepartment] = useState<string>('All Departments')
  const [selectedYear, setSelectedYear] = useState<string>('All Years')
  const [selectedTechnology, setSelectedTechnology] = useState<string>('')
  const [selectedSourceType, setSelectedSourceType] = useState<string>('All Sources')
  const [approvedOnly, setApprovedOnly] = useState(false)
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false)
  const [sortBy, setSortBy] = useState<'latest' | 'mostLiked' | 'mostDiscussed'>('latest')
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false)

  // Real backend repository state
  const [liveProjects, setLiveProjects] = useState<RepositoryProject[]>([])
  const [isBackendConnected, setIsBackendConnected] = useState<boolean>(false)
  const [hasSettledOnce, setHasSettledOnce] = useState<boolean>(false)
  const [loadState, setLoadState] = useState<LoadState>('initial-loading')
  const [repoError, setRepoError] = useState<string | null>(null)
  const [totalCount, setTotalCount] = useState<number>(0)
  const [currentPage, setCurrentPage] = useState<number>(1)
  const [totalPages, setTotalPages] = useState<number>(1)
  const [retryToken, setRetryToken] = useState<number>(0)
  const [isIdeaModalOpen, setIsIdeaModalOpen] = useState<boolean>(false)
  const [compareProjects, setCompareProjects] = useState<Project[]>([])
  const [compareOpen, setCompareOpen] = useState<boolean>(false)
  const hasSettledRef = useRef<boolean>(false)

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

  // Fetch from real backend repository with honest state transitions and cancellation
  useEffect(() => {
    const controller = new AbortController()
    const debounceMs = hasSettledRef.current && searchQuery.trim().length > 0 ? 220 : 0

    const fetchRepoProjects = async () => {
      setLoadState(hasSettledRef.current ? 'refreshing' : 'initial-loading')
      try {
        const res = await repositoryService.searchProjects({
          query: searchQuery.trim() || undefined,
          department: selectedDepartment !== 'All Departments' ? selectedDepartment : undefined,
          academicYear: selectedYear !== 'All Years' ? selectedYear : undefined,
          technology: selectedTechnology.trim() || undefined,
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
          signal: controller.signal,
        })

        if (controller.signal.aborted) return
        hasSettledRef.current = true
        setHasSettledOnce(true)
        setIsBackendConnected(true)
        setRepoError(null)
        setLiveProjects(res.projects)
        setTotalCount(res.totalCount)
        setTotalPages(res.totalPages)
        setLoadState('loaded')
      } catch (err: any) {
        if (controller.signal.aborted || err?.name === 'AbortError') return
        hasSettledRef.current = true
        setHasSettledOnce(true)
        setIsBackendConnected(false)
        setLiveProjects([])
        setRepoError(
          err?.message || 'Live repository service could not be reached.'
        )
        setLoadState('error')
      }
    }

    const timer = setTimeout(() => {
      void fetchRepoProjects()
    }, debounceMs)

    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [
    searchQuery,
    selectedCategory,
    selectedDepartment,
    selectedYear,
    selectedTechnology,
    selectedSourceType,
    approvedOnly,
    bookmarkedOnly,
    sortBy,
    currentPage,
    retryToken,
  ])

  const isSampleCatalogFallback = hasSettledOnce && !isBackendConnected

  // Map live repository projects or fallback to DEMO_PROJECTS ONLY after backend connection failed
  const displayedProjects: Project[] = useMemo(() => {
    if (!hasSettledOnce) return []
    let mapped: Project[] = []
    if (isBackendConnected) {
      mapped = liveProjects.map((p) => ({
        id: p.id,
        title: p.title,
        subtitle: p.subtitle,
        displayType: p.displayType,
        originType: p.originType,
        visibility: p.visibility,
        externalAttribution: p.externalAttribution,
        slug: p.slug,
        description: p.subtitle || p.abstract || p.problemStatement,
        abstract: p.abstract,
        problemStatement: p.problemStatement,
        objectives: p.objectives || [],
        features: p.features || [],
        expectedOutcomes: p.expectedOutcomes || p.learningOutcomes || [],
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
        technologies: (p.technologyStack || []).map((t) => ({
          name: t.name,
          category: (t.category || 'Technologies & Tools') as any,
        })),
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
        if (
          selectedTechnology.trim() &&
          !p.technologies.some((t) =>
            t.name.toLowerCase().includes(selectedTechnology.trim().toLowerCase())
          )
        ) {
          return false
        }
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
    hasSettledOnce,
    isBackendConnected,
    liveProjects,
    selectedCategory,
    selectedDepartment,
    selectedYear,
    selectedTechnology,
    approvedOnly,
    searchQuery,
    sortBy,
  ])

  const handleResetFilters = () => {
    setSearchQuery('')
    setSelectedCategory('All Projects')
    setSelectedDepartment('All Departments')
    setSelectedYear('All Years')
    setSelectedTechnology('')
    setSelectedSourceType('All Sources')
    setApprovedOnly(false)
    setBookmarkedOnly(false)
    setSortBy('latest')
    setCurrentPage(1)
  }

  const activeAdvancedCount =
    (selectedDepartment !== 'All Departments' ? 1 : 0) +
    (selectedYear !== 'All Years' ? 1 : 0) +
    (selectedTechnology.trim() ? 1 : 0) +
    (selectedSourceType !== 'All Sources' ? 1 : 0) +
    (approvedOnly ? 1 : 0) +
    (bookmarkedOnly ? 1 : 0)

  const hasActiveFilters = Boolean(
    searchQuery.trim() || selectedCategory !== 'All Projects' || activeAdvancedCount > 0
  )

  const selectControlClass =
    'w-full h-10 px-3 bg-slate-50/90 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700/90 rounded-xl text-xs font-medium text-slate-800 dark:text-zinc-100 focus:outline-none focus:border-[#6658FF] dark:focus:border-[#7C70FF] focus:ring-2 focus:ring-[#6658FF]/20 transition-colors cursor-pointer'

  return (
    <div className="min-h-screen bg-[var(--cph-canvas)] text-[var(--cph-text)] antialiased flex flex-col justify-between selection:bg-[#6658FF]/20 selection:text-[#6658FF]">
      <div>
        <Navbar onSignInClick={onSignInClick} onSignUpClick={onSignUpClick} />

        {/* Compact Academic Repository Header */}
        <header className="relative border-b border-[var(--cph-border)] bg-white dark:bg-[#0C0C10]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 sm:gap-6">
              <div className="max-w-2xl space-y-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#6658FF]/10 dark:bg-[#7C70FF]/15 text-[#5B4DF5] dark:text-[#A59EFF] border border-[#6658FF]/20 dark:border-[#7C70FF]/25 text-[11px] font-semibold tracking-wide">
                  <Compass className="w-3.5 h-3.5" />
                  <span>College Project Repository &amp; Discovery</span>
                </div>

                <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-slate-900 dark:text-zinc-50 tracking-tight leading-tight">
                  Discover Verified College Projects.
                </h1>

                <p className="text-sm sm:text-base text-slate-600 dark:text-zinc-400 leading-relaxed">
                  Browse faculty-approved student capstones and historical project archives with natural-language search and similarity analysis.
                </p>
              </div>

              <div className="flex items-center shrink-0">
                <button
                  type="button"
                  onClick={() => setIsIdeaModalOpen(true)}
                  className="inline-flex items-center justify-center gap-2 h-10 px-4 sm:px-5 rounded-xl bg-gradient-to-r from-[#6658FF] to-[#5546EA] hover:from-[#5749F5] hover:to-[#4738DE] text-white text-xs sm:text-sm font-semibold shadow-sm transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6658FF]/50"
                >
                  <Sparkles className="w-4 h-4 text-amber-200 shrink-0" />
                  <span>AI Project Idea Similarity Scanner</span>
                </button>
              </div>
            </div>
          </div>
        </header>

        {/* Main Content Wrapper */}
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-8 space-y-6">
          {/* Unified Search, Category & Filter Toolbar */}
          <section
            aria-label="Project search and filters"
            className="cph-card rounded-2xl p-4 sm:p-5 space-y-4"
          >
            {/* Row 1: Cohesive Search Input + Sort + Filters */}
            <div className="flex flex-col md:flex-row md:items-center gap-3">
              <div className="relative flex-1 min-w-0">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 dark:text-zinc-500 pointer-events-none" />
                <input
                  type="text"
                  aria-label="Search published projects"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value)
                    setCurrentPage(1)
                  }}
                  placeholder="Search by topic, stack, or natural language (e.g. 'Projects using React and MongoDB')..."
                  className="w-full h-10 pl-10 pr-16 text-xs sm:text-sm bg-slate-50/90 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700/90 rounded-xl text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:bg-white dark:focus:bg-zinc-950 focus:border-[#6658FF] dark:focus:border-[#7C70FF] focus:ring-2 focus:ring-[#6658FF]/20 transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('')
                      setCurrentPage(1)
                    }}
                    aria-label="Clear search query"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-100 hover:bg-slate-200/70 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                )}
              </div>

              {/* Sort & Filter Controls */}
              <div className="flex items-center gap-2.5 shrink-0">
                <div className="inline-flex items-center gap-2 h-10 px-3 rounded-xl bg-slate-50/90 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700/90 text-xs">
                  <ArrowUpDown className="w-3.5 h-3.5 text-[#6658FF] dark:text-[#9D94FF] shrink-0" />
                  <span className="hidden sm:inline font-medium text-slate-500 dark:text-zinc-400">
                    Sort:
                  </span>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as any)}
                    aria-label="Sort projects"
                    className="bg-transparent focus:outline-none cursor-pointer font-semibold text-slate-800 dark:text-zinc-100 pr-1"
                  >
                    <option value="latest" className="bg-white dark:bg-zinc-900">Latest</option>
                    <option value="mostLiked" className="bg-white dark:bg-zinc-900">Most Liked</option>
                    <option value="mostDiscussed" className="bg-white dark:bg-zinc-900">Most Discussed</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => setShowAdvancedFilters((prev) => !prev)}
                  aria-expanded={showAdvancedFilters}
                  className={`inline-flex items-center gap-2 h-10 px-3.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer border ${
                    showAdvancedFilters || activeAdvancedCount > 0
                      ? 'bg-[#6658FF]/10 dark:bg-[#7C70FF]/15 text-[#5B4DF5] dark:text-[#A59EFF] border-[#6658FF]/35 dark:border-[#7C70FF]/40'
                      : 'bg-slate-50/90 dark:bg-zinc-900 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-200 border-slate-200 dark:border-zinc-700/90'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Filters</span>
                  {activeAdvancedCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[#6658FF] dark:bg-[#7C70FF] text-white text-[10px] font-bold leading-none cph-tabular">
                      {activeAdvancedCount}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* Row 2: Unclipped Natural Language Suggestion Chips */}
            <div className="flex items-start sm:items-center gap-2 pt-0.5">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 shrink-0 inline-flex items-center gap-1 pt-1 sm:pt-0">
                <Sparkles className="w-3 h-3 text-[#6658FF] dark:text-[#9D94FF]" />
                <span>Try:</span>
              </span>
              <div className="flex flex-nowrap sm:flex-wrap items-center gap-2 overflow-x-auto sm:overflow-visible pb-1 sm:pb-0 cph-thin-scroll min-w-0 flex-1">
                {NATURAL_LANGUAGE_SUGGESTIONS.map((suggestion) => {
                  const isActiveSuggestion = searchQuery.trim() === suggestion
                  return (
                    <button
                      type="button"
                      key={suggestion}
                      onClick={() => {
                        setSearchQuery(suggestion)
                        setCurrentPage(1)
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isActiveSuggestion
                          ? 'bg-[#6658FF]/12 dark:bg-[#7C70FF]/20 text-[#5B4DF5] dark:text-[#A59EFF] border-[#6658FF]/40 dark:border-[#7C70FF]/45'
                          : 'bg-slate-100/80 dark:bg-zinc-800/75 hover:bg-slate-200/70 dark:hover:bg-zinc-800 text-slate-600 dark:text-zinc-300 border-slate-200/90 dark:border-zinc-700/80 hover:border-[#6658FF]/40'
                      }`}
                    >
                      {suggestion}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Row 3: Responsive Category Navigation */}
            <div
              role="tablist"
              aria-label="Project categories"
              className="flex items-center gap-1.5 overflow-x-auto sm:overflow-visible sm:flex-wrap pt-3 pb-1 sm:pb-0 border-t border-slate-100 dark:border-zinc-800/85 cph-thin-scroll"
            >
              {CATEGORIES.map((cat) => {
                const isSelected = selectedCategory === cat
                return (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    key={cat}
                    onClick={() => {
                      setSelectedCategory(cat)
                      setCurrentPage(1)
                    }}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                      isSelected
                        ? 'bg-[#6658FF] dark:bg-[#7C70FF] text-white border-[#6658FF] dark:border-[#7C70FF] shadow-xs'
                        : 'bg-white dark:bg-zinc-900/90 text-slate-600 dark:text-zinc-300 border-slate-200 dark:border-zinc-700/90 hover:border-[#6658FF]/45 dark:hover:border-[#7C70FF]/50 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {cat}
                  </button>
                )
              })}
            </div>

            {/* Advanced Filters Panel */}
            {showAdvancedFilters && (
              <div className="pt-4 border-t border-slate-100 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                <div>
                  <label
                    htmlFor="explore-filter-dept"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1.5"
                  >
                    Department
                  </label>
                  <select
                    id="explore-filter-dept"
                    value={selectedDepartment}
                    onChange={(e) => {
                      setSelectedDepartment(e.target.value)
                      setCurrentPage(1)
                    }}
                    className={selectControlClass}
                  >
                    {DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept} className="bg-white dark:bg-zinc-900">
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="explore-filter-year"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1.5"
                  >
                    Academic Year
                  </label>
                  <select
                    id="explore-filter-year"
                    value={selectedYear}
                    onChange={(e) => {
                      setSelectedYear(e.target.value)
                      setCurrentPage(1)
                    }}
                    className={selectControlClass}
                  >
                    {ACADEMIC_YEARS.map((yr) => (
                      <option key={yr} value={yr} className="bg-white dark:bg-zinc-900">
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="explore-filter-tech"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1.5"
                  >
                    Technology / Tool
                  </label>
                  <input
                    id="explore-filter-tech"
                    type="text"
                    value={selectedTechnology}
                    onChange={(e) => {
                      setSelectedTechnology(e.target.value)
                      setCurrentPage(1)
                    }}
                    placeholder="e.g. React, Python, MongoDB"
                    className={selectControlClass}
                  />
                </div>

                <div>
                  <label
                    htmlFor="explore-filter-source"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1.5"
                  >
                    Repository Source
                  </label>
                  <select
                    id="explore-filter-source"
                    value={selectedSourceType}
                    onChange={(e) => {
                      setSelectedSourceType(e.target.value)
                      setCurrentPage(1)
                    }}
                    className={selectControlClass}
                  >
                    <option value="All Sources" className="bg-white dark:bg-zinc-900">All Sources</option>
                    <option value="Historical Archives" className="bg-white dark:bg-zinc-900">Historical Archives (Admin)</option>
                    <option value="Student Capstones" className="bg-white dark:bg-zinc-900">Student Capstones (Faculty Approved)</option>
                  </select>
                </div>

                <div className="flex flex-col gap-2 justify-end">
                  <label className="flex items-center gap-2.5 h-10 px-3 bg-slate-50/90 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700/90 rounded-xl cursor-pointer hover:bg-slate-100 dark:hover:bg-zinc-800/80 transition-colors">
                    <input
                      type="checkbox"
                      checked={approvedOnly}
                      onChange={(e) => {
                        setApprovedOnly(e.target.checked)
                        setCurrentPage(1)
                      }}
                      className="rounded text-[#6658FF] focus:ring-[#6658FF] w-4 h-4 cursor-pointer"
                    />
                    <span className="font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Faculty Approved Only</span>
                    </span>
                  </label>

                  {authService.getCurrentUser() && (
                    <label className="flex items-center gap-2.5 h-10 px-3 bg-slate-50/90 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700/90 rounded-xl cursor-pointer hover:bg-slate-100 dark:hover:bg-zinc-800/80 transition-colors">
                      <input
                        type="checkbox"
                        checked={bookmarkedOnly}
                        onChange={(e) => {
                          setBookmarkedOnly(e.target.checked)
                          setCurrentPage(1)
                        }}
                        className="rounded text-[#6658FF] focus:ring-[#6658FF] w-4 h-4 cursor-pointer"
                      />
                      <span className="font-semibold text-slate-700 dark:text-zinc-200">
                        Bookmarked by Me
                      </span>
                    </label>
                  )}
                </div>
              </div>
            )}

            {/* Honest Status Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-zinc-400 pt-2 border-t border-slate-100 dark:border-zinc-800/85">
              <div className="flex flex-wrap items-center gap-2">
                {loadState === 'initial-loading' ? (
                  <span className="inline-flex items-center gap-2 text-slate-600 dark:text-zinc-300 font-medium">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#6658FF] dark:text-[#9D94FF]" />
                    <span>Loading verified repository records...</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        isBackendConnected
                          ? 'bg-emerald-500'
                          : 'bg-amber-500'
                      }`}
                    />
                    <span className="font-medium text-slate-700 dark:text-zinc-300 cph-tabular">
                      Showing <strong>{displayedProjects.length}</strong> of{' '}
                      {isBackendConnected ? totalCount : displayedProjects.length}{' '}
                      {isBackendConnected
                        ? 'Published Repository Projects'
                        : 'Sample Preview Projects (Offline Fallback)'}
                    </span>
                    {loadState === 'refreshing' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/50 text-[#5B4DF5] dark:text-[#A59EFF] border border-indigo-200/80 dark:border-indigo-800/70 text-[11px] font-medium">
                        <RefreshCw className="w-3 h-3 animate-spin" />
                        <span>Refreshing</span>
                      </span>
                    )}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3">
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#5B4DF5] dark:text-[#A59EFF] hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset Filters</span>
                  </button>
                )}
              </div>
            </div>

            {repoError && isSampleCatalogFallback && (
              <div
                role="status"
                className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-200 text-xs flex flex-wrap items-center justify-between gap-3"
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>
                    Live repository unavailable ({repoError}). Showing curated offline sample catalog for preview only—not live student submissions.
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setRetryToken((t) => t + 1)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 font-semibold hover:bg-amber-100/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Retry Sync</span>
                </button>
              </div>
            )}
          </section>

          {/* Project Gallery Grid */}
          {loadState === 'initial-loading' ? (
            <div
              aria-label="Loading repository projects"
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6"
            >
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className="cph-card rounded-2xl overflow-hidden animate-pulse"
                >
                  <div className="h-40 sm:h-44 bg-slate-200/70 dark:bg-zinc-800/80" />
                  <div className="p-5 space-y-3">
                    <div className="h-4 bg-slate-200/80 dark:bg-zinc-800 rounded w-1/3" />
                    <div className="h-5 bg-slate-200/80 dark:bg-zinc-800 rounded w-4/5" />
                    <div className="h-3.5 bg-slate-100 dark:bg-zinc-800/70 rounded w-full" />
                    <div className="h-3.5 bg-slate-100 dark:bg-zinc-800/70 rounded w-2/3" />
                  </div>
                </div>
              ))}
            </div>
          ) : displayedProjects.length > 0 ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
                {displayedProjects.map((project, idx) => (
                  <ExploreProjectCard
                    key={project.id}
                    project={project}
                    index={idx}
                    isSampleCatalog={isSampleCatalogFallback}
                    isSelectedForCompare={compareProjects.some((c) => c.id === project.id)}
                    onToggleCompare={handleToggleCompare}
                    onToggleBookmark={isBackendConnected ? (p) => void handleCardBookmark(p) : undefined}
                  />
                ))}
              </div>

              {/* Pagination Controls */}
              {totalPages > 1 && (
                <div className="pt-4 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    aria-label="Previous page"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="p-2.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:opacity-40 transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-mono font-semibold text-slate-600 dark:text-zinc-300 cph-tabular">
                    Page {currentPage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    aria-label="Next page"
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="p-2.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:opacity-40 transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="text-center py-16 px-6 cph-card rounded-2xl max-w-xl mx-auto">
              <div className="w-12 h-12 rounded-xl bg-[#6658FF]/10 dark:bg-[#7C70FF]/15 text-[#6658FF] dark:text-[#A59EFF] flex items-center justify-center mx-auto mb-4">
                <Compass className="w-6 h-6" />
              </div>
              <h3 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-zinc-50">
                No projects matched your criteria
              </h3>
              <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
                {hasActiveFilters
                  ? 'Try loosening your search keywords or testing your concept in the AI Idea Similarity Scanner.'
                  : 'No published repository projects are currently available. Check back once faculty publish completed student capstones.'}
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-[#6658FF] to-[#5546EA] hover:from-[#5749F5] hover:to-[#4738DE] transition-all cursor-pointer shadow-xs"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset All Filters</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsIdeaModalOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-[#5B4DF5] dark:text-[#A59EFF] bg-[#6658FF]/10 dark:bg-[#7C70FF]/15 border border-[#6658FF]/25 dark:border-[#7C70FF]/30 hover:bg-[#6658FF]/15 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Scan Idea Similarity</span>
                </button>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Floating Project Comparison Bar */}
      {compareProjects.length > 0 && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 px-4 py-3 rounded-2xl bg-slate-900 dark:bg-zinc-900 text-white shadow-2xl border border-slate-700 dark:border-zinc-700 flex flex-wrap items-center gap-3 max-w-[calc(100vw-2rem)]">
          <span className="text-xs font-semibold cph-tabular">
            Selected to compare: {compareProjects.length}/3
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCompareOpen(true)}
              className="px-3.5 py-1.5 rounded-xl bg-[#6658FF] hover:bg-[#5346E8] text-xs font-semibold cursor-pointer"
            >
              Compare Side by Side
            </button>
            <button
              type="button"
              onClick={() => setCompareProjects([])}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium cursor-pointer"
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
