import React, { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  Award,
  Calendar,
  CheckSquare,
  ChevronDown,
  Compass,
  FileSpreadsheet,
  FolderGit2,
  FolderKanban,
  Home,
  LayoutDashboard,
  Menu,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react'
import BrandLogo from './BrandLogo'
import AuthButtons from './AuthButtons'
import { MyConnectionsModal } from './connections/MyConnectionsModal'
import { NotificationBell } from './notifications/NotificationBell'
import { authService } from '../services/authService'
import type { AuthenticatedUser } from '../services/sessionService'
import { ThemeSwitcher } from './ui/ThemeSwitcher'

interface NavbarProps {
  onSignInClick?: () => void
  onSignUpClick?: () => void
  transparent?: boolean
}

interface NavItem {
  label: string
  to: string
  isSparkle?: boolean
  Icon: React.ComponentType<{ className?: string }>
}

export const Navbar: React.FC<NavbarProps> = ({
  onSignInClick,
  onSignUpClick,
  transparent = false,
}) => {
  const [mobileOpenPath, setMobileOpenPath] = useState<string | null>(null)
  const [moreOpenPath, setMoreOpenPath] = useState<string | null>(null)
  const [workspaceSubmenuOpen, setWorkspaceSubmenuOpen] = useState(true)
  const [connectionsModalOpen, setConnectionsModalOpen] = useState(false)
  const [currentUser, setCurrentUser] = useState<AuthenticatedUser | null>(() =>
    authService.getCurrentUser()
  )
  const headerRef = useRef<HTMLElement | null>(null)
  const drawerRef = useRef<HTMLDivElement | null>(null)
  const moreDropdownRef = useRef<HTMLDivElement | null>(null)
  const location = useLocation()
  const navigate = useNavigate()

  const mobileMenuOpen = mobileOpenPath === location.pathname
  const moreMenuOpen = moreOpenPath === location.pathname

  const closeMenus = () => {
    setMobileOpenPath(null)
    setMoreOpenPath(null)
  }

  useEffect(() => {
    const syncAuth = () => setCurrentUser(authService.getCurrentUser())
    window.addEventListener('cph:auth-changed', syncAuth)
    return () => window.removeEventListener('cph:auth-changed', syncAuth)
  }, [])

  useEffect(() => {
    if (!mobileMenuOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [mobileMenuOpen])

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (moreDropdownRef.current && !moreDropdownRef.current.contains(target)) {
        setMoreOpenPath(null)
      }
      if (
        headerRef.current &&
        !headerRef.current.contains(target) &&
        (!drawerRef.current || !drawerRef.current.contains(target))
      ) {
        setMobileOpenPath(null)
      }
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreOpenPath(null)
        setMobileOpenPath(null)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [])

  const isFacultyOrAdmin =
    currentUser?.role === 'faculty' || currentUser?.role === 'admin'

  const handleOpenMentorship = () => {
    if (!authService.getCurrentUser()) {
      navigate('/signin', { state: { from: location.pathname } })
      return
    }
    setConnectionsModalOpen(true)
  }

  const isActive = (path: string) => {
    if (path === '/' && location.pathname === '/') return true
    if (path === '/final-completion' || path === '/faculty-final-review') {
      return (
        location.pathname.startsWith('/final-completion') ||
        location.pathname.startsWith('/faculty-final-review')
      )
    }
    if (path !== '/' && location.pathname.startsWith(path)) return true
    return false
  }

  const primaryNavItems: NavItem[] = currentUser
    ? [
        { label: 'Home', to: '/', Icon: Home },
        { label: 'Dashboard', to: '/dashboard', Icon: LayoutDashboard },
        { label: 'Explore Projects', to: '/explore-projects', Icon: Compass },
        { label: 'AI Mentor', to: '/ai-mentor', isSparkle: true, Icon: Sparkles },
        { label: 'Projects', to: '/project-registration', Icon: FolderGit2 },
      ]
    : [
        { label: 'Home', to: '/', Icon: Home },
        { label: 'Explore Projects', to: '/explore-projects', Icon: Compass },
        { label: 'AI Mentor', to: '/ai-mentor', isSparkle: true, Icon: Sparkles },
        { label: 'Projects', to: '/project-registration', Icon: FolderGit2 },
        { label: 'Workspace', to: '/workspace', Icon: FolderKanban },
      ]

  const workspaceMenuItems: NavItem[] = currentUser
    ? [
        { label: 'Project Workspace', to: '/workspace', Icon: FolderKanban },
        { label: 'Schedule', to: '/academic-schedule', Icon: Calendar },
        { label: 'Activities', to: '/activity-tracker', Icon: CheckSquare },
        { label: 'Weekly Reports', to: '/weekly-reports', Icon: FileSpreadsheet },
        ...(isFacultyOrAdmin
          ? [{ label: 'Faculty Review', to: '/faculty-review', Icon: ShieldCheck }]
          : []),
        ...(currentUser?.role === 'admin'
          ? [{ label: 'Admin Portal', to: '/admin', Icon: ShieldCheck }]
          : []),
        {
          label: isFacultyOrAdmin ? 'Final Review' : 'Final Submission',
          to: isFacultyOrAdmin ? '/faculty-final-review' : '/final-completion',
          Icon: Award,
        },
      ]
    : []

  const isWorkspaceActive = workspaceMenuItems.some((item) => isActive(item.to))

  const linkClass = (active: boolean) =>
    `relative inline-flex items-center gap-1.5 px-2.5 2xl:px-3 py-1.5 rounded-lg text-[13px] 2xl:text-sm font-medium whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6658FF]/40 ${
      active
        ? 'bg-white dark:bg-indigo-500/20 text-[#5B4DF5] dark:text-white shadow-2xs border border-slate-200/80 dark:border-indigo-400/20'
        : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/[0.06] border border-transparent'
    }`

  const renderActiveGlow = (active: boolean) =>
    active ? (
      <span
        aria-hidden="true"
        className="pointer-events-none hidden dark:block absolute -bottom-px left-1/2 -translate-x-1/2 w-5 h-0.5 rounded-full bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.85)]"
      />
    ) : null

  return (
    <>
      <header
        ref={headerRef}
        className={`sticky top-0 z-50 w-full backdrop-blur-md transition-colors duration-200 pt-[env(safe-area-inset-top)] ${
          transparent
            ? 'bg-white/85 md:bg-slate-50/80 dark:bg-[#0B0D17]/85 border-b border-slate-200 md:border-slate-200/70 dark:border-white/10'
            : 'bg-white/90 md:bg-white/95 dark:bg-[#0B0D17]/85 border-b border-slate-200 md:border-slate-200/80 dark:border-white/10'
        }`}
      >
        <nav
          aria-label="Primary Navigation"
          className="max-w-7xl mx-auto px-3 min-[360px]:px-4 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4"
        >
          {/* LEFT ZONE: Brand */}
          <Link
            to="/"
            className="shrink-0 whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6658FF]/40 rounded-lg"
            onClick={closeMenus}
          >
            <BrandLogo />
          </Link>

          {/* CENTER ZONE: Primary Navigation (Desktop xl >= 1280px) */}
          <div className="hidden xl:flex flex-1 min-w-0 items-center justify-center">
            <div className="flex items-center gap-0.5 px-1.5 py-1 rounded-xl bg-slate-100/85 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10">
              {primaryNavItems.map((item) => {
                const active = isActive(item.to)
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    aria-current={active ? 'page' : undefined}
                    className={linkClass(active)}
                  >
                    <span>{item.label}</span>
                    {item.isSparkle && (
                      <Sparkles
                        className="w-3.5 h-3.5 text-[#6658FF] dark:text-indigo-300 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    {renderActiveGlow(active)}
                  </Link>
                )
              })}

              {/* Single Workspace Dropdown (Authenticated) */}
              {workspaceMenuItems.length > 0 && (
                <div ref={moreDropdownRef} className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setMoreOpenPath((prev) =>
                        prev === location.pathname ? null : location.pathname
                      )
                    }
                    aria-expanded={moreMenuOpen}
                    aria-haspopup="menu"
                    className={`cursor-pointer ${linkClass(isWorkspaceActive || moreMenuOpen)}`}
                  >
                    <span>Workspace</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${moreMenuOpen ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                    {renderActiveGlow(isWorkspaceActive || moreMenuOpen)}
                  </button>

                  {moreMenuOpen && (
                    <div
                      role="menu"
                      aria-label="Workspace navigation"
                      className="absolute right-0 mt-2 w-56 rounded-xl bg-white dark:bg-[#0F1220] border border-slate-200 dark:border-white/10 shadow-xl z-50 p-1.5 space-y-0.5"
                    >
                      {workspaceMenuItems.map((item) => {
                        const active = isActive(item.to)
                        return (
                          <Link
                            key={item.to}
                            to={item.to}
                            role="menuitem"
                            aria-current={active ? 'page' : undefined}
                            onClick={() => setMoreOpenPath(null)}
                            className={`block px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                              active
                                ? 'bg-indigo-50 dark:bg-indigo-500/20 text-[#5B4DF5] dark:text-white border border-indigo-200/70 dark:border-indigo-400/20'
                                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-[#5B4DF5] dark:hover:text-white border border-transparent'
                            }`}
                          >
                            {item.label}
                          </Link>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT ZONE: Essential Controls */}
          <div className="flex items-center gap-1 min-[360px]:gap-1.5 sm:gap-2 shrink-0 whitespace-nowrap">
            <ThemeSwitcher compact mobileMenu />
            <NotificationBell />

            <div className="hidden md:block shrink-0">
              <AuthButtons
                onSignInClick={onSignInClick}
                onSignUpClick={onSignUpClick}
                onOpenMentorship={handleOpenMentorship}
              />
            </div>

            <button
              type="button"
              onClick={() =>
                setMobileOpenPath((prev) =>
                  prev === location.pathname ? null : location.pathname
                )
              }
              className="xl:hidden inline-flex items-center justify-center w-11 h-11 md:w-10 md:h-10 rounded-xl border border-slate-200 md:border-transparent bg-white/90 md:bg-transparent dark:border-white/10 md:dark:border-transparent dark:bg-white/[0.06] md:dark:bg-transparent text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white hover:bg-white md:hover:bg-slate-100 dark:hover:bg-white/[0.11] md:dark:hover:bg-white/[0.08] shadow-2xs md:shadow-none transition-colors motion-reduce:transition-none cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6658FF]/50"
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </nav>
      </header>

      {/* Mobile Slide-Over Drawer (< 768px) & Tablet Top Sheet (768px–1279px) */}
      {mobileMenuOpen && (
        <div
          id="mobile-nav-drawer"
          ref={drawerRef}
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Navigation"
          className="xl:hidden fixed inset-0 z-[60] flex justify-end md:items-start md:pt-16"
        >
          {/* Dimmed Backdrop */}
          <div
            aria-hidden="true"
            onClick={() => setMobileOpenPath(null)}
            className="fixed inset-0 bg-slate-950/45 dark:bg-black/65 backdrop-blur-xs md:bg-slate-950/20 md:dark:bg-black/40"
          />

          {/* Navigation Drawer Panel */}
          <div className="relative z-10 w-[min(86vw,340px)] h-full md:w-full md:h-auto md:max-h-[calc(100vh-4rem)] bg-white dark:bg-[#0D101D] border-l md:border-l-0 md:border-b border-slate-200 dark:border-white/10 shadow-2xl flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pr-[env(safe-area-inset-right)] md:pt-0 md:pr-0">
            {/* Mobile Drawer Top Header */}
            <div className="md:hidden h-16 px-4 shrink-0 flex items-center justify-between border-b border-slate-200/80 dark:border-white/10">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-lg border border-[#6658FF]/35 bg-[#6658FF]/10 dark:border-[#7C70FF]/40 dark:bg-[#7C70FF]/15 flex items-center justify-center font-mono font-semibold text-xs text-[#5B4DF5] dark:text-[#9D95FF] shrink-0">
                  &lt;/&gt;
                </div>
                <span className="font-sans font-semibold text-[15px] text-slate-900 dark:text-white truncate">
                  Navigation
                </span>
              </div>

              <button
                type="button"
                onClick={() => setMobileOpenPath(null)}
                aria-label="Close navigation menu"
                className="inline-flex items-center justify-center w-11 h-11 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.1] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6658FF]/50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Navigation Links */}
            <nav
              aria-label="Drawer Navigation"
              className="flex-1 overflow-y-auto px-4 py-4 space-y-1.5"
            >
              {primaryNavItems.map((item) => {
                const active = isActive(item.to)
                const Icon = item.Icon
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setMobileOpenPath(null)}
                    className={`flex items-center justify-between min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors border ${
                      active
                        ? 'bg-indigo-50 dark:bg-indigo-500/20 text-[#5B4DF5] dark:text-white border-indigo-200/80 dark:border-indigo-400/25 shadow-2xs'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-950 dark:hover:text-white border-transparent'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          active
                            ? 'text-[#5B4DF5] dark:text-indigo-300'
                            : 'text-slate-400 dark:text-slate-400'
                        }`}
                      />
                      <span>{item.label}</span>
                    </span>
                    {active && (
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-full bg-[#5B4DF5] dark:bg-indigo-400"
                      />
                    )}
                  </Link>
                )
              })}

              {/* Collapsible Workspace Submenu (Authenticated, zero duplicates) */}
              {workspaceMenuItems.length > 0 && (
                <div className="pt-2 mt-2 border-t border-slate-200/80 dark:border-white/10 space-y-1">
                  <button
                    type="button"
                    onClick={() => setWorkspaceSubmenuOpen((prev) => !prev)}
                    aria-expanded={workspaceSubmenuOpen}
                    aria-controls="drawer-workspace-submenu"
                    className={`w-full flex items-center justify-between min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors border cursor-pointer ${
                      isWorkspaceActive
                        ? 'bg-indigo-50/70 dark:bg-indigo-500/15 text-[#5B4DF5] dark:text-white border-indigo-200/70 dark:border-indigo-400/20'
                        : 'text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] border-transparent'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <FolderKanban
                        className={`w-4 h-4 shrink-0 ${
                          isWorkspaceActive
                            ? 'text-[#5B4DF5] dark:text-indigo-300'
                            : 'text-slate-400 dark:text-slate-400'
                        }`}
                      />
                      <span>Workspace</span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 transition-transform ${workspaceSubmenuOpen ? 'rotate-180' : ''}`}
                    />
                  </button>

                  {workspaceSubmenuOpen && (
                    <div
                      id="drawer-workspace-submenu"
                      className="pl-3 space-y-1 border-l border-slate-200 dark:border-white/10 ml-5"
                    >
                      {workspaceMenuItems.map((item) => {
                        const active = isActive(item.to)
                        const SubIcon = item.Icon
                        return (
                          <Link
                            key={item.to}
                            to={item.to}
                            aria-current={active ? 'page' : undefined}
                            onClick={() => setMobileOpenPath(null)}
                            className={`flex items-center justify-between min-h-[42px] px-3 py-2 rounded-xl text-[13.5px] font-medium transition-colors border ${
                              active
                                ? 'bg-indigo-50 dark:bg-indigo-500/20 text-[#5B4DF5] dark:text-white border-indigo-200/80 dark:border-indigo-400/25'
                                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-950 dark:hover:text-white border-transparent'
                            }`}
                          >
                            <span className="inline-flex items-center gap-2.5">
                              <SubIcon
                                className={`w-4 h-4 shrink-0 ${
                                  active
                                    ? 'text-[#5B4DF5] dark:text-indigo-300'
                                    : 'text-slate-400 dark:text-slate-400'
                                }`}
                              />
                              <span>{item.label}</span>
                            </span>
                            {active && (
                              <span
                                aria-hidden="true"
                                className="w-1.5 h-1.5 rounded-full bg-[#5B4DF5] dark:bg-indigo-400"
                              />
                            )}
                          </Link>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setMobileOpenPath(null)
                  handleOpenMentorship()
                }}
                className="w-full text-left flex items-center gap-2.5 min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer"
              >
                <UserCheck className="w-4 h-4 text-[#6658FF] dark:text-indigo-300 shrink-0" />
                <span>Mentorship &amp; Connections</span>
              </button>
            </nav>

            {/* Drawer Footer: Theme Control + Profile/Sign-In */}
            <div className="md:hidden shrink-0 px-4 py-4 border-t border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.02] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Appearance
                </span>
                <ThemeSwitcher compact />
              </div>

              <AuthButtons
                variant="mobile"
                onNavigate={() => setMobileOpenPath(null)}
                onSignInClick={onSignInClick}
                onSignUpClick={onSignUpClick}
              />
            </div>
          </div>
        </div>
      )}

      {/* Senior-Junior Connections & Mentorship Modal */}
      <MyConnectionsModal
        isOpen={connectionsModalOpen}
        onClose={() => setConnectionsModalOpen(false)}
      />
    </>
  )
}

export default Navbar
