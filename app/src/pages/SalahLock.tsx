import { useEffect, useMemo, useState } from 'react'
import { App as CapApp } from '@capacitor/app'
import { Link } from 'react-router-dom'
import { PRAYER_EMOJI, Star, toast } from '../components/ui'
import { useApp } from '../lib/app'
import { useT } from '../lib/i18n'
import { Native, platform, ScreenTime, type ScreenTimeStatus } from '../lib/native'
import { dayKey, fmtCountdown, fmtTime, PRAYERS, type Prayer } from '../lib/prayer'
import { store } from '../lib/store'
import type { AppInfo, DayLog } from '../lib/types'
import {
  duePrayer, nextLock, offsetLabel, pushSalahLock, selfState, SL_EMERGENCY_MIN, SL_EMERGENCY_PER_DAY, SL_OFFSETS,
  slSupported, SUGGESTED_APPS, takeEmergency, useSalahLock, type SalahLockSettings, type SelfState,
} from '../lib/salahLock'
import { useNow } from './Home'
import { snooze } from './PrayerCheck'
import { haptic } from '../lib/haptics'
import type { Status } from '../lib/types'

/** "3 apps · 1 category" */
function picked(st: ScreenTimeStatus | null) {
  if (!st) return ''
  const part = (n: number, one: string, many: string) => (n ? `${n} ${n === 1 ? one : many}` : '')
  return [part(st.apps, 'app', 'apps'), part(st.categories, 'category', 'categories'), part(st.sites, 'website', 'websites')].filter(Boolean).join(' · ')
}

/** Is a lock on right now? iPhone asks Apple's side (it also knows lock-screen "I've prayed" taps). */
function useLockState(s: SalahLockSettings, log: DayLog) {
  const { place, prefs } = useApp()
  const now = useNow(5000).getTime()
  const [st, setSt] = useState<SelfState | null>(null)
  const refresh = () => { if (slSupported) selfState(s).then(setSt).catch(() => {}) }
  useEffect(() => {
    refresh()
    if (!slSupported || !s.on) return
    const id = setInterval(refresh, 20000)
    return () => clearInterval(id)
  }, [s.on, s.emergencyPerDay]) // eslint-disable-line react-hooks/exhaustive-deps
  const due = duePrayer(place, prefs, s, log, now)
  const emergency = (st?.emergencyUntil || 0) > now
  let locked: Prayer | undefined
  if (platform === 'ios') locked = (st?.locked || undefined) as Prayer | undefined
  else if (platform === 'android') locked = due && !emergency ? due.prayer : undefined
  return { st, setSt, refresh, due, locked, emergency, now }
}

/* ------------------------------------------------------------------ */
/* Settings page: More → Salah Lock                                    */
/* ------------------------------------------------------------------ */
export function SalahLockPage() {
  const t = useT()
  const { user, place, prefs } = useApp()
  const [s, set] = useSalahLock()
  const [log, setLog] = useState<DayLog>({})
  const today = dayKey()
  useEffect(() => (user ? store.watchDay(user.uid, today, setLog) : undefined), [user?.uid, today]) // eslint-disable-line react-hooks/exhaustive-deps
  const { st, locked, emergency, now } = useLockState(s, log)
  // The owner asked that Salah Lock can always be changed, even while apps are locked.
  const frozen = false
  const guard = (fn: () => void) => () => fn()

  // iPhone: Apple Screen Time for this person's own apps
  const [ios, setIos] = useState<ScreenTimeStatus | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (platform === 'ios') ScreenTime.status({ scope: 'self' }).then(setIos).catch(() => setIos({ available: false, status: 'unavailable', apps: 0, categories: 0, sites: 0 }))
  }, [])
  const iosApproved = ios?.status === 'approved'
  const iosCount = (ios?.apps || 0) + (ios?.categories || 0) + (ios?.sites || 0)
  const allowIos = async () => {
    setBusy(true)
    try {
      const r = await ScreenTime.authorize({ child: false, scope: 'self' })
      setIos(r)
      if (r.status === 'approved' && !s.on) set({ on: true })
      if (r.status !== 'approved') toast(r.error ? 'Screen Time isn’t available in this version of the app yet.' : 'Screen Time wasn’t allowed. You can try again.')
    } catch { toast('Screen Time isn’t available in this version of the app yet.') } finally { setBusy(false) }
  }
  const pickIos = async () => {
    setBusy(true)
    try {
      const r = await ScreenTime.pickApps({ scope: 'self' })
      setIos(r)
      if (r.saved && r.apps + r.categories + r.sites > 0) {
        if (!s.on) set({ on: true })
        toast('Saved. These apps now wait for your salah 🕌')
      }
    } catch { toast('Couldn’t open the app list. Allow Screen Time first.') } finally { setBusy(false) }
  }
  const seeIos = async () => {
    try { const r = await ScreenTime.showApps({ scope: 'self', canChange: !frozen }); if (r.change && !frozen) pickIos() } catch { pickIos() }
  }

  // Android: our own lock service
  const [perm, setPerm] = useState({ usage: false, overlay: false })
  const [apps, setApps] = useState<AppInfo[]>([])
  const [q, setQ] = useState('')
  const [showAll, setShowAll] = useState(false)
  useEffect(() => {
    if (platform !== 'android') return
    const refresh = () => Native.permissions().then(setPerm).catch(() => {})
    refresh()
    Native.installedApps().then((r) => setApps(r.apps)).catch(() => {})
    const id = setInterval(refresh, 2500)
    return () => clearInterval(id)
  }, [])
  const androidReady = perm.usage && perm.overlay
  const suggested = useMemo(() => SUGGESTED_APPS.map((p) => apps.find((a) => a.pkg === p)).filter(Boolean) as AppInfo[], [apps])
  const listed = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const pool = needle ? apps.filter((a) => a.label.toLowerCase().includes(needle)) : showAll ? apps : apps.filter((a) => s.apps.includes(a.pkg) && !SUGGESTED_APPS.includes(a.pkg))
    return pool.slice(0, 200)
  }, [apps, q, showAll, s.apps])
  const toggleApp = (pkg: string) => guard(() => {
    const next = s.apps.includes(pkg) ? s.apps.filter((x) => x !== pkg) : [...s.apps, pkg]
    set({ apps: next, ...(next.length && !s.on ? { on: true } : {}) })
  })()

  // Nothing chosen yet still locks: every app on iPhone (when the lock-screen buttons can open them), the usual time-stealers on Android.
  const wholePhone = platform === 'ios' && iosApproved && !iosCount && !!st?.buttons
  const ready = platform === 'ios' ? iosApproved && (iosCount > 0 || wholePhone) : platform === 'android' ? androidReady : false
  const togglePrayer = (p: Prayer) => guard(() => {
    const next = s.prayers.includes(p) ? s.prayers.filter((x) => x !== p) : PRAYERS.filter((x) => x === p || s.prayers.includes(x))
    if (next.length) set({ prayers: next })
  })()
  const nl = place ? nextLock(place, prefs, s, now) : undefined

  if (!user) return null
  return (
    <div className="page stack">
      <div className="page-head"><div><h1>Salah Lock</h1><div className="sub">Your apps wait for your salah</div></div></div>

      <div className="card hero sl-hero">
        <div className="sl-hero-ic" aria-hidden>🔒</div>
        <h2 style={{ color: '#fff' }}>Pray first, scroll later</h2>
        <p style={{ opacity: 0.9 }}>Choose the apps that steal your time: Instagram, YouTube, TikTok, Snapchat… At each prayer they lock, and they open again only when you confirm you’ve prayed.</p>
      </div>

      {!slSupported && (
        <div className="card stack">
          <b>Works in the SalahMate app</b>
          <p className="faint">Salah Lock needs the SalahMate app on your iPhone or Android phone, so it can lock other apps.</p>
        </div>
      )}

      {slSupported && s.on && ready && (
        <div className={`card sl-status ${locked ? 'on' : ''}`}>
          {locked ? (
            <><b>🔒 Locked now: {t(locked)}</b><p className="faint">Pray, then tap “I’ve prayed” to open your apps.</p></>
          ) : emergency ? (
            <><b>⏳ Emergency minutes</b><p className="faint">Apps lock again in {fmtCountdown((st?.emergencyUntil || 0) - now)}.</p></>
          ) : nl ? (
            <><b>✅ Your apps are open</b><p className="faint">Next lock: {t(nl.prayer)} at {fmtTime(new Date(nl.start))}</p></>
          ) : <b>✅ Your apps are open</b>}
        </div>
      )}

      {platform === 'ios' && (
        <div className="card stack">
          <h3>1 · Choose your apps</h3>
          <button className={`option ${iosApproved ? 'sel' : ''}`} disabled={busy || iosApproved} onClick={allowIos}>{iosApproved ? '✅' : '1️⃣'} Allow Screen Time</button>
          <button className={`option ${iosCount ? 'sel' : ''}`} disabled={busy || !iosApproved} onClick={iosCount ? seeIos : guard(pickIos)}>
            {iosCount ? '✅' : '2️⃣'} {iosCount ? `Locked apps: ${picked(ios)}` : wholePhone ? 'Choose apps (now: all apps lock)' : 'Choose apps to lock'}{iosCount ? <span className="faint" style={{ marginInlineStart: 'auto' }}>See ›</span> : null}
          </button>
          {wholePhone && <p className="faint" style={{ fontSize: 12.5 }}>Until you choose, <b>every app</b> waits for your salah. Calls and Settings always work.</p>}
          <p className="faint" style={{ fontSize: 12.5 }}>Apple shows the app names and icons only on this iPhone. They never leave it, not even to SalahMate.</p>
          {ios && !ios.available && <p className="faint" style={{ fontSize: 12.5 }}>Needs iOS 16 or newer and the App Store or TestFlight version of SalahMate.</p>}
        </div>
      )}

      {platform === 'android' && (
        <div className="card stack">
          <h3>1 · Choose your apps</h3>
          {!androidReady && (
            <>
              <p className="faint">Android needs two permissions so SalahMate can see which app is open and cover it at prayer time.</p>
              <button className={`option ${perm.usage ? 'sel' : ''}`} onClick={() => Native.openUsageAccessSettings()}>{perm.usage ? '✅' : '1️⃣'} Allow usage access</button>
              <button className={`option ${perm.overlay ? 'sel' : ''}`} onClick={() => Native.openOverlaySettings()}>{perm.overlay ? '✅' : '2️⃣'} Allow display over other apps</button>
            </>
          )}
          {suggested.length > 0 && <small className="faint">Most time-stealing</small>}
          <div className="sl-apps">
            {suggested.map((a) => (
              <button key={a.pkg} type="button" className={`sl-app ${s.apps.includes(a.pkg) ? 'on' : ''}`} onClick={() => toggleApp(a.pkg)} aria-pressed={s.apps.includes(a.pkg)}>
                <span>{a.label}</span><i aria-hidden>{s.apps.includes(a.pkg) ? '🔒' : '+'}</i>
              </button>
            ))}
          </div>
          <input className="input" placeholder="Search your apps" value={q} onChange={(e) => setQ(e.target.value)} />
          {listed.length > 0 && (
            <div className="sl-apps">
              {listed.map((a) => (
                <button key={a.pkg} type="button" className={`sl-app ${s.apps.includes(a.pkg) ? 'on' : ''}`} onClick={() => toggleApp(a.pkg)} aria-pressed={s.apps.includes(a.pkg)}>
                  <span>{a.label}</span><i aria-hidden>{s.apps.includes(a.pkg) ? '🔒' : '+'}</i>
                </button>
              ))}
            </div>
          )}
          {!q && <button type="button" className="link-btn" onClick={() => setShowAll(!showAll)}>{showAll ? 'Show fewer' : 'Show all apps'}</button>}
          <p className="faint" style={{ fontSize: 12.5 }}>{s.apps.length ? `${s.apps.length} app${s.apps.length === 1 ? '' : 's'} locked at salah` : 'None chosen yet, so the usual time-stealers lock: Instagram, YouTube, TikTok, Snapchat, Facebook…'}</p>
        </div>
      )}

      {slSupported && (
        <div className="card stack">
          <h3>2 · When to lock</h3>
          <label className="list-item" style={{ cursor: 'pointer' }}><span>🔒</span>
            <div className="grow"><b>Salah Lock</b><p className="faint">{s.on ? ready ? 'On: your apps lock at each chosen prayer' : 'On, once you choose your apps' : 'Off'}</p></div>
            <input type="checkbox" className="switch" checked={s.on} onChange={(e) => guard(() => set({ on: e.target.checked }))()} />
          </label>
          <small className="faint">Prayers</small>
          <div className="sl-chips">
            {PRAYERS.map((p) => (
              <button key={p} type="button" className={`chip-btn ${s.prayers.includes(p) ? 'on' : ''}`} aria-pressed={s.prayers.includes(p)} onClick={() => togglePrayer(p)}>
                {PRAYER_EMOJI[p]} {t(p)}
              </button>
            ))}
          </div>
          <small className="faint">Lock starts</small>
          <div className="sl-chips">
            {SL_OFFSETS.map((m) => (
              <button key={m} type="button" className={`chip-btn ${s.offset === m ? 'on' : ''}`} onClick={guard(() => set({ offset: m }))}>{offsetLabel(m)}</button>
            ))}
          </div>
          <p className="faint" style={{ fontSize: 12.5 }}>
            {s.offset < 0 ? 'A few minutes before the adhan, so you put the phone down and make wudu in time. '
              : s.offset > 0 ? 'A few minutes to finish what you’re doing, then the apps lock. ' : ''}
            The lock lasts until you confirm you’ve prayed. If you don’t, it lasts until the next prayer (Isha until midnight).
          </p>
        </div>
      )}

      {slSupported && (
        <div className="card stack">
          <h3>3 · Emergencies</h3>
          <p className="faint">Sometimes you truly need an app. Emergency minutes open everything for a short time, then it locks again.</p>
          <small className="faint">Minutes each time</small>
          <div className="sl-chips">
            {SL_EMERGENCY_MIN.map((m) => <button key={m} type="button" className={`chip-btn ${s.emergencyMin === m ? 'on' : ''}`} onClick={guard(() => set({ emergencyMin: m }))}>{m} min</button>)}
          </div>
          <small className="faint">Times a day</small>
          <div className="sl-chips">
            {SL_EMERGENCY_PER_DAY.map((n) => <button key={n} type="button" className={`chip-btn ${s.emergencyPerDay === n ? 'on' : ''}`} onClick={guard(() => set({ emergencyPerDay: n }))}>{n}×</button>)}
          </div>
        </div>
      )}

      {slSupported && (
        <div className="card stack sl-how">
          <h3>How it works</h3>
          <p>🕌 At the time you chose, your locked apps show “Have you prayed?” instead of opening.</p>
          <p>✅ Pray, then tap <b>I’ve prayed</b> in SalahMate{platform === 'ios' && ios?.buttons ? ' or on the lock screen' : ''}{platform === 'ios' ? ' or the Dynamic Island' : ''}. It’s saved to your salah log and your apps open.</p>
          <p>🤍 It’s between you and Allah. Only confirm when it’s true: He sees everything.</p>
          <p>🌸 Excused days (travel, illness, a sister’s period) don’t lock. Mark the day excused on Today.</p>
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Everywhere in the app: keeps the phone's lock up to date and asks    */
/* "Have you prayed?" while apps are locked.                            */
/* ------------------------------------------------------------------ */
export function SalahLockGuard() {
  const t = useT()
  const { user, place, prefs } = useApp()
  const [s] = useSalahLock()
  const [log, setLog] = useState<DayLog>({})
  const today = dayKey(useNow(30000))
  useEffect(() => (user && slSupported ? store.watchDay(user.uid, today, setLog) : undefined), [user?.uid, today]) // eslint-disable-line react-hooks/exhaustive-deps
  const { st, setSt, refresh, locked, emergency, now } = useLockState(s, log)
  const [hidden, setHidden] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [tick, setTick] = useState(0)

  // Re-send the windows whenever the settings, today's log or the prayer times change, and on every return to the app.
  const doneKey = PRAYERS.filter((p) => log[p]).join()
  const pushKey = JSON.stringify([s, doneKey, !!log.excused, today, place?.lat, place?.lng, prefs.method, prefs.madhab, tick])
  useEffect(() => {
    if (!slSupported || !user) return
    pushSalahLock(place, prefs, s, log, (p) => t(p)).then((r) => r && setSt(r)).catch(() => {})
  }, [pushKey]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!slSupported) return
    const sub = CapApp.addListener('resume', () => { setHidden(''); setTick((n) => n + 1); refresh() })
    return () => { sub.then((h) => h.remove()).catch(() => {}) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setConfirming(false) }, [locked])

  if (!user || !locked || hidden === `${today}:${locked}`) return null
  const name = t(locked)
  const prayed = async (how: Status) => {
    haptic.mark()
    try {
      await store.setStatus(user.uid, today, locked, how, user)
      setHidden(`${today}:${locked}`) // don't ask again while the phone's lock catches up
      toast(`May Allah accept your ${name} 🤍 Your apps are open`)
    } catch { toast('Couldn’t save. Check your connection and try again.') }
  }
  const emergencyNow = async (m: number) => {
    const r = await takeEmergency(s, m).catch(() => null)
    if (!r?.ok) { toast('No emergency minutes left today'); return }
    setSt(r)
    if (platform === 'android') setTick((n) => n + 1)
    toast(`Apps open for ${m} minutes`)
  }
  const left = st?.emergencyLeft ?? s.emergencyPerDay
  return (
    <div className="lock-screen sl-lock" role="dialog" aria-modal="true" aria-label={`Have you prayed ${name}?`}>
      <div style={{ maxWidth: 420, width: '100%' }}>
        <Star size={96} className="star-spin" />
        <h1 style={{ color: '#fff', marginTop: 14 }}>Have you prayed {name}?</h1>
        <p style={{ opacity: 0.88, marginTop: 8 }}>Your locked apps open again after you pray. Only confirm when it’s true: Allah sees everything 🤍</p>
        <div className="stack" style={{ marginTop: 20 }}>
          {confirming ? (
            <div className="sl-confirm stack">
              <b>Bismillah. You’ve prayed {name}?</b>
              <button className="btn accent" onClick={() => prayed('jamaah')}>🕌 Yes, in jamaah</button>
              <button className="btn accent" onClick={() => prayed('prayed')}>✅ Yes, I prayed</button>
              <button className="btn ghost sl-ghost" onClick={() => setConfirming(false)}>Not yet</button>
            </div>
          ) : (
            <>
              <button className="btn accent" onClick={() => setConfirming(true)}>✅ I’ve prayed {name}</button>
              <button className="btn ghost sl-ghost" onClick={() => { setHidden(`${today}:${locked}`); snooze(`${today}-${locked}`, 15) }}>🕌 I’ll go and pray now</button>
            </>
          )}
          {!emergency && (
            <div className="sl-emergency">
              <small>Real emergency? {left > 0 ? `${left} left today` : 'none left today'}</small>
              <div className="row" style={{ gap: 6, justifyContent: 'center' }}>
                {SL_EMERGENCY_MIN.map((m) => <button key={m} className="lock-sit sos" disabled={left <= 0} onClick={() => emergencyNow(m)}>🆘 {m} min</button>)}
              </div>
            </div>
          )}
          {emergency && <p style={{ opacity: 0.85 }}>Emergency: apps open for {fmtCountdown((st?.emergencyUntil || 0) - now)}</p>}
        </div>
        <p className="arabic" style={{ color: '#f4d27a', fontSize: 22, marginTop: 20 }}>إِنَّ الصَّلَاةَ تَنْهَىٰ عَنِ الْفَحْشَاءِ وَالْمُنكَرِ</p>
        <p style={{ fontSize: 12.5, opacity: 0.75 }}>Indeed, prayer keeps one away from immorality and wrongdoing (29:45)</p>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Today: introduces Salah Lock once to everyone who hasn't set it up  */
/* ------------------------------------------------------------------ */
const INTRO_KEY = 'nk.salahLock.introSeen'
export function SalahLockIntro() {
  const [s] = useSalahLock()
  const [seen, setSeen] = useState(() => !!localStorage.getItem(INTRO_KEY))
  if (seen || s.on) return null
  const hide = () => { localStorage.setItem(INTRO_KEY, '1'); setSeen(true) }
  return (
    <div className="card sl-intro">
      <button className="icon-btn sm sl-intro-x" aria-label="Hide" onClick={hide}>×</button>
      <span className="sl-intro-new">NEW</span>
      <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
        <span className="sl-entry-ic" aria-hidden>🔒</span>
        <div className="grow">
          <b>Salah Lock: pray first, scroll later</b>
          <p className="faint">Lock the apps that steal your time at every adhan. They open again only after you’ve prayed.</p>
        </div>
      </div>
      {slSupported
        ? <Link to="/salah-lock" className="btn accent small" onClick={hide}>Set it up · 1 minute</Link>
        : <p className="faint" style={{ fontSize: 12.5 }}>Works in the SalahMate app for iPhone and Android.</p>}
    </div>
  )
}
