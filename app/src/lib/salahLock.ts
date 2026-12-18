import { useEffect, useState } from 'react'
import { Native, platform, ScreenTime } from './native'
import { dayKey, getTimes, PRAYERS, type Place, type Prayer, type PrayerSettings } from './prayer'
import type { DayLog } from './types'

/**
 * Salah Lock: the person locks their OWN chosen apps (Instagram, YouTube…) at prayer time.
 * The apps stay locked until they confirm "I've prayed" (or use a few emergency minutes).
 * Settings and chosen apps stay on this phone; the prayer itself is saved to the account as usual.
 *  - iPhone: Apple Screen Time (ScreenTimePlugin, scope "self"): locks even while SalahMate is closed.
 *  - Android: SalahMate's lock service (setSelfRules), needs usage access + display over other apps.
 */
export interface SalahLockSettings {
  on: boolean
  prayers: Prayer[]
  /** when the lock starts, in minutes from the adhan (−10 = 10 minutes before, 15 = 15 minutes after) */
  offset: number
  /** emergency minutes and how many a day */
  emergencyMin: number
  emergencyPerDay: number
  /** can't switch it off, change apps or move the start while apps are locked */
  strict: boolean
  /** Android: package names of the locked apps (iPhone keeps Apple's own app tokens natively) */
  apps: string[]
}

export const SL_DEFAULT: SalahLockSettings = { on: false, prayers: [...PRAYERS], offset: 0, emergencyMin: 3, emergencyPerDay: 3, strict: true, apps: [] }
export const SL_OFFSETS = [-15, -10, -5, 0, 10, 15, 20]
export const SL_EMERGENCY_MIN = [2, 3, 5]
export const SL_EMERGENCY_PER_DAY = [1, 2, 3, 5]
export const slSupported = platform === 'ios' || platform === 'android'

/** Apps people most often lose prayer time to: offered first in the Android list. */
export const SUGGESTED_APPS = [
  'com.instagram.android', 'com.google.android.youtube', 'com.facebook.katana', 'com.snapchat.android', 'com.whatsapp',
  'com.zhiliaoapp.musically', 'com.ss.android.ugc.trill', 'com.twitter.android', 'com.reddit.frontpage', 'com.netflix.mediaclient',
  'com.facebook.orca', 'org.telegram.messenger', 'com.pinterest', 'com.discord', 'tv.twitch.android.app', 'com.amazon.avod.thirdpartyclient',
]

const KEY = 'nk.salahLock'
const EM_KEY = 'nk.salahLock.em'
const EVT = 'nk-salahlock'

export function loadSalahLock(): SalahLockSettings {
  try { return { ...SL_DEFAULT, ...(JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<SalahLockSettings>) } } catch { return { ...SL_DEFAULT } }
}

export function saveSalahLock(patch: Partial<SalahLockSettings>) {
  const next = { ...loadSalahLock(), ...patch }
  localStorage.setItem(KEY, JSON.stringify(next))
  window.dispatchEvent(new Event(EVT))
  return next
}

export function useSalahLock(): [SalahLockSettings, (p: Partial<SalahLockSettings>) => void] {
  const [s, setS] = useState(loadSalahLock)
  useEffect(() => {
    const on = () => setS(loadSalahLock())
    window.addEventListener(EVT, on)
    return () => window.removeEventListener(EVT, on)
  }, [])
  return [s, saveSalahLock]
}

export function offsetLabel(m: number) {
  if (m === 0) return 'At the adhan'
  return m < 0 ? `${-m} min before` : `${m} min after`
}

export interface LockWindow { prayer: Prayer; start: number; end: number; day: string }

/**
 * One window per chosen prayer: from the adhan (± offset) to the next prayer (± offset).
 * Fajr ends at sunrise (its time is over then). Isha ends at midnight, so the night is never locked.
 */
export function lockWindows(place: Place, prefs: PrayerSettings, s: SalahLockSettings, date = new Date()): LockWindow[] {
  const day = getTimes(place, prefs, date)
  const t = day.times
  const midnight = new Date(date); midnight.setHours(23, 59, 0, 0)
  const off = s.offset * 60000
  return PRAYERS.flatMap((p, i) => {
    if (!s.prayers.includes(p)) return []
    const start = t[p].getTime() + off
    const end = Math.min(p === 'fajr' ? day.sunrise.getTime() : i < 4 ? t[PRAYERS[i + 1]].getTime() + off : midnight.getTime(), midnight.getTime())
    return end - start >= 15 * 60000 ? [{ prayer: p, start, end, day: dayKey(date) }] : []
  })
}

/** Any answer counts (prayed, jamaah, late, even missed): once answered, it never asks again. */
const isDone = (log: DayLog, p: Prayer) => !!log[p]

/** The prayer whose lock is on right now (not counting emergency minutes), if any. */
export function duePrayer(place: Place | null | undefined, prefs: PrayerSettings, s: SalahLockSettings, log: DayLog, now = Date.now()): LockWindow | undefined {
  if (!place || !s.on || log.excused) return undefined
  return lockWindows(place, prefs, s, new Date(now)).find((w) => now >= w.start && now < w.end && !isDone(log, w.prayer))
}

/** The next lock that will start, for "Next lock: Asr at 3:42". */
export function nextLock(place: Place, prefs: PrayerSettings, s: SalahLockSettings, now = Date.now()) {
  if (!s.on) return undefined
  const today = new Date(now), tomorrow = new Date(now); tomorrow.setDate(today.getDate() + 1)
  return [...lockWindows(place, prefs, s, today), ...lockWindows(place, prefs, s, tomorrow)].find((w) => w.start > now)
}

/* ---------------- emergency minutes (Android; iPhone counts natively) ---------------- */

function emState(): { day: string; used: number; until: number } {
  try {
    const e = JSON.parse(localStorage.getItem(EM_KEY) || '{}')
    return e.day === dayKey() ? { day: e.day, used: e.used || 0, until: e.until || 0 } : { day: dayKey(), used: 0, until: e.until || 0 }
  } catch { return { day: dayKey(), used: 0, until: 0 } }
}

export interface SelfState { locked: string; emergencyUntil: number; emergencyLeft: number; buttons?: boolean }

/** Native truth on iPhone (it also knows about "I've prayed" taps on the lock screen); local elsewhere. */
export async function selfState(s: SalahLockSettings): Promise<SelfState> {
  if (platform === 'ios') {
    try { return await ScreenTime.selfState() } catch { /* older build */ }
  }
  const e = emState()
  return { locked: '', emergencyUntil: e.until, emergencyLeft: Math.max(0, s.emergencyPerDay - e.used) }
}

export async function takeEmergency(s: SalahLockSettings, minutes: number): Promise<SelfState & { ok: boolean }> {
  if (platform === 'ios') return ScreenTime.selfEmergency({ minutes })
  const e = emState()
  if (e.used >= s.emergencyPerDay) return { ok: false, locked: '', emergencyUntil: e.until, emergencyLeft: 0 }
  const until = Date.now() + minutes * 60000
  localStorage.setItem(EM_KEY, JSON.stringify({ day: e.day, used: e.used + 1, until }))
  return { ok: true, locked: '', emergencyUntil: until, emergencyLeft: Math.max(0, s.emergencyPerDay - e.used - 1) }
}

/* ---------------- hand the settings to the phone ---------------- */

const minuteOfDay = (ms: number) => { const d = new Date(ms); return d.getHours() * 60 + d.getMinutes() }

/**
 * Pushes the settings, today's prayed prayers and the prayer times to the phone's lock.
 * iPhone: daily repeating windows (minutes of the day), so it keeps working while the app is closed.
 * Android: exact windows for today and the next two days.
 */
export async function pushSalahLock(place: Place | null | undefined, prefs: PrayerSettings, s: SalahLockSettings, log: DayLog,
  name: (p: Prayer) => string): Promise<SelfState | undefined> {
  if (!place || !slSupported) return undefined
  const today = dayKey()
  const done = PRAYERS.filter((p) => isDone(log, p)).map((p) => `${today}:${p}`)
  if (platform === 'ios') {
    const windows = lockWindows(place, prefs, s).map((w) => ({ key: w.prayer, name: name(w.prayer), start: minuteOfDay(w.start), end: minuteOfDay(w.end) }))
    try {
      return await ScreenTime.setSelfLock({ on: s.on, windows, done, excusedDay: log.excused ? today : '', emergencyMin: s.emergencyMin, emergencyPerDay: s.emergencyPerDay })
    } catch { return undefined }
  }
  const days = [0, 1, 2].map((n) => { const d = new Date(); d.setDate(d.getDate() + n); return d })
  const windows = days.flatMap((d) => lockWindows(place, prefs, s, d))
    .filter((w) => !(log.excused && w.day === today))
    .map((w) => ({ start: w.start, end: w.end, key: `${w.day}:${w.prayer}`, title: `Have you prayed ${name(w.prayer)}?` }))
  await Native.setSelfRules({
    // none chosen yet: the usual time-stealers lock
    enabled: s.on, blocked: s.apps.length ? s.apps : SUGGESTED_APPS, manualUntil: 0, unlockUntil: emState().until,
    windows, done, reason: 'Time for salah', body: '',
  }).catch(() => {})
  return selfState(s)
}
