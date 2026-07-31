import { useCallback, useEffect, useRef, useState } from 'react'
import { onChanged } from '@/lib/db'

export type ThemeName = 'light' | 'dark'

const THEME_KEY = 'chatcurso_theme'

/**
 * Applies the stored theme before React renders.
 *
 * Called from each entry point's module scope so the correct background paints
 * on the first frame; deciding the theme inside a component means a flash of
 * the wrong one every time the side panel opens.
 */
export function bootTheme(): void {
  const stored = localStorage.getItem(THEME_KEY)
  const theme =
    stored === 'light' || stored === 'dark'
      ? stored
      : window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
  document.documentElement.setAttribute('data-theme', theme)
}

export function useTheme(): [ThemeName, () => void] {
  const [theme, setTheme] = useState<ThemeName>(
    () => (document.documentElement.getAttribute('data-theme') as ThemeName) || 'dark',
  )

  const toggle = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeName = prev === 'dark' ? 'light' : 'dark'
      document.documentElement.setAttribute('data-theme', next)
      localStorage.setItem(THEME_KEY, next)
      return next
    })
  }, [])

  return [theme, toggle]
}

export interface Live<T> {
  data: T
  loading: boolean
  reload: () => void
}

/**
 * Reads from the database and re-reads whenever anything writes to it, from any
 * context. Late responses from a superseded call are dropped, so fast typing in
 * the search box cannot leave stale results on screen.
 */
export function useLive<T>(loader: () => Promise<T>, initial: T, deps: unknown[]): Live<T> {
  const [data, setData] = useState<T>(initial)
  const [loading, setLoading] = useState(true)
  const [nonce, setNonce] = useState(0)
  const requestId = useRef(0)
  const loaderRef = useRef(loader)
  loaderRef.current = loader

  const reload = useCallback(() => setNonce((n) => n + 1), [])

  useEffect(() => {
    const id = ++requestId.current
    setLoading(true)
    loaderRef
      .current()
      .then((result) => {
        if (id === requestId.current) {
          setData(result)
          setLoading(false)
        }
      })
      .catch((err: unknown) => {
        if (id === requestId.current) {
          console.error('[Chatcurso] read failed', err)
          setLoading(false)
        }
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce])

  useEffect(() => onChanged(reload), [reload])

  return { data, loading, reload }
}

/** Debounces a fast-changing value, so search runs on pauses rather than keys. */
export function useDebounced<T>(value: T, ms = 160): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms)
    return () => clearTimeout(timer)
  }, [value, ms])
  return debounced
}

/** Runs an async action and reports its in-flight state, for button spinners. */
export function useAction(): [boolean, (fn: () => Promise<unknown>) => void] {
  const [busy, setBusy] = useState(false)
  const run = useCallback((fn: () => Promise<unknown>) => {
    setBusy(true)
    void fn()
      .catch((err: unknown) => console.error('[Chatcurso] action failed', err))
      .finally(() => setBusy(false))
  }, [])
  return [busy, run]
}
