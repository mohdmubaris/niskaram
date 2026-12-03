import { useEffect, useRef, useState } from 'react'
import type { Profile } from '../lib/types'
import { Av } from './Avatar'
import { useApp } from '../lib/app'
import { nextPrayer } from '../lib/prayer'

const NAMES: Record<string, string> = { fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' }
/** Warm, one-tap messages first (dua for you, join me, Fajr relay), then gentle reminders. */
function usePresets() {
  const { place, prefs } = useApp()
  if (!place) return ['🤲 I just made dua for you', '🕌 Praying now, join me?', '🌅 Fajr relay: it’s time for Fajr, wake up 🤍', 'Time for salah 🤲', 'Proud of you, MashaAllah ⭐']
  const np = nextPrayer(place, prefs)
  const cur = np.current ? NAMES[np.current] : NAMES[np.next]
  return [
    '🤲 I just made dua for you',
    `🕌 Praying ${cur} now, join me?`,
    '🌅 Fajr relay: it’s time for Fajr, wake up 🤍',
    `Don’t miss ${NAMES[np.next]} 🤲`,
    'Let’s pray together 🕌',
    'Proud of you, MashaAllah ⭐',
  ]
}
const MAX_SEC = 20
const MAX_CHARS = 200

const pickMime = () => {
  if (typeof MediaRecorder === 'undefined') return ''
  return ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'].find((m) => MediaRecorder.isTypeSupported?.(m)) || ''
}
const canRecord = () => typeof window !== 'undefined' && window.isSecureContext && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined'
const toDataUrl = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = rej; r.readAsDataURL(b) })

/** Small play/pause voice-note player with a progress bar. */
export function VoiceNote({ src, sec }: { src: string; sec?: number }) {
  const ref = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const [pos, setPos] = useState(0)
  const [dur, setDur] = useState(sec || 0)
  useEffect(() => {
    const a = new Audio(src)
    ref.current = a
    a.onloadedmetadata = () => { if (Number.isFinite(a.duration)) setDur(a.duration) }
    a.ontimeupdate = () => setPos(a.currentTime)
    a.onended = () => { setPlaying(false); setPos(0) }
    return () => { a.pause(); ref.current = null }
  }, [src])
  const toggle = () => {
    const a = ref.current
    if (!a) return
    if (playing) { a.pause(); setPlaying(false) } else { a.play().then(() => setPlaying(true)).catch(() => setPlaying(false)) }
  }
  const total = dur || sec || 1
  return (
    <button type="button" className={`voice ${playing ? 'playing' : ''}`} onClick={toggle} aria-label={playing ? 'Pause voice note' : 'Play voice note'}>
      <span className="v-btn">{playing ? '❚❚' : '▶'}</span>
      <span className="v-wave">{Array.from({ length: 18 }, (_, i) => <i key={i} className={i / 18 <= pos / total ? 'on' : ''} style={{ height: `${30 + ((i * 37) % 70)}%` }} />)}</span>
      <span className="v-time">🎤 {Math.round(playing ? pos : total)}s</span>
    </button>
  )
}

/** Write a kind reminder: pick a ready message or type your own, and optionally add a voice note. */
export function NudgeComposer({ to, onSend, initial = '' }: { to: Profile; onSend: (text: string, audio?: string, audioSec?: number) => Promise<void>; initial?: string }) {
  const presets = usePresets()
  const [text, setText] = useState(initial)
  const [audio, setAudio] = useState<{ url: string; sec: number } | null>(null)
  const [rec, setRec] = useState<{ start: number } | null>(null)
  const [now, setNow] = useState(0)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const mr = useRef<MediaRecorder | null>(null)

  useEffect(() => {
    if (!rec) return
    const id = setInterval(() => {
      const t = Date.now()
      setNow(t)
      if (t - rec.start >= MAX_SEC * 1000) mr.current?.stop()
    }, 200)
    return () => clearInterval(id)
  }, [rec])
  useEffect(() => () => { mr.current?.stream.getTracks().forEach((t) => t.stop()) }, [])

  const start = async () => {
    setErr('')
    if (!canRecord()) { setErr('Voice notes work in the installed app (or a secure https link).'); return }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      const mime = pickMime()
      const r = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 24000 })
      const chunks: Blob[] = []
      const startedAt = Date.now()
      r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) }
      r.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        setRec(null)
        const blob = new Blob(chunks, { type: r.mimeType || mime || 'audio/webm' })
        const sec = Math.max(1, Math.round((Date.now() - startedAt) / 1000))
        if (blob.size > 600_000) { setErr('That voice note is too long. Keep it under 20 seconds.'); return }
        setAudio({ url: await toDataUrl(blob), sec })
      }
      mr.current = r
      r.start()
      setRec({ start: startedAt }); setNow(startedAt)
      navigator.vibrate?.(20)
    } catch {
      setErr('Microphone permission is needed to record a voice note.')
    }
  }
  const stop = () => mr.current?.state === 'recording' && mr.current.stop()

  const send = async () => {
    setBusy(true)
    try { await onSend(text.trim(), audio?.url, audio?.sec) } finally { setBusy(false) }
  }
  const left = rec ? Math.max(0, MAX_SEC - Math.floor((now - rec.start) / 1000)) : MAX_SEC

  return (
    <div className="stack composer">
      <div className="row" style={{ gap: 12 }}>
        <div className="avatar"><Av p={to} /></div>
        <div><h2>Remind {to.name.split(' ')[0]}</h2><p className="faint">A kind word goes a long way 🤍</p></div>
      </div>

      <div className="preset-chips">
        {presets.map((p) => <button key={p} type="button" className={`pchip-btn ${text === p ? 'on' : ''}`} onClick={() => setText(p)}>{p}</button>)}
      </div>

      <div className="field">
        <textarea className="input" rows={3} maxLength={MAX_CHARS} placeholder="Or write your own message…" value={text} onChange={(e) => setText(e.target.value)} />
        <span className="faint" style={{ fontSize: 11, textAlign: 'end' }}>{text.length}/{MAX_CHARS}</span>
      </div>

      {audio ? (
        <div className="row" style={{ gap: 8 }}>
          <div className="grow"><VoiceNote src={audio.url} sec={audio.sec} /></div>
          <button type="button" className="icon-btn" aria-label="Delete voice note" onClick={() => setAudio(null)}>🗑️</button>
        </div>
      ) : rec ? (
        <button type="button" className="rec-btn recording" onClick={stop}>
          <span className="rec-dot" /> Recording… tap to stop <b>{left}s</b>
        </button>
      ) : (
        <button type="button" className="rec-btn" onClick={start}>🎤 Add a voice note <small>(up to {MAX_SEC}s)</small></button>
      )}
      {err && <p className="error" style={{ fontSize: 13 }}>{err}</p>}

      <button className="btn accent" disabled={busy || !!rec || (!text.trim() && !audio)} onClick={send}>
        {busy ? 'Sending…' : `Send to ${to.name.split(' ')[0]} 💌`}
      </button>
    </div>
  )
}
