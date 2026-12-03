import { useEffect, useRef, useState } from 'react'
import { useApp } from '../lib/app'
import { useT } from '../lib/i18n'
import { distanceToKaaba, qiblaDirection } from '../lib/prayer'
import { play } from '../lib/sfx'
import { haptic } from '../lib/haptics'
import { LocationPicker } from './Onboarding'

type OrientationEvt = DeviceOrientationEvent & { webkitCompassHeading?: number; webkitCompassAccuracy?: number }
type Mode = 'starting' | 'live' | 'tap' | 'none'

const norm = (a: number) => ((a % 360) + 360) % 360
/** Signed shortest turn from a to b, in -180..180. */
const delta = (a: number, b: number) => ((b - a + 540) % 360) - 180
const screenAngle = () => (screen.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 0) as number

/**
 * Live compass. Uses the true compass heading (iOS webkitCompassHeading, or Android's
 * absolute orientation), smooths it, and rotates without the 359°→0° spin.
 */
function useHeading() {
  const [mode, setMode] = useState<Mode>('starting')
  const [heading, setHeading] = useState<number | null>(null)
  const [shaky, setShaky] = useState(false)
  const smooth = useRef<number | null>(null)
  const off = useRef<(() => void) | null>(null)

  const listen = () => {
    off.current?.()
    let got = false
    const push = (raw: number) => {
      got = true
      const h = norm(raw + screenAngle())
      smooth.current = smooth.current === null ? h : norm(smooth.current + delta(smooth.current, h) * 0.25)
      setHeading(smooth.current)
      setMode('live')
    }
    const onAbs = (e: Event) => {
      const ev = e as OrientationEvt
      if (ev.alpha !== null) push(360 - ev.alpha)
    }
    const onRel = (e: Event) => {
      const ev = e as OrientationEvt
      if (typeof ev.webkitCompassHeading === 'number' && ev.webkitCompassHeading >= 0) {
        push(ev.webkitCompassHeading - screenAngle()) // already compensated by iOS
        if (typeof ev.webkitCompassAccuracy === 'number') setShaky(ev.webkitCompassAccuracy < 0 || ev.webkitCompassAccuracy > 25)
      } else if (ev.absolute && ev.alpha !== null) push(360 - ev.alpha)
    }
    const hasAbs = 'ondeviceorientationabsolute' in window
    if (hasAbs) window.addEventListener('deviceorientationabsolute', onAbs)
    window.addEventListener('deviceorientation', onRel)
    const timer = setTimeout(() => { if (!got) setMode('none') }, 3000)
    off.current = () => {
      clearTimeout(timer)
      window.removeEventListener('deviceorientationabsolute', onAbs)
      window.removeEventListener('deviceorientation', onRel)
    }
  }

  useEffect(() => {
    if (typeof DeviceOrientationEvent === 'undefined' || !window.isSecureContext) { setMode('none'); return }
    const D = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }
    if (typeof D.requestPermission === 'function') setMode('tap')
    else listen()
    return () => off.current?.()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const start = async () => {
    const D = DeviceOrientationEvent as unknown as { requestPermission: () => Promise<string> }
    try { if ((await D.requestPermission()) === 'granted') { setMode('starting'); listen() } else setMode('none') } catch { setMode('none') }
  }
  return { mode, heading, shaky, start }
}

export function QiblaPage() {
  const t = useT()
  const { place } = useApp()
  const { mode, heading, shaky, start } = useHeading()

  // Continuous (unwrapped) rotation so the dial never spins the long way round.
  const rot = useRef(0)
  if (heading !== null) rot.current += delta(norm(rot.current), heading)

  const q = place ? qiblaDirection(place) : 0
  const live = mode === 'live' && heading !== null
  const turn = live ? delta(heading!, q) : 0
  const aligned = live && Math.abs(turn) < 5
  const close = live && Math.abs(turn) < 20
  useEffect(() => { if (aligned) { haptic.success(); play('align') } }, [aligned])

  if (!place) return <div className="page stack"><h1>{t('qibla')}</h1><LocationPicker /></div>

  const dialRot = live ? -rot.current : 0
  return (
    <div className="page stack">
      <div className="page-head">
        <div><h1>{t('qibla')}</h1><div className="sub">📍 {place.city || `${place.lat.toFixed(2)}, ${place.lng.toFixed(2)}`}</div></div>
        <div className={`chip ${live ? 'green' : ''}`}>{live ? <><span className="live-dot" /> Live</> : '🧭'}</div>
      </div>

      <div className={`qibla ${aligned ? 'aligned' : close ? 'close' : ''}`}>
        <div className="q-glow" />
        <div className="q-dial" style={{ transform: `rotate(${dialRot}deg)` }}>
          <svg viewBox="0 0 300 300" width="100%" height="100%">
            <circle cx="150" cy="150" r="146" className="q-face" />
            {Array.from({ length: 72 }, (_, i) => (
              <line key={i} x1="150" y1="12" x2="150" y2={i % 18 === 0 ? 30 : i % 6 === 0 ? 24 : 19} stroke="currentColor" strokeOpacity={i % 6 === 0 ? 0.55 : 0.2} strokeWidth={i % 18 === 0 ? 3 : 2} strokeLinecap="round" transform={`rotate(${i * 5} 150 150)`} />
            ))}
            {['N', 'E', 'S', 'W'].map((d, i) => (
              <text key={d} x="150" y="52" textAnchor="middle" fontWeight="800" fontSize="17" fill={d === 'N' ? '#e0505a' : 'currentColor'} transform={`rotate(${i * 90} 150 150)`}>{d}</text>
            ))}
            <g transform={`rotate(${q} 150 150)`}>
              <path d="M150 150 L150 78" stroke="url(#qg)" strokeWidth="6" strokeLinecap="round" />
              <circle cx="150" cy="58" r="22" className="q-kaaba-bg" />
              <text x="150" y="67" textAnchor="middle" fontSize="24" transform={`rotate(${-q - dialRot} 150 58)`}>🕋</text>
            </g>
            <defs>
              <linearGradient id="qg" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="var(--green-300)" stopOpacity="0.2" /><stop offset="1" stopColor="var(--green-500)" /></linearGradient>
            </defs>
          </svg>
        </div>
        <svg className="q-pointer" viewBox="0 0 300 300" aria-hidden><path d="M150 0 L163 22 L137 22 Z" /></svg>
        <div className="q-center">
          {live ? (
            <>
              <b>{aligned ? '✓' : `${Math.abs(Math.round(turn))}°`}</b>
              <span>{aligned ? t('qiblaAligned') : turn < 0 ? `← ${t('turnLeft')}` : `${t('turnRight')} →`}</span>
            </>
          ) : (
            <><b>{Math.round(q)}°</b><span>{t('fromNorth')}</span></>
          )}
        </div>
      </div>

      {aligned && <p className="center q-banner">✨ {t('qiblaAligned')} ✨</p>}
      <div className="row">
        <div className="stat"><b>{Math.round(q)}°</b><span>{t('fromNorth')}</span></div>
        <div className="stat"><b>{Math.round(distanceToKaaba(place)).toLocaleString()}</b><span>km {t('toMakkah')}</span></div>
      </div>
      {mode === 'tap' && <button className="btn" onClick={start}>🧭 {t('enableCompass')}</button>}
      <p className="faint center">
        {mode === 'none' ? (window.isSecureContext ? t('noCompass') : t('needHttps')) : live ? (shaky ? t('calibrate') : t('qiblaHint')) : t('qiblaHint')}
      </p>
    </div>
  )
}
