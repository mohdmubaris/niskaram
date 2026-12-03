import { dayKey, PRAYERS } from './prayer'
import type { DayLog } from './types'

/** Points for one day of salah. Jamaah is worth the most; a full day and a fast earn a bonus. */
export function dayPoints(log?: DayLog) {
  if (!log) return 0
  let pts = 0, done = 0
  for (const p of PRAYERS) {
    const s = log[p]
    if (s === 'jamaah') { pts += 15; done++ }
    else if (s === 'prayed') { pts += 10; done++ }
    else if (s === 'late') { pts += 5; done++ }
  }
  if (done === 5) pts += 10
  if (log.fast) pts += 10
  return pts
}

export interface Level { name: string; icon: string; min: number }
export const LEVELS: Level[] = [
  { name: 'Seedling', icon: '🌱', min: 0 },
  { name: 'Sprout', icon: '🌿', min: 150 },
  { name: 'Blossom', icon: '🌸', min: 500 },
  { name: 'Palm tree', icon: '🌴', min: 1200 },
  { name: 'Garden', icon: '🏡', min: 2500 },
  { name: 'Oasis', icon: '🏝️', min: 5000 },
  { name: 'Shining star', icon: '🌟', min: 9000 },
  { name: 'Full moon', icon: '🌕', min: 15000 },
]

export function levelFor(points: number) {
  let i = 0
  while (i < LEVELS.length - 1 && points >= LEVELS[i + 1].min) i++
  const cur = LEVELS[i], next = LEVELS[i + 1]
  const pct = next ? (points - cur.min) / (next.min - cur.min) : 1
  return { index: i, cur, next, pct: Math.max(0, Math.min(1, pct)), toNext: next ? next.min - points : 0 }
}

export interface Badge { id: string; icon: string; name: string; how: string }
export const BADGES: Badge[] = [
  { id: 'first', icon: '🤲', name: 'First step', how: 'Log your first prayer' },
  { id: 'full', icon: '⭐', name: 'All five', how: 'Pray all 5 in one day' },
  { id: 'streak3', icon: '🔥', name: '3-day flame', how: 'All 5 prayers, 3 days in a row' },
  { id: 'streak7', icon: '💎', name: 'Week of light', how: 'All 5 prayers, 7 days in a row' },
  { id: 'streak30', icon: '👑', name: 'Month of light', how: 'All 5 prayers, 30 days in a row' },
  { id: 'fajr7', icon: '🌄', name: 'Fajr hero', how: 'Pray Fajr on time 7 times' },
  { id: 'jamaah10', icon: '🕌', name: 'Masjid friend', how: 'Pray 10 times in jamaah' },
  { id: 'jamaah50', icon: '🏆', name: 'Masjid champion', how: 'Pray 50 times in jamaah' },
  { id: 'fast3', icon: '🌙', name: 'Fasting heart', how: 'Fast 3 days' },
  { id: 'p100', icon: '💯', name: '100 prayers', how: 'Log 100 prayers' },
  { id: 'p500', icon: '🌳', name: '500 prayers', how: 'Log 500 prayers' },
  { id: 'shukr7', icon: '💚', name: 'Grateful', how: 'Write shukr on 7 days' },
]

export interface Rewards { points: number; week: number; weekOf: string; badges: string[] }

/** Monday of the week that holds `d`, as a day key. */
export function weekOf(d = new Date()) {
  const m = new Date(d); m.setHours(12, 0, 0, 0)
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7))
  return dayKey(m)
}

export function computeRewards(hist: Record<string, DayLog>, streak: number): Rewards {
  const wk = weekOf()
  let points = 0, week = 0, prayers = 0, jamaah = 0, fajr = 0, fasts = 0, shukr = 0, full = 0
  for (const [k, log] of Object.entries(hist)) {
    const pts = dayPoints(log)
    points += pts
    if (k >= wk) week += pts
    let done = 0
    for (const p of PRAYERS) {
      const s = log[p]
      if (s && s !== 'missed') { prayers++; done++ }
      if (s === 'jamaah') jamaah++
      if (p === 'fajr' && (s === 'jamaah' || s === 'prayed')) fajr++
    }
    if (done === 5) full++
    if (log.fast) fasts++
    if (log.shukr?.length) shukr++
  }
  points += streak * 5
  const has: Record<string, boolean> = {
    first: prayers > 0, full: full > 0, streak3: streak >= 3, streak7: streak >= 7, streak30: streak >= 30,
    fajr7: fajr >= 7, jamaah10: jamaah >= 10, jamaah50: jamaah >= 50, fast3: fasts >= 3,
    p100: prayers >= 100, p500: prayers >= 500, shukr7: shukr >= 7,
  }
  return { points, week, weekOf: wk, badges: BADGES.filter((b) => has[b.id]).map((b) => b.id) }
}
