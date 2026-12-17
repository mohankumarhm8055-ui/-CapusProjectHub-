import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  Award,
  Bell,
  Bot,
  Calendar,
  CheckSquare,
  ChevronRight,
  Compass,
  FileSpreadsheet,
  FolderGit2,
  FolderKanban,
  GitFork,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react'
import BrandLogo from '../BrandLogo'
import AuthButtons from '../AuthButtons'
import { NotificationBell } from '../notifications/NotificationBell'
import { MyConnectionsModal } from '../connections/MyConnectionsModal'
import { ThemeSwitcher } from '../ui/ThemeSwitcher'
import { authService } from '../../services/authService'
import type { AuthenticatedUser } from '../../services/sessionService'

interface NavLinkItem {
  label: string
  to: string
  icon: React.ReactNode
  description: string
  matchPrefixes?: string[]
}

interface NavGroup {
  title: string
  items: NavLinkItem[]
}

interface AppShellProps {
  children: React.ReactNode
  maxWidthClass?: string
  noPadding?: boolean
}

const SIDEBAR_STORAGE_KEY = 'cph_sidebar_collapsed'

export const AppShell: React.FC<AppShellProps> = ({
  children,
  maxWidthClass = 'max-w-7xl',
  noPadding = false,
}) => {
  const location = useLocation()
  const navigate = useNavigate()
  const [user, setUser] = useState<AuthenticatedUser | null>(() => authService.getCurrentUser())
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true'
    } catch {
      return false
    }
  })
  const [mobileOpenForPath, setMobileOpenForPath] = useState<string | null>(null)
  const [commandOpenForPath, setCommandOpenForPath] = useState<string | null>(null)
  const [commandQuery, setCommandQuery] = useState('')
  const [connectionsModalOpen, setConnectionsModalOpen] = useState(false)
  const commandInputRef = useRef<HTMLInputElement | null>(null)

  const mobileOpen = mobileOpenForPath === location.pathname
  const commandOpen = commandOpenForPath === location.pathname
  const openMobile = () => setMobileOpenForPath(location.pathname)
  const closeMobile = () => setMobileOpenForPath(null)
  const openCommand = () => {
    setCommandQuery('')
    setCommandOpenForPath(location.pathname)
  }
  const closeCommand = () => setCommandOpenForPath(null)

  useEffect(() => {
    const syncAuth = () => setUser(authService.getCurrentUser())
    window.addEventListener('cph:auth-changed', syncAuth)
    return () => window.removeEventListener('cph:auth-changed', syncAuth)
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed))
    } catch {
      // Ignore storage quota errors
    }
  }, [collapsed])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setCommandQuery('')
        setCommandOpenForPath((prev) =>
          prev === location.pathname ? null : location.pathname
        )
      } else if (event.key === 'Escape') {
        setMobileOpenForPath(null)
        setCommandOpenForPath(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [location.pathname])

  useEffect(() => {
    if (commandOpen) {
      setTimeout(() => commandInputRef.current?.focus(), 20)
    }
  }, [commandOpen])

  const isFacultyOrAdmin = user?.role === 'faculty' || user?.role === 'admin'
  const isAdmin = user?.role === 'admin'

  const navGroups: NavGroup[] = useMemo(
    () => [
      {
        title: 'Overview',
        items: [
          {
            label: 'Dashboard',
            to: '/dashboard',
            icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
            description: 'Role overview, blockers & next steps',
          },
          {
            label: 'Explore Projects',
            to: '/explore-projects',
            icon: <Compass className="w-4 h-4 shrink-0" />,
            description: 'Published institutional project repository',
          },
          {
            label: 'AI Mentor',
            to: '/ai-mentor',
            icon: <Bot className="w-4 h-4 shrink-0" />,
            description: 'Idea validation, milestones & duplicate check',
            matchPrefixes: ['/ai-mentor'],
          },
        ],
      },
      {
        title: 'Project Lifecycle',
        items: [
          {
            label: 'Projects & Teams',
            to: '/project-registration',
            icon: <FolderGit2 className="w-4 h-4 shrink-0" />,
            description: 'Proposals, 4-member teams & invitations',
          },
          {
            label: 'Workspace',
            to: '/workspace',
            icon: <FolderKanban className="w-4 h-4 shrink-0" />,
            description: 'Tasks board, milestones, discussions & project continuity',
            matchPrefixes: ['/workspace'],
          },
          {
            label: 'Reproduction Challenges',
            to: '/reproductions',
            icon: <GitFork className="w-4 h-4 shrink-0" />,
            description: 'Independent team reproduction & verification supervision',
            matchPrefixes: ['/reproductions'],
          },
          {
            label: 'Schedule',
            to: '/academic-schedule',
            icon: <Calendar className="w-4 h-4 shrink-0" />,
            description: 'Stage cadence & cohort dates',
          },
          {
            label: 'Activities',
            to: '/activity-tracker',
            icon: <CheckSquare className="w-4 h-4 shrink-0" />,
            description: 'Stage evidence uploads & guide feedback',
            matchPrefixes: ['/activity-tracker'],
          },
          {
            label: 'Weekly Reports',
            to: '/weekly-reports',
            icon: <FileSpreadsheet className="w-4 h-4 shrink-0" />,
            description: 'Weekly logs & faculty progress feedback',
            matchPrefixes: ['/weekly-reports'],
          },
        ],
      },
      {
        title: 'Review & Delivery',
        items: [
          ...(isFacultyOrAdmin
            ? [
                {
                  label: 'Faculty Review',
                  to: '/faculty-review',
                  icon: <Sparkles className="w-4 h-4 shrink-0" />,
                  description: 'Approve proposals, guides & stage evidence',
                  matchPrefixes: ['/faculty-review'],
                },
              ]
            : []),
          {
            label: isFacultyOrAdmin ? 'Final Reviews' : 'Final Submission',
            to: isFacultyOrAdmin ? '/faculty-final-review' : '/final-completion',
            icon: <Award className="w-4 h-4 shrink-0" />,
            description: 'Deployment links, final approval & publication',
            matchPrefixes: ['/final-completion', '/faculty-final-review'],
          },
          {
            label: 'Notifications',
            to: '/notifications',
            icon: <Bell className="w-4 h-4 shrink-0" />,
            description: 'Review alerts & team invitations',
          },
          {
            label: 'Mentors & Profile',
            to: '/network',
            icon: <UserCheck className="w-4 h-4 shrink-0" />,
            description: 'Mentor directory, chats & mentoring profile',
          },
        ],
      },
      ...(isAdmin
        ? [
            {
              title: 'Administration',
              items: [
                {
                  label: 'Admin Portal',
                  to: '/admin',
                  icon: <ShieldCheck className="w-4 h-4 shrink-0" />,
                  description: 'Guide allocation, users & audit oversight',
                },
              ],
            },
          ]
        : []),
    ],
    [isAdmin, isFacultyOrAdmin]
  )

  const allNavItems = useMemo(() => navGroups.flatMap((g) => g.items), [navGroups])

  const isActiveRoute = (item: NavLinkItem) => {
    if (location.pathname === item.to) return true
    if (item.matchPrefixes) {
      return item.matchPrefixes.some((prefix) => location.pathname.startsWith(prefix))
    }
    return item.to !== '/' && location.pathname.startsWith(item.to)
  }

  const activeNavItem =
    allNavItems.find((item) => isActiveRoute(item)) || {
      label: 'CampusProjectHub',
      to: '/dashboard',
    }

  const filteredCommandItems = useMemo(() => {
    const q = commandQuery.trim().toLowerCase()
    if (!q) return allNavItems
    return allNavItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) || item.description.toLowerCase().includes(q)
    )
  }, [allNavItems, commandQuery])

  const handleOpenMentorship = () => {
    if (!authService.getCurrentUser()) {
      navigate('/signin', { state: { from: location.pathname } })
      return
    }
    closeMobile()
    setConnectionsModalOpen(true)
  }

  const handleCommandSelect = (to: string) => {
    closeCommand()
    navigate(to)
  }

  const renderSidebarNav = (isMobileDrawer = false) => {
    const isNarrow = collapsed && !isMobileDrawer
    return (
      <div className="flex flex-col h-full">
        {/* Sidebar Brand Header */}
        <div
          className={`h-14 shrink-0 flex items-center border-b border-slate-200/80 dark:border-zinc-800/90 ${
            isNarrow ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <Link
            to="/"
            className="flex items-center gap-2.5 min-w-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6658FF]/40 rounded-lg"
            aria-label="CampusProjectHub Home"
          >
            {isNarrow ? (
              <span className="w-8 h-8 rounded-lg bg-[#6658FF] text-white font-mono font-semibold text-xs flex items-center justify-center">
                CP
              </span>
            ) : (
              <BrandLogo />
            )}
          </Link>

          {isMobileDrawer && (
            <button
              type="button"
              onClick={closeMobile}
              aria-label="Close navigation drawer"
              className="p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Grouped Navigation */}
        <nav
          aria-label="Workspace navigation"
          className="flex-1 overflow-y-auto cph-thin-scroll px-2.5 py-4 space-y-5"
        >
          {navGroups.map((group) => (
            <div key={group.title} className="space-y-1">
              {!isNarrow && (
                <p className="px-2.5 text-[11px] font-medium tracking-wide text-slate-400 dark:text-zinc-500">
                  {group.title}
                </p>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const active = isActiveRoute(item)
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      title={isNarrow ? item.label : undefined}
                      aria-current={active ? 'page' : undefined}
                      className={`group flex items-center gap-2.5 rounded-lg text-[13px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6658FF]/40 ${
                        isNarrow ? 'justify-center px-2 py-2' : 'px-2.5 py-1.5'
                      } ${
                        active
                          ? 'bg-indigo-50/90 dark:bg-indigo-500/12 text-[#5B4DF5] dark:text-[#A59EFF] font-medium shadow-[inset_0_0_0_1px_rgba(99,102,241,0.18)] dark:shadow-[inset_0_0_0_1px_rgba(129,140,248,0.22)]'
                          : 'text-slate-600 dark:text-zinc-400 font-medium hover:text-slate-950 dark:hover:text-zinc-100 hover:bg-slate-100/80 dark:hover:bg-zinc-900'
                      }`}
                    >
                      <span
                        className={
                          active
                            ? 'text-[#6658FF] dark:text-[#8E83FF]'
                            : 'text-slate-400 dark:text-zinc-500 group-hover:text-slate-700 dark:group-hover:text-zinc-200 transition-colors'
                        }
                      >
                        {item.icon}
                      </span>
                      {!isNarrow && <span className="truncate">{item.label}</span>}
                    </Link>
                  )
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Sidebar Bottom Utilities */}
        <div className="p-2.5 border-t border-slate-200/80 dark:border-zinc-800/90 space-y-1.5 shrink-0">
          {isMobileDrawer && (
            <div className="flex items-center justify-between gap-2 px-2 py-1.5">
              <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">Theme</span>
              <ThemeSwitcher compact />
            </div>
          )}

          <button
            type="button"
            onClick={handleOpenMentorship}
            title={isNarrow ? 'Mentorship & Connections' : undefined}
            className={`w-full flex items-center gap-2.5 rounded-lg text-[13px] font-medium text-slate-600 dark:text-zinc-300 hover:text-[#5B4DF5] dark:hover:text-[#A59EFF] hover:bg-slate-100/80 dark:hover:bg-zinc-900 transition-colors cursor-pointer ${
              isNarrow ? 'justify-center px-2 py-2' : 'px-2.5 py-1.5'
            }`}
          >
            <UserCheck className="w-4 h-4 text-[#6658FF] dark:text-[#8E83FF] shrink-0" />
            {!isNarrow && <span className="truncate">Mentorship &amp; Contacts</span>}
          </button>

          {!isMobileDrawer && (
            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className={`w-full flex items-center gap-2.5 rounded-lg text-xs font-medium text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-100 hover:bg-slate-100/80 dark:hover:bg-zinc-900 transition-colors cursor-pointer ${
                isNarrow ? 'justify-center px-2 py-2' : 'px-2.5 py-1.5'
              }`}
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4 shrink-0" />
              ) : (
                <>
                  <PanelLeftClose className="w-4 h-4 shrink-0" />
                  <span className="truncate">Collapse sidebar</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[var(--cph-canvas)] text-[var(--cph-text)] flex">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-3.5 focus:py-2 focus:rounded-lg focus:bg-[#6658FF] focus:text-white focus:text-xs focus:font-semibold focus:shadow-lg"
      >
        Skip to content
      </a>

      {/* Desktop Left Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-white dark:bg-zinc-950 border-r border-slate-200/90 dark:border-zinc-800/90 sticky top-0 h-screen transition-[width] duration-200 z-30 ${
          collapsed ? 'w-[68px]' : 'w-[238px]'
        }`}
      >
        {renderSidebarNav(false)}
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-950/40 dark:bg-black/65 backdrop-blur-2xs"
            onClick={closeMobile}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] bg-white dark:bg-zinc-950 h-full border-r border-slate-200 dark:border-zinc-800 shadow-2xl z-10 flex flex-col">
            {renderSidebarNav(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Top Workspace Header */}
        <header className="sticky top-0 z-20 h-14 bg-white/85 dark:bg-zinc-950/85 backdrop-blur-md border-b border-slate-200/80 dark:border-zinc-800/90 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={openMobile}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-1.5 rounded-lg text-slate-600 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-1.5 text-xs sm:text-sm min-w-0">
              <Link
                to="/dashboard"
                className="hidden sm:inline font-medium text-slate-400 dark:text-zinc-500 hover:text-slate-700 dark:hover:text-zinc-200 transition-colors"
              >
                Workspace
              </Link>
              <ChevronRight className="hidden sm:inline w-3.5 h-3.5 text-slate-300 dark:text-zinc-700 shrink-0" />
              <span className="font-semibold text-slate-900 dark:text-zinc-100 truncate">
                {activeNavItem.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Quick Navigation Command Palette Button */}
            <button
              type="button"
              onClick={openCommand}
              className="hidden md:inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50/90 dark:bg-zinc-900 hover:bg-white dark:hover:bg-zinc-800 text-xs text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-100 transition-colors cursor-pointer"
              aria-label="Quick navigation search"
            >
              <Search className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500" />
              <span>Quick jump...</span>
              <kbd className="px-1.5 py-0.5 text-[10px] font-medium bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-700 rounded text-slate-400 dark:text-zinc-400">
                Ctrl K
              </kbd>
            </button>

            <div className="hidden sm:flex items-center">
              <ThemeSwitcher compact />
            </div>
            <NotificationBell />
            <AuthButtons onOpenMentorship={handleOpenMentorship} />
          </div>
        </header>

        {/* Page Body */}
        <main
          id="main-content"
          className={`flex-1 w-full ${maxWidthClass} mx-auto ${
            noPadding ? '' : 'px-4 sm:px-6 lg:px-8 py-6 sm:py-7'
          } cph-enter`}
        >
          {children}
        </main>
      </div>

      {/* Quick Command Switcher Modal (Ctrl+K) */}
      {commandOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-slate-950/35 dark:bg-black/65 backdrop-blur-2xs"
          onClick={closeCommand}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Quick jump navigation"
            className="w-full max-w-lg rounded-xl bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-100 dark:border-zinc-800">
              <Search className="w-4 h-4 text-slate-400 dark:text-zinc-500 shrink-0" />
              <input
                ref={commandInputRef}
                type="text"
                value={commandQuery}
                onChange={(e) => setCommandQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && filteredCommandItems.length > 0) {
                    e.preventDefault()
                    handleCommandSelect(filteredCommandItems[0].to)
                  }
                }}
                placeholder="Jump to workspace, teams, weekly reports, faculty review..."
                className="w-full text-sm text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 bg-transparent border-0 focus:outline-none"
              />
              <button
                type="button"
                onClick={closeCommand}
                className="text-[11px] font-medium text-slate-400 dark:text-zinc-400 hover:text-slate-700 dark:hover:text-zinc-100 px-1.5 py-0.5 rounded border border-slate-200 dark:border-zinc-700 cursor-pointer"
              >
                Esc
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
              {filteredCommandItems.length === 0 ? (
                <p className="px-3 py-6 text-center text-xs text-slate-500 dark:text-zinc-400">
                  No workspace route matches "{commandQuery}".
                </p>
              ) : (
                filteredCommandItems.map((item) => (
                  <button
                    key={item.to}
                    type="button"
                    onClick={() => handleCommandSelect(item.to)}
                    className="w-full text-left flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-8 h-8 rounded-md bg-slate-100 dark:bg-zinc-900 group-hover:bg-indigo-50 dark:group-hover:bg-indigo-500/15 text-slate-500 dark:text-zinc-400 group-hover:text-[#6658FF] dark:group-hover:text-[#A59EFF] border border-slate-200/70 dark:border-zinc-800 flex items-center justify-center shrink-0 transition-colors">
                        {item.icon}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
                          {item.label}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">{item.description}</p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-300 dark:text-zinc-600 group-hover:text-[#6658FF] dark:group-hover:text-[#A59EFF] shrink-0" />
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Senior-Junior Mentorship & Connections Modal */}
      <MyConnectionsModal
        isOpen={connectionsModalOpen}
        onClose={() => setConnectionsModalOpen(false)}
      />
    </div>
  )
}

export default AppShell
