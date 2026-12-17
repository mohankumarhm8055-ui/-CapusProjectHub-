export type ThemePreference = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

export const THEME_STORAGE_KEY = 'cph_theme_preference'
const THEME_CHANGE_EVENT = 'cph:theme-changed'

export function isValidThemePreference(value: string | null): value is ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system'
}

export function getThemePreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system'
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (isValidThemePreference(stored)) {
      return stored
    }
  } catch {
    // Ignore storage access restrictions
  }
  return 'system'
}

export function getSystemResolvedTheme(): ResolvedTheme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'light'
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function resolveTheme(preference: ThemePreference = getThemePreference()): ResolvedTheme {
  if (preference === 'dark') return 'dark'
  if (preference === 'light') return 'light'
  return getSystemResolvedTheme()
}

export function applyTheme(preference: ThemePreference = getThemePreference()): ResolvedTheme {
  const resolved = resolveTheme(preference)
  if (typeof document === 'undefined') return resolved

  const root = document.documentElement
  root.classList.toggle('dark', resolved === 'dark')
  root.dataset.themePreference = preference
  root.dataset.theme = resolved
  root.style.colorScheme = resolved
  return resolved
}

export function setThemePreference(preference: ThemePreference): ResolvedTheme {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, preference)
    } catch {
      // Ignore storage quota / privacy mode errors
    }

    if (typeof document !== 'undefined') {
      document.documentElement.classList.add('cph-theme-transition')
      window.setTimeout(() => {
        document.documentElement.classList.remove('cph-theme-transition')
      }, 220)
    }
  }

  const resolved = applyTheme(preference)

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(THEME_CHANGE_EVENT, {
        detail: { preference, resolved },
      })
    )
  }

  return resolved
}

export function subscribeThemeChanges(
  onChange: (state: { preference: ThemePreference; resolved: ResolvedTheme }) => void
): () => void {
  if (typeof window === 'undefined') return () => undefined

  const emit = () => {
    const preference = getThemePreference()
    const resolved = applyTheme(preference)
    onChange({ preference, resolved })
  }

  const handleStorage = (event: StorageEvent) => {
    if (!event.key || event.key === THEME_STORAGE_KEY) {
      emit()
    }
  }

  const mediaQuery =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null

  const handleMediaChange = () => {
    if (getThemePreference() === 'system') {
      emit()
    }
  }

  window.addEventListener(THEME_CHANGE_EVENT, emit)
  window.addEventListener('storage', handleStorage)
  if (mediaQuery) {
    mediaQuery.addEventListener('change', handleMediaChange)
  }

  return () => {
    window.removeEventListener(THEME_CHANGE_EVENT, emit)
    window.removeEventListener('storage', handleStorage)
    if (mediaQuery) {
      mediaQuery.removeEventListener('change', handleMediaChange)
    }
  }
}
