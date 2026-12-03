import { useEffect, useRef, useState } from 'react'
import { play } from '../lib/sound'

const MAX_SEC = 20

function blobToDataUrl(b: Blob) {
  return new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(b) })
}

/**
 * Quick reminders, a custom message, and an optional voice note (up to 20 s).
 * The voice note is kept small (low bitrate) and sent inside the reminder itself.
 */
export function NudgeComposer({ name, quick, onSend }: { name: string; quick: string[]; onSend: (text: string, voice?: string) => Promise<void> }) {
  const [text, setText] = useState('')
  const [voice, setVoice] = useState<string | null>(null)
  const [rec, setRec] = useState<MediaRecorder | null>(null)
  const [sec, setSec] = useState(0)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const chunks = useRef<Blob[]>([])
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => () => { window.clearInterval(timer.current); rec?.stream.getTracks().forEach((t) => t.stop()) }, [rec])

  const start = async () => {
    setErr('')
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { setErr('Voice notes are not supported on this device.'); return }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported?.(t))
      const r = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 24000 })
      chunks.current = []
      r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data) }
      r.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        window.clearInterval(timer.current)
        const blob = new Blob(chunks.current, { type: r.mimeType || type || 'audio/webm' })
        if (blob.size > 700_000) { setErr('That voice note is too long. Try a shorter one.'); setRec(null); return }
        setVoice(await blobToDataUrl(blob)); setRec(null)
      }
      r.start(250)
      setRec(r); setSec(0); play('tap')
      const t0 = Date.now()
      timer.current = window.setInterval(() => {
        const s = Math.floor((Date.now() - t0) / 1000)
        setSec(s)
        if (s >= MAX_SEC && r.state === 'recording') r.stop()
      }, 250)
    } catch {
      setErr('Please allow the microphone to record a voice note.')
    }
  }
  const stop = () => { if (rec && rec.state === 'recording') rec.stop() }

  const send = async (t: string, v?: string) => {
    setBusy(true)
    try { await onSend(t, v); play('send') } catch { setErr('Could not send. Check your internet and try again.') }
    setBusy(false)
  }

  return (
    <div className="stack">
      <h2>Remind {name}</h2>
      <div className="nc-quick">
        {quick.map((q) => <button key={q} className="option" disabled={busy} onClick={() => send(q)}>{q}</button>)}
      </div>

      <div className="nc-box">
        <textarea className="input" rows={2} maxLength={200} placeholder={`Write your own message to ${name}…`} value={text} onChange={(e) => setText(e.target.value)} />
        <div className="nc-voice">
          {rec ? (
            <button className="nc-rec on" onClick={stop}><span className="nc-dot" /> {sec}s / {MAX_SEC}s · Tap to stop</button>
          ) : voice ? (
            <div className="row" style={{ gap: 8, width: '100%' }}>
              <audio src={voice} controls className="grow" style={{ height: 36, minWidth: 0 }} />
              <button className="icon-btn" aria-label="Delete voice note" onClick={() => setVoice(null)}>✕</button>
            </div>
          ) : (
            <button className="nc-rec" onClick={start}>🎤 Record a voice note</button>
          )}
        </div>
        {err && <p className="faint" style={{ color: 'var(--danger)', fontSize: 13 }}>{err}</p>}
        <button className="btn" disabled={busy || !!rec || (!text.trim() && !voice)} onClick={() => send(text.trim() || '🎤 Voice note', voice || undefined)}>
          {busy ? 'Sending…' : 'Send reminder 💌'}
        </button>
      </div>
    </div>
  )
}
