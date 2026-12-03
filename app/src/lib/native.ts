import { Capacitor, registerPlugin } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { Preferences } from '@capacitor/preferences'
import { getTimes, PRAYERS, type Place, type PrayerSettings } from './prayer'
import { translate, type Lang } from './i18n'
import { AYAHS } from '../data/duas'

/** Our own small Android plugin (see android/app/src/main/java/.../NiskaramNativePlugin.kt). */
interface NiskaramNative {
  updateWidget(): Promise<void>
  hasUsageAccess(): Promise<{ granted: boolean }>
  openUsageAccessSettings(): Promise<void>
  startLock(o: { until: number; reason: string }): Promise<void>
  stopLock(): Promise<void>
}
export const Native = registerPlugin<NiskaramNative>('NiskaramNative')
export const platform = Capacitor.getPlatform() // 'web' | 'android' | 'ios'

export async function notificationPermission(): Promise<boolean> {
  try {
    const s = await LocalNotifications.checkPermissions()
    return s.display === 'granted'
  } catch { return false }
}

export async function requestNotifications(): Promise<boolean> {
  try {
    const s = await LocalNotifications.requestPermissions()
    return s.display === 'granted'
  } catch {
    if ('Notification' in window) return (await Notification.requestPermission()) === 'granted'
    return false
  }
}

/** Schedules the next 3 days of prayer reminders (before + at adhan). Re-run on every app open. */
export async function schedulePrayerNotifications(place: Place, s: PrayerSettings, lang: Lang, beforeMin: number) {
  if (!(await notificationPermission())) return
  try {
    const pending = await LocalNotifications.getPending()
    if (pending.notifications.length) await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) })
    const list: { id: number; title: string; body: string; schedule: { at: Date; allowWhileIdle: boolean } }[] = []
    const now = Date.now()
    for (let d = 0; d < 3; d++) {
      const date = new Date(); date.setDate(date.getDate() + d)
      const t = getTimes(place, s, date)
      PRAYERS.forEach((p, i) => {
        const at = t.times[p]
        const name = translate(lang, p)
        if (beforeMin > 0) {
          const pre = new Date(at.getTime() - beforeMin * 60000)
          if (pre.getTime() > now) list.push({ id: d * 100 + i * 2 + 1, title: `${name} in ${beforeMin} min`, body: 'Prepare for salah. Make wudu 🤲', schedule: { at: pre, allowWhileIdle: true } })
        }
        if (at.getTime() > now) list.push({ id: d * 100 + i * 2 + 2, title: `It's time for ${name}`, body: 'Hayya ‘ala-s-salah. Come to prayer 🕌', schedule: { at, allowWhileIdle: true } })
      })
    }
    await LocalNotifications.schedule({ notifications: list })
  } catch (e) {
    console.warn('notifications', e)
  }
}

/** Data for the home-screen widget (Android reads it from SharedPreferences). */
export async function pushWidgetData(place: Place, s: PrayerSettings, lang: Lang, done: number) {
  if (platform === 'web') return
  const t = getTimes(place, s)
  const day = Math.floor(Date.now() / 86400000)
  const ayah = AYAHS[day % AYAHS.length]
  const data = {
    city: place.city || '',
    times: PRAYERS.map((p) => ({ key: p, name: translate(lang, p), at: t.times[p].getTime() })),
    done,
    ayah: ayah.meaning,
    ayahRef: ayah.ref,
    updated: Date.now(),
  }
  await Preferences.set({ key: 'widget', value: JSON.stringify(data) })
  if (platform === 'android') { try { await Native.updateWidget() } catch { /* plugin missing in older build */ } }
}
