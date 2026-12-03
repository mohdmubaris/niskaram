import { useEffect, useMemo, useState } from 'react'
import { Skeleton } from '../components/ui'
import { store } from '../lib/store'
import type { Presence, Profile } from '../lib/types'

const MIN = 60000, DAY = 86400000
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
type Period = 'live' | 'today' | '7d' | '30d' | 'all'
const PERIODS: { id: Period; label: string }[] = [
  { id: 'live', label: 'Live' }, { id: 'today', label: 'Today' }, { id: '7d', label: '7 days' }, { id: '30d', label: '30 days' }, { id: 'all', label: 'All time' },
]
const since = (p: Period, now: number) => p === 'live' ? now - 3 * MIN : p === 'today' ? new Date(new Date(now).toDateString()).getTime() : p === '7d' ? now - 7 * DAY : p === '30d' ? now - 30 * DAY : 0

function flag(cc?: string) {
  if (!cc || cc.length !== 2) return '🌍'
  return String.fromCodePoint(...[...cc.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0)))
}

function count<T>(list: T[], key: (x: T) => string) {
  const m = new Map<string, number>()
  for (const x of list) { const k = key(x) || 'Unknown'; m.set(k, (m.get(k) || 0) + 1) }
  return [...m.entries()].sort((a, b) => b[1] - a[1])
}

/** Ranked horizontal bars: label, bar, count and share. One hue, values in text ink. */
function RankBars({ rows, total, icon }: { rows: [string, number][]; total: number; icon?: (k: string) => string }) {
  if (!rows.length) return <p className="faint" style={{ marginTop: 10 }}>No data yet for this period.</p>
  const max = rows[0][1]
  const shown = rows.slice(0, 8)
  const rest = rows.slice(8).reduce((a, r) => a + r[1], 0)
  const all: [string, number][] = rest ? [...shown, ['Other', rest]] : shown
  return (
    <div className="rank" role="table">
      {all.map(([k, v]) => (
        <div key={k} className="rank-row" role="row" title={`${k}: ${v} (${Math.round((v / total) * 100)}%)`}>
          <span className="rank-label" role="cell">{icon ? icon(k) + ' ' : ''}{k}</span>
          <span className="rank-track"><i style={{ width: `${Math.max(2, (v / max) * 100)}%` }} /></span>
          <span className="rank-val" role="cell">{v}<small> {Math.round((v / total) * 100)}%</small></span>
        </div>
      ))}
    </div>
  )
}

/** Vertical bars over time with a hover tooltip. Single series, so no legend. */
function TimeBars({ data }: { data: { label: string; full: string; v: number }[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(1, ...data.map((d) => d.v))
  const peak = data.findIndex((d) => d.v === max && max > 0)
  return (
    <div className="tbars">
      <div className="tb-plot">
        {[0.5, 1].map((g) => <div key={g} className="tb-grid" style={{ bottom: `${g * 100}%` }}><span>{Math.round(max * g)}</span></div>)}
        {data.map((d, i) => (
          <div key={d.full} className="tb-col" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onClick={() => setHover(i)}>
            {(i === peak || i === data.length - 1) && hover === null && d.v > 0 && <span className="tb-lab" style={{ bottom: `calc(${(d.v / max) * 100}% + 4px)` }}>{d.v}</span>}
            <i style={{ height: `${(d.v / max) * 100}%` }} className={hover === i ? 'on' : ''} />
            {hover === i && <div className="tb-tip" style={{ bottom: `calc(${(d.v / max) * 100}% + 8px)` }}><b>{d.v}</b><span>{d.full}</span></div>}
          </div>
        ))}
      </div>
      <div className="tb-axis">{data.map((d, i) => <span key={d.full}>{data.length > 8 && i % 2 ? '' : d.label}</span>)}</div>
    </div>
  )
}

export function ago(ms: number, now = Date.now()) {
  const m = Math.round((now - ms) / MIN)
  if (m < 1) return 'now'
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  return new Date(ms).toLocaleDateString()
}

function OnlineNow({ pres, users, now }: { pres: Presence[]; users: Profile[]; now: number }) {
  const on = pres.filter((p) => p.lastSeen >= now - 5 * MIN).sort((a, b) => b.lastSeen - a.lastSeen)
  const byId = new Map(users.map((u) => [u.uid, u]))
  return (
    <div className="card">
      <h3><span className="live-dot" /> Online now · {on.length}</h3>
      {on.length === 0 ? <p className="faint" style={{ marginTop: 8 }}>Nobody has the app open right now.</p> : on.slice(0, 20).map((p) => {
        const u = byId.get(p.uid)
        return (
          <div key={p.uid} className="list-item" style={{ padding: '10px 2px' }}>
            <div className="avatar" style={{ width: 38, height: 38, fontSize: 18 }}>{u?.avatar || '🙂'}</div>
            <div className="grow"><b>{u?.name || 'User'}</b><p className="faint">{flag(p.countryCode)} {p.city || p.country || 'Unknown'} · {p.os} {p.kind.toLowerCase()}</p></div>
            <span className="faint">{ago(p.lastSeen, now)}</span>
          </div>
        )
      })}
    </div>
  )
}

export { flag }

export function AdminAnalytics({ users }: { users: Profile[] | null }) {
  const [pres, setPres] = useState<Presence[] | null>(null)
  const [period, setPeriod] = useState<Period>('30d')
  const [scale, setScale] = useState<'month' | 'year'>('month')
  const [series, setSeries] = useState<'new' | 'active'>('new')
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => store.watchPresence(setPres), [])
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(id) }, [])

  const inPeriod = useMemo(() => (pres || []).filter((p) => p.lastSeen >= since(period, now)), [pres, period, now])

  const time = useMemo(() => {
    const out: { label: string; full: string; v: number }[] = []
    const d = new Date(now)
    if (scale === 'month') {
      for (let i = 11; i >= 0; i--) {
        const m = new Date(d.getFullYear(), d.getMonth() - i, 1)
        const key = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`
        const v = series === 'new'
          ? (users || []).filter((u) => u.createdAt && new Date(u.createdAt).getFullYear() === m.getFullYear() && new Date(u.createdAt).getMonth() === m.getMonth()).length
          : (pres || []).filter((p) => p.months?.includes(key)).length
        out.push({ label: MONTHS[m.getMonth()], full: `${MONTHS[m.getMonth()]} ${m.getFullYear()}`, v })
      }
    } else {
      const first = Math.min(d.getFullYear(), ...(users || []).filter((u) => u.createdAt).map((u) => new Date(u.createdAt!).getFullYear()))
      for (let y = Math.max(first, d.getFullYear() - 5); y <= d.getFullYear(); y++) {
        const v = series === 'new'
          ? (users || []).filter((u) => u.createdAt && new Date(u.createdAt).getFullYear() === y).length
          : (pres || []).filter((p) => p.months?.some((m) => m.startsWith(String(y)))).length
        out.push({ label: String(y), full: String(y), v })
      }
    }
    return out
  }, [users, pres, scale, series, now])

  if (!pres || !users) return <div className="stack"><Skeleton h={90} /><Skeleton h={220} /><Skeleton h={220} /></div>

  const active = (p: Period) => pres.filter((x) => x.lastSeen >= since(p, now)).length
  const total = inPeriod.length || 1

  return (
    <>
      <div className="kpis">
        <div className="kpi live"><span><span className="live-dot" /> Online now</span><b>{active('live')}</b></div>
        <div className="kpi"><span>Today</span><b>{active('today')}</b></div>
        <div className="kpi"><span>7 days</span><b>{active('7d')}</b></div>
        <div className="kpi"><span>30 days</span><b>{active('30d')}</b></div>
        <div className="kpi"><span>All users</span><b>{users.length}</b></div>
        <div className="kpi"><span>New this month</span><b>{time.length && scale === 'month' && series === 'new' ? time[time.length - 1].v : users.filter((u) => u.createdAt && new Date(u.createdAt).getMonth() === new Date(now).getMonth() && new Date(u.createdAt).getFullYear() === new Date(now).getFullYear()).length}</b></div>
      </div>

      <OnlineNow pres={pres} users={users} now={now} />

      <div className="card">
        <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
          <h3>{series === 'new' ? 'New users' : 'Active users'} per {scale}</h3>
          <div className="row" style={{ gap: 6 }}>
            <div className="seg" style={{ width: 150 }}>{(['new', 'active'] as const).map((s) => <button key={s} className={series === s ? 'on' : ''} onClick={() => setSeries(s)}>{s === 'new' ? 'New' : 'Active'}</button>)}</div>
            <div className="seg" style={{ width: 150 }}>{(['month', 'year'] as const).map((s) => <button key={s} className={scale === s ? 'on' : ''} onClick={() => setScale(s)}>{s === 'month' ? 'Monthly' : 'Yearly'}</button>)}</div>
          </div>
        </div>
        <TimeBars data={time} />
      </div>

      <div className="seg">{PERIODS.map((p) => <button key={p.id} className={period === p.id ? 'on' : ''} onClick={() => setPeriod(p.id)}>{p.label}</button>)}</div>
      <p className="faint center" style={{ marginTop: 6 }}>{inPeriod.length} {inPeriod.length === 1 ? 'person' : 'people'} active in this period</p>

      <div className="card"><h3>🌍 Countries</h3><RankBars rows={count(inPeriod, (p) => p.country || '')} total={total} icon={(k) => flag(inPeriod.find((p) => p.country === k)?.countryCode)} /></div>
      <div className="card"><h3>📍 Cities</h3><RankBars rows={count(inPeriod, (p) => p.city ? `${p.city}${p.countryCode ? ', ' + p.countryCode : ''}` : '')} total={total} /></div>
      <div className="card"><h3>📱 Devices</h3><RankBars rows={count(inPeriod, (p) => p.os)} total={total} /></div>
      <div className="card"><h3>🧩 App or website</h3><RankBars rows={count(inPeriod, (p) => p.kind)} total={total} /></div>
      <div className="card"><h3>🌐 Language</h3><RankBars rows={count(inPeriod, (p) => ({ en: 'English', ar: 'العربية', ml: 'മലയാളം' } as Record<string, string>)[p.lang || ''] || '')} total={total} /></div>
      <div className="card"><h3>👨‍👩‍👧 Roles</h3><RankBars rows={count(users, (u) => u.role === 'child' ? 'Child' : u.role === 'parent' ? 'Parent' : 'Adult')} total={users.length || 1} /></div>
      <p className="faint center">Live updates every few seconds. Country and city come from the location each person sets for prayer times.</p>
    </>
  )
}
