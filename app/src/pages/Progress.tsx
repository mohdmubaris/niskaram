import { useEffect, useState } from 'react'
import { Skeleton } from '../components/ui'
import { useApp } from '../lib/app'
import { useT } from '../lib/i18n'
import { dayKey, PRAYERS } from '../lib/prayer'
import { countDone, store } from '../lib/store'
import type { DayLog } from '../lib/types'

export function Progress() {
  const t = useT()
  const { user } = useApp()
  const [hist, setHist] = useState<Record<string, DayLog> | null>(null)
  const [count, setCount] = useState(() => Number(localStorage.getItem('nk.tasbih') || 0))
  const [target, setTarget] = useState(33)

  useEffect(() => { if (user) store.history(user.uid, 30).then(setHist) }, [user?.uid, user?.streak]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { localStorage.setItem('nk.tasbih', String(count)) }, [count])
  if (!user) return null

  const days = Array.from({ length: 28 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (27 - i)); return d })
  const all = hist ? Object.values(hist) : []
  const logged = all.reduce((a, d) => a + countDone(d), 0)
  const jamaah = all.reduce((a, d) => a + PRAYERS.filter((p) => d[p] === 'jamaah').length, 0)
  const onTime = all.reduce((a, d) => a + PRAYERS.filter((p) => d[p] === 'jamaah' || d[p] === 'prayed').length, 0)
  const fasts = all.filter((d) => d.fast).length
  const qada = user.qada || 0
  const tap = () => { setCount((c) => c + 1); navigator.vibrate?.(count + 1 === target ? 60 : 8) }

  return (
    <div className="page stack">
      <div className="page-head"><div><h1>{t('track')}</h1><div className="sub">{t('last30')}</div></div><div className="chip">🔥 {user.streak || 0} {t('streak')}</div></div>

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

      <div className="card">
        <h3>{t('qada')}</h3>
        <p className="faint" style={{ marginTop: 4 }}>{t('qadaHint')}</p>
        <div className="row between" style={{ marginTop: 14 }}>
          <button className="icon-btn" aria-label="-1" onClick={() => store.updateProfile(user.uid, { qada: Math.max(0, qada - 1) })}>−</button>
          <div className="center"><div style={{ fontSize: 40, fontWeight: 800 }}>{qada}</div></div>
          <button className="icon-btn" aria-label="+1" onClick={() => store.updateProfile(user.uid, { qada: qada + 1 })}>+</button>
        </div>
      </div>

      <div className="card center">
        <div className="row between"><h3>{t('tasbih')}</h3>
          <div className="seg" style={{ width: 170 }}>{[33, 99, 100].map((n) => <button key={n} className={target === n ? 'on' : ''} onClick={() => setTarget(n)}>{n}</button>)}</div>
        </div>
        <button className="tasbih-btn" onClick={tap} aria-label={t('tapCount')}>{count}</button>
        <p className="faint">{t('tapCount')} · {Math.floor(count / target)} × {target}</p>
        <div className="arabic" style={{ fontSize: 22 }}>{['سُبْحَانَ ٱللَّٰهِ', 'ٱلْحَمْدُ لِلَّٰهِ', 'ٱللَّٰهُ أَكْبَرُ'][Math.floor(count / 33) % 3]}</div>
        <button className="btn ghost small" onClick={() => setCount(0)}>{t('reset')}</button>
      </div>
    </div>
  )
}
