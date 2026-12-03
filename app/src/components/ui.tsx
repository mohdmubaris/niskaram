import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** Eight-point Islamic star (Rub el Hizb style) used across the app. */
export function Star({ className = '', size }: { className?: string; size?: number }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 100 100" fill="none" aria-hidden>
      <g stroke="currentColor" strokeWidth="4" strokeLinejoin="round">
        <rect x="21" y="21" width="58" height="58" />
        <rect x="21" y="21" width="58" height="58" transform="rotate(45 50 50)" />
      </g>
      <circle cx="50" cy="50" r="11" fill="currentColor" opacity="0.9" />
    </svg>
  )
}

export function Loader({ label }: { label?: string }) {
  return (
    <div className="loader" role="status">
      <Star className="star-spin" />
      <div className="dots"><span /><span /><span /></div>
      {label && <p className="faint">{label}</p>}
    </div>
  )
}

export function Skeleton({ h = 18, w = '100%', r }: { h?: number; w?: number | string; r?: number }) {
  return <div className="sk" style={{ height: h, width: w, borderRadius: r }} />
}

export function HomeSkeleton() {
  return (
    <div className="stack">
      <Skeleton h={22} w="55%" />
      <Skeleton h={190} r={28} />
      {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} h={72} r={18} />)}
    </div>
  )
}

export function Sheet({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  if (!open) return null
  // Portal to <body> so animated (transformed) page containers can't clip or offset the sheet.
  return createPortal(
    <>
      <div className="backdrop" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal>
        <div className="grab" />
        {children}
      </div>
    </>,
    document.body,
  )
}

let toastFn: ((m: string) => void) | null = null
export const toast = (m: string) => toastFn?.(m)
export function ToastHost() {
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => {
    let t: number
    toastFn = (m) => { setMsg(m); clearTimeout(t); t = window.setTimeout(() => setMsg(null), 2600) }
    return () => { toastFn = null }
  }, [])
  return msg ? <div className="toast" key={msg + Date.now()}>{msg}</div> : null
}

export function Confetti({ run }: { run: number }) {
  const [items, setItems] = useState<{ id: number; left: number; delay: number; ch: string; size: number }[]>([])
  useEffect(() => {
    if (!run) return
    const chars = ['⭐', '🌙', '✨', '🌿', '🌼']
    setItems(Array.from({ length: 36 }, (_, i) => ({ id: run * 100 + i, left: Math.random() * 100, delay: Math.random() * 0.8, ch: chars[i % chars.length], size: 14 + Math.random() * 16 })))
    const t = setTimeout(() => setItems([]), 3800)
    return () => clearTimeout(t)
  }, [run])
  if (!items.length) return null
  return (
    <div className="confetti" aria-hidden>
      {items.map((c) => <i key={c.id} style={{ left: `${c.left}%`, animationDelay: `${c.delay}s`, fontSize: c.size }}>{c.ch}</i>)}
    </div>
  )
}

export function Ring({ value, max, label }: { value: number; max: number; label: string }) {
  const r = 40, c = 2 * Math.PI * r
  return (
    <div className="ring">
      <svg width="92" height="92" viewBox="0 0 92 92">
        <circle className="track" cx="46" cy="46" r={r} strokeWidth="8" fill="none" />
        <circle className="bar" cx="46" cy="46" r={r} strokeWidth="8" fill="none" strokeDasharray={c} strokeDashoffset={c * (1 - value / max)} />
      </svg>
      <div className="label"><div>{value}<small>{label}</small></div></div>
    </div>
  )
}

const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
export const Icon = {
  home: () => <svg viewBox="0 0 24 24" {...P}><path d="M3 11.5 12 4l9 7.5" /><path d="M5 10v10h14V10" /><path d="M10 20v-5h4v5" /></svg>,
  chart: () => <svg viewBox="0 0 24 24" {...P}><path d="M4 20V10" /><path d="M10 20V4" /><path d="M16 20v-7" /><path d="M22 20H2" /></svg>,
  compass: () => <svg viewBox="0 0 24 24" {...P}><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5z" /></svg>,
  book: () => <svg viewBox="0 0 24 24" {...P}><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" /><path d="M4 19V5" /><path d="M9 7h6" /></svg>,
  users: () => <svg viewBox="0 0 24 24" {...P}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><circle cx="17" cy="9" r="2.5" /><path d="M17.5 14.5a5 5 0 0 1 4 5" /></svg>,
  menu: () => <svg viewBox="0 0 24 24" {...P}><circle cx="12" cy="8" r="3.5" /><path d="M5 20a7 7 0 0 1 14 0" /></svg>,
  check: () => <svg viewBox="0 0 24 24" width="18" height="18" {...P} strokeWidth={3}><path d="m5 12 5 5 9-10" /></svg>,
  x: () => <svg viewBox="0 0 24 24" width="18" height="18" {...P} strokeWidth={3}><path d="M6 6l12 12M18 6 6 18" /></svg>,
  clock: () => <svg viewBox="0 0 24 24" width="18" height="18" {...P} strokeWidth={2.5}><circle cx="12" cy="12" r="8" /><path d="M12 8v4l3 2" /></svg>,
  pin: () => <svg viewBox="0 0 24 24" width="16" height="16" {...P}><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></svg>,
  bell: () => <svg viewBox="0 0 24 24" width="20" height="20" {...P}><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z" /><path d="M10 21h4" /></svg>,
  heart: () => <svg viewBox="0 0 24 24" width="20" height="20" {...P}><path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z" /></svg>,
  lock: () => <svg viewBox="0 0 24 24" width="20" height="20" {...P}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>,
  google: () => <svg viewBox="0 0 24 24" width="20" height="20"><path fill="#4285F4" d="M22.5 12.2c0-.8-.1-1.4-.2-2H12v3.9h5.9a5 5 0 0 1-2.2 3.3v2.7h3.5c2.1-1.9 3.3-4.7 3.3-7.9z" /><path fill="#34A853" d="M12 23c3 0 5.4-1 7.2-2.7l-3.5-2.7c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.2v2.8A11 11 0 0 0 12 23z" /><path fill="#FBBC05" d="M5.8 14.2a6.6 6.6 0 0 1 0-4.3V7.1H2.2a11 11 0 0 0 0 9.9z" /><path fill="#EA4335" d="M12 5.4c1.6 0 3 .6 4.2 1.6l3.1-3.1A11 11 0 0 0 2.2 7.1l3.6 2.8C6.7 7.3 9.1 5.4 12 5.4z" /></svg>,
  apple: () => <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M16.4 12.6c0-2.6 2.1-3.8 2.2-3.9a4.8 4.8 0 0 0-3.8-2c-1.6-.2-3.1.9-3.9.9s-2-.9-3.4-.9a5 5 0 0 0-4.2 2.6c-1.8 3.1-.5 7.7 1.3 10.2.8 1.2 1.8 2.6 3.1 2.5 1.3-.1 1.7-.8 3.2-.8s1.9.8 3.2.8c1.3 0 2.2-1.2 3-2.4a10 10 0 0 0 1.4-2.8c-.1 0-2.6-1-2.6-4.2zM13.9 5c.7-.8 1.2-2 1-3.1-1 0-2.2.7-2.9 1.5-.6.7-1.2 1.9-1 3 1.1.1 2.2-.6 2.9-1.4z" /></svg>,
}

export const PRAYER_EMOJI: Record<string, string> = { fajr: '🌄', dhuhr: '☀️', asr: '🌤️', maghrib: '🌇', isha: '🌙' }
