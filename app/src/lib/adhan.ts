import { useEffect } from 'react'
import { Capacitor } from '@capacitor/core'
import { dayKey, getTimes, PRAYERS, type Place, type PrayerSettings } from './prayer'

/** The 30-second adhan clip (29.5 s: iOS plays notification sounds of up to 30 s) (public/adhan.wav; the same file is the phone notification sound). */
const SRC = './adhan.wav'
const LENGTH_MS = 29500
let current: HTMLAudioElement | null = null
let stopTimer: number | undefined
let hushedAt = 0

function stop() {
  if (stopTimer) window.clearTimeout(stopTimer)
  if (current) { current.pause(); current = null }
}

function play() {
  stop()
  const a = new Audio(SRC)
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

/** More → ▶: listen to the adhan (tap again to stop). */
export function previewAdhan() {
  if (current) stop()
  else if (Date.now() - hushedAt > 600) setTimeout(play, 0) // after this tap, so the tap doesn't silence it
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
