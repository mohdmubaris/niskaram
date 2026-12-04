import { useEffect, useRef, useState } from 'react'
import { useT } from '../lib/i18n'
import { play } from '../lib/sfx'
import { haptic } from '../lib/haptics'
import { useApp } from '../lib/app'
import { store } from '../lib/store'

const DHIKR = [
  { ar: 'سُبْحَانَ ٱللَّٰهِ', en: 'SubhanAllah' },
  { ar: 'ٱلْحَمْدُ لِلَّٰهِ', en: 'Alhamdulillah' },
  { ar: 'ٱللَّٰهُ أَكْبَرُ', en: 'Allahu Akbar' },
]
const R = 104
const C = 2 * Math.PI * R

function load() {
  try { return JSON.parse(localStorage.getItem('nk.tasbih2') || '') as { n: number; round: number; target: number; total: number } } catch { return null }
}

/** Tasbih: a ring that fills with each tap until the target, then celebrates and moves to the next dhikr. */
export function Tasbih() {
  const t = useT()
  const { user } = useApp()
  const saved = load()
  const [target, setTarget] = useState(saved?.target || 33)
  const [n, setN] = useState(saved?.n || 0)
  const [round, setRound] = useState(saved?.round || 0)
  const [total, setTotal] = useState(saved?.total || 0)
  const [ripples, setRipples] = useState<number[]>([])
  const [celebrating, setCelebrating] = useState(false)
  const [bump, setBump] = useState(0)
  const btn = useRef<HTMLButtonElement>(null)

  useEffect(() => { try { localStorage.setItem('nk.tasbih2', JSON.stringify({ n, round, target, total })) } catch { /* ignore */ } }, [n, round, target, total])

  const dhikr = DHIKR[round % 3]
  // 0 = the after-salah sequence: 33 SubhanAllah, 33 Alhamdulillah, 34 Allahu Akbar, moving on by itself.
  const goal = target === 0 ? [33, 33, 34][round % 3] : target
  const tap = () => {
    if (celebrating) return
    const next = n + 1
    setTotal((x) => x + 1)
    setBump((b) => b + 1)
    const id = Date.now() + Math.random()
    setRipples((r) => [...r.slice(-4), id])
    setTimeout(() => setRipples((r) => r.filter((x) => x !== id)), 700)
    if (next >= goal) {
      haptic.success()
      play('round')
      if (user) store.addTasbih(user.uid, goal).catch(() => {})
      if (target === 0 && round % 3 === 2) setTimeout(() => haptic.success(), 300) // whole set done: a second buzz
      setN(goal)
      setCelebrating(true)
      setTimeout(() => { setN(0); setRound((r) => r + 1); setCelebrating(false) }, 900)
    } else {
      if (next % 33 === 0) haptic.milestone(); else haptic.count()
      play('tap')
      setN(next)
    }
  }
  const reset = () => { setN(0); setRound(0); setTotal(0) }
  const pick = (v: number) => { setTarget(v); setN(0) }
  const pct = Math.min(1, n / goal)

  return (
    <div className="card tasbih-card">
      <div className="row between">
        <h3>📿 {t('tasbih')}</h3>
        <div className="seg tasbih-seg" style={{ width: 250 }}>{[33, 99, 100, 0].map((v) => <button key={v} className={target === v ? 'on' : ''} onClick={() => { pick(v); if (v === 0) setRound(0) }}>{v === 0 ? '33·33·34' : v}</button>)}</div>
      </div>

      <div className="tasbih-dhikr" key={round}>
        <div className="arabic">{dhikr.ar}</div>
        <div className="faint">{dhikr.en}</div>
      </div>

      <button ref={btn} className={`tasbih-ring ${celebrating ? 'celebrate' : ''}`} onClick={tap} aria-label={`${dhikr.en} ${n} / ${goal}`}>
        <svg viewBox="0 0 240 240" className="tr-svg" aria-hidden>
          <defs>
            <linearGradient id="trg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="var(--green-400)" />
              <stop offset="1" stopColor="var(--accent-strong)" />
            </linearGradient>
          </defs>
          <circle cx="120" cy="120" r={R} className="tr-track" />
          <circle cx="120" cy="120" r={R} className="tr-bar" stroke="url(#trg)" strokeDasharray={C} strokeDashoffset={C * (1 - pct)} />
          {Array.from({ length: Math.min(goal, 34) }, (_, i) => {
            const a = (i / Math.min(goal, 34)) * Math.PI * 2
            const lit = (i + 1) / Math.min(goal, 34) <= pct + 1e-9
            return <circle key={i} cx={120 + 86 * Math.cos(a)} cy={120 + 86 * Math.sin(a)} r={lit ? 4 : 2.5} className={`tr-bead ${lit ? 'lit' : ''}`} />
          })}
        </svg>
        <div className="tr-core">
          <span className="tr-count" key={bump}>{n}</span>
          <span className="tr-of">/ {goal}</span>
        </div>
        {ripples.map((id) => <i key={id} className="tr-ripple" />)}
        {celebrating && <span className="tr-burst">✨</span>}
      </button>

      <div className="row between" style={{ marginTop: 6 }}>
        <div className="tr-rounds">{Array.from({ length: 3 }, (_, i) => <i key={i} className={i < round % 3 || (celebrating && i === round % 3) ? 'on' : ''} />)}</div>
        <span className="faint">{total} {t('total')}</span>
        <button className="btn ghost small" onClick={reset}>{t('reset')}</button>
      </div>
    </div>
  )
}
