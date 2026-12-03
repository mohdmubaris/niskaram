import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useT } from '../lib/i18n'
import { nudgeFor } from '../lib/native'
import { PRAYERS, type Prayer } from '../lib/prayer'
import type { Status } from '../lib/types'
import { PRAYER_EMOJI } from './ui'

const OPTIONS: { s: Status; icon: string; tone: string }[] = [
  { s: 'jamaah', icon: '🕌', tone: 'g1' },
  { s: 'prayed', icon: '✅', tone: 'g2' },
  { s: 'late', icon: '⏰', tone: 'y' },
  { s: 'missed', icon: '💭', tone: 'r' },
]

/**
 * Centered pop-up for marking a prayer. In "ask" mode it is the automatic
 * "Have you prayed?" check-in shown some minutes after adhan, with a gentle reminder.
 */
export function PrayerCheck({ prayer, time, current, ask, onPick, onNotYet, onClose }: {
  prayer: Prayer
  time: string
  current?: Status
  ask?: boolean
  onPick: (s: Status | null) => void
  onNotYet?: () => void
  onClose: () => void
}) {
  const t = useT()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const [nudge] = useState(() => nudgeFor(new Date().getDate() * 5 + PRAYERS.indexOf(prayer)))

  return createPortal(
    <div className="pc-wrap" onClick={onClose}>
      <div className="pc" role="dialog" aria-modal aria-labelledby="pc-title" onClick={(e) => e.stopPropagation()}>
        <button className="pc-x" onClick={onClose} aria-label="Close">×</button>
        <div className="pc-icon">{PRAYER_EMOJI[prayer]}</div>
        <h2 id="pc-title">{ask ? `${t('didYouPray')} ${t(prayer)}?` : t(prayer)}</h2>
        <p className="faint">{ask ? time : `${time} · ${t('howWasIt')}`}</p>

        {ask && <p className="pc-nudge">{nudge}</p>}

        <div className="pc-grid">
          {OPTIONS.map(({ s, icon, tone }, i) => (
            <button key={s} className={`pc-opt ${tone} ${current === s ? 'sel' : ''}`} style={{ ['--i' as string]: i }} onClick={() => onPick(s)}>
              <span className="pc-emoji">{icon}</span>
              <span>{t(s)}</span>
            </button>
          ))}
        </div>

        {ask && onNotYet && <button className="btn pc-notyet" onClick={onNotYet}>🤲 {t('notYet')}</button>}
        {!ask && current && <button className="btn ghost small" onClick={() => onPick(null)}>↺ {t('clear')}</button>}
      </div>
    </div>,
    document.body,
  )
}
