import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { HONESTY_NOTES, pickForDay } from '../data/shukr'
import { useT } from '../lib/i18n'
import { PRAYERS, type Prayer } from '../lib/prayer'
import type { Status } from '../lib/types'
import { PRAYER_EMOJI } from './ui'

const OPTIONS: { s: Status; icon: string; title: string; sub: string }[] = [
  { s: 'jamaah', icon: '🕌', title: 'In jamaah', sub: 'With the congregation' },
  { s: 'prayed', icon: '✓', title: 'Prayed on time', sub: 'Alone, within its time' },
  { s: 'late', icon: '◔', title: 'Prayed late', sub: 'After its time had passed' },
  { s: 'missed', icon: '↺', title: 'Missed', sub: 'I’ll be honest, and make it up as qada' },
]

/**
 * The prayer pop-up (logging a prayer, and the automatic "Have you prayed?" check-in).
 * Calm and grown-up: the verse "Does he not know that Allah sees?" sits at the top so the
 * answer is given with Allah in mind; the options read like a sincere statement, not a game.
 */
export function PrayerLogCard({ prayer, time, current, ask, onPick, onLater, onClear, onClose }: {
  prayer: Prayer
  time: string
  current?: Status
  /** the automatic check-in (adds "Not yet, I'll pray now") */
  ask?: boolean
  onPick: (s: Status) => void
  onLater?: () => void
  onClear?: () => void
  onClose: () => void
}) {
  const t = useT()
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  const note = pickForDay(HONESTY_NOTES, PRAYERS.indexOf(prayer))

  return createPortal(
    <div className="plc-wrap" onClick={onClose}>
      <div className="plc" role="dialog" aria-modal aria-labelledby="plc-title" onClick={(e) => e.stopPropagation()}>
        <div className="plc-head">
          <span className="plc-emoji">{PRAYER_EMOJI[prayer]}</span>
          <div className="grow">
            <h2 id="plc-title">{ask ? `Have you prayed ${t(prayer)}?` : t(prayer)}</h2>
            <p className="faint">{time}{current ? ` · ${t(current)}` : ''}</p>
          </div>
          <button className="plc-x" onClick={onClose} aria-label="Close">×</button>
        </div>

        <div className="plc-verse">
          <p className="arabic">أَلَمْ يَعْلَم بِأَنَّ ٱللَّهَ يَرَىٰ</p>
          <p className="plc-tr">“Does he not know that Allah sees?” <span>Al-‘Alaq 96:14</span></p>
          <p className="plc-note">{note}</p>
        </div>

        <div className="plc-list">
          {OPTIONS.map((o, i) => (
            <button key={o.s} className={`plc-opt ${o.s} ${current === o.s ? 'sel' : ''}`} style={{ ['--i' as string]: i }} onClick={() => onPick(o.s)}>
              <span className="plc-ic" aria-hidden>{o.icon}</span>
              <span className="grow"><b>{o.title}</b><small>{o.sub}</small></span>
              {current === o.s ? <span className="plc-check">✓</span> : <span className="plc-chev" aria-hidden>›</span>}
            </button>
          ))}
        </div>

        {ask && onLater && <button className="btn accent plc-later" onClick={onLater}>Not yet, I’ll pray now</button>}
        {!ask && current && onClear && <button className="link-btn" onClick={onClear}>↺ Clear my answer</button>}
        <p className="plc-foot">This is between you and Allah. Answer sincerely 🤍</p>
      </div>
    </div>,
    document.body,
  )
}
