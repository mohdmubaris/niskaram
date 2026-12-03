import { useEffect, useRef, useState } from 'react'
import { useT } from '../lib/i18n'

const DHIKR = [
  { ar: 'سُبْحَانَ ٱللَّٰهِ', en: 'SubhanAllah', mean: 'Glory be to Allah' },
  { ar: 'ٱلْحَمْدُ لِلَّٰهِ', en: 'Alhamdulillah', mean: 'All praise is for Allah' },
  { ar: 'ٱللَّٰهُ أَكْبَرُ', en: 'Allahu Akbar', mean: 'Allah is the Greatest' },
]
const LAST = { ar: 'لَا إِلَٰهَ إِلَّا ٱللَّٰهُ', en: 'La ilaha illAllah', mean: 'There is no god but Allah' }

const R = 92
const C = 2 * Math.PI * R

/**
 * A soft, playful tasbih counter: a ring fills up as you tap toward the target, the
 * number pops, ripples spread from each tap, and a sparkle burst marks every finished round.
 */
export function Tasbih() {
  const t = useT()
  const [count, setCount] = useState(() => Number(localStorage.getItem('nk.tasbih') || 0))
  const [target, setTarget] = useState(() => Number(localStorage.getItem('nk.tasbihTarget') || 33))
  const [ripples, setRipples] = useState<number[]>([])
  const [burst, setBurst] = useState(0)
  const rid = useRef(0)

  useEffect(() => { localStorage.setItem('nk.tasbih', String(count)) }, [count])
  useEffect(() => { localStorage.setItem('nk.tasbihTarget', String(target)) }, [target])

  // Position inside the current round: 1..target (shows the full target right after finishing).
  const shown = count === 0 ? 0 : ((count - 1) % target) + 1
  const rounds = Math.floor(count / target)
  const complete = count > 0 && shown === target
  const progress = shown / target

  // Which words to say: 33 cycles the three phrases per round; 99/100 change every 33.
  const dhikr = target === 33
    ? DHIKR[Math.floor(Math.max(0, count - 1) / 33) % 3]
    : target === 100 && shown === 100 ? LAST
    : DHIKR[Math.min(2, Math.floor(Math.max(0, shown - 1) / 33))]

  const tap = () => {
    const next = count + 1
    setCount(next)
    const id = ++rid.current
    setRipples((r) => [...r.slice(-4), id])
    setTimeout(() => setRipples((r) => r.filter((x) => x !== id)), 700)
    if (next % target === 0) { setBurst(Date.now()); navigator.vibrate?.([40, 60, 80]) }
    else if (next % 33 === 0) navigator.vibrate?.(35)
    else navigator.vibrate?.(8)
  }

  const pickTarget = (n: number) => { setTarget(n); setCount(0) }

  return (
    <div className={`card tasbih ${complete ? 'complete' : ''}`}>
      <div className="row between">
        <h3>📿 {t('tasbih')}</h3>
        <div className="seg" style={{ width: 170 }}>
          {[33, 99, 100].map((n) => <button key={n} className={target === n ? 'on' : ''} onClick={() => pickTarget(n)}>{n}</button>)}
        </div>
      </div>

      <div className="tasbih-phrase" key={dhikr.en}>
        <div className="arabic">{dhikr.ar}</div>
        <div className="tasbih-translit">{dhikr.en} · <span className="faint">{dhikr.mean}</span></div>
      </div>

      <div className="tasbih-stage">
        <svg className="tasbih-ring" viewBox="0 0 220 220" aria-hidden>
          <defs>
            <linearGradient id="tasbihGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="var(--green-300)" />
              <stop offset="100%" stopColor="var(--gold)" />
            </linearGradient>
          </defs>
          <circle cx="110" cy="110" r={R} className="track" />
          <circle
            cx="110" cy="110" r={R} className="fill"
            strokeDasharray={C} strokeDashoffset={C * (1 - progress)}
            transform="rotate(-90 110 110)"
          />
          {/* a little bead riding the tip of the ring */}
          {shown > 0 && (
            <circle className="bead" cx="110" cy={110 - R} r="7" transform={`rotate(${progress * 360} 110 110)`} />
          )}
        </svg>
        {ripples.map((id) => <span key={id} className="tasbih-ripple" />)}
        <button className="tasbih-btn" onClick={tap} aria-label={`${t('tapCount')} ${shown} / ${target}`}>
          <span className="tasbih-num" key={count}>{shown}</span>
          <span className="tasbih-of">/ {target}</span>
        </button>
        {burst > 0 && (
          <div className="tasbih-burst" key={burst} aria-hidden>
            {Array.from({ length: 12 }, (_, i) => <i key={i} style={{ ['--a' as string]: `${i * 30}deg` }}>{['✨', '⭐', '🌙', '💚'][i % 4]}</i>)}
          </div>
        )}
      </div>

      <div className="tasbih-foot">
        {complete ? <span className="chip green tasbih-yay">🎉 {t('mashaAllah')}</span> : <span className="faint">{rounds} {t('rounds')}</span>}
        <button className="btn ghost small" onClick={() => setCount(0)}>↺ {t('reset')}</button>
      </div>
    </div>
  )
}
