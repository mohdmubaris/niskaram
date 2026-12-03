import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { HONESTY_NOTES, pickForDay } from '../data/shukr'
import { useT } from '../lib/i18n'
import { PRAYERS, type Prayer } from '../lib/prayer'
import type { Status } from '../lib/types'
import { PRAYER_EMOJI } from './ui'

const svg = (d: React.ReactNode) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{d}</svg>
)
/** Simple line icons: mosque, check, clock, make-up (rotate). */
const ICONS: Record<Status, React.ReactNode> = {
  jamaah: svg(<><path d="M12 3c-2.5 2-4 3.6-4 5.5h8C16 6.6 14.5 5 12 3Z" /><path d="M5 21V11h14v10" /><path d="M3 21h18" /><path d="M10 21v-4a2 2 0 0 1 4 0v4" /><path d="M5 11V8M19 11V8" /></>),
  prayed: svg(<><circle cx="12" cy="12" r="9" /><path d="m8 12.5 2.6 2.6L16 9.6" /></>),
  late: svg(<><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2" /><path d="M9 2h6" /></>),
  missed: svg(<><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v5h5" /><path d="M12 8v4" /></>),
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
