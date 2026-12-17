import React, { useEffect, useState } from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'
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
  className = '',
}) => {
  const [preference, setPreference] = useState<ThemePreference>(() => getThemePreference())
  const [resolved, setResolved] = useState<ResolvedTheme>(() => resolveTheme())

  useEffect(() => {
    applyTheme(getThemePreference())
    return subscribeThemeChanges((state) => {
      setPreference(state.preference)
      setResolved(state.resolved)
    })
  }, [])

  const handleSelect = (next: ThemePreference) => {
    const nextResolved = setThemePreference(next)
    setPreference(next)
    setResolved(nextResolved)
  }

  return (
    <div
      role="radiogroup"
      aria-label="Theme appearance"
      data-resolved-theme={resolved}
      className={`inline-flex items-center p-0.5 rounded-lg border border-slate-200 bg-slate-100/90 dark:border-zinc-800 dark:bg-zinc-900/90 ${className}`}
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
                ? 'bg-white text-slate-900 shadow-2xs border border-slate-200/80 dark:bg-zinc-800 dark:text-zinc-50 dark:border-zinc-700'
                : 'text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-100 border border-transparent'
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            {showLabels && <span>{shortLabel}</span>}
          </button>
        )
      })}
    </div>
  )
}

export default ThemeSwitcher
