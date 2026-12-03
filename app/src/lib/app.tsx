import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { LangContext, type Lang } from './i18n'
import { cachedPlace, savePlace } from './location'
import type { Place, PrayerSettings } from './prayer'
import { store } from './store'
import type { AppContent, Profile } from './types'

type Theme = 'system' | 'light' | 'dark'
interface Prefs extends PrayerSettings {
  lang: Lang
  theme: Theme
  reminderMin: number
  /** Minutes after adhan to ask "Have you prayed?" (0 = off). */
  checkinMin: number
  onboarded: boolean
}

const DEFAULT_PREFS: Prefs = {
  lang: (navigator.language || 'en').startsWith('ar') ? 'ar' : (navigator.language || '').startsWith('ml') ? 'ml' : 'en',
  theme: 'system',
  method: 'auto',
  madhab: 'auto',
  reminderMin: 10,
  checkinMin: 20,
  onboarded: false,
}

function loadPrefs(): Prefs {
  try { return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem('nk.prefs') || '{}') } } catch { return DEFAULT_PREFS }
}

interface Ctx {
  user: Profile | null
  authReady: boolean
  prefs: Prefs
  setPrefs: (p: Partial<Prefs>) => void
  place: Place | null
  setPlace: (p: Place) => void
  content: AppContent
  isAdmin: boolean
}

const AppCtx = createContext<Ctx>(null as unknown as Ctx)
export const useApp = () => useContext(AppCtx)

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Profile | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [prefs, setPrefsState] = useState<Prefs>(loadPrefs)
  const [place, setPlaceState] = useState<Place | null>(cachedPlace)
  const [content, setContent] = useState<AppContent>({})
  const [isAdmin, setIsAdmin] = useState(false)

  useEffect(() => store.onUser((u) => { setUser(u); setAuthReady(true) }), [])
  useEffect(() => store.watchContent(setContent), [])
  useEffect(() => {
    if (!user) { setIsAdmin(false); return }
    store.isAdmin(user.uid).then(setIsAdmin)
  }, [user?.uid]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const root = document.documentElement
    root.lang = prefs.lang
    root.dir = prefs.lang === 'ar' ? 'rtl' : 'ltr'
    const apply = () => {
      const dark = prefs.theme === 'dark' || (prefs.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
      root.dataset.theme = dark ? 'dark' : 'light'
    }
    apply()
    const mq = matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [prefs.lang, prefs.theme])

  const value = useMemo<Ctx>(() => ({
    user, authReady, prefs, place, content, isAdmin,
    setPrefs: (p) => setPrefsState((cur) => {
      const next = { ...cur, ...p }
      try { localStorage.setItem('nk.prefs', JSON.stringify(next)) } catch { /* ignore */ }
      return next
    }),
    setPlace: (p) => { savePlace(p); setPlaceState(p) },
  }), [user, authReady, prefs, place, content, isAdmin])

  const langValue = useMemo(() => ({ lang: prefs.lang, setLang: (l: Lang) => value.setPrefs({ lang: l }) }), [prefs.lang, value])

  return (
    <AppCtx.Provider value={value}>
      <LangContext.Provider value={langValue}>{children}</LangContext.Provider>
    </AppCtx.Provider>
  )
}
