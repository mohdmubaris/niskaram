import { useEffect, useState } from 'react'
import { useApp } from '../lib/app'
import { useT } from '../lib/i18n'
import { distanceToKaaba, qiblaDirection } from '../lib/prayer'
import { LocationPicker } from './Onboarding'

type OrientationEvt = DeviceOrientationEvent & { webkitCompassHeading?: number }

export function QiblaPage() {
  const t = useT()
  const { place } = useApp()
  const [heading, setHeading] = useState<number | null>(null)
  const [needsTap, setNeedsTap] = useState(false)
  const [unsupported, setUnsupported] = useState(false)

  const listen = () => {
    const handler = (e: Event) => {
      const ev = e as OrientationEvt
      if (typeof ev.webkitCompassHeading === 'number') setHeading(ev.webkitCompassHeading)
      else if (ev.absolute && ev.alpha !== null) setHeading(360 - ev.alpha)
      else if (ev.alpha !== null) setHeading(360 - ev.alpha)
    }
    const evName = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation'
    window.addEventListener(evName, handler)
    setTimeout(() => setHeading((h) => { if (h === null) setUnsupported(true); return h }), 2500)
    return () => window.removeEventListener(evName, handler)
  }

  useEffect(() => {
    const D = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }
    if (typeof D?.requestPermission === 'function') { setNeedsTap(true); return }
    return listen()
  }, [])

  const start = async () => {
    const D = DeviceOrientationEvent as unknown as { requestPermission: () => Promise<string> }
    try { if ((await D.requestPermission()) === 'granted') { setNeedsTap(false); listen() } } catch { setUnsupported(true) }
  }

  const q = place ? qiblaDirection(place) : 0
  const h = heading ?? 0
  const diff = Math.abs((((q - h) % 360) + 540) % 360 - 180)
  const aligned = heading !== null && diff < 4
  useEffect(() => { if (aligned) navigator.vibrate?.(40) }, [aligned])

  if (!place) return <div className="page stack"><h1>{t('qibla')}</h1><LocationPicker /></div>

  return (
    <div className="page stack">
      <div className="page-head"><div><h1>{t('qibla')}</h1><div className="sub">{place.city || ''}</div></div></div>
      <div className={`compass ${aligned ? 'aligned' : ''}`}>
        <div className="dial" style={{ transform: `rotate(${-h}deg)` }}>
          <svg viewBox="0 0 300 300" width="100%" height="100%">
            {Array.from({ length: 72 }, (_, i) => (
              <line key={i} x1="150" y1="18" x2="150" y2={i % 6 === 0 ? 34 : 26} stroke="currentColor" strokeOpacity={i % 6 === 0 ? 0.5 : 0.2} strokeWidth="2" transform={`rotate(${i * 5} 150 150)`} />
            ))}
            {['N', 'E', 'S', 'W'].map((d, i) => (
              <text key={d} x="150" y="56" textAnchor="middle" fontWeight="800" fontSize="16" fill={d === 'N' ? '#c2453d' : 'currentColor'} transform={`rotate(${i * 90} 150 150)`}>{d}</text>
            ))}
            <g transform={`rotate(${q} 150 150)`}>
              <line x1="150" y1="150" x2="150" y2="70" stroke="#22a56c" strokeWidth="5" strokeLinecap="round" />
              <text x="150" y="64" textAnchor="middle" fontSize="28">🕋</text>
            </g>
            <circle cx="150" cy="150" r="8" fill="#d8a93b" />
          </svg>
        </div>
        <div className="needle">
          <svg viewBox="0 0 300 300" width="100%" height="100%"><path d="M150 4 L160 22 L140 22 Z" fill={aligned ? '#22a56c' : '#d8a93b'} /></svg>
        </div>
      </div>
      <p className="center" style={{ fontWeight: 800, fontSize: 18, color: aligned ? 'var(--green-600)' : undefined }}>{aligned ? `✨ ${t('qiblaAligned')}` : `${Math.round(q)}° ${t('fromNorth')}`}</p>
      <div className="row">
        <div className="stat"><b>{Math.round(q)}°</b><span>{t('fromNorth')}</span></div>
        <div className="stat"><b>{Math.round(distanceToKaaba(place)).toLocaleString()}</b><span>km {t('toMakkah')}</span></div>
      </div>
      {needsTap && <button className="btn" onClick={start}>{t('enableCompass')}</button>}
      <p className="faint center">{unsupported && heading === null ? t('noCompass') : t('qiblaHint')}</p>
    </div>
  )
}
