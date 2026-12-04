import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Dhikr } from '../data/adhkar'
import { haptic } from '../lib/haptics'
import { play } from '../lib/sfx'

/**
 * A calm, swipe-through deck of adhkar with a tap counter on each card.
 * Tap anywhere on the card to count; it moves on by itself when a card is complete.
 */
export function AdhkarFlow({ title, subtitle, items, onClose, onFinish }: {
  title: string
  subtitle?: string
  items: Dhikr[]
  onClose: () => void
  onFinish?: () => void
}) {
  const [i, setI] = useState(0)
  const [counts, setCounts] = useState<number[]>(() => items.map(() => 0))
  const [done, setDone] = useState(false)
  const cur = items[i]
  const n = counts[i] || 0
  const pct = cur ? Math.min(1, n / cur.count) : 1

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); tap() }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  })

  const next = () => {
    if (i + 1 < items.length) setI(i + 1)
    else { setDone(true); haptic.success(); play('round'); onFinish?.() }
  }
  const tap = () => {
    if (done || !cur) return
    const v = n + 1
    setCounts((c) => c.map((x, k) => (k === i ? v : x)))
    if (v >= cur.count) { haptic.mark(); setTimeout(next, 350) } else { haptic.count(); play('tap') }
  }

  return createPortal(
    <div className="ad-wrap" role="dialog" aria-modal aria-label={title}>
      <div className="ad">
        <div className="ad-head">
          <div className="grow"><b>{title}</b>{subtitle && <small>{subtitle}</small>}</div>
          <button className="plc-x" onClick={onClose} aria-label="Close">×</button>
        </div>
        <div className="ad-dots">{items.map((x, k) => <i key={x.id + k} className={k < i || done ? 'done' : k === i ? 'on' : ''} />)}</div>

        {done ? (
          <div className="ad-done">
            <div style={{ fontSize: 54 }}>🤍</div>
            <h2>Taqabbal Allahu minna wa minkum</h2>
            <p className="muted">May Allah accept it from us and from you.</p>
            <button className="btn accent" style={{ width: '100%', marginTop: 18 }} onClick={onClose}>Close</button>
          </div>
        ) : (
          <>
            <button className="ad-card" key={cur.id + i} onClick={tap}>
              <p className="arabic ad-ar">{cur.ar}</p>
              <p className="ad-en">{cur.en}</p>
              <p className="ad-ref">{cur.ref}</p>
              <div className="ad-counter">
                <svg viewBox="0 0 60 60" aria-hidden><circle cx="30" cy="30" r="26" className="ad-track" /><circle cx="30" cy="30" r="26" className="ad-bar" strokeDasharray={163.4} strokeDashoffset={163.4 * (1 - pct)} /></svg>
                <span><b>{n}</b>/{cur.count}</span>
              </div>
              <small className="faint">{cur.count > 1 ? 'Tap anywhere on the card to count' : 'Tap when you have said it'}</small>
            </button>
            <div className="row between" style={{ marginTop: 12 }}>
              <button className="btn ghost small" disabled={i === 0} onClick={() => { haptic.tick(); setI(i - 1) }}>‹ Back</button>
              <span className="faint" style={{ fontSize: 12 }}>{i + 1} of {items.length}</span>
              <button className="btn ghost small" onClick={next}>Skip ›</button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  )
}
