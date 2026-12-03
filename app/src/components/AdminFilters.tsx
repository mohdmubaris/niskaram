import { useMemo, useState } from 'react'
import type { Family, Presence, Profile, Role } from '../lib/types'

/** Dashboard-wide filters. Every section (overview, analytics, users, families, rewards) shows only the matching people. */
export interface AdminFilter {
  period: 'all' | 'today' | '7d' | '30d' | '90d' | '365d' | 'custom'
  from?: string
  to?: string
  /** what the period applies to: when they joined, or when they were last active */
  periodBy: 'joined' | 'active'
  country: string
  device: string
  role: 'all' | Role
  status: 'all' | 'active' | 'suspended'
  family: 'all' | 'yes' | 'no'
}
export const EMPTY_FILTER: AdminFilter = { period: 'all', periodBy: 'joined', country: 'all', device: 'all', role: 'all', status: 'all', family: 'all' }

const DAY = 86400000
const PERIODS: [AdminFilter['period'], string][] = [['all', 'All time'], ['today', 'Today'], ['7d', '7 days'], ['30d', '30 days'], ['90d', '3 months'], ['365d', '12 months'], ['custom', 'Custom…']]

function range(f: AdminFilter): [number, number] | null {
  const now = Date.now()
  const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0)
  switch (f.period) {
    case 'today': return [startOfToday.getTime(), now]
    case '7d': return [now - 7 * DAY, now]
    case '30d': return [now - 30 * DAY, now]
    case '90d': return [now - 90 * DAY, now]
    case '365d': return [now - 365 * DAY, now]
    case 'custom': {
      const a = f.from ? new Date(f.from + 'T00:00:00').getTime() : 0
      const b = f.to ? new Date(f.to + 'T23:59:59').getTime() : now
      return [a, b]
    }
    default: return null
  }
}

export const deviceOf = (p?: Presence) => (p ? `${p.os} ${p.kind}`.trim() : 'Unknown')

export function applyAdminFilter(f: AdminFilter, users: Profile[] | null, pres: Record<string, Presence>, families: Family[] | null) {
  if (!users) return { users, pres, families }
  const r = range(f)
  const list = users.filter((u) => {
    const p = pres[u.uid]
    if (r) {
      const t = f.periodBy === 'joined' ? u.createdAt || 0 : p?.lastSeen || 0
      if (t < r[0] || t > r[1]) return false
    }
    if (f.country !== 'all' && (p?.country || 'Unknown') !== f.country) return false
    if (f.device !== 'all' && (p?.os || 'Unknown') !== f.device) return false
    if (f.role !== 'all' && u.role !== f.role) return false
    if (f.status === 'active' && u.disabled) return false
    if (f.status === 'suspended' && !u.disabled) return false
    if (f.family === 'yes' && !u.familyId) return false
    if (f.family === 'no' && u.familyId) return false
    return true
  })
  const ids = new Set(list.map((u) => u.uid))
  const fp = Object.fromEntries(Object.entries(pres).filter(([id]) => ids.has(id)))
  const ff = families ? families.filter((fam) => fam.members.some((m) => ids.has(m))) : families
  return { users: list, pres: fp, families: ff }
}

export function activeCount(f: AdminFilter) {
  return (f.period !== 'all' ? 1 : 0) + (f.country !== 'all' ? 1 : 0) + (f.device !== 'all' ? 1 : 0) + (f.role !== 'all' ? 1 : 0) + (f.status !== 'all' ? 1 : 0) + (f.family !== 'all' ? 1 : 0)
}

export function AdminFilterBar({ f, set, pres, total, shown }: { f: AdminFilter; set: (f: AdminFilter) => void; pres: Record<string, Presence>; total: number; shown: number }) {
  const [open, setOpen] = useState(false)
  const countries = useMemo(() => Array.from(new Set(Object.values(pres).map((p) => p.country || 'Unknown'))).sort(), [pres])
  const devices = useMemo(() => Array.from(new Set(Object.values(pres).map((p) => p.os || 'Unknown'))).sort(), [pres])
  const n = activeCount(f)
  const patch = (p: Partial<AdminFilter>) => set({ ...f, ...p })
  const chips: [string, () => void][] = []
  if (f.period !== 'all') chips.push([`${f.periodBy === 'joined' ? 'Joined' : 'Active'}: ${f.period === 'custom' ? `${f.from || '…'} → ${f.to || 'today'}` : PERIODS.find((p) => p[0] === f.period)?.[1]}`, () => patch({ period: 'all' })])
  if (f.country !== 'all') chips.push([`🌍 ${f.country}`, () => patch({ country: 'all' })])
  if (f.device !== 'all') chips.push([`📱 ${f.device}`, () => patch({ device: 'all' })])
  if (f.role !== 'all') chips.push([`👤 ${f.role}`, () => patch({ role: 'all' })])
  if (f.status !== 'all') chips.push([f.status === 'active' ? '✅ Active' : '⛔ Suspended', () => patch({ status: 'all' })])
  if (f.family !== 'all') chips.push([f.family === 'yes' ? '👨‍👩‍👧 In a family' : '🙂 No family', () => patch({ family: 'all' })])

  return (
    <div className={`adm-filters ${open ? 'open' : ''}`}>
      <div className="adm-filters-top">
        <div className="adm-periods">
          {PERIODS.map(([id, label]) => <button key={id} className={f.period === id ? 'on' : ''} onClick={() => patch({ period: id })}>{label}</button>)}
        </div>
        <button className={`btn small ${n ? '' : 'ghost'}`} onClick={() => setOpen((o) => !o)}>⚙︎ Filters{n ? ` · ${n}` : ''}</button>
      </div>

      {f.period === 'custom' && (
        <div className="row adm-custom" style={{ flexWrap: 'wrap' }}>
          <label className="field"><span>From</span><input className="input" type="date" value={f.from || ''} onChange={(e) => patch({ from: e.target.value })} /></label>
          <label className="field"><span>To</span><input className="input" type="date" value={f.to || ''} onChange={(e) => patch({ to: e.target.value })} /></label>
        </div>
      )}

      {open && (
        <div className="adm-filter-grid">
          <label className="field"><span>Date applies to</span>
            <select className="input" value={f.periodBy} onChange={(e) => patch({ periodBy: e.target.value as AdminFilter['periodBy'] })}><option value="joined">When they joined</option><option value="active">When last active</option></select></label>
          <label className="field"><span>Country</span>
            <select className="input" value={f.country} onChange={(e) => patch({ country: e.target.value })}><option value="all">All countries</option>{countries.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label className="field"><span>Device</span>
            <select className="input" value={f.device} onChange={(e) => patch({ device: e.target.value })}><option value="all">All devices</option>{devices.map((d) => <option key={d}>{d}</option>)}</select></label>
          <label className="field"><span>Role</span>
            <select className="input" value={f.role} onChange={(e) => patch({ role: e.target.value as AdminFilter['role'] })}><option value="all">Everyone</option><option value="parent">Parents</option><option value="child">Children</option><option value="adult">Adults / others</option></select></label>
          <label className="field"><span>Account</span>
            <select className="input" value={f.status} onChange={(e) => patch({ status: e.target.value as AdminFilter['status'] })}><option value="all">Any</option><option value="active">Active</option><option value="suspended">Suspended</option></select></label>
          <label className="field"><span>Family</span>
            <select className="input" value={f.family} onChange={(e) => patch({ family: e.target.value as AdminFilter['family'] })}><option value="all">Any</option><option value="yes">In a family</option><option value="no">Not in a family</option></select></label>
        </div>
      )}

      {(chips.length > 0) && (
        <div className="adm-chips">
          <span className="faint" style={{ fontSize: 12, fontWeight: 700 }}>Showing {shown} of {total}</span>
          {chips.map(([label, clear]) => <button key={label} className="adm-chip" onClick={clear}>{label} <b>×</b></button>)}
          <button className="link-btn" style={{ marginTop: 0 }} onClick={() => set(EMPTY_FILTER)}>Clear all</button>
        </div>
      )}
    </div>
  )
}
