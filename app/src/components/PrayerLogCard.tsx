import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { HONESTY_NOTES, pickForDay } from '../data/shukr'
import { useT } from '../lib/i18n'
import { PRAYERS, type Prayer } from '../lib/prayer'
import type { Status } from '../lib/types'
import { PRAYER_EMOJI } from './ui'

/** Same icons as the earlier card the owner liked: mosque, tick, half-clock, dot. */
const ICONS: Record<Status, React.ReactNode> = {
  jamaah: <span className="plc-emo">🕌</span>,
  prayed: <span className="plc-glyph">✓</span>,
  late: <span className="plc-glyph">◔</span>,
  missed: <span className="plc-glyph">·</span>,
}

const OPTIONS: { s: Status; title: string }[] = [
  { s: 'jamaah', title: 'Prayed in jamaah' },
  { s: 'prayed', title: 'Prayed on time' },
  { s: 'late', title: 'Prayed late' },
  { s: 'missed', title: 'Missed, I’ll make it up' },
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

        <div className="plc-verse" title={note}>
          <p className="arabic">أَلَمْ يَعْلَم بِأَنَّ ٱللَّهَ يَرَىٰ</p>
          <p className="plc-tr">Does he not know that Allah sees? <span>96:14</span></p>
        </div>

        <div className="plc-list">
          {OPTIONS.map((o, i) => (
            <button key={o.s} className={`plc-opt ${o.s} ${current === o.s ? 'sel' : ''}`} style={{ ['--i' as string]: i }} onClick={() => onPick(o.s)}>
              <span className="plc-ic" aria-hidden>{ICONS[o.s]}</span>
              <b className="grow">{o.title}</b>
              {current === o.s && <span className="plc-check">✓</span>}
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
