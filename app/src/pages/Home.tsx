import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { createPortal } from 'react-dom'
import { Confetti, HomeSkeleton, Icon, PRAYER_EMOJI, toast } from '../components/ui'
import { ayahForToday } from '../data/duas'
import { useApp } from '../lib/app'
import { useLang, useT } from '../lib/i18n'
import { cancelPrayerCheck, pushWidgetData, scheduleNotifications } from '../lib/native'
import { dayKey, fmtCountdown, fmtTime, getTimes, hijriDate, nextPrayer, PRAYERS, type DayTimes, type Prayer } from '../lib/prayer'
import { countDone, store } from '../lib/store'
import type { DayLog, Status } from '../lib/types'
import { getWeather, type Weather } from '../lib/weather'
import { LocationPicker } from './Onboarding'
import { BadgePop } from '../components/Rewards'
import { levelFor } from '../lib/rewards'
import { play } from '../lib/sound'
import { HONEST_QUOTES, pickForDay } from '../data/shukr'

const STATUSES: { s: Status; icon: string }[] = [
  { s: 'jamaah', icon: '🕌' },
  { s: 'prayed', icon: '✅' },
  { s: 'late', icon: '⏰' },
  { s: 'missed', icon: '💭' },
]

export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const id = setInterval(() => setNow(new Date()), ms); return () => clearInterval(id) }, [ms])
  return now
}

/** Sun path from Fajr to Isha with the five prayers as stops and "now" as a glowing dot. */
function DayArc({ times, now }: { times: DayTimes; now: Date }) {
  const start = times.times.fajr.getTime(), end = times.times.isha.getTime()
  const pos = (t: number) => Math.min(1, Math.max(0, (t - start) / (end - start)))
  const pt = (f: number) => {
    const a = Math.PI * (1 - f)
    return { x: 150 + 130 * Math.cos(a), y: 120 - 95 * Math.sin(a) }
  }
  const nowF = pos(now.getTime())
  const n = pt(nowF)
  return (
    <svg viewBox="0 0 300 132" className="day-arc" aria-hidden>
      <defs>
        <linearGradient id="arcg" x1="0" x2="1">
          <stop offset="0" stopColor="rgba(255,255,255,.25)" />
          <stop offset={nowF} stopColor="var(--accent)" />
          <stop offset={Math.min(1, nowF + 0.001)} stopColor="rgba(255,255,255,.18)" />
        </linearGradient>
      </defs>
      <path d="M20 120 A130 95 0 0 1 280 120" fill="none" stroke="url(#arcg)" strokeWidth="3" strokeDasharray="2 6" strokeLinecap="round" />
      {PRAYERS.map((p) => {
        const c = pt(pos(times.times[p].getTime()))
        return <circle key={p} cx={c.x} cy={c.y} r="4" fill={times.times[p] <= now ? 'var(--accent)' : 'rgba(255,255,255,.45)'} />
      })}
      <circle cx={n.x} cy={n.y} r="9" fill="var(--accent)" className="sun-dot" />
    </svg>
  )
}

/** Share of the wait between the last prayer and the next one that has passed. */
function sincePrev(times: DayTimes, next: Date, now: Date) {
  const past = PRAYERS.map((p) => times.times[p].getTime()).filter((x) => x <= now.getTime())
  const prev = past.length ? past[past.length - 1] : times.times.isha.getTime() - 86400000
  return Math.min(1, Math.max(0, (now.getTime() - prev) / Math.max(1, next.getTime() - prev)))
}

/** Hours, minutes and seconds as three small glass tiles. */
function Countdown({ ms }: { ms: number }) {
  const s = Math.max(0, Math.floor(ms / 1000))
  const parts: [number, string][] = [[Math.floor(s / 3600), 'h'], [Math.floor(s / 60) % 60, 'm'], [s % 60, 's']]
  return (
    <div className="hx-count" aria-live="off" aria-label={`${parts[0][0]}h ${parts[1][0]}m`}>
      {parts.map(([v, u], i) => (
        <div key={u} className="hx-tile" style={{ ['--i' as string]: i }}><b key={v}>{String(v).padStart(2, '0')}</b><small>{u}</small></div>
      ))}
    </div>
  )
}

function WeatherChip({ w }: { w: Weather | null }) {
  if (!w) return null
  return <span className="chip glass" title={w.label}>{w.icon} {w.temp}°</span>
}

export function Home() {
  const t = useT()
  const { lang } = useLang()
  const { user, place, prefs, content } = useApp()
  const now = useNow()
  const [log, setLog] = useState<DayLog | null>(null)
  const [pick, setPick] = useState<Prayer | null>(null)
  const [party, setParty] = useState(0)
  const [newBadges, setNewBadges] = useState<string[]>([])
  const [weather, setWeather] = useState<Weather | null>(null)
  const [shukr, setShukr] = useState('')
  const key = dayKey(now)
  const prevDone = useRef<number | null>(null)

  useEffect(() => (user ? store.watchDay(user.uid, key, setLog) : undefined), [user?.uid, key]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (place) getWeather(place).then(setWeather) }, [place])

  const times = useMemo(() => (place ? getTimes(place, prefs, now) : null), [place, prefs.method, prefs.madhab, key]) // eslint-disable-line react-hooks/exhaustive-deps
  const np = place ? nextPrayer(place, prefs, now) : null
  const done = countDone(log || undefined)

  useEffect(() => {
    if (prevDone.current !== null && done === 5 && prevDone.current < 5) setParty(Date.now())
    prevDone.current = log ? done : prevDone.current
  }, [done, log])

  useEffect(() => {
    if (!place) return
    scheduleNotifications(place, prefs, lang, { beforeMin: prefs.reminderMin, checkAfterMin: prefs.checkAfterMin, logged: log || undefined, shukrOn: prefs.shukrOn, shukrTime: prefs.shukrTime, morningOn: prefs.morningOn })
  }, [place, prefs.method, prefs.madhab, prefs.reminderMin, prefs.checkAfterMin, prefs.shukrOn, prefs.shukrTime, prefs.morningOn, lang, log === null]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (place && log) pushWidgetData(place, prefs, lang, log, weather) }, [place, done, lang, weather]) // eslint-disable-line react-hooks/exhaustive-deps

  const ayah = ayahForToday(content.extraAyahs)
  const hour = now.getHours()
  const greet = hour < 12 ? 'Sabah al-khair' : hour < 17 ? t('assalam') : 'Masa al-khair'

  if (!place) {
    return (
      <div className="page stack">
        <h1>{t('setLocation')}</h1>
        <p className="muted">{t('permLocBody')}</p>
        <LocationPicker />
      </div>
    )
  }
  if (!user || log === null || !times || !np) return <HomeSkeleton />

  const set = async (p: Prayer, s: Status | null) => {
    setPick(null)
    navigator.vibrate?.(15)
    if (s) cancelPrayerCheck(p)
    if (s && s !== 'missed') play(done === 4 && !log[p] ? 'complete' : 'success')
    else play('tap')
    const fresh = await store.setStatus(user.uid, key, p, s, user)
    if (fresh.length) { setTimeout(() => { play('badge'); setNewBadges(fresh); setParty(Date.now()) }, 700) }
  }
  const saveShukr = async () => {
    if (!shukr.trim()) return
    await store.addShukr(user.uid, key, shukr.trim())
    setShukr(''); toast('Alhamdulillah 💚')
  }
  const left = np.at.getTime() - now.getTime()
  const nextIsToday = np.at.toDateString() === now.toDateString()

  return (
    <div className="page stack">
      <div className="row between">
        <div className="grow">
          <p className="faint" style={{ fontWeight: 600 }}>{hijriDate(now, lang)}</p>
          <h1 className="greet">{greet}, {user.name.split(' ')[0]} <span className="wave">{user.avatar}</span></h1>
        </div>
        <div className="row" style={{ gap: 6 }}>
          {user.streak ? <div className="chip" title={t('streak')}>🔥 {user.streak}</div> : null}
          <Link to="/progress" className="chip" style={{ textDecoration: 'none' }} title="Points">{levelFor(user.points || 0).cur.icon} {(user.points || 0).toLocaleString()}</Link>
        </div>
      </div>

      {content.announcement && (
        <div className="card soft tight row"><span style={{ fontSize: 22 }}>📣</span><p className="grow" style={{ fontSize: 14 }}>{content.announcement}</p></div>
      )}

      <div className="hero hero-next">
        <div className="hx-top">
          <span className="chip glass"><Icon.pin /> {place.city || `${place.lat.toFixed(2)}, ${place.lng.toFixed(2)}`}</span>
          <WeatherChip w={weather} />
          <span className="grow" />
          <span className="hx-done" title={`${done} ${t('ofFive')}`} style={{ ['--p' as string]: `${done * 72}deg` }}><b>{done}</b><small>/5</small></span>
        </div>
        <DayArc times={times} now={now} />
        <div className="hx-main">
          <div className="hx-kicker"><span className="live-dot" /> {t('nextPrayer')}</div>
          <div className="hx-name" key={np.next}><span>{PRAYER_EMOJI[np.next]}</span>{t(np.next)}</div>
          <div className="hx-at">{fmtTime(np.at, lang)}{nextIsToday ? '' : ' · tomorrow'}</div>
        </div>
        <Countdown ms={left} />
        <div className="hx-progress" aria-hidden><i style={{ width: `${Math.round(sincePrev(times, np.at, now) * 100)}%` }} /></div>
      </div>

      {done === 5 ? <div className="card soft center pop-in" style={{ fontWeight: 700 }}>{t('allDone')}</div> : <p className="faint center">{t('tapToLog')}</p>}

      <div className="timeline">
        {PRAYERS.map((p, i) => {
          const st = log[p]
          const isNext = np.next === p && nextIsToday
          const past = times.times[p] <= now
          return (
            <button key={p} className={`prayer-row ${isNext ? 'next' : ''} ${past && !st ? 'pending' : ''}`} style={{ ['--i' as string]: i }} onClick={() => setPick(p)}>
              <div className="p-icon">{PRAYER_EMOJI[p]}</div>
              <div className="grow">
                <div className="p-name">{t(p)}</div>
                <div className="p-time">{fmtTime(times.times[p], lang)}{st ? ` · ${t(st)}` : ''}</div>
              </div>
              {isNext && !st && <span className="count-pill">{t('in')} {fmtCountdown(left)}</span>}
              <div className={`status-dot ${st || ''}`}>{st === 'missed' ? <Icon.x /> : st === 'late' ? <Icon.clock /> : st ? <Icon.check /> : null}</div>
            </button>
          )
        })}
        <div className="row card tight between">
          <div className="row"><span style={{ fontSize: 22 }}>🌅</span><span className="muted">{t('sunrise')} {fmtTime(times.sunrise, lang)}</span></div>
          <label className="check"><input type="checkbox" checked={!!log.fast} onChange={(e) => store.setStatus(user.uid, key, 'fast', e.target.checked || null)} />{t('fasting')}</label>
        </div>
      </div>

      <div className="card ayah-card">
        <div className="row between"><h3>{t('ayahOfDay')}</h3><span className="chip green">{ayah.ref}</span></div>
        <p className="arabic" style={{ fontSize: 26, marginTop: 10, textAlign: 'center' }}>{ayah.arabic}</p>
        <p className="muted" style={{ marginTop: 6, textAlign: 'center' }}>{ayah.meaning}</p>
      </div>

      <div className="card">
        <div className="row between"><h3>💚 {t('shukr')}</h3><span className="faint">{(log.shukr || []).length} today</span></div>
        <p className="faint" style={{ marginTop: 4 }}>{t('shukrPrompt')}</p>
        <div className="row" style={{ marginTop: 10 }}>
          <input className="input" value={shukr} onChange={(e) => setShukr(e.target.value)} placeholder="My parents, my health, a good day…" onKeyDown={(e) => e.key === 'Enter' && saveShukr()} />
          <button className="btn small" onClick={saveShukr} disabled={!shukr.trim()}>{t('save')}</button>
        </div>
        {(log.shukr || []).slice(-3).map((s, i) => <p key={i} className="shukr-item">🤲 {s}</p>)}
      </div>

      {user.familyId && <Link to="/family" className="card soft tight row" style={{ textDecoration: 'none', color: 'inherit' }}><span style={{ fontSize: 22 }}>👨‍👩‍👧</span><b className="grow">{t('familyNow')}</b><span className="flip">›</span></Link>}

      {pick && createPortal(
        <>
          <div className="backdrop" onClick={() => setPick(null)} />
          <div className="check-pop log-pop" role="dialog" aria-modal>
            <div className="cp-icon">{PRAYER_EMOJI[pick]}</div>
            <h2>{t(pick)}</h2>
            <p className="faint">{fmtTime(times.times[pick], lang)}</p>
            <div className="cp-honest"><span>🤲</span><p>{pickForDay(HONEST_QUOTES, PRAYERS.indexOf(pick))}</p></div>
            <div className="log-grid">
              {STATUSES.map(({ s, icon }, i) => (
                <button key={s} className={`log-opt ${s} ${log[pick] === s ? 'sel' : ''}`} style={{ ['--i' as string]: i }} onClick={() => set(pick, s)}>
                  <span className="lo-icon">{icon}</span>{t(s)}
                </button>
              ))}
            </div>
            {log[pick] && <button className="btn ghost small" style={{ marginTop: 12 }} onClick={() => set(pick, null)}>↺ {t('clear')}</button>}
          </div>
        </>,
        document.body,
      )}
      <Confetti run={party} />
      <BadgePop ids={newBadges} onClose={() => setNewBadges([])} />
    </div>
  )
}
