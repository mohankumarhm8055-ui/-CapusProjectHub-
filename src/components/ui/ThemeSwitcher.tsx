import React, { useEffect, useRef, useState } from 'react'
import { Check, Monitor, Moon, Sun } from 'lucide-react'
import {
  applyTheme,
  getThemePreference,
  resolveTheme,
  setThemePreference,
  subscribeThemeChanges,
  type ResolvedTheme,
  type ThemePreference,
} from '../../services/themeService'

interface ThemeSwitcherProps {
  compact?: boolean
  showLabels?: boolean
  mobileMenu?: boolean
  className?: string
}

const THEME_OPTIONS: Array<{
  value: ThemePreference
  label: string
  shortLabel: string
  Icon: React.ComponentType<{ className?: string }>
}> = [
  { value: 'light', label: 'Light theme', shortLabel: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark theme', shortLabel: 'Dark', Icon: Moon },
  { value: 'system', label: 'System preference', shortLabel: 'System', Icon: Monitor },
]

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({
  compact = false,
  showLabels = !compact,
  mobileMenu = false,
  className = '',
}) => {
  const [preference, setPreference] = useState<ThemePreference>(() => getThemePreference())
  const [resolved, setResolved] = useState<ResolvedTheme>(() => resolveTheme())
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    applyTheme(getThemePreference())
    return subscribeThemeChanges((state) => {
      setPreference(state.preference)
      setResolved(state.resolved)
    })
  }, [])

  useEffect(() => {
    if (!menuOpen) return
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
  }, [menuOpen])

  const handleSelect = (next: ThemePreference) => {
    const nextResolved = setThemePreference(next)
    setPreference(next)
    setResolved(nextResolved)
    setMenuOpen(false)
  }

  const ActiveIcon =
    THEME_OPTIONS.find((opt) => opt.value === preference)?.Icon || Monitor

  return (
    <>
      {mobileMenu && (
        <div ref={menuRef} className="relative md:hidden shrink-0">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label={`Theme appearance (${preference})`}
            title={`Theme: ${preference}`}
            data-theme-trigger={preference}
            className="inline-flex items-center justify-center w-9 h-9 min-[360px]:w-10 min-[360px]:h-10 rounded-xl border border-slate-200 bg-white/90 text-slate-700 hover:text-slate-950 hover:bg-white dark:border-white/10 dark:bg-white/[0.06] dark:text-indigo-200 dark:hover:text-white dark:hover:bg-white/[0.11] shadow-2xs transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6658FF]/50"
          >
            <ActiveIcon className="w-4 h-4" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              aria-label="Choose theme"
              className="absolute right-0 mt-2 w-40 rounded-xl bg-white dark:bg-[#111424] border border-slate-200 dark:border-white/10 shadow-xl z-50 p-1.5 space-y-0.5"
            >
              {THEME_OPTIONS.map(({ value, shortLabel, Icon }) => {
                const active = preference === value
                return (
                  <button
                    key={value}
                    type="button"
                    role="menuitemradio"
                    aria-checked={active}
                    data-theme-mobile-option={value}
                    onClick={() => handleSelect(value)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-indigo-50 dark:bg-indigo-500/20 text-[#5B4DF5] dark:text-white border border-indigo-200/70 dark:border-indigo-400/25'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] border border-transparent'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{shortLabel}</span>
                    </span>
                    {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}

      <div
        role="radiogroup"
        aria-label="Theme appearance"
        data-resolved-theme={resolved}
        className={`${
          mobileMenu ? 'hidden md:inline-flex' : 'inline-flex'
        } items-center gap-0.5 p-0.5 rounded-lg border border-slate-200 bg-slate-100/90 dark:bg-white/[0.05] dark:border-white/10 shrink-0 ${className}`}
      >
        {THEME_OPTIONS.map(({ value, label, shortLabel, Icon }) => {
          const active = preference === value
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={label}
              title={
                value === 'system'
                  ? `System (${resolved === 'dark' ? 'Dark' : 'Light'})`
                  : label
              }
              data-theme-option={value}
              onClick={() => handleSelect(value)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-colors duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6658FF]/50 ${
                compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1 text-xs'
              } ${
                active
                  ? 'bg-white text-slate-900 shadow-2xs border border-slate-200/80 dark:bg-indigo-500/25 dark:text-white dark:border-indigo-400/30'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white border border-transparent'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              {showLabels && <span>{shortLabel}</span>}
            </button>
          )
        })}
      </div>
    </>
  )
}

export default ThemeSwitcher
