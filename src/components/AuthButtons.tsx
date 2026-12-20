import React, { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Award,
  Bell,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  User as UserIcon,
  UserCheck,
} from 'lucide-react'
import { authService } from '../services/authService'
import type { AuthenticatedUser } from '../services/sessionService'
import { ThemeSwitcher } from './ui/ThemeSwitcher'

interface AuthButtonsProps {
  onSignInClick?: () => void
  onSignUpClick?: () => void
  onOpenMentorship?: () => void
  onNavigate?: () => void
  variant?: 'header' | 'mobile'
  className?: string
}

const ROLE_STYLES: Record<string, { label: string; badge: string }> = {
  student: {
    label: 'Student',
    badge: 'bg-indigo-50 text-[#5B4DF5] border border-indigo-200/70 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
  },
  faculty: {
    label: 'Faculty',
    badge: 'bg-emerald-50 text-emerald-700 border border-emerald-200/70 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  },
  admin: {
    label: 'Admin',
    badge: 'bg-amber-50 text-amber-800 border border-amber-200/70 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-400/25',
  },
}

function getUserInitials(fullName?: string): string {
  const parts = (fullName || '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return ''
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export const AuthButtons: React.FC<AuthButtonsProps> = ({
  onSignInClick,
  onSignUpClick,
  onOpenMentorship,
  onNavigate,
  variant = 'header',
  className = '',
}) => {
  const navigate = useNavigate()
  const [user, setUser] = useState<AuthenticatedUser | null>(() => authService.getCurrentUser())
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const syncUser = () => setUser(authService.getCurrentUser())
    window.addEventListener('cph:auth-changed', syncUser)
    if (authService.getCurrentUser()) {
      authService.verifySession().then((verified) => {
        if (!verified) setUser(null)
        else setUser(verified)
      })
    }
    return () => window.removeEventListener('cph:auth-changed', syncUser)
  }, [])

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [])

  const handleSignOut = async () => {
    setMenuOpen(false)
    await authService.signOut()
    setUser(null)
    if (onNavigate) onNavigate()
    navigate('/')
  }

  if (user) {
    const roleMeta = ROLE_STYLES[user.role] || {
      label: user.role,
      badge: 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200 dark:border-white/10',
    }
    const initials = getUserInitials(user.fullName)

    if (variant === 'mobile') {
      return (
        <div className={`w-full space-y-2.5 ${className}`}>
          <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.05] border border-slate-200 dark:border-white/10">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#6658FF]/10 dark:bg-indigo-500/25 text-[#5B4DF5] dark:text-indigo-200 border border-[#6658FF]/15 dark:border-indigo-400/25 flex items-center justify-center shrink-0 text-xs font-bold">
                {initials || <UserIcon className="w-4 h-4" />}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{user.fullName}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{user.email}</p>
              </div>
            </div>
            <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wide shrink-0 ${roleMeta.badge}`}>
              {roleMeta.label}
            </span>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 border border-rose-200 dark:border-rose-500/30 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      )
    }

    return (
      <div ref={menuRef} className={`relative shrink-0 ${className}`}>
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          aria-label={`Account menu for ${user.fullName}`}
          className="bg-white dark:bg-white/[0.05] hover:bg-slate-50 dark:hover:bg-white/[0.09] border border-slate-200 dark:border-white/10 rounded-xl px-2.5 xl:px-3 py-1.5 flex items-center gap-2 shrink-0 text-xs text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6658FF]/40"
        >
          <span className="w-6 h-6 rounded-lg bg-[#6658FF]/10 dark:bg-indigo-500/25 text-[#5B4DF5] dark:text-indigo-200 border border-[#6658FF]/15 dark:border-indigo-400/25 flex items-center justify-center shrink-0 text-[10px] font-bold">
            {initials || <UserIcon className="w-3.5 h-3.5" />}
          </span>
          <span className="font-semibold max-w-[115px] xl:max-w-[140px] truncate text-slate-900 dark:text-white">
            {user.fullName}
          </span>
          <span className={`hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wide shrink-0 ${roleMeta.badge}`}>
            {roleMeta.label}
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 dark:text-slate-400 transition-transform ${menuOpen ? 'rotate-180' : ''}`}
          />
        </button>

        {menuOpen && (
          <div
            role="menu"
            className="absolute right-0 mt-2 w-68 rounded-xl bg-white dark:bg-[#0F1220] border border-slate-200 dark:border-white/10 shadow-xl z-50 overflow-hidden"
          >
            <div className="px-3.5 py-3 border-b border-slate-100 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{user.fullName}</p>
                <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wide shrink-0 ${roleMeta.badge}`}>
                  {roleMeta.label}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">{user.email}</p>
              {user.department && (
                <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate mt-0.5">{user.department}</p>
              )}
            </div>

            <div className="px-3 py-2 border-b border-slate-100 dark:border-white/10 flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Theme</span>
              <ThemeSwitcher compact />
            </div>

            <div className="p-1.5 space-y-0.5 text-xs font-medium text-slate-700 dark:text-zinc-300">
              <Link
                to="/dashboard"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-900 hover:text-[#5B4DF5] dark:hover:text-[#A59EFF] transition-colors"
              >
                <LayoutDashboard className="w-4 h-4 text-[#6658FF] dark:text-[#8E83FF]" />
                <span>Role Dashboard</span>
              </Link>

              <Link
                to={
                  user.role === 'faculty' || user.role === 'admin'
                    ? '/faculty-final-review'
                    : '/final-completion'
                }
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-900 hover:text-[#5B4DF5] dark:hover:text-[#A59EFF] transition-colors"
              >
                <Award className="w-4 h-4 text-[#6658FF] dark:text-[#8E83FF]" />
                <span>
                  {user.role === 'faculty' || user.role === 'admin'
                    ? 'Final Review & Publication'
                    : 'Final Completion Workspace'}
                </span>
              </Link>

              <Link
                to="/project-registration"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-900 hover:text-[#5B4DF5] dark:hover:text-[#A59EFF] transition-colors"
              >
                <ShieldCheck className="w-4 h-4 text-[#6658FF] dark:text-[#8E83FF]" />
                <span>Project Registration &amp; Teams</span>
              </Link>

              <Link
                to="/workspace"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-900 hover:text-[#5B4DF5] dark:hover:text-[#A59EFF] transition-colors"
              >
                <Award className="w-4 h-4 text-[#6658FF] dark:text-[#8E83FF]" />
                <span>Project Workspace</span>
              </Link>

              {user.role === 'admin' && (
                <Link
                  to="/admin"
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-900 hover:text-[#5B4DF5] dark:hover:text-[#A59EFF] transition-colors"
                >
                  <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Admin Portal</span>
                </Link>
              )}

              {(user.role === 'faculty' || user.role === 'admin') && (
                <Link
                  to="/faculty-review"
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-900 hover:text-[#5B4DF5] dark:hover:text-[#A59EFF] transition-colors"
                >
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Faculty Activity Review</span>
                </Link>
              )}

              <Link
                to="/notifications"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-900 hover:text-[#5B4DF5] dark:hover:text-[#A59EFF] transition-colors"
              >
                <Bell className="w-4 h-4 text-slate-500 dark:text-zinc-400" />
                <span>Notifications</span>
              </Link>

              {onOpenMentorship && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false)
                    onOpenMentorship()
                  }}
                  className="w-full text-left flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-900 hover:text-[#5B4DF5] dark:hover:text-[#A59EFF] transition-colors cursor-pointer"
                >
                  <UserCheck className="w-4 h-4 text-[#6658FF] dark:text-[#8E83FF]" />
                  <span>Mentorship & Connections</span>
                </button>
              )}
            </div>

            <div className="p-1.5 border-t border-slate-100 dark:border-zinc-800">
              <button
                type="button"
                role="menuitem"
                onClick={handleSignOut}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <div
      className={`flex items-center gap-2 shrink-0 whitespace-nowrap ${
        variant === 'mobile' ? 'w-full grid grid-cols-2' : ''
      } ${className}`}
    >
      <Link
        to="/signin"
        onClick={() => {
          if (onNavigate) onNavigate()
          if (onSignInClick) onSignInClick()
        }}
        className="px-3.5 py-1.5 text-[13px] font-medium text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.1] rounded-lg transition-colors border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.05] text-center whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6658FF]/40 cursor-pointer"
      >
        Sign In
      </Link>

      <Link
        to="/signup"
        onClick={() => {
          if (onNavigate) onNavigate()
          if (onSignUpClick) onSignUpClick()
        }}
        className="inline-flex items-center justify-center px-3.5 py-1.5 text-[13px] font-semibold text-white transition-colors rounded-lg bg-[#6658FF] hover:bg-[#5346E8] dark:bg-[#6D60FF] dark:hover:bg-[#5D4FF5] text-center whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6658FF]/50 cursor-pointer"
      >
        <span>Sign Up</span>
      </Link>
    </div>
  )
}

export default AuthButtons
