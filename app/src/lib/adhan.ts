import { useEffect } from 'react'
import { Capacitor } from '@capacitor/core'
import { dayKey, getTimes, PRAYERS, type Place, type PrayerSettings } from './prayer'

/**
 * The adhan voices: 30-second clips (29.5 s: iOS plays notification sounds of up to 30 s).
 * public/<file>, and the same file is the phone notification sound (ios/App/App, android res/raw).
 * Recordings from Wikimedia Commons (free licences; credits on More → Notifications).
 */
export type AdhanVoice = 'classic' | 'makkah' | 'fakhri' | 'gentle'
export const ADHAN_VOICES: { id: AdhanVoice; label: string; hint: string; file: string; credit: string }[] = [
  { id: 'classic', label: 'Classic', hint: 'Calm and clear', file: 'adhan.wav', credit: '“Beautiful adhan”, Adam-synagda, CC0' },
  { id: 'makkah', label: 'Makkah', hint: 'Recorded at Masjid al-Haram', file: 'adhan_makkah.wav', credit: '“Adhan, Great Mosque of Mecca, Jan 21, 2013”, CC BY 3.0' },
  { id: 'fakhri', label: 'Sabah Fakhri', hint: 'Syrian maqam style', file: 'adhan_fakhri.wav', credit: '“Call to prayer” by Sabah Fakhri, public domain' },
  { id: 'gentle', label: 'Gentle', hint: 'Soft, a single voice', file: 'adhan_gentle.wav', credit: '“Adhan”, Aishatu98, CC0' },
]
/** The chosen voice's sound file (read from the saved settings, so the desktop widget follows too). */
export function adhanFile(voice?: string) {
  let v = voice
  if (!v) { try { v = JSON.parse(localStorage.getItem('nk.prefs') || '{}').adhanVoice } catch { /* default */ } }
  return (ADHAN_VOICES.find((x) => x.id === v) || ADHAN_VOICES[0]).file
}
const LENGTH_MS = 29500
let current: HTMLAudioElement | null = null
let stopTimer: number | undefined
let hushedAt = 0

function stop() {
  if (stopTimer) window.clearTimeout(stopTimer)
  if (current) { current.pause(); current = null }
}

function play(voice?: string) {
  stop()
  const a = new Audio(`./${adhanFile(voice)}`)
  a.volume = 1
  current = a
  a.play().catch(() => { current = null })
  // like the phone: any key (Esc, media/volume keys on a keyboard) or a tap on the page silences it
  const hush = () => { hushedAt = Date.now(); stop(); window.removeEventListener('keydown', hush); window.removeEventListener('pointerdown', hush) }
  window.addEventListener('keydown', hush); window.addEventListener('pointerdown', hush)
  // fade out over the last 2 seconds, then stop at the end
  stopTimer = window.setTimeout(() => {
    const step = window.setInterval(() => {
      if (!current) { window.clearInterval(step); return }
      current.volume = Math.max(0, current.volume - 0.1)
      if (current.volume <= 0.01) { window.clearInterval(step); stop() }
    }, 200)
  }, LENGTH_MS - 2000)
}

let previewing: string | undefined
/** More → ▶: listen to the adhan (tap again to stop; tapping another voice switches to it). */
export function previewAdhan(voice?: string) {
  const same = previewing === voice
  if (current) { stop(); if (same) return }
  previewing = voice
  if (Date.now() - hushedAt > 600 || !same) setTimeout(() => play(voice), 0) // after this tap, so the tap doesn't silence it
}

/**
 * Website and Windows/Mac app: play the adhan at each prayer time while SalahMate is open
 * (in the desktop app the tray's prayer widget keeps it running). Phones don't need this:
 * there the adhan is the prayer-time notification sound, which plays even when the app is closed.
 */
export function useAdhanAtPrayerTimes(place: Place | null, settings: PrayerSettings | null, on: boolean) {
  useEffect(() => {
    if (!place || !settings || !on || Capacitor.isNativePlatform()) return
    const check = () => {
      const now = Date.now()
      const t = getTimes(place, settings, new Date())
      for (const p of PRAYERS) {
        const at = t.times[p].getTime()
        if (now >= at && now - at < 60000) {
          // one window plays it, even if the app and the widget are both open
          const key = `nk.adhan.${dayKey()}:${p}`
          if (localStorage.getItem(key)) return
          localStorage.setItem(key, String(now))
          play()
          const name = p.charAt(0).toUpperCase() + p.slice(1)
          window.dispatchEvent(new CustomEvent('nk-inbox', { detail: { kind: 'prayer', title: `🕌 It’s ${name} time`, body: 'Allahu Akbar. Come to prayer, come to success.', link: '/' } }))
          return
        }
      }
    }
    check()
    const id = window.setInterval(check, 5000)
    return () => window.clearInterval(id)
  }, [place?.lat, place?.lng, settings?.method, settings?.madhab, on]) // eslint-disable-line react-hooks/exhaustive-deps
}
