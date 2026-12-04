import { useEffect, useMemo, useState } from 'react'
import { PRAYER_EMOJI } from '../components/ui'
import { cachedPlace } from '../lib/location'
import { fmtTime, getTimes, nextPrayer, PRAYERS, type PrayerSettings } from '../lib/prayer'
import { useAdhanAtPrayerTimes } from '../lib/adhan'

const NAME: Record<string, string> = { fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' }

/**
 * Desktop widget: a small always-on-top window (opened from the tray) with the live countdown
 * and today's times. Reads the same saved city and settings as the main window.
 */
export function MiniWidget() {
  const [now, setNow] = useState(() => new Date())
  const [tick, setTick] = useState(0)
  useEffect(() => { const id = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(id) }, [])
  // Pick up a new city / method chosen in the main window.
  useEffect(() => { const on = () => setTick((t) => t + 1); window.addEventListener('storage', on); return () => window.removeEventListener('storage', on) }, [])
  const place = useMemo(() => cachedPlace(), [tick])
  const settings = useMemo<PrayerSettings>(() => {
    const p = JSON.parse(localStorage.getItem('nk.prefs') || '{}')
    return { method: p.method || 'auto', madhab: p.madhab || 'auto' } as PrayerSettings
  }, [tick])
  useEffect(() => { document.documentElement.classList.add('mini-doc') }, [])
  // The desktop widget stays open in the background, so it plays the adhan at prayer times.
  const adhanOn = useMemo(() => JSON.parse(localStorage.getItem('nk.prefs') || '{}').adhanOn !== false, [tick])
  useAdhanAtPrayerTimes(place, settings, adhanOn)

  if (!place) return <div className="mini"><b>SalahMate</b><p>Open the app once to set your city.</p></div>
  const times = getTimes(place, settings, now)
  const np = nextPrayer(place, settings, now)
  const left = Math.max(0, Math.floor((np.at.getTime() - now.getTime()) / 1000))
  const h = Math.floor(left / 3600), m = Math.floor((left % 3600) / 60), s = left % 60
  return (
    <div className="mini">
      <div className="mini-drag">
        <span className="mini-label"><i /> NEXT · {place.city || 'Prayer'}</span>
        <button className="mini-x" aria-label="Close widget" onClick={() => window.close()}>×</button>
      </div>
      <b className="mini-name">{PRAYER_EMOJI[np.next]} {NAME[np.next]} <em>{fmtTime(np.at)}</em></b>
      <div className="mini-cd">{h > 0 && <><b>{h}</b>h </>}<b>{String(m).padStart(2, '0')}</b>m <b>{String(s).padStart(2, '0')}</b>s</div>
      <div className="mini-rows">
        {PRAYERS.map((p) => (
          <span key={p} className={`${p === np.next ? 'on' : ''} ${times.times[p] < now ? 'past' : ''}`}>{NAME[p]}<em>{fmtTime(times.times[p])}</em></span>
        ))}
      </div>
    </div>
  )
}
