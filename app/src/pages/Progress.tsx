import { useEffect, useState } from 'react'
import { LevelCard } from '../components/Rewards'
import { WeeklyRecap } from '../components/TodayExtras'
import { Skeleton } from '../components/ui'
import { useApp } from '../lib/app'
import { useT } from '../lib/i18n'
import { dayKey, PRAYERS } from '../lib/prayer'
import { countDone, store } from '../lib/store'
import type { DayLog } from '../lib/types'
import { Tasbih } from './Tasbih'

export function Progress() {
  const t = useT()
  const { user } = useApp()
  const [hist, setHist] = useState<Record<string, DayLog> | null>(null)

  useEffect(() => { if (user) store.history(user.uid, 30).then(setHist) }, [user?.uid, user?.streak]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!user) return null

  const days = Array.from({ length: 28 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (27 - i)); return d })
  const all = hist ? Object.values(hist) : []
  const logged = all.reduce((a, d) => a + countDone(d), 0)
  const jamaah = all.reduce((a, d) => a + PRAYERS.filter((p) => d[p] === 'jamaah').length, 0)
  const onTime = all.reduce((a, d) => a + PRAYERS.filter((p) => d[p] === 'jamaah' || d[p] === 'prayed').length, 0)
  const fasts = all.filter((d) => d.fast).length
  const qada = user.qada || 0

  return (
    <div className="page stack">
      <div className="page-head"><div><h1>{t('track')}</h1></div><div className="chip">🔥 {user.streak || 0} {t('streak')}</div></div>

      <div className="dsk-grid stack">
        <div className="dsk-main stack"><Tasbih /></div>
        <div className="dsk-side stack"><LevelCard user={user} /></div>
      </div>

      <div className="dsk-grid stack">
      <div className="dsk-main stack">
      <h3 style={{ marginTop: 8 }}>{t('last30')}</h3>
      <div className="row">
        <div className="stat"><b>{hist ? logged : '…'}</b><span>{t('prayed')}</span></div>
        <div className="stat"><b>{hist ? jamaah : '…'}</b><span>{t('jamaah')}</span></div>
        <div className="stat"><b>{hist && logged ? Math.round((onTime / Math.max(1, logged)) * 100) : 0}%</b><span>On time</span></div>
        <div className="stat"><b>{hist ? fasts : '…'}</b><span>Fasts</span></div>
      </div>

      <div className="card">
        {hist ? (
          <div className="grid-30">
            {days.map((d, i) => {
              const n = countDone(hist[dayKey(d)])
              return <div key={i} className={`day-cell l${n} ${i === 27 ? 'today' : ''}`} style={{ animationDelay: `${i * 15}ms` }} title={`${d.toDateString()}: ${n}/5`}>{d.getDate()}</div>
            })}
          </div>
        ) : <Skeleton h={260} />}
        <div className="row" style={{ justifyContent: 'flex-end', gap: 4, marginTop: 12 }}>
          <span className="faint">0</span>{[0, 1, 2, 3, 4, 5].map((n) => <div key={n} className={`day-cell l${n}`} style={{ width: 14, height: 14, borderRadius: 4, animation: 'none' }} />)}<span className="faint">5</span>
        </div>
      </div>
      </div>

      <div className="dsk-side stack dsk-side-pad">
      <WeeklyRecap user={user} now={new Date()} force />
      <div className="card">
        <h3>{t('qada')}</h3>
        <p className="faint" style={{ marginTop: 4 }}>{t('qadaHint')}</p>
        <div className="row between" style={{ marginTop: 14 }}>
          <button className="icon-btn" aria-label="-1" onClick={() => store.updateProfile(user.uid, { qada: Math.max(0, qada - 1) })}>−</button>
          <div className="center"><div style={{ fontSize: 40, fontWeight: 800 }}>{qada}</div></div>
          <button className="icon-btn" aria-label="+1" onClick={() => store.updateProfile(user.uid, { qada: qada + 1 })}>+</button>
        </div>
        <div className="qada-plan">
          <b>Repayment plan</b>
          <p className="faint" style={{ fontSize: 12.5 }}>A small tick appears under each prayer on Today. Tap it when you make up a qada.</p>
          <div className="seg" style={{ marginTop: 8 }}>
            {[0, 1, 2].map((n) => <button key={n} className={(user.qadaPace || 0) === n ? 'on' : ''} onClick={() => store.updateProfile(user.uid, { qadaPace: n })}>{n === 0 ? 'Off' : `${n} after each prayer`}</button>)}
          </div>
          {qada > 0 && (user.qadaPace || 0) > 0 && <p className="faint" style={{ fontSize: 12.5, marginTop: 8 }}>At this pace you’ll finish in about <b>{Math.ceil(qada / ((user.qadaPace || 1) * 5))}</b> days, in sha Allah.</p>}
        </div>
      </div>
      </div>
      </div>
    </div>
  )
}
