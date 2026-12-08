import { useRef, useState } from 'react'
import { haptic } from '../lib/haptics'
import { Star } from './ui'

const SLIDES = [
  {
    art: (<div className="ws-art ws-a1"><div className="ws-card"><small>NEXT PRAYER</small><b>🌤️ Asr</b><div className="ws-cd"><span>1h</span><span>24m</span><span>09s</span></div></div><span className="ws-bubble b1">🔔 15 min before</span><span className="ws-bubble b2">🤲 Have you prayed?</span></div>),
    title: 'Never miss a prayer',
    text: 'Exact times for your city, a live countdown, a gentle reminder before adhan and a calm “Have you prayed?” after.',
  },
  {
    art: (<div className="ws-art ws-a6"><div className="ws-apps">{['📸', '▶️', '👻', '💬'].map((e, k) => <span key={e} style={{ ['--i' as string]: k }}>{e}<i>🔒</i></span>)}</div><span className="ws-bubble b1">🕌 Have you prayed Asr?</span><span className="ws-bubble b2">✅ I’ve prayed</span></div>),
    title: 'Salah Lock: pray first, scroll later',
    text: 'Choose the apps that steal your time: social media, videos, games. At every adhan they lock, and they open again only after you’ve prayed.',
  },
  {
    art: (<div className="ws-art ws-a2">{['👨', '👩', '👦', '👧'].map((e, i) => <span key={e} className="ws-person" style={{ ['--i' as string]: i }}>{e}<i>{i === 2 ? '⏳' : '✓'}</i></span>)}<span className="ws-tree">🌳</span></div>),
    title: 'Pray together as a family',
    text: 'See who has prayed today, send a kind reminder or a voice note, and grow a shared family garden with every prayer.',
  },
  {
    art: (<div className="ws-art ws-a3"><span className="ws-shield">🛡️</span><span className="ws-chip c1">👨 Father · Parent</span><span className="ws-chip c2">👧 Daughter · Child</span><span className="ws-chip c3">🔒 Apps lock until salah</span></div>),
    title: 'Parents guide gently',
    text: 'Real family roles. Parents see their children’s salah, approve requests and can lock distracting apps until the prayer is done.',
  },
  {
    art: (<div className="ws-art ws-a4"><div className="ws-ring"><b>33</b><small>SubhanAllah</small></div><span className="ws-bubble b1">📿 Adhkar after salah</span><span className="ws-bubble b2">🧭 Qibla</span><span className="ws-bubble b3">😟 → 🤍 Mood duas</span></div>),
    title: 'Stay close to Allah all day',
    text: 'Sunnah adhkar right after each prayer, morning & evening adhkar, a beautiful tasbih, the Qibla and duas for how you feel.',
  },
  {
    art: (<div className="ws-art ws-a5"><Star size={120} className="ws-star" /><span className="ws-bubble b1">🤍 Worship first</span><span className="ws-bubble b2">🌸 Private for sisters</span><span className="ws-bubble b3">✨ Free · No ads</span></div>),
    title: 'Made for the sake of Allah',
    text: 'Points & badges only if your family wants them, a private period tracker for sisters, and free forever with no ads.',
  },
]

/** First-launch welcome: six animated slides introducing the app’s best features. */
export function WelcomeSlides({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0)
  const touch = useRef<number | null>(null)
  const last = i === SLIDES.length - 1
  const go = (n: number) => { if (n >= 0 && n < SLIDES.length) { setI(n); haptic.tick() } }
  const s = SLIDES[i]
  return (
    <div className="ws" onTouchStart={(e) => { touch.current = e.touches[0].clientX }} onTouchEnd={(e) => {
      if (touch.current === null) return
      const dx = e.changedTouches[0].clientX - touch.current
      if (Math.abs(dx) > 50) go(i + (dx < 0 ? 1 : -1))
      touch.current = null
    }}>
      <div className="ws-top">
        <span className="ws-brand"><Star size={26} /> SalahMate</span>
        {!last && <button className="link-btn" style={{ marginTop: 0 }} onClick={onDone}>Skip</button>}
      </div>
      <div className="ws-stage" key={i}>
        {s.art}
        <h1>{s.title}</h1>
        <p>{s.text}</p>
      </div>
      <div className="ws-foot">
        <div className="ws-dots">{SLIDES.map((_, k) => <button key={k} className={k === i ? 'on' : ''} onClick={() => go(k)} aria-label={`Slide ${k + 1}`} />)}</div>
        <button className="btn accent ws-next" onClick={() => (last ? onDone() : go(i + 1))}>{last ? 'Get started' : 'Next'}</button>
      </div>
    </div>
  )
}

/** “Are you a brother or a sister?” */
export function GenderStep({ onPick }: { onPick: (g: 'male' | 'female') => void }) {
  const [g, setG] = useState<'male' | 'female' | null>(null)
  return (
    <div className="ws gender">
      <div className="ws-stage">
        <div style={{ fontSize: 56 }}>🤝</div>
        <h1>Are you a brother or a sister?</h1>
        <p>This helps us greet you properly and shows the features meant for you.</p>
        <div className="g-pick">
          <button className={g === 'male' ? 'on' : ''} onClick={() => { setG('male'); haptic.tick() }}><span>🧔</span><b>Brother</b><small>Male</small></button>
          <button className={g === 'female' ? 'on' : ''} onClick={() => { setG('female'); haptic.tick() }}><span>🧕</span><b>Sister</b><small>Female</small></button>
        </div>
        {g === 'female' && <p className="g-note">🌸 Sisters can turn on a <b>private period tracker</b> in More. It pauses reminders on those days and keeps your streak. It stays on your phone only and is never shared with anyone.</p>}
      </div>
      <div className="ws-foot">
        <span />
        <button className="btn accent ws-next" disabled={!g} onClick={() => g && onPick(g)}>Continue</button>
      </div>
    </div>
  )
}
