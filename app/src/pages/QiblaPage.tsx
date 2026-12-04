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
 * absolute orientation), smoothed per reading: quick when you turn, steady when you hold still.
 * What you see on the dial is exactly what the "facing the Qibla" check uses (no extra CSS
 * animation), so the two never disagree.
 */
function useHeading() {
  const [mode, setMode] = useState<Mode>('starting')
  const [heading, setHeading] = useState<number | null>(null)
  const [accuracy, setAccuracy] = useState<number | null>(null)
  const [stale, setStale] = useState(false)
  const [raw, setRaw] = useState<number | null>(null)
  const lastAt = useRef(0)
  const target = useRef<number | null>(null)
  const shown = useRef<number | null>(null)
  const off = useRef<(() => void) | null>(null)

  const listen = () => {
    off.current?.()
    let got = false
    let last = performance.now()
    // Each sensor reading (≈60 a second) moves the shown heading towards the new one, by an
    // amount based on the time since the last reading: quick when turning, calm when still.
    const push = (h: number) => {
      got = true
      const now = performance.now()
      const dt = Math.min(200, Math.max(1, now - last)); last = now
      lastAt.current = now
      target.current = norm(h)
      setRaw(target.current)
      if (shown.current === null) { shown.current = target.current; setHeading(shown.current); setMode('live'); return }
      const d = delta(shown.current, target.current)
      const tau = Math.abs(d) > 25 ? 40 : Math.abs(d) > 8 ? 70 : 120
      const next = norm(shown.current + d * (1 - Math.exp(-dt / tau)))
      if (Math.abs(delta(shown.current, next)) > 0.05) { shown.current = next; setHeading(next) }
    }

    const hasAbs = 'ondeviceorientationabsolute' in window
    const onAbs = (e: Event) => {
      const ev = e as OrientationEvt
      if (ev.alpha !== null) push(360 - ev.alpha + screenAngle())
    }
    const onRel = (e: Event) => {
      const ev = e as OrientationEvt
      if (typeof ev.webkitCompassHeading === 'number' && ev.webkitCompassHeading >= 0) {
        // iPhone: already a compass heading, compensated for screen rotation by iOS.
        push(ev.webkitCompassHeading)
        if (typeof ev.webkitCompassAccuracy === 'number') setAccuracy(ev.webkitCompassAccuracy)
      } else if (!hasAbs && ev.absolute && ev.alpha !== null) push(360 - ev.alpha + screenAngle())
    }
    if (hasAbs) window.addEventListener('deviceorientationabsolute', onAbs)
    window.addEventListener('deviceorientation', onRel)
    const timer = setTimeout(() => { if (!got) setMode('none') }, 3000)
    // If the compass stops sending readings (sensor paused, app in background), never keep
    // showing an old "facing the Qibla".
    const watch = setInterval(() => setStale(got && performance.now() - lastAt.current > 1500), 500)
    off.current = () => {
      clearTimeout(timer)
      clearInterval(watch)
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
  // iPhone reports how sure it is (in degrees); over ~15° the compass needs a figure-8 wave.
  const shaky = accuracy !== null && (accuracy < 0 || accuracy > 15)
  return { mode, heading, raw, stale, shaky, accuracy, start }
}

export function QiblaPage() {
  const t = useT()
  const { place } = useApp()
  const { mode, heading, raw, stale, shaky, accuracy, start } = useHeading()

  // Continuous (unwrapped) rotation so the dial never spins the long way round.
  const rot = useRef(0)
  if (heading !== null) rot.current += delta(norm(rot.current), heading)

  const q = place ? qiblaDirection(place) : 0
  const live = mode === 'live' && heading !== null
  const turn = live ? delta(heading!, q) : 0
  // The latest raw reading must agree too, so it never says "facing" while the dial is still catching up.
  const rawTurn = live && raw !== null ? delta(raw, q) : 180
  const badCompass = stale || (accuracy !== null && (accuracy < 0 || accuracy > 30))
  // Hysteresis: become "aligned" within 3°, stay aligned until 6° off, so it doesn't flicker.
  const alignedRef = useRef(false)
  if (!live || badCompass) alignedRef.current = false
  else if (!alignedRef.current && Math.abs(turn) <= 3 && Math.abs(rawTurn) <= 4) alignedRef.current = true
  else if (alignedRef.current && (Math.abs(turn) > 6 || Math.abs(rawTurn) > 8)) alignedRef.current = false
  const aligned = alignedRef.current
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
              <b>{aligned ? '✓' : badCompass ? '⟳' : `${Math.abs(Math.round(turn))}°`}</b>
              <span>{aligned ? t('qiblaAligned') : stale ? 'Compass paused' : badCompass ? 'Wave your phone in a figure 8' : turn < 0 ? `← ${t('turnLeft')}` : `${t('turnRight')} →`}</span>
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
        {mode === 'none' ? (window.isSecureContext ? t('noCompass') : t('needHttps')) : live ? (stale ? 'Compass paused. Move your phone a little to wake it up.' : shaky ? t('calibrate') : t('qiblaHint')) : t('qiblaHint')}
      </p>
      {live && (
        <p className="faint center" style={{ fontSize: 12 }}>
          {accuracy !== null && accuracy >= 0 ? `Compass accuracy ±${Math.round(accuracy)}° · ` : ''}
          Keep away from metal, magnets and phone cases with magnets. If it drifts, wave the phone in a figure 8.
        </p>
      )}
    </div>
  )
}
