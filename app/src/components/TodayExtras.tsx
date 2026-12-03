import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { EVENING, MORNING } from '../data/adhkar'
import { haptic } from '../lib/haptics'
import { dayKey, PRAYERS, type DayTimes, type Prayer } from '../lib/prayer'
import { countDone, store } from '../lib/store'
import type { DayLog, Profile } from '../lib/types'
import { AdhkarFlow } from './AdhkarFlow'
import { toast } from './ui'

const hijriDay = (d: Date) => {
  try { return Number(new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric' }).formatToParts(d).find((p) => p.type === 'day')?.value) } catch { return 0 }
}

/* ------------------------------------------------------------------ */
/* Excuse mode: keep the streak on days you can't pray                  */
/* ------------------------------------------------------------------ */
export function ExcuseCard({ user, dayKeyStr, log }: { user: Profile; dayKeyStr: string; log: DayLog }) {
  const on = !!log.excused
  const toggle = async () => {
    await store.patchDay(user.uid, dayKeyStr, { excused: !on })
    haptic.mark()
    toast(on ? 'Back to normal for today' : 'Excused today. Your streak is safe 🤍')
  }
  return (
    <div className={`card tight excuse ${on ? 'on' : ''}`}>
      <div className="row">
        <span style={{ fontSize: 22 }}>{on ? '🌙' : '🫶'}</span>
        <div className="grow">
          <b>{on ? 'Excused today' : 'Can’t pray today?'}</b>
          <p className="faint" style={{ fontSize: 12.5 }}>{on ? 'Your streak is kept and check-ins are paused. Stay close to Allah with dhikr and duas.' : 'For periods, illness or hard travel: keep your streak, no reminders.'}</p>
        </div>
        <input type="checkbox" className="switch" checked={on} onChange={toggle} aria-label="Excused today" />
      </div>
      {on && (
        <div className="row" style={{ gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
          <Link to="/duas" className="btn small ghost" style={{ textDecoration: 'none' }}>📖 Duas</Link>
          <Link to="/progress" className="btn small ghost" style={{ textDecoration: 'none' }}>📿 Tasbih</Link>
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Daily habits: morning / evening adhkar, Al-Mulk before sleep         */
/* ------------------------------------------------------------------ */
export function DailyHabits({ user, dayKeyStr, log, times, now }: { user: Profile; dayKeyStr: string; log: DayLog; times: DayTimes; now: Date }) {
  const [flow, setFlow] = useState<'morning' | 'evening' | null>(null)
  const h = log.habits || {}
  const t = now.getTime()
  const morningNow = t >= times.times.fajr.getTime() && t < times.times.dhuhr.getTime()
  const eveningNow = t >= times.times.asr.getTime() && t < times.times.isha.getTime() + 2 * 3600000
  const nightNow = t >= times.times.isha.getTime() || t < times.times.fajr.getTime()
  const mark = (k: 'morning' | 'evening' | 'mulk') => store.patchDay(user.uid, dayKeyStr, { habits: { [k]: !h[k] } })
  const items = [
    { k: 'morning' as const, icon: '🌅', title: 'Morning adhkar', sub: '≈ 5 min, after Fajr', now: morningNow, open: () => setFlow('morning') },
    { k: 'evening' as const, icon: '🌇', title: 'Evening adhkar', sub: '≈ 5 min, after Asr', now: eveningNow, open: () => setFlow('evening') },
    { k: 'mulk' as const, icon: '🌙', title: 'Surah Al-Mulk', sub: 'Before sleep', now: nightNow, open: () => { mark('mulk'); haptic.mark(); if (!h.mulk) toast('MashaAllah, may it protect you 🤍') } },
  ]
  const doneN = items.filter((x) => h[x.k]).length
  return (
    <div className="card">
      <div className="row between"><h3>✨ Daily habits</h3><span className="faint" style={{ fontSize: 12 }}>{doneN}/3 today</span></div>
      <div className="habits">
        {items.map((x) => (
          <button key={x.k} className={`habit ${h[x.k] ? 'done' : ''} ${x.now && !h[x.k] ? 'now' : ''}`} onClick={x.open}>
            <span className="habit-ic">{h[x.k] ? '✓' : x.icon}</span>
            <span className="grow"><b>{x.title}</b><small>{h[x.k] ? 'Done today' : x.now ? 'Now is a good time' : x.sub}</small></span>
            <span className="faint">›</span>
          </button>
        ))}
      </div>
      {flow && (
        <AdhkarFlow
          title={flow === 'morning' ? 'Morning adhkar' : 'Evening adhkar'}
          subtitle={flow === 'morning' ? 'Adhkar al-Sabah' : 'Adhkar al-Masa'}
          items={flow === 'morning' ? MORNING : EVENING}
          onClose={() => setFlow(null)}
          onFinish={() => store.patchDay(user.uid, dayKeyStr, { habits: { [flow]: true } })}
        />
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Jumu'ah (Friday) checklist                                           */
/* ------------------------------------------------------------------ */
export function JumuahCard({ user, dayKeyStr, log, times, now }: { user: Profile; dayKeyStr: string; log: DayLog; times: DayTimes; now: Date }) {
  if (now.getDay() !== 5) return null
  const h = log.habits || {}
  const salawat = log.salawat || 0
  const lastHour = now.getTime() >= times.times.maghrib.getTime() - 3600000 && now < times.times.maghrib
  const tick = (k: 'ghusl' | 'kahf') => { haptic.mark(); store.patchDay(user.uid, dayKeyStr, { habits: { [k]: !h[k] } }) }
  return (
    <div className="card jumuah">
      <div className="row between"><h3>🕌 Jumu‘ah Mubarak</h3><span className="chip">Friday</span></div>
      <div className="jm-list">
        <button className={h.ghusl ? 'done' : ''} onClick={() => tick('ghusl')}><i>{h.ghusl ? '✓' : ''}</i>Ghusl and best clothes</button>
        <button className={h.kahf ? 'done' : ''} onClick={() => tick('kahf')}><i>{h.kahf ? '✓' : ''}</i>Read Surah Al-Kahf</button>
        <div className="jm-salawat">
          <div className="grow"><b>Salawat on the Prophet ﷺ</b><p className="arabic" style={{ fontSize: 18 }}>اللَّهُمَّ صَلِّ عَلَىٰ مُحَمَّدٍ</p></div>
          <button className="jm-count" onClick={() => { haptic.tick(); store.patchDay(user.uid, dayKeyStr, { salawat: salawat + 1 }) }}><b>{salawat}</b><small>tap</small></button>
        </div>
      </div>
      <p className={`jm-hour ${lastHour ? 'now' : ''}`}>{lastHour ? '⏳ This is the last hour before Maghrib, a time when dua is accepted. Make dua now 🤲' : '🤲 Make plenty of dua in the last hour before Maghrib.'}</p>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Sunnah fasting prompt (Mondays, Thursdays, White Days)               */
/* ------------------------------------------------------------------ */
export function SunnahFastCard({ user, times, now }: { user: Profile; times: DayTimes; now: Date }) {
  const tomorrow = new Date(now); tomorrow.setDate(now.getDate() + 1)
  const tKey = dayKey(tomorrow)
  const [tLog, setTLog] = useState<DayLog>({})
  useEffect(() => store.watchDay(user.uid, tKey, setTLog), [user.uid, tKey])
  const hd = hijriDay(tomorrow)
  const reason = tomorrow.getDay() === 1 ? 'Monday' : tomorrow.getDay() === 4 ? 'Thursday' : hd >= 13 && hd <= 15 ? `one of the White Days (${hd}th)` : null
  if (!reason || now < times.times.asr) return null
  const intent = !!tLog.fast
  return (
    <div className={`card tight row sunnah-fast ${intent ? 'on' : ''}`}>
      <span style={{ fontSize: 24 }}>🌙</span>
      <div className="grow"><b>Tomorrow is {reason}</b><p className="faint" style={{ fontSize: 12.5 }}>A sunnah day to fast. {intent ? 'You intend to fast, in sha Allah. Remember suhoor 🤍' : 'Would you like to fast?'}</p></div>
      <button className={`btn small ${intent ? 'ghost' : 'accent'}`} onClick={async () => { await store.setStatus(user.uid, tKey, 'fast', intent ? null : true); haptic.mark(); if (!intent) toast('May Allah accept your fast 🌙') }}>{intent ? 'Undo' : 'I intend to fast'}</button>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Weekly recap (Fridays): prayers, jamaah, fasts, gratitude            */
/* ------------------------------------------------------------------ */
export function WeeklyRecap({ user, now, force }: { user: Profile; now: Date; force?: boolean }) {
  const [h, setH] = useState<Record<string, DayLog> | null>(null)
  const show = force || now.getDay() === 5
  useEffect(() => { if (show) store.history(user.uid, 7).then(setH) }, [user.uid, show, user.streak])
  if (!show || !h) return null
  const days = Object.values(h)
  const prayed = days.reduce((a, d) => a + countDone(d), 0)
  const jamaah = days.reduce((a, d) => a + PRAYERS.filter((p) => d[p] === 'jamaah').length, 0)
  const fasts = days.filter((d) => d.fast).length
  const shukr = days.reduce((a, d) => a + (d.shukr || []).length, 0)
  const excused = days.filter((d) => d.excused).length
  const possible = Math.max(1, 35 - excused * 5)
  const share = async () => {
    const text = `My week with SalahMate 🌙\n🕌 ${prayed}/${possible} prayers · ${jamaah} in jamaah\n🌙 ${fasts} fasts · 💚 ${shukr} gratitude notes\nAlhamdulillah 🤍`
    try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); toast('Copied') } } catch { /* cancelled */ }
  }
  return (
    <div className="card recap">
      <div className="row between"><h3>📅 Your week</h3><button className="btn small ghost" onClick={share}>Share</button></div>
      <div className="recap-grid">
        <div><b>{prayed}<small>/{possible}</small></b><span>prayers</span></div>
        <div><b>{jamaah}</b><span>in jamaah</span></div>
        <div><b>{fasts}</b><span>fasts</span></div>
        <div><b>{shukr}</b><span>shukr notes</span></div>
      </div>
      <div className="recap-bar"><i style={{ width: `${Math.round((prayed / possible) * 100)}%` }} /></div>
      <p className="faint" style={{ fontSize: 12.5, marginTop: 6 }}>{prayed >= possible ? 'Every prayer this week. MashaAllah! 🌟' : 'Every prayer counts. Keep going, in sha Allah 🤍'}</p>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Qada tick under a prayer (smart repayment plan)                      */
/* ------------------------------------------------------------------ */
export function QadaTick({ user, dayKeyStr, log, prayer }: { user: Profile; dayKeyStr: string; log: DayLog; prayer: Prayer }) {
  if (!user.qadaPace || (!user.qada && !log.qadaDone?.[prayer]) || !log[prayer] || log[prayer] === 'missed') return null
  const done = !!log.qadaDone?.[prayer]
  const toggle = async (e: React.MouseEvent) => {
    e.stopPropagation()
    haptic.mark()
    await store.patchDay(user.uid, dayKeyStr, { qadaDone: { [prayer]: !done } })
    const pace = user.qadaPace || 1
    const left = Math.max(0, (user.qada || 0) + (done ? pace : -pace))
    await store.updateProfile(user.uid, { qada: left })
    if (!done) toast(`Qada made up · ${left} left 🤍`)
  }
  return (
    <button className={`qada-tick ${done ? 'done' : ''}`} onClick={toggle}>
      <i>{done ? '✓' : '+'}</i>{done ? 'Qada made up' : `Make up ${user.qadaPace === 1 ? '1 qada' : `${user.qadaPace} qada`}`}
    </button>
  )
}
