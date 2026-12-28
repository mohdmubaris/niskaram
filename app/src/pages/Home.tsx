import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { Confetti, HomeSkeleton, Icon, PRAYER_EMOJI, Ring, toast } from '../components/ui'
import { ayahForToday } from '../data/duas'
import { useApp } from '../lib/app'
import { useLang, useT } from '../lib/i18n'
import { cancelPrayerCheck, pushWidgetData, scheduleNotifications, syncLiveSchedule, takeLiveMarks } from '../lib/native'
import { App as CapApp } from '@capacitor/app'
import { dayKey, fmtCountdown, fmtTime, getTimes, hijriDate, nextPrayer, PRAYERS, type DayTimes, type Prayer } from '../lib/prayer'
import { play } from '../lib/sfx'
import { haptic } from '../lib/haptics'
import { countDone, store } from '../lib/store'
import type { DayLog, Status } from '../lib/types'
import { getWeather, type Weather } from '../lib/weather'
import { widgetTheme } from '../lib/widgetTheme'
import { LocationPicker } from './Onboarding'
import { PrayerLogCard } from '../components/PrayerLogCard'
import { AdhkarFlow } from '../components/AdhkarFlow'
import { InboxBell } from '../components/Inbox'
import { DailyHabits, ExcuseCard, JumuahCard, QadaTick, SunnahFastCard, WeeklyRecap } from '../components/TodayExtras'
import { AFTER_SALAH } from '../data/adhkar'
import { PeriodCard, usePeriodExcuse } from '../components/PeriodTracker'
import { Announcement } from '../components/AdminPanels'
import { SalahLockIntro } from './SalahLock'


export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const id = setInterval(() => setNow(new Date()), ms); return () => clearInterval(id) }, [ms])
  return now
}

/** Compact day track: the five prayers as stops along a line, today's log on each, and "now". */
function DayTrack({ times, now, log, next }: { times: DayTimes; now: Date; log: DayLog; next: Prayer | null }) {
  const t = useT()
  // Stops are evenly spaced (so labels never collide); "now" moves proportionally between them.
  const at = PRAYERS.map((p) => times.times[p].getTime())
  const ms = now.getTime()
  const seg = at.findIndex((a, i) => i < at.length - 1 && ms >= a && ms < at[i + 1])
  const nowF = ms < at[0] ? 0 : ms >= at[at.length - 1] ? 1 : (seg + (ms - at[seg]) / (at[seg + 1] - at[seg])) / (at.length - 1)
  return (
    <div className="day-track" aria-hidden>
      <div className="dt-line"><i style={{ width: `${nowF * 100}%` }} /></div>
      {nowF > 0 && nowF < 1 && <span className="dt-now" style={{ left: `${nowF * 100}%` }} />}
      {PRAYERS.map((p, i) => {
        const st = log[p]
        const f = i / (PRAYERS.length - 1)
        return (
          <div key={p} className={`dt-stop ${st || ''} ${p === next ? 'next' : ''} ${times.times[p] <= now ? 'past' : ''}`} style={{ left: `${f * 100}%` }}>
            <span className="dt-dot">{st && st !== 'missed' ? '✓' : ''}</span>
            <small>{t(p)}</small>
          </div>
        )
      })}
    </div>
  )
}

/** "2h 45m 09s" with small units. */
function Countdown({ ms }: { ms: number }) {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60
  const parts: [string, string][] = h > 0 ? [[String(h), 'h'], [String(m).padStart(2, '0'), 'm'], [String(sec).padStart(2, '0'), 's']] : [[String(m), 'm'], [String(sec).padStart(2, '0'), 's']]
  return (
    <div className="cd" aria-live="off">
      {parts.map(([v, u]) => <span key={u} className="cd-part"><b>{v}</b><small>{u}</small></span>)}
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
  // After marking a prayer: offer the sunnah adhkar (prompt → full deck).
  const [after, setAfter] = useState<Prayer | null>(null)
  const [afterOpen, setAfterOpen] = useState(false)
  const [party, setParty] = useState(0)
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
    if (prevDone.current !== null && done === 5 && prevDone.current < 5) { setParty(Date.now()); haptic.success(); setTimeout(() => play('allDone'), 700) }
    prevDone.current = log ? done : prevDone.current
  }, [done, log])

  // Private period tracker: on those days the day is excused and prayer reminders pause.
  const period = usePeriodExcuse(user, log, key)
  const pauseReminders = period.active || !!log?.excused
  useEffect(() => {
    if (!place) return
    scheduleNotifications(place, prefs, lang, { beforeMin: pauseReminders ? 0 : prefs.reminderMin, checkAfterMin: pauseReminders ? 0 : prefs.checkAfterMin, logged: log || undefined, shukrOn: prefs.shukrOn, shukrTime: prefs.shukrTime, morningOn: prefs.morningOn, adhanOn: prefs.adhanOn !== false && !pauseReminders, adhanVoice: prefs.adhanVoice })
  }, [place, prefs.method, prefs.madhab, prefs.reminderMin, prefs.checkAfterMin, prefs.shukrOn, prefs.shukrTime, prefs.morningOn, prefs.adhanOn, prefs.adhanVoice, lang, log === null, pauseReminders]) // eslint-disable-line react-hooks/exhaustive-deps
  const liveOpts = { on: prefs.liveActivity !== false && !pauseReminders, lead: prefs.liveLead ?? 10, prayers: prefs.livePrayers || [...PRAYERS] }
  const liveSig = JSON.stringify(liveOpts)
  useEffect(() => {
    if (!place || !log) return
    pushWidgetData(place, prefs, lang, log, weather, liveOpts, widgetTheme(prefs.skin || 'classic', prefs.theme, prefs.accent))
    if (user) syncLiveSchedule(user.uid, place, prefs, lang, log, liveOpts, (id, data) => data ? store.saveLive(id, data) : store.deleteLive(id))
  }, [place, done, lang, weather, liveSig, user?.uid, prefs.skin, prefs.theme, prefs.accent]) // eslint-disable-line react-hooks/exhaustive-deps
  // iPhone: save prayers marked with "✓ Prayed" on the Dynamic Island while the app was closed.
  useEffect(() => {
    if (!user) return
    const me = user
    const apply = async () => {
      for (const m of await takeLiveMarks()) {
        const day = m.day === key ? log : (await store.range(me.uid, m.day, m.day))[m.day]
        if (!day?.[m.key]) await store.setStatus(me.uid, m.day, m.key, 'prayed', me)
      }
    }
    apply()
    const sub = CapApp.addListener('resume', apply)
    return () => { sub.then((h) => h.remove()) }
  }, [user?.uid, key, log === null]) // eslint-disable-line react-hooks/exhaustive-deps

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
    if (s === 'missed') haptic.soft(); else if (s) haptic.mark()
    if (s) cancelPrayerCheck(p)
    await store.setStatus(user.uid, key, p, s, user)
    if ((s === 'prayed' || s === 'jamaah' || s === 'late') && user.afterSalahFlow !== false) setTimeout(() => setAfter(p), 900)
  }
  const saveShukr = async () => {
    if (!shukr.trim()) return
    await store.addShukr(user.uid, key, shukr.trim())
    setShukr(''); toast('Alhamdulillah 💚')
  }
  const left = np.at.getTime() - now.getTime()
  const nextIsToday = np.at.toDateString() === now.toDateString()
  // How far we are from the previous prayer to the next one (fills the thin bar).
  const passed = PRAYERS.map((p) => times.times[p].getTime()).filter((ms) => ms <= now.getTime())
  const prevAt = passed.length ? Math.max(...passed) : times.times.isha.getTime() - 86400000
  const sinceLast = Math.min(1, Math.max(0, (now.getTime() - prevAt) / Math.max(1, np.at.getTime() - prevAt)))

  return (
    <div className="page stack">
      <div className="row between">
        <div className="grow" style={{ minWidth: 0 }}>
          <p className="faint" style={{ fontWeight: 600 }}>{hijriDate(now, lang)}</p>
          <h1 className="greet">{greet}, {user.name.split(' ')[0]} <span className="wave">{user.avatar}</span></h1>
        </div>
        <div className="row" style={{ gap: 8 }}>
          {user.streak ? <div className="chip" title={t('streak')}>🔥 {user.streak}</div> : null}
          <Link to="/qibla" className="qibla-chip" aria-label={t('qibla')} onClick={() => haptic.tick()}><Icon.compass /><span>{t('qibla')}</span></Link>
          {/* Duas sit in the header (not a floating button), so nothing ever covers the page's text */}
          <Link to="/duas" className="qibla-chip duas-chip" aria-label={t('duas')} onClick={() => haptic.tick()}><Icon.book /><span>{t('duas')}</span></Link>
          <InboxBell user={user} />
        </div>
      </div>

      {content.announcement && (!content.announcementUntil || content.announcementUntil > now.getTime()) && (
        <Announcement text={content.announcement} tone={content.announcementTone} link={content.announcementLink} />
      )}

      <div className="dsk-grid stack">
      <div className="dsk-main stack">
      <div className="hero hero-next">
        <div className="hn-top">
          <span className="hn-label"><span className="live-dot" /> {t('nextPrayer')}</span>
          <span className="hn-place"><Icon.pin /> {place.city || `${place.lat.toFixed(2)}, ${place.lng.toFixed(2)}`}<WeatherChip w={weather} /></span>
        </div>
        <div className="hn-main">
          <div className="hn-left">
            <div className="hn-name"><span className="hn-emoji">{PRAYER_EMOJI[np.next]}</span>{t(np.next)}</div>
            <div className="hn-at">{fmtTime(np.at, lang)}{nextIsToday ? '' : ` · ${t('tomorrow')}`}</div>
            <Countdown ms={left} />
          </div>
          <Ring value={done} max={5} label={t('ofFive')} />
        </div>
        <div className="hn-progress" title="Time until the next prayer"><i style={{ width: `${Math.round(sinceLast * 100)}%` }} /></div>
        <DayTrack times={times} now={now} log={log} next={nextIsToday ? np.next : null} />
      </div>

      {done === 5 ? <div className="card soft center pop-in" style={{ fontWeight: 700 }}>{t('allDone')}</div> : <p className="faint center">{t('tapToLog')}</p>}

      <div className={`timeline ${log.excused ? 'excused' : ''}`}>
        {PRAYERS.map((p, i) => {
          const st = log[p]
          const isNext = np.next === p && nextIsToday
          const past = times.times[p] <= now
          return (
            <div key={p} className="prayer-wrap">
              <button className={`prayer-row ${isNext ? 'next' : ''} ${past && !st && !log.excused ? 'pending' : ''}`} style={{ ['--i' as string]: i }} onClick={() => setPick(p)}>
                <div className="p-icon">{PRAYER_EMOJI[p]}</div>
                <div className="grow">
                  <div className="p-name">{t(p)}</div>
                  <div className="p-time">{fmtTime(times.times[p], lang)}{st ? ` · ${t(st)}` : ''}</div>
                </div>
                {isNext && !st && <span className="count-pill">{t('in')} {fmtCountdown(left)}</span>}
                <div className={`status-dot ${st || ''}`}>{st === 'missed' ? <Icon.x /> : st === 'late' ? <Icon.clock /> : st ? <Icon.check /> : null}</div>
              </button>
              <QadaTick user={user} dayKeyStr={key} log={log} prayer={p} />
            </div>
          )
        })}
        <div className="row card tight between">
          <div className="row"><span style={{ fontSize: 22 }}>🌅</span><span className="muted">{t('sunrise')} {fmtTime(times.sunrise, lang)}</span></div>
          <label className="check"><input type="checkbox" checked={!!log.fast} onChange={(e) => store.setStatus(user.uid, key, 'fast', e.target.checked || null)} />{t('fasting')}</label>
        </div>
      </div>
      <SalahLockIntro />
      <JumuahCard user={user} dayKeyStr={key} log={log} times={times} now={now} />
      <SunnahFastCard user={user} times={times} now={now} />
      <PeriodCard user={user} dayKeyStr={key} />
      {!period.active && <ExcuseCard user={user} dayKeyStr={key} log={log} />}
      </div>

      {/* On computers and tablets this column sits beside the prayers; on phones it simply follows them. */}
      <div className="dsk-side stack">
      <div className="card ayah-card">
        <div className="row between"><h3>{t('ayahOfDay')}</h3><span className="chip green">{ayah.ref}</span></div>
        <p className="arabic" style={{ fontSize: 26, marginTop: 10, textAlign: 'center' }}>{ayah.arabic}</p>
        <p className="muted" style={{ marginTop: 6, textAlign: 'center' }}>{ayah.meaning}</p>
      </div>

      <DailyHabits user={user} dayKeyStr={key} log={log} times={times} now={now} />
      <WeeklyRecap user={user} now={now} />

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
      </div>
      </div>

      {pick && (
        <PrayerLogCard
          prayer={pick} time={fmtTime(times.times[pick], lang)} current={log[pick]}
          onPick={(s) => set(pick, s)} onClear={() => set(pick, null)} onClose={() => setPick(null)}
        />
      )}
      {after && !afterOpen && createPortal(
        <div className="after-prompt" role="status">
          <span className="ap-ic">📿</span>
          <div className="grow"><b>Stay a minute with Allah?</b><small>The sunnah adhkar after {t(after)}: about 2 minutes.</small></div>
          <button className="btn small accent" onClick={() => setAfterOpen(true)}>Start</button>
          <button className="plc-x" onClick={() => setAfter(null)} aria-label="Not now">×</button>
        </div>,
        document.body,
      )}
      {after && afterOpen && (
        <AdhkarFlow
          title={`After ${t(after)}`} subtitle="Sunnah adhkar after salah"
          items={AFTER_SALAH}
          onClose={() => { setAfterOpen(false); setAfter(null) }}
          onFinish={() => store.patchDay(user.uid, key, { habits: { afterSalah: ((log.habits?.afterSalah) || 0) + 1 } })}
        />
      )}
      <Confetti run={party} />
    </div>
  )
}
