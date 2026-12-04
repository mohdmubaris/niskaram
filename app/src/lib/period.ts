/**
 * Private period tracker for sisters. Stored ONLY on this device (localStorage), never in the
 * cloud, never visible to family or the admin. On period days the app treats the day as
 * "excused": reminders pause and the streak is kept (using the same neutral excused mark that
 * illness/travel days use, so nothing reveals the reason).
 */
import { useEffect, useState } from 'react'
import { dayKey } from './prayer'

export interface Period { start: string; end?: string }
export interface PeriodData {
  enabled: boolean
  periods: Period[]
  /** Ramadan fasts already made up (manual counter) */
  fastsMadeUp: number
}
const EMPTY: PeriodData = { enabled: false, periods: [], fastsMadeUp: 0 }
const key = (uid: string) => `nk.period.${uid}`
const DAY = 86400000

export function loadPeriod(uid: string): PeriodData {
  try { return { ...EMPTY, ...JSON.parse(localStorage.getItem(key(uid)) || '{}') } } catch { return EMPTY }
}
export function savePeriod(uid: string, d: PeriodData) {
  localStorage.setItem(key(uid), JSON.stringify(d))
  window.dispatchEvent(new Event('nk-period'))
}
export function deletePeriod(uid: string) {
  localStorage.removeItem(key(uid))
  window.dispatchEvent(new Event('nk-period'))
}

export function usePeriod(uid?: string) {
  const [d, setD] = useState<PeriodData>(() => (uid ? loadPeriod(uid) : EMPTY))
  useEffect(() => {
    if (!uid) return
    const on = () => setD(loadPeriod(uid))
    on()
    window.addEventListener('nk-period', on)
    return () => window.removeEventListener('nk-period', on)
  }, [uid])
  return d
}

const toDate = (k: string) => new Date(k + 'T12:00:00')
const diffDays = (a: string, b: string) => Math.round((toDate(b).getTime() - toDate(a).getTime()) / DAY)

/** The period happening today, if any (an open one, or one whose end is today or later). */
export function activePeriod(d: PeriodData, today = dayKey()) {
  if (!d.enabled) return null
  const p = d.periods[d.periods.length - 1]
  if (!p) return null
  if (p.start <= today && (!p.end || p.end >= today)) {
    // an open period older than 15 days was probably never closed: don't excuse forever
    if (!p.end && diffDays(p.start, today) > 15) return null
    return p
  }
  return null
}

/** Average cycle (start to start) and duration from the last cycles; sensible defaults otherwise. */
export function cycleStats(d: PeriodData) {
  const ps = d.periods.slice(-7)
  const gaps: number[] = []
  for (let i = 1; i < ps.length; i++) { const g = diffDays(ps[i - 1].start, ps[i].start); if (g >= 18 && g <= 45) gaps.push(g) }
  const lens = ps.filter((p) => p.end).map((p) => diffDays(p.start, p.end!) + 1).filter((n) => n >= 1 && n <= 15)
  const avg = (a: number[], f: number) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : f)
  return { cycle: avg(gaps, 28), length: avg(lens, 6) }
}

export function nextPeriodDate(d: PeriodData) {
  const last = d.periods[d.periods.length - 1]
  if (!last) return null
  const { cycle } = cycleStats(d)
  const n = toDate(last.start)
  n.setDate(n.getDate() + cycle)
  return n
}

const hijri = (date: Date) => {
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { month: 'numeric', year: 'numeric' }).formatToParts(date)
    return { m: Number(parts.find((p) => p.type === 'month')?.value), y: Number(parts.find((p) => p.type === 'year')?.value) }
  } catch { return { m: 0, y: 0 } }
}

/** Ramadan days that fell inside a recorded period (these fasts are made up later). */
export function ramadanFastsMissed(d: PeriodData) {
  let n = 0
  for (const p of d.periods) {
    const end = p.end || p.start
    for (let t = toDate(p.start); t <= toDate(end); t.setDate(t.getDate() + 1)) if (hijri(t).m === 9) n++
  }
  return n
}
