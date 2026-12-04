import { useEffect, useState } from 'react'
import { LocalNotifications } from '@capacitor/local-notifications'
import { PrayerLogCard } from '../components/PrayerLogCard'
import { toast } from '../components/ui'
import { useApp } from '../lib/app'
import { haptic } from '../lib/haptics'
import { useT } from '../lib/i18n'
import { cancelPrayerCheck, platform, snoozePrayer } from '../lib/native'
import { dayKey, fmtTime, getTimes, PRAYERS, type Prayer } from '../lib/prayer'
import { store } from '../lib/store'
import type { DayLog, Status } from '../lib/types'

const SNOOZE_KEY = 'nk.checkSnooze'
function snoozed(id: string) {
  try { const m = JSON.parse(localStorage.getItem(SNOOZE_KEY) || '{}') as Record<string, number>; return (m[id] || 0) > Date.now() } catch { return false }
}
/** Also used by Salah Lock's "I'll go and pray now", so the same question doesn't pop up twice. */
export function snooze(id: string, min: number) {
  try {
    const m = JSON.parse(localStorage.getItem(SNOOZE_KEY) || '{}') as Record<string, number>
    m[id] = Date.now() + min * 60000
    for (const k of Object.keys(m)) if (m[k] < Date.now() - 86400000) delete m[k]
    localStorage.setItem(SNOOZE_KEY, JSON.stringify(m))
  } catch { /* ignore */ }
}

/**
 * "Have you prayed?" check-in. Shows as a pop-up inside the app, and handles the
 * answer buttons on the notification that fires X minutes after each prayer starts.
 */
export function PrayerCheck() {
  const t = useT()
  const { user, place, prefs } = useApp()
  const [log, setLog] = useState<DayLog | null>(null)
  const [tick, setTick] = useState(0)
  const [forced, setForced] = useState<Prayer | null>(null)
  const now = new Date()
  const key = dayKey(now)

  useEffect(() => { const id = setInterval(() => setTick((x) => x + 1), 30000); return () => clearInterval(id) }, [])
  useEffect(() => (user ? store.watchDay(user.uid, key, setLog) : undefined), [user?.uid, key]) // eslint-disable-line react-hooks/exhaustive-deps

  // Buttons pressed on the notification (works even when the app was closed).
  useEffect(() => {
    if (platform === 'web' || !user) return
    let off: { remove: () => void } | undefined
    LocalNotifications.addListener('localNotificationActionPerformed', async (a) => {
      const extra = (a.notification.extra || {}) as { kind?: string; prayer?: Prayer; day?: string }
      if (extra.kind !== 'check' || !extra.prayer) return
      const p = extra.prayer, day = extra.day || dayKey(new Date())
      if (a.actionId === 'prayed' || a.actionId === 'jamaah' || a.actionId === 'missed') {
        await store.setStatus(user.uid, day, p, a.actionId as Status, user)
        toast(a.actionId === 'missed' ? 'May Allah make it easy. Pray it as qada 🤲' : 'Alhamdulillah 💚')
      } else if (a.actionId === 'later') {
        snooze(`${day}-${p}`, 15)
        await snoozePrayer(p, t(p), 15)
      } else setForced(p) // plain tap: open the pop-up
    }).then((h) => { off = h })
    return () => off?.remove()
  }, [user?.uid]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!user || !place || !log || prefs.checkAfterMin <= 0 || log.excused) return null

  // Find the prayer whose time has started (plus the delay) and whose window is still open.
  const times = getTimes(place, prefs, now)
  let due: Prayer | null = forced && !log[forced] ? forced : null
  if (!due) {
    for (let i = PRAYERS.length - 1; i >= 0; i--) {
      const p = PRAYERS[i]
      const start = times.times[p].getTime()
      if (now.getTime() < start) continue
      const end = p === 'fajr' ? times.sunrise.getTime() : i < 4 ? times.times[PRAYERS[i + 1]].getTime() : start + 4 * 3600000
      if (now.getTime() >= start + prefs.checkAfterMin * 60000 && now.getTime() < end && !log[p] && !snoozed(`${key}-${p}`)) due = p
      break
    }
  }
  void tick
  if (!due) return null

  const p = due
  const answer = async (s: Status) => {
    setForced(null)
    if (s === 'missed') haptic.soft(); else haptic.mark()
    cancelPrayerCheck(p, now)
    await store.setStatus(user.uid, key, p, s, user)
    toast(s === 'missed' ? 'May Allah make it easy. Pray it as qada 🤲' : 'Alhamdulillah 💚')
  }
  const later = () => { setForced(null); snooze(`${key}-${p}`, 15); snoozePrayer(p, t(p), 15); toast('We’ll remind you in 15 minutes 🕌') }
  return <PrayerLogCard ask prayer={p} time={fmtTime(times.times[p])} onPick={answer} onLater={later} onClose={later} />
}
