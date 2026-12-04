import { useEffect, useState } from 'react'
import { haptic } from '../lib/haptics'
import { activePeriod, cycleStats, deletePeriod, nextPeriodDate, ramadanFastsMissed, savePeriod, usePeriod, type PeriodData } from '../lib/period'
import { dayKey } from '../lib/prayer'
import { store } from '../lib/store'
import type { DayLog, Profile } from '../lib/types'
import { Sheet, toast } from './ui'

const DAY = 86400000
const fmtD = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
const daysBetween = (a: string, b: string) => Math.round((new Date(b + 'T12:00:00').getTime() - new Date(a + 'T12:00:00').getTime()) / DAY)

/**
 * Keeps today in sync with the tracker: on period days the day is marked excused (reminders and
 * check-ins pause, streak kept). Uses the neutral "excused" mark, so nothing reveals the reason.
 */
export function usePeriodExcuse(user: Profile | null, log: DayLog | null, key: string) {
  const data = usePeriod(user?.uid)
  const active = !!(user?.gender === 'female' && activePeriod(data, key))
  useEffect(() => {
    if (!user || !log || !active || log.excused) return
    store.patchDay(user.uid, key, { excused: true }).catch(() => {})
  }, [active, user?.uid, key, !!log, log?.excused]) // eslint-disable-line react-hooks/exhaustive-deps
  return { data, active }
}

/** Today screen card: where she is in the cycle, one-tap start / end, and the tracker sheet. */
export function PeriodCard({ user, dayKeyStr }: { user: Profile; dayKeyStr: string }) {
  const data = usePeriod(user.uid)
  const [open, setOpen] = useState(false)
  if (user.gender !== 'female' || !data.enabled) return null
  const today0 = activePeriod(data, dayKeyStr)
  // Ended today: today stays excused, but the card already shows "ended" and the ghusl reminder.
  const cur = today0 && !today0.end ? today0 : null
  const endedToday = !!today0?.end && today0.end === dayKeyStr
  const next = nextPeriodDate(data)
  const { length } = cycleStats(data)
  const today = new Date(dayKeyStr + 'T12:00:00')
  const inDays = next ? Math.round((next.getTime() - today.getTime()) / DAY) : null
  const dayN = cur ? daysBetween(cur.start, dayKeyStr) + 1 : 0

  const start = () => {
    const d: PeriodData = { ...data, periods: [...data.periods, { start: dayKeyStr }] }
    savePeriod(user.uid, d); haptic.mark()
    store.patchDay(user.uid, dayKeyStr, { excused: true }).catch(() => {})
    toast('Noted privately. Reminders are paused and your streak is safe 🌸')
  }
  const end = () => {
    const ps = [...data.periods]
    ps[ps.length - 1] = { ...ps[ps.length - 1], end: dayKeyStr }
    savePeriod(user.uid, { ...data, periods: ps }); haptic.success()
    toast('Time for ghusl, then back to salah. May Allah accept 🤍')
  }

  return (
    <div className={`card period ${cur ? 'on' : ''}`}>
      <div className="row between">
        <h3>🌸 {cur ? `Period · day ${dayN}` : 'My cycle'}</h3>
        <span className="chip" title="Only on this phone">🔒 Private</span>
      </div>
      {cur ? (
        <>
          <p className="faint" style={{ fontSize: 13, marginTop: 4 }}>Prayer reminders are paused and your streak is kept. Stay close to Allah with dhikr, duas and listening to the Quran.</p>
          {dayN >= length && <p className="period-ghusl">🚿 It may be ending around now. When it does, make ghusl and return to salah.</p>}
          <button className="btn accent" style={{ width: '100%', marginTop: 10 }} onClick={end}>My period has ended</button>
        </>
      ) : (
        <>
          {endedToday && <p className="period-ghusl">🚿 Your period ended today. Make ghusl and return to salah, may Allah accept 🤍</p>}
          <p className="faint" style={{ fontSize: 13, marginTop: 4 }}>{inDays === null ? 'Tap below when your period starts. It stays on this phone only.' : inDays > 0 ? `Next period expected in about ${inDays} ${inDays === 1 ? 'day' : 'days'} (${fmtD(next!)}).` : 'Your period may start any day now.'}</p>
          <button className="btn ghost" style={{ width: '100%', marginTop: 10 }} onClick={start}>My period started today</button>
        </>
      )}
      <button className="link-btn" onClick={() => setOpen(true)}>Open tracker ›</button>
      <Sheet open={open} onClose={() => setOpen(false)}>{open && <TrackerSheet user={user} data={data} />}</Sheet>
    </div>
  )
}

function TrackerSheet({ user, data }: { user: Profile; data: PeriodData }) {
  const { cycle, length } = cycleStats(data)
  const missed = ramadanFastsMissed(data)
  const owed = Math.max(0, missed - data.fastsMadeUp)
  const [startIn, setStartIn] = useState(dayKey())
  const [endIn, setEndIn] = useState('')
  const add = () => {
    if (!startIn) return
    if (endIn && endIn < startIn) { toast('The end date is before the start date'); return }
    const ps = [...data.periods, { start: startIn, ...(endIn ? { end: endIn } : {}) }].sort((a, b) => a.start.localeCompare(b.start))
    savePeriod(user.uid, { ...data, periods: ps }); toast('Saved privately'); setEndIn('')
  }
  const remove = (i: number) => savePeriod(user.uid, { ...data, periods: data.periods.filter((_, k) => k !== i) })
  return (
    <div className="stack">
      <div className="row between"><h2>🌸 My cycle</h2><span className="chip">🔒 Only on this phone</span></div>
      <div className="adm-detail-grid">
        <div><span>Average cycle</span><b>{cycle} days</b></div>
        <div><span>Average length</span><b>{length} days</b></div>
        <div><span>Recorded</span><b>{data.periods.length}</b></div>
      </div>

      <div className="card tight">
        <b>Ramadan fasts to make up</b>
        <p className="faint" style={{ fontSize: 12.5 }}>Counted from recorded period days in Ramadan. Missed prayers are not made up, but fasts are.</p>
        <div className="row between" style={{ marginTop: 8 }}>
          <button className="icon-btn" aria-label="One less made up" onClick={() => savePeriod(user.uid, { ...data, fastsMadeUp: Math.max(0, data.fastsMadeUp - 1) })}>−</button>
          <div className="center"><b style={{ fontSize: 28 }}>{owed}</b><p className="faint" style={{ fontSize: 12 }}>left · {data.fastsMadeUp} made up</p></div>
          <button className="icon-btn" aria-label="Made one up" onClick={() => { savePeriod(user.uid, { ...data, fastsMadeUp: data.fastsMadeUp + 1 }); toast('May Allah accept your fast 🌙') }}>✓</button>
        </div>
      </div>

      <div className="card tight stack">
        <b>Add a past period</b>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <label className="field grow"><span>Started</span><input className="input" type="date" value={startIn} max={dayKey()} onChange={(e) => setStartIn(e.target.value)} /></label>
          <label className="field grow"><span>Ended (optional)</span><input className="input" type="date" value={endIn} max={dayKey()} onChange={(e) => setEndIn(e.target.value)} /></label>
        </div>
        <button className="btn small" onClick={add}>Add</button>
      </div>

      {[...data.periods].map((p, i) => ({ p, i })).reverse().slice(0, 8).map(({ p, i }) => (
        <div key={p.start + i} className="list-item">
          <span>🌸</span>
          <div className="grow"><b>{new Date(p.start + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</b>
            <p className="faint" style={{ fontSize: 12 }}>{p.end ? `${daysBetween(p.start, p.end) + 1} days` : 'ongoing'}</p></div>
          <button className="btn ghost small" onClick={() => remove(i)}>Remove</button>
        </div>
      ))}
      <p className="faint" style={{ fontSize: 12 }}>Predictions are estimates to help your worship, not medical advice.</p>
    </div>
  )
}

/** More menu: the switch (sisters only) and "delete everything". */
export function PeriodSettings({ user }: { user: Profile }) {
  const data = usePeriod(user.uid)
  if (user.gender !== 'female') return null
  return (
    <>
      <label className="list-item" style={{ cursor: 'pointer' }}><span>🌸</span>
        <div className="grow"><b>Period tracker (private)</b><p className="faint">Pauses reminders on period days and keeps your streak. Stays on this phone only; never shared.</p></div>
        <input type="checkbox" className="switch" checked={data.enabled} onChange={(e) => { savePeriod(user.uid, { ...data, enabled: e.target.checked }); toast(e.target.checked ? 'Period tracker on. It’s on your Today screen 🌸' : 'Period tracker off') }} />
      </label>
      {data.periods.length > 0 && (
        <button className="list-item" onClick={() => { if (confirm('Delete all period data from this phone? This can’t be undone.')) { deletePeriod(user.uid); toast('Period data deleted') } }}>
          <span>🗑️</span><div className="grow"><b>Delete my period data</b><p className="faint">Removes every recorded date from this phone</p></div>
        </button>
      )}
    </>
  )
}
