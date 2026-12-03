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
    // Simple and dependable: on scroll/resize, reveal anything whose top has entered the screen.
    const check = () => {
      const limit = window.innerHeight * 0.92
      pending = pending.filter((el) => {
        if (el.getBoundingClientRect().top < limit) { el.classList.add('in'); return false }
        return true
      })
      if (!pending.length) { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll) }
    }
    const onScroll = () => check() // a handful of elements: cheap enough to check directly
    check()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll) }
  }, [])
}

function useNow(ms = 1000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const id = setInterval(() => setNow(new Date()), ms); return () => clearInterval(id) }, [ms])
  return now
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
  { icon: '📿', title: 'Tasbih & duas', text: 'A beautiful counter for SubhanAllah, Alhamdulillah and Allahu Akbar, plus everyday duas with meanings.' },
  { icon: '💚', title: 'Gratitude (shukr)', text: 'Write down what you’re thankful for each day and get a gentle evening reminder to say Alhamdulillah.' },
]

const FAQ = [
  ['Is it really free?', 'Yes. SalahMate is free forever, with no ads and no paid features. It is made as sadaqah for the ummah.'],
  ['Do I have to use points and badges?', 'No. Each family chooses “worship only” or points & badges, and parents can switch any time. The focus is Allah, not the app.'],
  ['What can parents control?', 'Parents see their children’s salah, send reminders, approve requests and, on Android, can lock chosen apps until a prayer is logged.'],
  ['Is my data private?', 'Your salah is shared only with the family you join, and you can keep it private. We never sell data and never show ads.'],
  ['Which devices does it work on?', 'iPhone, Android, any web browser, and Windows / Mac. Sign in with the same account everywhere.'],
]

export function Landing() {
  const nav = useNavigate()
  const go = (path: string) => nav(path)
  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const [scrolled, setScrolled] = useState(false)
  const progress = useRef<HTMLDivElement>(null)
  useReveal()
  useEffect(() => {
    const on = () => {
      setScrolled(window.scrollY > 10)
      const max = document.documentElement.scrollHeight - innerHeight
      if (progress.current) progress.current.style.transform = `scaleX(${max > 0 ? window.scrollY / max : 0})`
    }
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])

  return (
    <div className="lp">
      <div className="lp-progress" ref={progress} />
      <header className={`lp-nav ${scrolled ? 'solid' : ''}`}>
        <button className="lp-brand" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}><Star size={30} /><b>SalahMate</b></button>
        <nav className="lp-links">
          <button onClick={() => scrollTo('features')}>Features</button>
          <button onClick={() => scrollTo('family')}>Family</button>
          <button onClick={() => scrollTo('how')}>How it works</button>
          <button onClick={() => scrollTo('faq')}>FAQ</button>
        </nav>
        <div className="lp-nav-cta">
          <button className="btn ghost small" onClick={() => go('/signin')}>Sign in</button>
          <button className="btn accent small" onClick={() => go('/signup')}>Get started</button>
        </div>
      </header>

      {/* ---------------- hero ---------------- */}
      <section className="lp-hero">
        <div className="lp-orbs" aria-hidden><i /><i /><i /></div>
        <div className="lp-pattern" aria-hidden><Star size={520} /></div>
        <div className="lp-hero-text">
          <p className="lp-arabic lp-in" style={{ ['--d' as string]: '0.1s' }}>حَيَّ عَلَى الصَّلَاةِ</p>
          <h1 className="lp-in" style={{ ['--d' as string]: '0.2s' }}>Your family’s <span className="lp-grad">salah companion</span></h1>
          <p className="lp-sub lp-in" style={{ ['--d' as string]: '0.35s' }}>Prayer times, Qibla, gentle reminders and a family that prays together. Simple, beautiful, and made for the sake of Allah.</p>
          <div className="lp-cta lp-in" style={{ ['--d' as string]: '0.5s' }}>
            <button className="btn accent lp-big" onClick={() => go('/signup')}>Start free, no ads ✨</button>
            <button className="btn ghost lp-big" onClick={() => go('/signin')}>I already have an account</button>
          </div>
          <div className="lp-trust lp-in" style={{ ['--d' as string]: '0.65s' }}>
            <span>✅ 100% free forever</span><span>🚫 No ads</span><span>🔒 Private</span><span>🌍 English · العربية · മലയാളം</span>
          </div>
        </div>
        <div className="lp-hero-art lp-in" style={{ ['--d' as string]: '0.3s' }}>
          <PhoneMock />
          <div className="lp-float f1">🧭 <b>Facing the Qibla</b> ✓</div>
          <div className="lp-float f2">📿 <b>33</b> SubhanAllah</div>
          <div className="lp-float f3">💌 “Time for Asr 🤲”</div>
        </div>
        <button className="lp-scroll-hint" onClick={() => scrollTo('features')} aria-label="Scroll down"><span /></button>
      </section>

      {/* ---------------- marquee ---------------- */}
      <div className="lp-marquee" aria-hidden>
        <div className="lp-track">
          {[0, 1].map((k) => (
            <div key={k} className="lp-track-set">
              {['🕰️ Prayer times', '🧭 Qibla', '👨‍👩‍👧 Family', '🤲 Check-ins', '📿 Tasbih', '📖 Duas', '💚 Shukr', '🔔 Reminders', '🌙 Fasting', '🏅 Badges (optional)', '📱 Widgets', '🌍 3 languages'].map((x) => <span key={x}>{x}</span>)}
            </div>
          ))}
        </div>
      </div>

      {/* ---------------- features ---------------- */}
      <section className="lp-section" id="features">
        <p className="lp-eyebrow" data-reveal>EVERYTHING FOR YOUR SALAH</p>
        <h2 data-reveal>Small app. Big help for your <span className="lp-grad">five daily prayers</span>.</h2>
        <div className="lp-grid">
          {FEATURES.map((f, i) => (
            <article key={f.title} className="lp-card" data-reveal style={{ ['--d' as string]: `${i * 0.07}s` }}>
              <span className="lp-card-ic">{f.icon}</span>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </article>
          ))}
        </div>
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
            <li><b>🔒 Screen-time help:</b> on Android, parents can lock chosen apps until salah is logged.</li>
            <li><b>🤍 Worship first:</b> points & badges are optional, so each family decides.</li>
          </ul>
          <button className="btn accent" onClick={() => go('/signup')}>Create your family</button>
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
          <button onClick={() => go('/signup')}><span>🌐</span><b>Web</b><em>Use it now</em></button>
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
          <Star size={70} className="lp-final-star" />
          <h2>Make your next prayer on time, in sha Allah</h2>
          <p>Join SalahMate free. No ads, ever.</p>
          <div className="lp-cta" style={{ justifyContent: 'center' }}>
            <button className="btn accent lp-big" onClick={() => go('/signup')}>Get started free</button>
            <button className="btn ghost lp-big lp-on-dark" onClick={() => go('/signin')}>Sign in</button>
          </div>
        </div>
      </section>

      <footer className="lp-foot">
        <div className="lp-brand"><Star size={24} /><b>SalahMate</b></div>
        <p>Made with love for the ummah · Free forever · No ads</p>
        <p className="faint">© {new Date().getFullYear()} SalahMate</p>
      </footer>
    </div>
  )
}
