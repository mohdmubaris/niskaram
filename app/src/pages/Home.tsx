import { useEffect, useMemo, useRef, useState } from 'react'
import { PrayerCheck } from '../components/PrayerCheck'
import { Confetti, HomeSkeleton, Icon, PRAYER_EMOJI, Ring, toast } from '../components/ui'
import { ayahForToday } from '../data/duas'
import { useApp } from '../lib/app'
import { useLang, useT } from '../lib/i18n'
import { cancelCheckin, pushWidgetData, schedulePrayerNotifications } from '../lib/native'
import { dayKey, fmtCountdown, fmtTime, getTimes, hijriDate, nextPrayer, PRAYERS, type Prayer } from '../lib/prayer'
import { countDone, store } from '../lib/store'
import type { DayLog, Status } from '../lib/types'
import { LocationPicker } from './Onboarding'


/** Live HH:MM:SS (or MM:SS under an hour) countdown shown on the upcoming prayer only. */
function fmtClock(ms: number) {
  const t = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60
  const mm = String(m).padStart(2, '0'), ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const id = setInterval(() => setNow(new Date()), ms); return () => clearInterval(id) }, [ms])
  return now
}

export function Home() {
  const t = useT()
  const { lang } = useLang()
  const { user, place, prefs, content } = useApp()
  const now = useNow()
  const [log, setLog] = useState<DayLog | null>(null)
  const [pick, setPick] = useState<Prayer | null>(null)
  const [party, setParty] = useState(0)
  const key = dayKey(now)
  const prevDone = useRef<number | null>(null)

  useEffect(() => (user ? store.watchDay(user.uid, key, setLog) : undefined), [user?.uid, key]) // eslint-disable-line react-hooks/exhaustive-deps

  const times = useMemo(() => (place ? getTimes(place, prefs, now) : null), [place, prefs.method, prefs.madhab, key]) // eslint-disable-line react-hooks/exhaustive-deps
  const np = place ? nextPrayer(place, prefs, now) : null
  const done = countDone(log || undefined)

  useEffect(() => {
    if (prevDone.current !== null && done === 5 && prevDone.current < 5) setParty(Date.now())
    prevDone.current = log ? done : prevDone.current
  }, [done, log])

  const logSig = log ? PRAYERS.map((p) => log[p] || '-').join(',') : ''
  useEffect(() => {
    if (!place || log === null) return
    schedulePrayerNotifications(place, prefs, lang, prefs.reminderMin, prefs.checkinMin, log)
  }, [place, prefs.method, prefs.madhab, prefs.reminderMin, prefs.checkinMin, lang, logSig]) // eslint-disable-line react-hooks/exhaustive-deps

  // "Have you prayed?" pop-up: the current prayer, once its check-in time has passed, if still unmarked.
  const [snoozed, setSnoozed] = useState<Record<string, number>>(() => { try { return JSON.parse(localStorage.getItem('nk.asked') || '{}') } catch { return {} } })
  const snooze = (p: Prayer, until: number) => setSnoozed((cur) => {
    const next = Object.fromEntries(Object.entries({ ...cur, [`${key}/${p}`]: until }).filter(([k]) => k.startsWith(key)))
    try { localStorage.setItem('nk.asked', JSON.stringify(next)) } catch { /* ignore */ }
    return next
  })
  const current = times ? [...PRAYERS].reverse().find((p) => times.times[p] <= now) : undefined
  const askFor = prefs.checkinMin > 0 && times && log && current && !log[current]
    && now.getTime() >= times.times[current].getTime() + prefs.checkinMin * 60000
    && now.getTime() >= (snoozed[`${key}/${current}`] || 0)
    ? current : null
  useEffect(() => { if (place) pushWidgetData(place, prefs, lang, done) }, [place, done, lang]) // eslint-disable-line react-hooks/exhaustive-deps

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
    if ('vibrate' in navigator) navigator.vibrate?.(15)
    if (s) cancelCheckin(p)
    await store.setStatus(user.uid, key, p, s)
    if (s === 'jamaah' || s === 'prayed') toast(`${t(p)} · ${t(s)} 🤍`)
  }

  return (
    <div className="page stack">
      <div className="row between">
        <div>
          <p className="faint" style={{ fontWeight: 600 }}>{hijriDate(now, lang)}</p>
          <h1>{greet}, {user.name.split(' ')[0]} {user.avatar}</h1>
        </div>
        {user.streak ? <div className="chip" title={t('streak')}>🔥 {user.streak}</div> : null}
      </div>

      {content.announcement && (
        <div className="card soft tight row"><span style={{ fontSize: 22 }}>📣</span><p className="grow" style={{ fontSize: 14 }}>{content.announcement}</p></div>
      )}

      <div className="hero">
        <div className="row between" style={{ alignItems: 'flex-start' }}>
          <div className="grow">
            <div className="chip glass"><span className="live-dot" /> {t('nextPrayer')}</div>
            <div style={{ fontSize: 40, fontWeight: 800, marginTop: 10, letterSpacing: '-0.02em' }}>{t(np.next)}</div>
            <div style={{ fontSize: 18, opacity: 0.95, fontVariantNumeric: 'tabular-nums' }}>{fmtTime(np.at, lang)} · {t('in')} {fmtCountdown(np.at.getTime() - now.getTime())}</div>
            <div className="row" style={{ gap: 6, marginTop: 12, opacity: 0.9, fontSize: 13 }}><Icon.pin /> {place.city || `${place.lat.toFixed(2)}, ${place.lng.toFixed(2)}`}{place.country ? `, ${place.country}` : ''}</div>
          </div>
          <Ring value={done} max={5} label={t('ofFive')} />
        </div>
      </div>

      {done === 5 ? (
        <div className="card soft center" style={{ fontWeight: 700 }}>{t('allDone')}</div>
      ) : (
        <p className="faint center">{t('tapToLog')}</p>
      )}

      <div className="stack" style={{ marginTop: 8 }}>
        {PRAYERS.map((p, i) => {
          const st = log[p]
          const isNext = np.next === p && np.at.toDateString() === now.toDateString()
          const upcoming = times.times[p] > now
          return (
            <button key={p} className={`prayer-row ${isNext ? 'next' : ''}`} style={{ ['--i' as string]: i }} onClick={() => setPick(p)}>
              <div className="p-icon">{PRAYER_EMOJI[p]}</div>
              <div className="grow">
                <div className="p-name">{t(p)}</div>
                <div className="p-time">{fmtTime(times.times[p], lang)}{st ? ` · ${t(st)}` : upcoming ? '' : ''}</div>
              </div>
              {isNext && !st && <div className="p-countdown" aria-live="off"><span className="live-dot" />{fmtClock(np.at.getTime() - now.getTime())}</div>}
              <div className={`status-dot ${st || ''}`}>{st === 'missed' ? <Icon.x /> : st === 'late' ? <Icon.clock /> : st ? <Icon.check /> : null}</div>
            </button>
          )
        })}
        <div className="row card tight between">
          <div className="row"><span style={{ fontSize: 22 }}>🌅</span><span className="muted">{t('sunrise')} {fmtTime(times.sunrise, lang)}</span></div>
          <label className="check"><input type="checkbox" checked={!!log.fast} onChange={(e) => store.setStatus(user.uid, key, 'fast', e.target.checked || null)} />{t('fasting')}</label>
        </div>
      </div>

      <div className="card">
        <div className="row between"><h3>{t('ayahOfDay')}</h3><span className="chip green">{ayah.ref}</span></div>
        <p className="arabic" style={{ fontSize: 26, marginTop: 10, textAlign: 'center' }}>{ayah.arabic}</p>
        <p className="muted" style={{ marginTop: 6, textAlign: 'center' }}>{ayah.meaning}</p>
      </div>

      {pick ? (
        <PrayerCheck
          prayer={pick} time={fmtTime(times.times[pick], lang)} current={log[pick]}
          onPick={(s) => set(pick, s)} onClose={() => setPick(null)}
        />
      ) : askFor ? (
        <PrayerCheck
          ask prayer={askFor} time={fmtTime(times.times[askFor], lang)}
          onPick={(s) => set(askFor, s)}
          onNotYet={() => { snooze(askFor, Date.now() + 10 * 60000); toast(t('goPray')) }}
          onClose={() => snooze(askFor, Number.MAX_SAFE_INTEGER)}
        />
      ) : null}
      <Confetti run={party} />
    </div>
  )
}
