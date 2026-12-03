import { useEffect, useRef, useState } from 'react'
import { useApp } from '../lib/app'
import { useT } from '../lib/i18n'
import { distanceToKaaba, qiblaDirection } from '../lib/prayer'
import { isNative } from '../lib/store'
import { LocationPicker } from './Onboarding'

type OrientationEvt = DeviceOrientationEvent & { webkitCompassHeading?: number; webkitCompassAccuracy?: number }
type Mode = 'starting' | 'live' | 'needsTap' | 'none' | 'insecure'

/** Signed shortest turn from a to b, in -180..180. */
const delta = (a: number, b: number) => ((((b - a) % 360) + 540) % 360) - 180

/** Point on a circle, 0deg = top, clockwise. */
const polar = (r: number, deg: number) => {
  const rad = ((deg - 90) * Math.PI) / 180
  return [150 + r * Math.cos(rad), 150 + r * Math.sin(rad)]
}

function arcPath(r: number, from: number, to: number) {
  const [x1, y1] = polar(r, from), [x2, y2] = polar(r, to)
  const large = Math.abs(to - from) > 180 ? 1 : 0
  const sweep = to > from ? 1 : 0
  return `M ${x1} ${y1} A ${r} ${r} 0 ${large} ${sweep} ${x2} ${y2}`
}

/**
 * Live compass heading. Smooths sensor noise with a vector low-pass filter, uses true
 * (absolute) headings only, and corrects for screen rotation.
 */
function useHeading() {
  const [heading, setHeading] = useState<number | null>(null)
  const [mode, setMode] = useState<Mode>('starting')
  const [unsteady, setUnsteady] = useState(false)
  const [spin, setSpin] = useState(0)
  const vec = useRef<{ x: number; y: number } | null>(null)
  const stop = useRef<(() => void) | null>(null)

  const listen = () => {
    stop.current?.()
    let got = false
    const push = (raw: number) => {
      got = true
      const r = (raw * Math.PI) / 180
      const v = vec.current
      vec.current = v ? { x: v.x * 0.82 + Math.cos(r) * 0.18, y: v.y * 0.82 + Math.sin(r) * 0.18 } : { x: Math.cos(r), y: Math.sin(r) }
      const deg = ((Math.atan2(vec.current.y, vec.current.x) * 180) / Math.PI + 360) % 360
      setHeading(deg)
      // Keep the dial's rotation continuous so it never spins the long way round at 359° → 0°.
      setSpin((s) => s + delta(s, -deg))
      setMode('live')
    }
    const screenAngle = () => (screen.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 0)
    const onEvt = (e: Event) => {
      const ev = e as OrientationEvt
      if (typeof ev.webkitCompassHeading === 'number' && !Number.isNaN(ev.webkitCompassHeading)) {
        if (typeof ev.webkitCompassAccuracy === 'number') setUnsteady(ev.webkitCompassAccuracy < 0 || ev.webkitCompassAccuracy > 25)
        push((ev.webkitCompassHeading + screenAngle()) % 360)
      } else if (ev.absolute && ev.alpha !== null) {
        push((360 - ev.alpha + screenAngle()) % 360)
      }
    }
    const absolute = 'ondeviceorientationabsolute' in window
    window.addEventListener(absolute ? 'deviceorientationabsolute' : 'deviceorientation', onEvt)
    const timer = setTimeout(() => { if (!got) setMode('none') }, 3000)
    stop.current = () => { clearTimeout(timer); window.removeEventListener(absolute ? 'deviceorientationabsolute' : 'deviceorientation', onEvt) }
  }

  useEffect(() => {
    if (!window.isSecureContext && !isNative) { setMode('insecure'); return }
    if (typeof window.DeviceOrientationEvent === 'undefined') { setMode('none'); return }
    const D = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }
    if (typeof D.requestPermission === 'function') setMode('needsTap')
    else listen()
    return () => stop.current?.()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const start = async () => {
    const D = DeviceOrientationEvent as unknown as { requestPermission: () => Promise<string> }
    try {
      if ((await D.requestPermission()) === 'granted') { setMode('starting'); listen() } else setMode('none')
    } catch { setMode('none') }
  }

  return { heading, mode, unsteady, spin, start }
}

export function QiblaPage() {
  const t = useT()
  const { place } = useApp()
  const { heading, mode, unsteady, spin, start } = useHeading()
  const live = mode === 'live' && heading !== null

  const q = place ? qiblaDirection(place) : 0
  const rel = live ? delta(heading!, q) : q > 180 ? q - 360 : q // how far to turn, + = right
  const aligned = live && Math.abs(rel) < 5
  const close = live && Math.abs(rel) < 20

  const wasAligned = useRef(false)
  useEffect(() => {
    if (aligned && !wasAligned.current) navigator.vibrate?.([30, 40, 60])
    wasAligned.current = aligned
  }, [aligned])

  if (!place) return <div className="page stack"><h1>{t('qibla')}</h1><LocationPicker /></div>

  const arc = Math.max(-179, Math.min(179, rel))
  const status = !live
    ? `${Math.round(q)}° ${t('fromNorth')}`
    : aligned ? t('qiblaAligned')
    : `${rel > 0 ? t('turnRight') : t('turnLeft')} ${Math.abs(Math.round(rel))}°`

  return (
    <div className="page stack qibla-page">
      <div className="page-head"><div><h1>{t('qibla')}</h1><div className="sub">{place.city || `${place.lat.toFixed(2)}, ${place.lng.toFixed(2)}`}</div></div></div>

      <div className={`compass ${aligned ? 'aligned' : ''} ${close ? 'close' : ''} ${live ? 'live' : ''}`}>
        <div className="compass-glow" />
        <div className="dial" style={{ transform: `rotate(${live ? spin : 0}deg)` }}>
          <svg viewBox="0 0 300 300" width="100%" height="100%" aria-hidden>
            {Array.from({ length: 72 }, (_, i) => (
              <line key={i} x1="150" y1="16" x2="150" y2={i % 18 === 0 ? 34 : i % 6 === 0 ? 28 : 23} stroke="currentColor" strokeOpacity={i % 6 === 0 ? 0.55 : 0.18} strokeWidth={i % 18 === 0 ? 3 : 2} strokeLinecap="round" transform={`rotate(${i * 5} 150 150)`} />
            ))}
            {['N', 'E', 'S', 'W'].map((d, i) => (
              <text key={d} x="150" y="56" textAnchor="middle" fontWeight="800" fontSize="17" fill={d === 'N' ? '#e0574d' : 'currentColor'} fillOpacity={d === 'N' ? 1 : 0.7} transform={`rotate(${i * 90} 150 150)`}>{d}</text>
            ))}
            <g transform={`rotate(${q} 150 150)`}>
              <line x1="150" y1="150" x2="150" y2="84" stroke="var(--green-500)" strokeWidth="6" strokeLinecap="round" strokeDasharray="2 10" />
              <g className="kaaba-mark"><circle cx="150" cy="72" r="20" fill="var(--green-600)" /><text x="150" y="80" textAnchor="middle" fontSize="22">🕋</text></g>
            </g>
          </svg>
        </div>
        <svg className="overlay" viewBox="0 0 300 300" width="100%" height="100%" aria-hidden>
          {live && !aligned && Math.abs(arc) > 1 && (
            <path d={arcPath(134, Math.min(0, arc), Math.max(0, arc))} fill="none" stroke="var(--gold)" strokeWidth="6" strokeLinecap="round" opacity="0.85" />
          )}
          <path d="M150 2 L162 24 Q150 18 138 24 Z" className="pointer" />
          <circle cx="150" cy="150" r="9" className="hub" />
        </svg>
      </div>

      <div className="qibla-status" key={aligned ? 'a' : 'n'}>
        {aligned && <span className="qibla-sparkle">✨</span>}
        <b>{status}</b>
      </div>

      <div className="row">
        <div className="stat"><b>{Math.round(q)}°</b><span>{t('fromNorth')}</span></div>
        <div className="stat"><b>{Math.round(distanceToKaaba(place)).toLocaleString()}</b><span>km {t('toMakkah')}</span></div>
      </div>

      {mode === 'needsTap' && <button className="btn" onClick={start}>🧭 {t('enableCompass')}</button>}
      <p className="faint center">
        {mode === 'insecure' ? t('needsHttps') : mode === 'none' ? t('noCompass') : unsteady ? t('calibrate') : t('qiblaHint')}
      </p>
    </div>
  )
}
