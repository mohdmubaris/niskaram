import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PRAYER_EMOJI, Star } from '../components/ui'
import { cachedPlace } from '../lib/location'
import { fmtTime, getTimes, nextPrayer, PRAYERS, type Place } from '../lib/prayer'

const MAKKAH: Place = { lat: 21.4225, lng: 39.8262, city: 'Makkah', country: 'Saudi Arabia', countryCode: 'SA' }
const SETTINGS = { method: 'auto', madhab: 'auto' } as const
const NAME: Record<string, string> = { fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' }

/** Adds `.in` to every [data-reveal] element as it scrolls into view (once). */
function useReveal() {
  useEffect(() => {
    let pending = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'))
    const check = () => {
      const limit = window.innerHeight * 0.92
      pending = pending.filter((el) => {
        if (el.getBoundingClientRect().top < limit) { el.classList.add('in'); return false }
        return true
      })
      if (!pending.length) { window.removeEventListener('scroll', check); window.removeEventListener('resize', check) }
    }
    check()
    window.addEventListener('scroll', check, { passive: true })
    window.addEventListener('resize', check)
    return () => { window.removeEventListener('scroll', check); window.removeEventListener('resize', check) }
  }, [])
}

function useNow(ms = 1000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const id = setInterval(() => setNow(new Date()), ms); return () => clearInterval(id) }, [ms])
  return now
}

/** Counts up from 0 once the number scrolls into view. */
function CountUp({ to, suffix = '' }: { to: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [v, setV] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let raf = 0, started = false
    const run = () => {
      const t0 = performance.now()
      const step = (t: number) => {
        const p = Math.min(1, (t - t0) / 1400)
        setV(Math.round(to * (1 - Math.pow(1 - p, 3))))
        if (p < 1) raf = requestAnimationFrame(step)
      }
      raf = requestAnimationFrame(step)
    }
    const check = () => {
      if (started || el.getBoundingClientRect().top > innerHeight * 0.95) return
      started = true; run(); window.removeEventListener('scroll', check)
    }
    check()
    window.addEventListener('scroll', check, { passive: true })
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', check) }
  }, [to])
  return <span ref={ref}>{v}{suffix}</span>
}

/** Soft spotlight that follows the pointer over a card (desktop), plus a tiny 3D tilt. */
function onCardMove(e: React.PointerEvent<HTMLElement>) {
  if (e.pointerType !== 'mouse') return
  const el = e.currentTarget, r = el.getBoundingClientRect()
  const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height
  el.style.setProperty('--mx', `${x * 100}%`); el.style.setProperty('--my', `${y * 100}%`)
  el.style.setProperty('--rx', `${(0.5 - y) * 6}deg`); el.style.setProperty('--ry', `${(x - 0.5) * 6}deg`)
}
function onCardLeave(e: React.PointerEvent<HTMLElement>) {
  const el = e.currentTarget
  el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg')
}

/** The live phone in the hero: real prayer times for the visitor's saved city (or Makkah), ticking countdown. */
function PhoneMock() {
  const now = useNow()
  const place = useMemo(() => cachedPlace() || MAKKAH, [])
  const times = useMemo(() => getTimes(place, SETTINGS, now), [place, now.toDateString()]) // eslint-disable-line react-hooks/exhaustive-deps
  const np = nextPrayer(place, SETTINGS, now)
  const left = Math.max(0, Math.floor((np.at.getTime() - now.getTime()) / 1000))
  const h = Math.floor(left / 3600), m = Math.floor((left % 3600) / 60), s = left % 60
  return (
    <div className="lp-phone" aria-hidden>
      <div className="lp-notch" />
      <div className="lp-screen">
        <p className="lp-ph-date">{new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' }).format(now)}</p>
        <p className="lp-ph-greet">Assalamu alaikum 🌙</p>
        <div className="lp-ph-hero">
          <span className="lp-ph-label"><i /> NEXT PRAYER · {place.city}</span>
          <b className="lp-ph-name">{PRAYER_EMOJI[np.next]} {NAME[np.next]}</b>
          <span className="lp-ph-at">{fmtTime(np.at)}</span>
          <div className="lp-ph-cd"><span><b>{h}</b>h</span><span><b>{String(m).padStart(2, '0')}</b>m</span><span><b>{String(s).padStart(2, '0')}</b>s</span></div>
        </div>
        {PRAYERS.map((p, i) => (
          <div key={p} className={`lp-ph-row ${p === np.next ? 'next' : ''}`} style={{ ['--i' as string]: i }}>
            <span>{PRAYER_EMOJI[p]}</span><b>{NAME[p]}</b><em>{fmtTime(times.times[p])}</em><i className="lp-ph-check" />
          </div>
        ))}
      </div>
    </div>
  )
}

const FEATURES = [
  { icon: '🕰️', title: 'Exact prayer times', text: 'Accurate times for your city with the right calculation method, a live countdown to the next prayer and a gentle reminder before adhan.' },
  { icon: '🧭', title: 'Qibla compass', text: 'Point your phone and turn until the Kaaba lines up. A soft chime and vibration tell you when you’re facing the Qibla.' },
  { icon: '👨‍👩‍👧‍👦', title: 'Pray together as a family', text: 'Parents see how the children are doing, everyone cheers each other on, and kind reminders arrive with one tap.' },
  { icon: '🤲', title: '“Have you prayed?” check-ins', text: 'A calm question a little after each prayer time, answered sincerely, with “Does he not know that Allah sees?” (96:14).' },
  { icon: '📿', title: 'Tasbih & adhkar', text: 'A beautiful counter, the 2-minute sunnah adhkar after every salah, and morning & evening adhkar.' },
  { icon: '💚', title: 'Gratitude (shukr)', text: 'Write down what you’re thankful for each day and get a gentle evening reminder to say Alhamdulillah.' },
]

const DAY = [
  { t: 'Fajr', ic: '🌅', h: 'Wake up to a gentle reminder', p: 'Before adhan you get a soft heads-up. The family garden blossoms when everyone prays Fajr.' },
  { t: 'Morning', ic: '☀️', h: 'Morning adhkar in a swipe', p: 'Short cards with Arabic, meaning and a counter. Done in a few minutes, wherever you are.' },
  { t: 'Dhuhr', ic: '🏙️', h: 'At work or school, still on time', p: 'Your countdown is always on the home screen, and the Qibla is one tap away.' },
  { t: 'Asr', ic: '🌤️', h: 'A kind nudge from family', p: '“Yusuf, time for Asr 🤲”, as a message or a short voice note. He answers “Going now”.' },
  { t: 'Maghrib', ic: '🌇', h: 'Sunnah fasts & duas', p: 'Monday & Thursday and the white days are marked, with the dua for breaking the fast.' },
  { t: 'Isha', ic: '🌙', h: 'Shukr and a calm recap', p: 'Write one thing you’re grateful for. On Friday night, a weekly recap of your salah.' },
]

const MORE = [
  ['🌳', 'Family garden', 'Every prayer anyone logs grows a leaf on a shared tree. No competition, just growing together.'],
  ['🕌', 'Jumu‘ah card', 'Surah al-Kahf, salawat counter and the hour of dua, every Friday.'],
  ['🌙', 'Sunnah fasts', 'Mondays, Thursdays, the white days, Arafah and Ashura, marked for you.'],
  ['🧾', 'Missed prayers (qada)', 'A gentle, private plan to make up what you owe, one prayer at a time.'],
  ['🌸', 'Private for sisters', 'An optional period tracker that pauses reminders and keeps your streak. It never leaves your phone.'],
  ['😊', 'Duas for your mood', 'Anxious, sad, grateful, angry? Find the dua the Prophet ﷺ taught for that feeling.'],
  ['🏅', '519 badges', 'Points, levels and badges for everyone. Parents choose whether the family sees them or they stay private.'],
  ['🌍', 'Your language', 'English, العربية and മലയാളം, with right-to-left layout for Arabic.'],
]

const FAQ = [
  ['Is it really free?', 'Yes. SalahMate is free forever, with no ads and no paid features. It is made as sadaqah for the ummah.'],
  ['Who sees my points and badges?', 'Everyone earns their own points, levels and badges. Parents decide whether they are shared with the family in a weekly challenge or kept private, and can switch any time. The focus is Allah, not the app.'],
  ['What can parents control?', 'Parents see their children’s salah, send reminders, approve requests and, on Android, can lock chosen apps until a prayer is logged.'],
  ['Is my data private?', 'Your salah is shared only with the family you join, and you can keep it private. We never sell data and never show ads.'],
  ['How are prayer times calculated?', 'From your location with the method used in your country (you can change it), plus Hanafi or Shafi‘i Asr.'],
  ['Can I install it like an app?', 'Yes. On your phone tap “Install app” on this page (or Share → Add to Home Screen on iPhone). The iPhone and Android store apps are coming soon.'],
  ['Which devices does it work on?', 'iPhone, Android, any web browser, and Windows / Mac. Sign in with the same account everywhere.'],
]

const TABS = [
  ['top', '🏠', 'Home'],
  ['features', '✨', 'Features'],
  ['family', '👨‍👩‍👧', 'Family'],
  ['faq', '❓', 'FAQ'],
] as const

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

export function Landing() {
  const nav = useNavigate()
  const go = (path: string) => nav(path)
  const scrollTo = (id: string) => {
    setMenu(false)
    if (id === 'top') { window.scrollTo({ top: 0, behavior: 'smooth' }); return }
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const [scrolled, setScrolled] = useState(false)
  const [menu, setMenu] = useState(false)
  const [active, setActive] = useState('top')
  const [install, setInstall] = useState<InstallEvent | null>(null)
  const [iosHelp, setIosHelp] = useState(false)
  const progress = useRef<HTMLDivElement>(null)
  useReveal()

  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent)
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone

  useEffect(() => {
    const ids = ['features', 'day', 'family', 'faq']
    const on = () => {
      setScrolled(window.scrollY > 10)
      const max = document.documentElement.scrollHeight - innerHeight
      if (progress.current) progress.current.style.transform = `scaleX(${max > 0 ? window.scrollY / max : 0})`
      let cur = 'top'
      for (const id of ids) {
        const el = document.getElementById(id)
        if (el && el.getBoundingClientRect().top < innerHeight * 0.45) cur = id === 'day' ? 'features' : id
      }
      setActive(cur)
    }
    on()
    window.addEventListener('scroll', on, { passive: true })
    const onPrompt = (e: Event) => { e.preventDefault(); setInstall(e as InstallEvent) }
    window.addEventListener('beforeinstallprompt', onPrompt)
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('beforeinstallprompt', onPrompt) }
  }, [])

  const doInstall = async () => {
    if (install) { await install.prompt(); await install.userChoice.catch(() => null); setInstall(null) }
    else if (isIos) setIosHelp(true)
  }
  const canInstall = !standalone && (!!install || isIos)

  return (
    <div className="lp" id="top">
      <div className="lp-progress" ref={progress} />
      <header className={`lp-nav ${scrolled ? 'solid' : ''} ${menu ? 'open' : ''}`}>
        <div className="lp-nav-bar">
          <button className="lp-brand" onClick={() => scrollTo('top')}><Star size={28} /><b>SalahMate</b></button>
          <nav className="lp-links">
            <button onClick={() => scrollTo('salah-lock')}>Salah Lock</button>
            <button onClick={() => scrollTo('features')}>Features</button>
            <button onClick={() => scrollTo('day')}>A day with it</button>
            <button onClick={() => scrollTo('family')}>Family</button>
            <button onClick={() => scrollTo('how')}>How it works</button>
            <button onClick={() => scrollTo('faq')}>FAQ</button>
          </nav>
          <div className="lp-nav-cta">
            <button className="btn ghost small" onClick={() => go('/signin')}>Sign in</button>
            <button className="btn accent small lp-shine" onClick={() => go('/signup')}>Get started</button>
            <button className={`lp-burger ${menu ? 'x' : ''}`} aria-label="Menu" aria-expanded={menu} onClick={() => setMenu(!menu)}><i /><i /></button>
          </div>
        </div>
        <div className="lp-menu" aria-hidden={!menu}>
          {[['features', '✨ Features'], ['day', '🕰️ A day with SalahMate'], ['family', '👨‍👩‍👧 For families'], ['how', '⚡ How it works'], ['faq', '❓ Questions']].map(([id, l], i) => (
            <button key={id} style={{ ['--i' as string]: i }} onClick={() => scrollTo(id)}>{l}<span>›</span></button>
          ))}
          <div className="lp-menu-cta">
            <button className="btn ghost" onClick={() => go('/signin')}>Sign in</button>
            {canInstall && <button className="btn" onClick={() => { setMenu(false); doInstall() }}>📲 Install app</button>}
          </div>
        </div>
      </header>
      {menu && <div className="lp-scrim" onClick={() => setMenu(false)} />}

      {/* ---------------- hero ---------------- */}
      <section className="lp-hero">
        <div className="lp-orbs" aria-hidden><i /><i /><i /></div>
        <div className="lp-pattern" aria-hidden><Star size={520} /></div>
        <div className="lp-hero-text">
          <span className="lp-pill lp-in" style={{ ['--d' as string]: '0.05s' }}><i /> Free forever · No ads · Made as sadaqah</span>
          <p className="lp-arabic lp-in" style={{ ['--d' as string]: '0.1s' }}>حَيَّ عَلَى الصَّلَاةِ</p>
          <h1 className="lp-in" style={{ ['--d' as string]: '0.2s' }}>Your family’s <span className="lp-grad">salah companion</span></h1>
          <p className="lp-sub lp-in" style={{ ['--d' as string]: '0.35s' }}>Prayer times, Qibla, gentle reminders and a family that prays together. Simple, beautiful, and made for the sake of Allah.</p>
          <div className="lp-cta lp-in" style={{ ['--d' as string]: '0.5s' }}>
            <button className="btn accent lp-big lp-shine" onClick={() => go('/signup')}>Start free ✨</button>
            {canInstall
              ? <button className="btn ghost lp-big" onClick={doInstall}>📲 Install the app</button>
              : <button className="btn ghost lp-big" onClick={() => go('/signin')}>I already have an account</button>}
          </div>
          <div className="lp-trust lp-in" style={{ ['--d' as string]: '0.65s' }}>
            <span>✅ 100% free</span><span>🚫 No ads</span><span>🔒 Private</span><span>🌍 English · العربية · മലയാളം</span>
          </div>
        </div>
        <div className="lp-hero-art lp-in" style={{ ['--d' as string]: '0.3s' }}>
          <div className="lp-halo" aria-hidden />
          <PhoneMock />
          <div className="lp-float f1">🧭 <b>Facing the Qibla</b> ✓</div>
          <div className="lp-float f2">📿 <b>33</b> SubhanAllah</div>
          <div className="lp-float f3">💌 “Time for Asr 🤲”</div>
          <div className="lp-float f4">🔒 <b>Apps locked</b> until you pray</div>
        </div>
        <button className="lp-scroll-hint" onClick={() => scrollTo('features')} aria-label="Scroll down"><span /></button>
      </section>

      {/* ---------------- marquee ---------------- */}
      <div className="lp-marquee" aria-hidden>
        <div className="lp-track">
          {[0, 1].map((k) => (
            <div key={k} className="lp-track-set">
              {['🔒 Salah Lock', '🕰️ Prayer times', '🧭 Qibla', '👨‍👩‍👧 Family', '🤲 Check-ins', '📿 Tasbih', '📖 Adhkar', '💚 Shukr', '🔔 Reminders', '🌙 Sunnah fasts', '🕌 Jumu‘ah', '🌳 Family garden', '🏅 519 badges', '🌍 3 languages'].map((x) => <span key={x}>{x}</span>)}
            </div>
          ))}
        </div>
      </div>

      {/* ---------------- stats ---------------- */}
      <section className="lp-stats" data-reveal>
        <div><b><CountUp to={5} /></b><span>daily prayers, never missed</span></div>
        <div><b><CountUp to={519} /></b><span>badges to earn</span></div>
        <div><b><CountUp to={3} /></b><span>languages, incl. Arabic</span></div>
        <div><b><CountUp to={0} /></b><span>ads. Ever.</span></div>
      </section>

      {/* ---------------- Salah Lock spotlight ---------------- */}
      <section className="lp-section lp-split" id="salah-lock">
        <div data-reveal>
          <p className="lp-eyebrow">NEW · SALAH LOCK</p>
          <h2>Pray first. <span className="lp-grad">Scroll later.</span></h2>
          <p className="lp-sub" style={{ marginTop: 10 }}>Scrolling through the adhan happens to all of us. Salah Lock locks the apps that steal your time at every prayer, and opens them again only after you’ve prayed.</p>
          <ul className="lp-list">
            <li><b>📱 You choose the apps:</b> social media, videos, games, any app on your phone.</li>
            <li><b>⏰ You choose the moment:</b> at the adhan, a few minutes before for wudu, or a few minutes after.</li>
            <li><b>✅ “I’ve prayed” opens them:</b> and it’s saved to your salah log. Between you and Allah, who sees everything.</li>
            <li><b>🆘 Emergencies covered:</b> 2, 3 or 5 minutes when you truly need it, then it locks again.</li>
            <li><b>📲 iPhone and Android:</b> works even when SalahMate is closed.</li>
          </ul>
          <button className="btn accent lp-shine" onClick={() => go('/signup')}>Try Salah Lock free</button>
        </div>
        <div className="lp-lock-art" data-reveal style={{ ['--d' as string]: '0.15s' }} aria-hidden>
          <div className="lp-lock-card">
            <span className="lp-lock-ic">🕌</span>
            <b>Have you prayed Asr?</b>
            <p>This app opens again after you pray. Allah sees everything 🤍</p>
            <span className="lp-lock-btn">✅ I’ve prayed Asr</span>
            <span className="lp-lock-btn ghost">🆘 Emergency · 3 min</span>
          </div>
          <div className="lp-lock-apps">{['📸', '▶️', '👻', '🎮'].map((e) => <span key={e}>{e}<i>🔒</i></span>)}</div>
        </div>
      </section>

      {/* ---------------- features ---------------- */}
      <section className="lp-section" id="features">
        <p className="lp-eyebrow" data-reveal>EVERYTHING FOR YOUR SALAH</p>
        <h2 data-reveal>Small app. Big help for your <span className="lp-grad">five daily prayers</span>.</h2>
        <p className="lp-swipe-hint">Swipe →</p>
        <div className="lp-grid lp-snap">
          {FEATURES.map((f, i) => (
            <article key={f.title} className="lp-card" data-reveal style={{ ['--d' as string]: `${i * 0.07}s` }} onPointerMove={onCardMove} onPointerLeave={onCardLeave}>
              <span className="lp-card-ic">{f.icon}</span>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </article>
          ))}
        </div>
      </section>

      {/* ---------------- a day with SalahMate ---------------- */}
      <section className="lp-section" id="day">
        <p className="lp-eyebrow" data-reveal>A DAY WITH SALAHMATE</p>
        <h2 data-reveal>From Fajr to Isha, <span className="lp-grad">gently by your side</span></h2>
        <ol className="lp-timeline">
          {DAY.map((d, i) => (
            <li key={d.t} data-reveal style={{ ['--d' as string]: `${i * 0.06}s` }}>
              <span className="lp-tl-dot">{d.ic}</span>
              <div className="lp-tl-card">
                <em>{d.t}</em>
                <h3>{d.h}</h3>
                <p>{d.p}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* ---------------- verse ---------------- */}
      <section className="lp-verse" data-reveal>
        <Star size={60} className="lp-verse-star" />
        <p className="lp-arabic big">وَأْمُرْ أَهْلَكَ بِالصَّلَاةِ وَاصْطَبِرْ عَلَيْهَا</p>
        <p className="lp-verse-tr">“And enjoin prayer upon your family and be steadfast in it.” <span>Ta-Ha 20:132</span></p>
      </section>

      {/* ---------------- family ---------------- */}
      <section className="lp-section lp-split" id="family">
        <div data-reveal>
          <p className="lp-eyebrow">MADE FOR FAMILIES</p>
          <h2>Parents guide. Children grow. <span className="lp-grad">Everyone prays.</span></h2>
          <ul className="lp-list">
            <li><b>👨 👩 Real family roles:</b> father, mother, son, daughter, grandparents and more, set by the family’s creator.</li>
            <li><b>👀 See today at a glance:</b> who has prayed, who is due, with live updates.</li>
            <li><b>💌 Kind reminders:</b> a message or a short voice note, answered with “Going now” or “Already prayed”.</li>
            <li><b>🔒 Screen-time help:</b> on iPhone and Android, parents can lock chosen apps until salah is logged.</li>
            <li><b>🤍 Worship first:</b> everyone earns points & badges, and parents decide if the family sees them.</li>
          </ul>
          <button className="btn accent lp-shine" onClick={() => go('/signup')}>Create your family</button>
        </div>
        <div className="lp-family-art" data-reveal style={{ ['--d' as string]: '0.15s' }}>
          {[['👨', 'Father', 'Asr ✓', 'ok'], ['👩', 'Mother', 'Asr ✓', 'ok'], ['👦', 'Yusuf', 'Asr due', 'due'], ['👧', 'Maryam', 'Asr ✓', 'ok']].map(([e, n, s, c], i) => (
            <div key={n} className={`lp-member ${c}`} style={{ ['--i' as string]: i }}>
              <span className="lp-m-av">{e}</span><b>{n}</b><em>{s}</em>
            </div>
          ))}
          <div className="lp-nudge">💌 Mother: “Yusuf, time for Asr 🤲”<span>🕌 Going now</span></div>
        </div>
      </section>

      {/* ---------------- more features ---------------- */}
      <section className="lp-section">
        <p className="lp-eyebrow" data-reveal>AND SO MUCH MORE</p>
        <h2 data-reveal>Thoughtful little things that <span className="lp-grad">keep you close</span></h2>
        <div className="lp-more">
          {MORE.map(([ic, t, d], i) => (
            <div key={t} className="lp-more-item" data-reveal style={{ ['--d' as string]: `${(i % 4) * 0.06}s` }} onPointerMove={onCardMove} onPointerLeave={onCardLeave}>
              <span>{ic}</span><b>{t}</b><p>{d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ---------------- privacy ---------------- */}
      <section className="lp-section">
        <div className="lp-privacy" data-reveal>
          <span className="lp-lock">🔒</span>
          <div>
            <h2>Private by design</h2>
            <p>Your salah is between you and Allah. You choose what your family sees, and sisters’ cycle data never leaves the phone. We never sell data, never show ads and never track you around the web.</p>
            <div className="lp-priv-tags"><span>No ads</span><span>No data selling</span><span>Family-only sharing</span><span>Delete anytime</span></div>
          </div>
        </div>
      </section>

      {/* ---------------- how it works ---------------- */}
      <section className="lp-section" id="how">
        <p className="lp-eyebrow" data-reveal>HOW IT WORKS</p>
        <h2 data-reveal>Ready in <span className="lp-grad">one minute</span></h2>
        <div className="lp-steps">
          {[['1', 'Create your free account', 'Email, Google or Apple. Pick your language.'], ['2', 'Set your city', 'Prayer times and the Qibla adjust automatically.'], ['3', 'Invite your family', 'Share a 6-letter code and pray together.']].map(([n, t, d], i) => (
            <div key={n} className="lp-step" data-reveal style={{ ['--d' as string]: `${i * 0.12}s` }}>
              <span className="lp-step-n">{n}</span><h3>{t}</h3><p>{d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ---------------- platforms ---------------- */}
      <section className="lp-section lp-platforms" data-reveal>
        <h2>On every device you use</h2>
        <div className="lp-plat">
          {canInstall
            ? <button onClick={doInstall}><span>📲</span><b>This phone</b><em>Install now, free</em></button>
            : <button onClick={() => go('/signup')}><span>🌐</span><b>Web</b><em>Use it now</em></button>}
          <div><span>🍎</span><b>iPhone</b><em>App Store, coming soon</em></div>
          <div><span>🤖</span><b>Android</b><em>Google Play, coming soon</em></div>
          <div><span>💻</span><b>Windows & Mac</b><em>Desktop app</em></div>
        </div>
      </section>

      {/* ---------------- FAQ ---------------- */}
      <section className="lp-section" id="faq">
        <p className="lp-eyebrow" data-reveal>QUESTIONS</p>
        <h2 data-reveal>Good to know</h2>
        <div className="lp-faq">
          {FAQ.map(([q, a], i) => (
            <details key={q} data-reveal style={{ ['--d' as string]: `${i * 0.05}s` }}>
              <summary>{q}<i /></summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* ---------------- final CTA ---------------- */}
      <section className="lp-final" data-reveal>
        <div className="lp-final-card">
          <div className="lp-orbs" aria-hidden><i /><i /><i /></div>
          <Star size={70} className="lp-final-star" />
          <h2>Make your next prayer on time, in sha Allah</h2>
          <p>Join SalahMate free. No ads, ever.</p>
          <div className="lp-cta" style={{ justifyContent: 'center' }}>
            <button className="btn accent lp-big lp-shine" onClick={() => go('/signup')}>Get started free</button>
            <button className="btn ghost lp-big lp-on-dark" onClick={() => go('/signin')}>Sign in</button>
          </div>
        </div>
      </section>

      <footer className="lp-foot">
        <div className="lp-brand"><Star size={24} /><b>SalahMate</b></div>
        <p>Made with love for the ummah · Free forever · No ads</p>
        <p><a href="./privacy.html">Privacy</a> · <a href="./terms.html">Terms</a> · <a href="./support.html">Support</a></p>
        <p className="faint">© {new Date().getFullYear()} SalahMate</p>
      </footer>

      {/* ---------------- phone: app-style bottom tab bar ---------------- */}
      <nav className="lp-tabbar" aria-label="Sections">
        {TABS.map(([id, ic, l]) => (
          <button key={id} className={active === id ? 'on' : ''} onClick={() => scrollTo(id)}><span>{ic}</span><em>{l}</em></button>
        ))}
        <button className="lp-tab-go" onClick={() => go('/signup')}><span>✨</span><em>Start</em></button>
      </nav>

      {iosHelp && (
        <div className="lp-sheet-wrap" onClick={() => setIosHelp(false)}>
          <div className="lp-sheet" onClick={(e) => e.stopPropagation()}>
            <i className="lp-sheet-grip" />
            <h3>📲 Install SalahMate</h3>
            <ol>
              <li>Tap the <b>Share</b> button <span className="lp-ios-ic">⬆︎</span> at the bottom of Safari</li>
              <li>Scroll and tap <b>Add to Home Screen</b> ➕</li>
              <li>Tap <b>Add</b>. It opens full screen, just like an app</li>
            </ol>
            <button className="btn accent" style={{ width: '100%' }} onClick={() => setIosHelp(false)}>Got it</button>
          </div>
        </div>
      )}
    </div>
  )
}
