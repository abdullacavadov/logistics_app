import { useEffect, useState } from 'react'

export type AppTheme = 'light' | 'dark'

export function usePersistentTheme() {
  const [theme, setTheme] = useState<AppTheme>(() => {
    try {
      return window.localStorage.getItem('logistics-app-theme') === 'dark' ? 'dark' : 'light'
    } catch {
      return 'light'
    }
  })

  useEffect(() => {
    try {
      window.localStorage.setItem('logistics-app-theme', theme)
    } catch {
      // Keep the selected theme for the current session if storage is unavailable.
    }
  }, [theme])

  return [theme, setTheme] as const
}
