import { useEffect } from 'react'
import { useApp } from './app'
import { platform } from './native'
import { store } from './store'

function detect() {
  const ua = navigator.userAgent
  const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iOS'
    : /Windows/i.test(ua) ? 'Windows' : /Mac OS X|Macintosh/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : 'Other'
  const desktop = /Electron/i.test(ua)
  const kind = platform !== 'web' ? 'App' : desktop ? 'Desktop app' : 'Website'
  return { os, kind, platform: desktop ? 'desktop' : platform }
}

/** Sends a small heartbeat (every 2 minutes while the app is open) for the owner's analytics. */
export function usePresence() {
  const { user, place, prefs } = useApp()
  useEffect(() => {
    if (!user) return
    const beat = () => {
      if (document.visibilityState === 'hidden') return
      store.touchPresence({
        uid: user.uid, lastSeen: Date.now(), ...detect(),
        country: place?.country || '', countryCode: place?.countryCode || '', city: place?.city || '',
        lang: prefs.lang, version: __APP_VERSION__,
      }).catch(() => {})
    }
    beat()
    const id = setInterval(beat, 120000)
    document.addEventListener('visibilitychange', beat)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', beat) }
  }, [user?.uid, place?.countryCode, place?.city, prefs.lang]) // eslint-disable-line react-hooks/exhaustive-deps
}
