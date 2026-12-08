import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { LangContext, type Lang } from './i18n'
import { cachedPlace, savePlace } from './location'
import type { Place, PrayerSettings } from './prayer'
import { store } from './store'
import type { AppContent, Profile } from './types'

type Theme = 'system' | 'light' | 'dark'
/** Overall look: classic (green, the default), black (true black) or golden */
export type Skin = 'classic' | 'black' | 'golden' | 'glass' | 'dusk'
export type Accent = 'pastel' | 'mint' | 'pearl' | 'gold' | 'sky' | 'teal' | 'lavender' | 'rose' | 'coral' | 'sand'
export const ACCENTS: { id: Accent; color: string; label: string }[] = [
  { id: 'pastel', color: '#ffe98f', label: 'Pastel yellow' },
  { id: 'mint', color: '#9fe8b9', label: 'Light green' },
  { id: 'pearl', color: '#ffffff', label: 'White' },
  { id: 'gold', color: '#d4a537', label: 'Gold' },
  { id: 'sky', color: '#3b9be0', label: 'Sky' },
  { id: 'teal', color: '#14a89c', label: 'Teal' },
  { id: 'lavender', color: '#7c66e8', label: 'Lavender' },
  { id: 'rose', color: '#e0607f', label: 'Rose' },
  { id: 'coral', color: '#f2704a', label: 'Coral' },
  { id: 'sand', color: '#c9952c', label: 'Sand' },
]
interface Prefs extends PrayerSettings {
  lang: Lang
  theme: Theme
  skin: Skin
  accent: Accent
  /** true once the person picked an accent themselves */
  accentPicked?: boolean
  /** small sound effects (tasbih taps, points, badges…); off unless the person turns them on */
  soundFx: boolean
  reminderMin: number
  checkAfterMin: number
  shukrOn: boolean
  shukrTime: string
  morningOn: boolean
  /** play the 30-second adhan at each prayer time (on by default) */
  adhanOn: boolean
  /** which adhan voice plays (see ADHAN_VOICES) */
  adhanVoice?: string
  /** iPhone: next-prayer countdown in the Dynamic Island and on the lock screen (on by default) */
  liveActivity: boolean
  /** minutes before a prayer the Dynamic Island starts counting down (-1 = always, from the last prayer) */
  liveLead: number
  /** which prayers get the Dynamic Island */
  livePrayers: string[]
  /** show points, levels and badges (on by default; points keep counting while hidden) */
  rewardsOn: boolean
  onboarded: boolean
}

const DEFAULT_PREFS: Prefs = {
  lang: (navigator.language || 'en').startsWith('ar') ? 'ar' : (navigator.language || '').startsWith('ml') ? 'ml' : 'en',
  theme: 'system',
  skin: 'classic',
  accent: 'pastel',
  soundFx: false,
  shukrOn: true,
  shukrTime: '21:00',
  morningOn: true,
  adhanOn: true,
  liveActivity: true,
  liveLead: 10,
  livePrayers: ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'],
  rewardsOn: true,
  method: 'auto',
  madhab: 'auto',
  reminderMin: 10,
  checkAfterMin: 20,
  onboarded: false,
}

function loadPrefs(): Prefs {
  try {
    const p: Prefs = { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem('nk.prefs') || '{}') }
    // Pastel yellow is the new default; keep a colour only if the person chose it themselves.
    if (!p.accentPicked || !ACCENTS.some((a) => a.id === p.accent)) p.accent = DEFAULT_PREFS.accent
    return p
  } catch { return DEFAULT_PREFS }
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
    setIsAdmin(false) // never carry admin over from a previous account
    if (!user) return
    let live = true
    store.isAdmin(user.uid).then((a) => { if (live) setIsAdmin(a) })
    return () => { live = false }
  }, [user?.uid]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const root = document.documentElement
    root.lang = prefs.lang
    root.dir = prefs.lang === 'ar' ? 'rtl' : 'ltr'
    root.dataset.accent = prefs.accent
    const skin = prefs.skin || 'classic'
    if (skin === 'classic') delete root.dataset.skin; else root.dataset.skin = skin
    const apply = () => {
      // The black theme is always dark; classic and golden follow Light / Dark / System.
      const dark = skin === 'black' || skin === 'dusk' || prefs.theme === 'dark' || (prefs.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
      root.dataset.theme = dark ? 'dark' : 'light'
      const bg = getComputedStyle(root).getPropertyValue('--bg').trim()
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg || '#0f6b45')
    }
    apply()
    const mq = matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [prefs.lang, prefs.theme, prefs.accent, prefs.skin])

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
