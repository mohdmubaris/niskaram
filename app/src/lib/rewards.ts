/**
 * Points, levels, badges and the weekly family challenge.
 *
 * Badges are generated from ladders of milestones per metric (prayers on time, jamaah, Fajr,
 * perfect days, streaks, fasting, gratitude…), 500+ in total, ordered from easy to very hard by
 * roughly how many days of steady effort each one takes. The owner can rename, re-icon, re-target,
 * switch off or add badges, and change the point values, from the admin dashboard. Those changes
 * live in Firestore (content/rewards) and are merged on top of the built-in catalog here.
 */
import { dayKey, PRAYERS, type Prayer } from './prayer'
import type { DayLog, Profile, Status } from './types'

/* ------------------------------------------------------------------ */
/* Points                                                              */
/* ------------------------------------------------------------------ */
export interface PointRules { jamaah: number; prayed: number; late: number; missed: number; perfect: number; fast: number; shukr: number }
export const DEFAULT_RULES: PointRules = { jamaah: 10, prayed: 6, late: 3, missed: 0, perfect: 10, fast: 5, shukr: 2 }

/** Owner's overrides, loaded from Firestore content/rewards. */
export interface RewardsConfig {
  rules?: Partial<PointRules>
  /** per-badge edits: name, icon, desc, threshold, active */
  overrides?: Record<string, Partial<Pick<BadgeDef, 'name' | 'icon' | 'desc' | 'threshold' | 'active'>>>
  /** badges the owner added */
  custom?: BadgeDef[]
}
let config: RewardsConfig = {}
let cache: { all: BadgeDef[]; active: BadgeDef[] } | null = null
export function setRewardsConfig(c: RewardsConfig | null) {
  config = c || {}; cache = null
  window.dispatchEvent(new Event('nk-rewards-config'))
}
export const getRewardsConfig = () => config

/**
 * Everyone always earns their own points, levels and badges. `pointsOn()` means the parents
 * chose to SHARE them with the family (the weekly family challenge); when off they stay private.
 */
/** id of the family-wide settings doc (in families/{fid}/controls, which parents can write) */
export const FAMILY_SETTINGS = '_family'
let familyPointsOn = true
export const pointsOn = () => familyPointsOn
export function setPointsEnabled(on: boolean) {
  if (familyPointsOn === on) return
  familyPointsOn = on
  window.dispatchEvent(new Event('nk-rewards-config'))
}
export const pointRules = (): PointRules => ({ ...DEFAULT_RULES, ...(config.rules || {}) })

export function dayPoints(d?: DayLog): number {
  if (!d) return 0
  const r = pointRules()
  let p = 0, good = 0
  for (const pr of PRAYERS) {
    const s = d[pr]
    if (!s) continue
    p += r[s] || 0
    if (s !== 'missed') good++
  }
  if (good === 5) p += r.perfect
  if (d.fast) p += r.fast
  p += (d.shukr || []).length * r.shukr
  return p
}

/** Monday of the week containing `d`, as a day key. */
export function weekKeyOf(d = new Date()) {
  const m = new Date(d)
  m.setHours(0, 0, 0, 0)
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7))
  return dayKey(m)
}

export function weekPointsFrom(h: Record<string, DayLog>, now = new Date()) {
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
  let sum = 0
  for (let d = new Date(start); d <= now; d.setDate(d.getDate() + 1)) sum += dayPoints(h[dayKey(d)])
  return sum
}

export const currentWeekPoints = (p: Profile) => (p.weekKey === weekKeyOf() ? p.weekPoints || 0 : 0)

/* ------------------------------------------------------------------ */
/* Levels                                                              */
/* ------------------------------------------------------------------ */
export const LEVELS = [
  { min: 0, name: 'Seedling', icon: '🌱' },
  { min: 100, name: 'Sprout', icon: '🌿' },
  { min: 300, name: 'Blossom', icon: '🌸' },
  { min: 700, name: 'Palm', icon: '🌴' },
  { min: 1500, name: 'Star', icon: '⭐' },
  { min: 3000, name: 'Crescent', icon: '🌙' },
  { min: 6000, name: 'Lantern', icon: '🏮' },
  { min: 10000, name: 'Guiding Light', icon: '✨' },
  { min: 20000, name: 'Garden of Jannah', icon: '🏞️' },
  { min: 40000, name: 'Firdaus Seeker', icon: '🕊️' },
]

export function levelFor(points = 0) {
  let i = 0
  while (i + 1 < LEVELS.length && points >= LEVELS[i + 1].min) i++
  const cur = LEVELS[i], next = LEVELS[i + 1]
  const progress = next ? (points - cur.min) / (next.min - cur.min) : 1
  return { index: i, ...cur, next, progress, toNext: next ? next.min - points : 0 }
}

/* ------------------------------------------------------------------ */
/* All-time stats (kept on the profile, updated with every change)     */
/* ------------------------------------------------------------------ */
export type Stats = Record<string, number>
const onTime = (s?: Status) => s === 'jamaah' || s === 'prayed'

/** What one day contributes to the all-time counters. */
export function dayStats(d?: DayLog): Stats {
  const s: Stats = {}
  if (!d) return s
  const add = (k: string, n = 1) => { s[k] = (s[k] || 0) + n }
  let good = 0, any = false
  for (const p of PRAYERS) {
    const st = d[p]
    if (!st) continue
    any = true
    if (st !== 'missed') { add('prayers'); good++ }
    if (onTime(st)) { add('onTime'); add(`onTime_${p}`) }
    if (st === 'jamaah') { add('jamaah'); add(`jamaah_${p}`) }
    if (st === 'late') add('late')
  }
  if (good === 5) add('perfectDays')
  if (d.fast) add('fasts')
  if (d.shukr?.length) add('shukr', d.shukr.length)
  if (any) add('activeDays')
  return s
}

export function mergeStats(a: Stats = {}, b: Stats = {}, sign = 1): Stats {
  const out: Stats = { ...a }
  for (const [k, v] of Object.entries(b)) out[k] = Math.max(0, (out[k] || 0) + sign * v)
  return out
}

/* ------------------------------------------------------------------ */
/* Badge catalog                                                       */
/* ------------------------------------------------------------------ */
export type Tier = 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'legend'
export const TIERS: { id: Tier; label: string; maxDays: number }[] = [
  { id: 'bronze', label: 'Bronze', maxDays: 3 },
  { id: 'silver', label: 'Silver', maxDays: 21 },
  { id: 'gold', label: 'Gold', maxDays: 90 },
  { id: 'platinum', label: 'Platinum', maxDays: 365 },
  { id: 'diamond', label: 'Diamond', maxDays: 1100 },
  { id: 'legend', label: 'Legend', maxDays: Infinity },
]
const tierFor = (days: number): Tier => TIERS.find((t) => days <= t.maxDays)!.id

export interface MetricDef {
  id: string
  label: string
  icon: string
  /** category for filters */
  group: 'Prayers' | 'Jamaah' | 'On time' | 'Streaks' | 'Good deeds' | 'Family' | 'Points'
  /** rough units per day for a steady person, used to order badges by difficulty */
  perDay: number
  desc: (n: string) => string
  ladder: number[]
}

const P_NAME: Record<Prayer, string> = { fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' }
const P_ICON: Record<Prayer, string> = { fajr: '🌅', dhuhr: '☀️', asr: '🌤️', maghrib: '🌇', isha: '🌙' }
const BIG = [1, 3, 5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 100, 125, 150, 200, 250, 300, 400, 500, 600, 750, 1000, 1250, 1500, 2000, 2500, 3000, 4000, 5000, 6000, 7500, 10000, 12500, 15000, 20000]
const MID = [1, 3, 5, 7, 10, 14, 20, 25, 30, 40, 50, 60, 75, 90, 100, 120, 150, 180, 200, 250, 300, 365, 400, 500, 600, 730, 900, 1000, 1250, 1500, 2000, 2500, 3000, 3650]
const PER = [1, 3, 7, 14, 21, 30, 40, 50, 75, 100, 150, 200, 250, 300, 365, 500, 730, 1000, 1500, 2000, 2500, 3000, 3650]

export const METRICS: MetricDef[] = [
  { id: 'prayers', label: 'Prayers', icon: '🤲', group: 'Prayers', perDay: 5, desc: (n) => `Pray ${n} prayers`, ladder: BIG },
  { id: 'onTime', label: 'On time', icon: '⏰', group: 'On time', perDay: 4, desc: (n) => `Pray ${n} prayers on time`, ladder: BIG.slice(1) },
  { id: 'jamaah', label: 'Jamaah', icon: '🕌', group: 'Jamaah', perDay: 2, desc: (n) => `Pray ${n} prayers in jamaah`, ladder: BIG.slice(0, 33) },
  { id: 'perfectDays', label: 'Perfect days', icon: '🌟', group: 'Prayers', perDay: 0.9, desc: (n) => `${n} days with all five prayers`, ladder: MID },
  { id: 'bestStreak', label: 'Streak', icon: '🔥', group: 'Streaks', perDay: 0.8, desc: (n) => `Reach a ${n}-day streak`, ladder: [2, ...MID.slice(1)] },
  { id: 'activeDays', label: 'Faithful days', icon: '📅', group: 'Streaks', perDay: 1, desc: (n) => `Log prayers on ${n} days`, ladder: MID },
  ...PRAYERS.map((p): MetricDef => ({ id: `onTime_${p}`, label: `${P_NAME[p]} on time`, icon: P_ICON[p], group: 'On time', perDay: p === 'fajr' ? 0.7 : 0.9, desc: (n) => `Pray ${P_NAME[p]} on time ${n} times`, ladder: PER })),
  ...PRAYERS.map((p): MetricDef => ({ id: `jamaah_${p}`, label: `${P_NAME[p]} in jamaah`, icon: '🕌', group: 'Jamaah', perDay: p === 'fajr' ? 0.25 : 0.4, desc: (n) => `Pray ${P_NAME[p]} in jamaah ${n} times`, ladder: PER.slice(0, 20) })),
  { id: 'fasts', label: 'Fasting', icon: '🌙', group: 'Good deeds', perDay: 0.12, desc: (n) => `Fast ${n} days`, ladder: [1, 3, 5, 7, 10, 15, 20, 25, 30, 40, 50, 60, 75, 90, 100, 120, 150, 180, 200, 250, 300, 365, 500] },
  { id: 'shukr', label: 'Gratitude', icon: '💚', group: 'Good deeds', perDay: 0.6, desc: (n) => `Write ${n} gratitude notes`, ladder: [1, 3, 5, 7, 10, 15, 20, 30, 40, 50, 75, 100, 150, 200, 250, 300, 365, 500, 750, 1000] },
  { id: 'tasbih', label: 'Dhikr', icon: '📿', group: 'Good deeds', perDay: 99, desc: (n) => `Say ${n} dhikr on the tasbih`, ladder: [33, 99, 100, 333, 500, 1000, 2000, 3333, 5000, 10000, 20000, 33333, 50000, 100000, 250000, 500000, 1000000] },
  { id: 'nudgesSent', label: 'Cheerleader', icon: '💌', group: 'Family', perDay: 0.4, desc: (n) => `Send ${n} kind reminders`, ladder: [1, 3, 5, 10, 20, 30, 50, 75, 100, 150, 200, 300, 500, 750, 1000] },
  { id: 'points', label: 'Points', icon: '💎', group: 'Points', perDay: 45, desc: (n) => `Earn ${n} points`, ladder: [10, 50, 100, 250, 500, 750, 1000, 1500, 2000, 3000, 4000, 5000, 7500, 10000, 15000, 20000, 25000, 30000, 40000, 50000, 75000, 100000, 150000] },
]
export const metricById = (id: string) => METRICS.find((m) => m.id === id)

export interface BadgeDef {
  id: string
  metric: string
  threshold: number
  icon: string
  name: string
  desc: string
  tier: Tier
  /** estimated days of steady effort; used for easy → hard order */
  days: number
  active?: boolean
  custom?: boolean
}

const fmt = (n: number) => n.toLocaleString('en')

function build(m: MetricDef, threshold: number): BadgeDef {
  const days = threshold / m.perDay
  let desc = m.desc(fmt(threshold))
  if (threshold === 1) desc = desc.replace(/ 1 ((?:\w+ )?)(\w+?)s\b/, ' 1 $1$2') // "1 prayers" → "1 prayer"
  return { id: `${m.id}-${threshold}`, metric: m.id, threshold, icon: m.icon, name: `${m.label} ${fmt(threshold)}`, desc, tier: tierFor(days), days }
}

/** The built-in catalog (500+), before the owner's edits. */
export const DEFAULT_BADGES: BadgeDef[] = METRICS.flatMap((m) => m.ladder.map((t) => build(m, t)))

/** Catalog with the owner's edits applied. `all` includes switched-off badges (for the admin). */
export function badgeCatalog() {
  if (cache) return cache
  const ov = config.overrides || {}
  const merged = [...DEFAULT_BADGES, ...(config.custom || []).map((b) => ({ ...b, custom: true }))].map((b) => {
    const o = ov[b.id] || {}
    const threshold = o.threshold ?? b.threshold
    const m = metricById(b.metric)
    const days = m ? threshold / m.perDay : b.days
    return { ...b, ...o, threshold, days, tier: tierFor(days), active: (o.active ?? b.active) !== false }
  }).sort((a, b) => a.days - b.days || a.threshold - b.threshold)
  cache = { all: merged, active: merged.filter((b) => b.active) }
  return cache
}
export const activeBadges = () => badgeCatalog().active
export const badgeById = (id: string) => badgeCatalog().all.find((b) => b.id === id)

export interface BadgeCtx { stats: Stats; streak: number; bestStreak: number; points: number; nudgesSent: number; tasbih: number }
export function metricValue(metric: string, c: BadgeCtx) {
  if (metric === 'points') return c.points
  if (metric === 'bestStreak') return Math.max(c.bestStreak, c.streak)
  if (metric === 'nudgesSent') return c.nudgesSent
  if (metric === 'tasbih') return c.tasbih
  return c.stats[metric] || 0
}
export function ctxFromProfile(p: Profile): BadgeCtx {
  return { stats: p.stats || {}, streak: p.streak || 0, bestStreak: p.bestStreak || 0, points: p.points || 0, nudgesSent: p.nudgesSent || 0, tasbih: p.tasbihTotal || 0 }
}

/** Badge ids newly earned given the context and what's already owned. */
export function newBadges(c: BadgeCtx, owned: string[] = []) {
  const have = new Set(owned)
  return activeBadges().filter((b) => !have.has(b.id) && metricValue(b.metric, c) >= b.threshold).map((b) => b.id)
}
