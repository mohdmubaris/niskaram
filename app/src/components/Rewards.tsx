import { useState } from 'react'
import { createPortal } from 'react-dom'
import { BADGES, levelFor, weekOf } from '../lib/rewards'
import type { Profile } from '../lib/types'

/** Level, points and badge shelf for the Progress page. */
export function RewardsCard({ user }: { user: Profile }) {
  const pts = user.points || 0
  const week = user.weekOf === weekOf() ? user.week || 0 : 0
  const lv = levelFor(pts)
  const got = new Set(user.badges || [])
  const [open, setOpen] = useState<string | null>(null)
  const b = BADGES.find((x) => x.id === open)
  return (
    <div className="card rw-card">
      <div className="rw-head">
        <div className="rw-level"><span>{lv.cur.icon}</span></div>
        <div className="grow">
          <p className="faint" style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase' }}>Level {lv.index + 1}</p>
          <h3 style={{ fontSize: 20 }}>{lv.cur.name}</h3>
          <div className="rw-bar"><i style={{ width: `${Math.round(lv.pct * 100)}%` }} /></div>
          <p className="faint" style={{ fontSize: 12, marginTop: 6 }}>{lv.next ? `${lv.toNext} points to ${lv.next.icon} ${lv.next.name}` : 'Highest level, MashaAllah!'}</p>
        </div>
      </div>
      <div className="rw-stats">
        <div><b>{pts.toLocaleString()}</b><span>Total points</span></div>
        <div><b>{week}</b><span>This week</span></div>
        <div><b>{got.size}/{BADGES.length}</b><span>Badges</span></div>
      </div>
      <p className="faint" style={{ fontSize: 12, marginTop: 12 }}>+10 a prayer · +15 in jamaah · +10 all five · +10 fast</p>
      <div className="rw-badges">
        {BADGES.map((x, i) => (
          <button key={x.id} className={`rw-badge ${got.has(x.id) ? 'on' : ''}`} style={{ ['--i' as string]: i }} onClick={() => setOpen(x.id)} aria-label={x.name}>
            <span>{x.icon}</span><small>{x.name}</small>
          </button>
        ))}
      </div>
      {b && createPortal(
        <>
          <div className="backdrop" onClick={() => setOpen(null)} />
          <div className="check-pop" role="dialog" aria-modal>
            <div className={`cp-icon rw-big ${got.has(b.id) ? 'on' : ''}`}>{b.icon}</div>
            <h2>{b.name}</h2>
            <p className="cp-quote" style={{ fontStyle: 'normal' }}>{got.has(b.id) ? `Earned! ${b.how}.` : `How to earn it: ${b.how}.`}</p>
            <button className="btn" onClick={() => setOpen(null)}>OK</button>
          </div>
        </>, document.body)}
    </div>
  )
}

/** Pop-up shown when a new badge is earned. */
export function BadgePop({ ids, onClose }: { ids: string[]; onClose: () => void }) {
  const list = BADGES.filter((b) => ids.includes(b.id))
  if (!list.length) return null
  const b = list[0]
  return createPortal(
    <>
      <div className="backdrop" onClick={onClose} />
      <div className="check-pop" role="dialog" aria-modal>
        <p className="faint" style={{ fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', fontSize: 12 }}>New badge</p>
        <div className="cp-icon rw-big on">{b.icon}</div>
        <h2>{b.name}</h2>
        <p className="cp-quote" style={{ fontStyle: 'normal' }}>{b.how}. MashaAllah, keep going! {list.length > 1 ? `(+${list.length - 1} more)` : ''}</p>
        <button className="btn" onClick={onClose}>Alhamdulillah 💚</button>
      </div>
    </>, document.body)
}

/** This week's points race between family members. */
export function FamilyRace({ members, me }: { members: Profile[]; me: string }) {
  const wk = weekOf()
  const rows = members.map((m) => ({ m, w: m.weekOf === wk ? m.week || 0 : 0 })).sort((a, b) => b.w - a.w)
  const top = Math.max(1, rows[0]?.w || 0)
  const medal = ['🥇', '🥈', '🥉']
  const end = new Date(); end.setDate(end.getDate() + ((7 - ((end.getDay() + 6) % 7)) % 7 || 7)); end.setHours(0, 0, 0, 0)
  const days = Math.max(1, Math.ceil((end.getTime() - Date.now()) / 86400000))
  return (
    <div className="card race">
      <div className="row between">
        <h3>🏁 This week’s race</h3>
        <span className="chip">{days} day{days > 1 ? 's' : ''} left</span>
      </div>
      <p className="faint" style={{ fontSize: 13, marginTop: 4 }}>Points from salah this week. A new race starts every Monday.</p>
      <div className="race-list">
        {rows.map(({ m, w }, i) => (
          <div key={m.uid} className={`race-row ${m.uid === me ? 'me' : ''}`} style={{ ['--i' as string]: i }}>
            <span className="race-pos">{w > 0 && i < 3 ? medal[i] : i + 1}</span>
            <span className="race-av">{m.avatar}</span>
            <div className="grow">
              <div className="row between"><b>{m.uid === me ? 'You' : m.name.split(' ')[0]}</b><b className="race-pts">{w}</b></div>
              <div className="race-bar"><i style={{ width: `${(w / top) * 100}%` }} /></div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
