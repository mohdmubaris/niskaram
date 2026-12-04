import { useEffect, useMemo, useState } from 'react'
import { dayKey, PRAYERS } from '../lib/prayer'
import { store } from '../lib/store'
import type { DayLog, Profile } from '../lib/types'

/** Leaf slots on the canopy, roughly a rounded crown, filled in this order. */
const SLOTS = Array.from({ length: 40 }, (_, i) => {
  const ring = Math.floor(i / 10)
  const a = ((i % 10) / 10) * Math.PI * 2 + ring * 0.33
  const r = 18 + ring * 17
  return { x: 150 + Math.cos(a) * r * 1.25, y: 92 + Math.sin(a) * r * 0.85 }
}).sort((p, q) => q.y - p.y) // grow from the bottom of the crown upwards

/**
 * A shared, non-competitive garden: every prayer anyone in the family logs today grows a leaf,
 * and the tree blossoms when everyone has prayed Fajr. Shown whether or not points are shared.
 */
export function FamilyGarden({ members }: { members: Profile[] }) {
  const [logs, setLogs] = useState<Record<string, DayLog>>({})
  const today = dayKey()
  const ids = members.map((m) => m.uid).join(',')
  useEffect(() => {
    const subs = members.map((m) => store.watchDay(m.uid, today, (d) => setLogs((cur) => ({ ...cur, [m.uid]: d }))))
    return () => subs.forEach((u) => u())
  }, [ids, today]) // eslint-disable-line react-hooks/exhaustive-deps

  const { prayed, possible, fajrAll, perfect } = useMemo(() => {
    let prayed = 0, possible = 0, fajr = 0, perfect = 0
    for (const m of members) {
      const d = logs[m.uid] || {}
      // Excused days are deliberately NOT treated differently here, so nothing hints at a reason (privacy).
      possible += 5
      const n = PRAYERS.filter((p) => d[p] && d[p] !== 'missed').length
      prayed += n
      if (d.fajr && d.fajr !== 'missed') fajr++
      if (n === 5) perfect++
    }
    return { prayed, possible, fajrAll: members.length > 0 && fajr === members.length, perfect }
  }, [logs, members])

  if (members.length < 2) return null
  const leaves = Math.round((prayed / Math.max(1, possible)) * SLOTS.length)
  const pct = Math.round((prayed / Math.max(1, possible)) * 100)

  return (
    <div className={`card garden ${fajrAll ? 'bloom' : ''}`}>
      <div className="row between">
        <h3>🌳 Your family garden</h3>
        <span className="chip">{prayed}/{possible} today</span>
      </div>
      <svg viewBox="0 0 300 190" className="garden-svg" aria-label={`${prayed} of ${possible} family prayers today`}>
        <ellipse cx="150" cy="178" rx="110" ry="9" className="g-ground" />
        <path d="M150 178 C148 150 152 130 150 112 M150 140 C140 130 128 124 118 120 M150 128 C162 118 174 114 184 112" className="g-trunk" />
        {SLOTS.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={i < leaves ? 9 : 4} className={`g-leaf ${i < leaves ? 'on' : ''}`} style={{ ['--i' as string]: i }} />
        ))}
        {fajrAll && SLOTS.filter((_, i) => i % 5 === 2).map((s, i) => (
          <text key={`b${i}`} x={s.x} y={s.y + 4} textAnchor="middle" fontSize="13" className="g-bloom" style={{ ['--i' as string]: i }}>🌸</text>
        ))}
        {Array.from({ length: perfect }, (_, i) => (
          <text key={`f${i}`} x={110 + i * 26} y={150} textAnchor="middle" fontSize="15" className="g-fruit">🍎</text>
        ))}
      </svg>
      <div className="garden-bar"><i style={{ width: `${pct}%` }} /></div>
      <p className="faint" style={{ fontSize: 12.5, marginTop: 6 }}>
        {fajrAll ? '🌸 Everyone prayed Fajr: the garden is in bloom, MashaAllah!' : 'Every prayer anyone logs grows a leaf. It blossoms when the whole family prays Fajr.'}
        {perfect ? ` 🍎 ${perfect} ${perfect === 1 ? 'person has' : 'people have'} prayed all five.` : ''}
      </p>
    </div>
  )
}
