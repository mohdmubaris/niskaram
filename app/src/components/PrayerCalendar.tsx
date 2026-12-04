import { useEffect, useMemo, useRef, useState } from 'react'
import { haptic } from '../lib/haptics'
import { dayKey, PRAYERS, type Prayer } from '../lib/prayer'
import { countDone, store } from '../lib/store'
import type { DayLog, Profile, Status } from '../lib/types'
import { PRAYER_EMOJI, Sheet, toast } from './ui'

const NAME: Record<Prayer, string> = { fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' }
const STATUS_LABEL: Record<Status, string> = { jamaah: '🕌 In jamaah', prayed: '✅ On time', late: '⏰ Late', missed: '💭 Missed' }
const DAY_MS = 86400000

/** One ring per day: five arcs (Fajr at the top, clockwise), each coloured by how that prayer went. */
function DayRing({ log, size = 38 }: { log?: DayLog; size?: number }) {
  const r = 15, c = 2 * Math.PI * r, seg = c / 5, gap = 3.2
  return (
    <svg className="pcal-ring" width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      {PRAYERS.map((p, i) => (
        <circle key={p} cx="20" cy="20" r={r} className={`pcal-arc ${log?.[p] || 'none'}`}
          strokeDasharray={`${seg - gap} ${c - seg + gap}`} strokeDashoffset={-(i * seg) + c / 4 - gap / 2} />
      ))}
    </svg>
  )
}

const monthStart = (y: number, m: number) => new Date(y, m, 1, 12)

/**
 * Swipeable month calendar. Each day shows a ring of five arcs (one per prayer) and the count,
 * so you can see at a glance how many prayers were done. Tap a day for the details.
 */
export function PrayerCalendar({ user, readOnly = false, bare = false }: { user: Profile; readOnly?: boolean; bare?: boolean }) {
  const today = new Date()
  const [cursor, setCursor] = useState(() => monthStart(today.getFullYear(), today.getMonth()))
  const [cache, setCache] = useState<Record<string, Record<string, DayLog>>>({})
  const [dir, setDir] = useState<'l' | 'r' | ''>('')
  const [open, setOpen] = useState<string | null>(null)
  const touch = useRef<{ x: number; y: number } | null>(null)

  const y = cursor.getFullYear(), m = cursor.getMonth()
  const mKey = `${y}-${String(m + 1).padStart(2, '0')}`
  const isThisMonth = y === today.getFullYear() && m === today.getMonth()
  const created = user.createdAt ? new Date(user.createdAt) : null
  const canBack = !created || monthStart(created.getFullYear(), created.getMonth() - 1) < cursor

  const load = (yy: number, mm: number, force = false) => {
    const k = `${yy}-${String(mm + 1).padStart(2, '0')}`
    if (cache[k] && !force) return
    const last = new Date(yy, mm + 1, 0).getDate()
    store.range(user.uid, `${k}-01`, `${k}-${String(last).padStart(2, '0')}`)
      .then((d) => setCache((c) => ({ ...c, [k]: d }))).catch(() => setCache((c) => ({ ...c, [k]: {} })))
  }
  useEffect(() => { load(y, m) }, [mKey, user.uid]) // eslint-disable-line react-hooks/exhaustive-deps
  // Refresh the current month when today's log changes (streak / points update the profile).
  useEffect(() => { if (isThisMonth) load(y, m, true) }, [user.streak, user.points]) // eslint-disable-line react-hooks/exhaustive-deps

  const data = cache[mKey]
  const go = (delta: number) => {
    if (delta < 0 && !canBack) return
    if (delta > 0 && isThisMonth) return
    setDir(delta > 0 ? 'l' : 'r'); haptic.tick()
    setCursor(monthStart(y, m + delta))
  }

  const cells = useMemo(() => {
    const first = new Date(y, m, 1).getDay()
    const days = new Date(y, m + 1, 0).getDate()
    return [...Array.from({ length: first }, () => null), ...Array.from({ length: days }, (_, i) => new Date(y, m, i + 1, 12))]
  }, [y, m])

  const stats = useMemo(() => {
    if (!data) return null
    const logs = Object.values(data)
    const done = logs.reduce((a, d) => a + countDone(d), 0)
    const daysSoFar = isThisMonth ? today.getDate() : new Date(y, m + 1, 0).getDate()
    const perfect = logs.filter((d) => countDone(d) === 5).length
    const jamaah = logs.reduce((a, d) => a + PRAYERS.filter((p) => d[p] === 'jamaah').length, 0)
    return { done, possible: daysSoFar * 5, perfect, jamaah, pct: Math.round((done / Math.max(1, daysSoFar * 5)) * 100) }
  }, [data, isThisMonth, y, m]) // eslint-disable-line react-hooks/exhaustive-deps

  const weekdays = useMemo(() => Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + i).toLocaleDateString(undefined, { weekday: 'narrow' })), [])
  const title = cursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  const hijri = (() => { try { return new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { month: 'long', year: 'numeric' }).format(cursor) } catch { return '' } })()

  return (
    <div className={bare ? 'pcal pcal-bare' : 'card pcal'}>
      <div className="pcal-head">
        <button className="pcal-nav" aria-label="Previous month" disabled={!canBack} onClick={() => go(-1)}>‹</button>
        <div className="pcal-title">
          <b>{title}</b>
          {hijri && <span>{hijri}</span>}
        </div>
        <button className="pcal-nav" aria-label="Next month" disabled={isThisMonth} onClick={() => go(1)}>›</button>
      </div>

      <div className="pcal-summary">
        <div><b>{stats ? stats.done : '…'}<small>/{stats?.possible ?? '…'}</small></b><span>prayers</span></div>
        <div><b>{stats ? `${stats.pct}%` : '…'}</b><span>done</span></div>
        <div><b>{stats ? stats.perfect : '…'}</b><span>⭐ all-five days</span></div>
        <div><b>{stats ? stats.jamaah : '…'}</b><span>🕌 jamaah</span></div>
      </div>
      {stats && <div className="pcal-bar"><i style={{ width: `${stats.pct}%` }} /></div>}

      <div className="pcal-week">{weekdays.map((w, i) => <span key={i}>{w}</span>)}</div>
      <div
        key={mKey}
        className={`pcal-grid ${dir ? `slide-${dir}` : ''}`}
        onTouchStart={(e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } }}
        onTouchEnd={(e) => {
          const s = touch.current; touch.current = null
          if (!s) return
          const dx = e.changedTouches[0].clientX - s.x, dy = e.changedTouches[0].clientY - s.y
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) go(dx < 0 ? 1 : -1)
        }}
      >
        {cells.map((d, i) => {
          if (!d) return <span key={`e${i}`} />
          const k = dayKey(d)
          const log = data?.[k]
          const n = countDone(log)
          const future = d.getTime() > today.getTime() && !(d.toDateString() === today.toDateString())
          const isToday = d.toDateString() === today.toDateString()
          return (
            <button key={k} disabled={future} style={{ ['--i' as string]: i }}
              className={`pcal-day ${isToday ? 'today' : ''} ${future ? 'future' : ''} ${n === 5 ? 'perfect' : ''} ${log?.excused ? 'excused' : ''}`}
              onClick={() => { haptic.tick(); setOpen(k) }} aria-label={`${d.toDateString()}: ${n} of 5 prayers`}>
              <DayRing log={log} />
              <span className="pcal-num">{d.getDate()}</span>
              {!future && data && <em className="pcal-count">{n === 5 ? '⭐' : `${n}/5`}</em>}
            </button>
          )
        })}
      </div>

      <div className="pcal-legend">
        <span><i className="jamaah" />Jamaah</span><span><i className="prayed" />On time</span><span><i className="late" />Late</span><span><i className="missed" />Missed</span><span><i className="none" />Not marked</span>
      </div>

      <Sheet open={!!open} onClose={() => setOpen(null)}>
        {open && <DayDetail user={user} k={open} log={data?.[open]} readOnly={readOnly} onChanged={() => load(y, m, true)} />}
      </Sheet>
    </div>
  )
}

function DayDetail({ user, k, log, readOnly, onChanged }: { user: Profile; k: string; log?: DayLog; readOnly: boolean; onChanged: () => void }) {
  const d = new Date(k + 'T12:00:00')
  const n = countDone(log)
  const ageDays = Math.round((new Date(dayKey() + 'T12:00:00').getTime() - d.getTime()) / DAY_MS)
  // You can fill in a forgotten prayer for today and the two days before; older days are read-only.
  const editable = !readOnly && ageDays >= 0 && ageDays <= 2
  const [busy, setBusy] = useState(false)
  const set = async (p: Prayer, s: Status | null) => {
    setBusy(true)
    try { await store.setStatus(user.uid, k, p, s, user); haptic.mark(); onChanged() } catch { toast('Couldn’t save. Try again.') } finally { setBusy(false) }
  }
  return (
    <div className="stack">
      <div className="row between">
        <div>
          <h2>{d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
          <p className="faint" style={{ fontSize: 13 }}>{(() => { try { return new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' }).format(d) } catch { return '' } })()}</p>
        </div>
        <div className="pcal-detail-ring"><DayRing log={log} size={64} /><b>{n}/5</b></div>
      </div>
      {log?.excused && <p className="chip">🤍 Excused day: your streak is kept</p>}
      {PRAYERS.map((p) => (
        <div key={p} className="pcal-row">
          <span className="pcal-row-ic">{PRAYER_EMOJI[p]}</span>
          <div className="grow"><b>{NAME[p]}</b>
            {log?.[p] && log.at?.[p] && <p className="faint" style={{ fontSize: 12 }}>marked at {new Date(log.at[p]!).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</p>}
          </div>
          {editable ? (
            <select className="input" style={{ width: 'auto', height: 38 }} disabled={busy} value={log?.[p] || ''} onChange={(e) => set(p, (e.target.value || null) as Status | null)}>
              <option value="">Not marked</option>
              <option value="jamaah">🕌 In jamaah</option>
              <option value="prayed">✅ On time</option>
              <option value="late">⏰ Late</option>
              <option value="missed">💭 Missed</option>
            </select>
          ) : <span className={`pcal-tag ${log?.[p] || 'none'}`}>{log?.[p] ? STATUS_LABEL[log[p]!] : 'Not marked'}</span>}
        </div>
      ))}
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        {log?.fast && <span className="chip">🌙 Fasted</span>}
        {(log?.shukr?.length || 0) > 0 && <span className="chip">💚 {log!.shukr!.length} gratitude note{log!.shukr!.length > 1 ? 's' : ''}</span>}
      </div>
      {/* gratitude notes stay personal: the family sees only how many */}
      {!readOnly && log?.shukr?.map((s, i) => <p key={i} className="faint" style={{ fontSize: 13 }}>“{s}”</p>)}
    </div>
  )
}
