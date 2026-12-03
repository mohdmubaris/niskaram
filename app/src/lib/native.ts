import { Capacitor, registerPlugin } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { Preferences } from '@capacitor/preferences'
import { dayKey, getTimes, PRAYERS, type Place, type Prayer, type PrayerSettings } from './prayer'
import type { DayLog } from './types'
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

/** Gentle reminders shown with the "Have you prayed?" check-in (pop-up and notification). */
export const NUDGES = [
  'Allah is always watching over you. It only takes a few minutes 🤍',
  '“Indeed, prayer has been decreed upon the believers at fixed times.” (An-Nisa 4:103)',
  '“Seek help through patience and prayer.” (Al-Baqarah 2:153)',
  '“Establish prayer for My remembrance.” (Ta-Ha 20:14)',
  '“He is with you wherever you are.” (Al-Hadid 57:4)',
  'A few minutes with Allah can bring peace to your whole day 🌿',
  '“Indeed, prayer keeps one away from immorality and wrongdoing.” (Al-Ankabut 29:45)',
]
export const nudgeFor = (seed: number) => NUDGES[Math.abs(seed) % NUDGES.length]

export const CHECKIN_TYPE = 'PRAYER_CHECKIN'
const CHANNEL = 'prayer-alerts'
let setupDone = false

/**
 * One-time setup: a high-importance Android channel (so alerts pop up as banners over other
 * apps and on the lock screen) and the action buttons shown on check-in notifications.
 */
export async function setupNotifications() {
  if (setupDone || platform === 'web') return
  setupDone = true
  try {
    if (platform === 'android') {
      await LocalNotifications.createChannel({ id: CHANNEL, name: 'Prayer alerts', description: 'Adhan, reminders and “Have you prayed?” check-ins', importance: 5, visibility: 1, vibration: true, lights: true, lightColor: '#22a56c' })
    }
    await LocalNotifications.registerActionTypes({
      types: [{
        id: CHECKIN_TYPE,
        actions: [
          { id: 'jamaah', title: '🕌 Yes, in jamaah' },
          { id: 'prayed', title: '✅ Yes, I prayed' },
          { id: 'snooze', title: '⏰ Not yet, remind me in 10 min' },
        ],
      }, {
        // Family reminders sent by push (iPhone shows these buttons on the notification).
        id: 'NUDGE',
        actions: [
          { id: 'going', title: '🕌 Going now' },
          { id: 'done', title: '✅ Already prayed' },
          { id: 'later', title: '⏰ In a little while' },
        ],
      }],
    })
  } catch (e) { console.warn('notification setup', e) }
}

/** Asks again in 10 minutes (from the notification's "Not yet" button). */
export async function snoozeCheckin(prayer: Prayer, day: string, lang: Lang) {
  try {
    await LocalNotifications.schedule({ notifications: [{
      id: 900 + PRAYERS.indexOf(prayer),
      title: `${translate(lang, 'didYouPray')} ${translate(lang, prayer)}?`,
      body: nudgeFor(Date.now() / 60000),
      schedule: { at: new Date(Date.now() + 10 * 60000), allowWhileIdle: true },
      actionTypeId: CHECKIN_TYPE, extra: { prayer, day }, channelId: CHANNEL,
    }] })
  } catch (e) { console.warn('snooze', e) }
}

/**
 * Schedules the next 3 days of prayer notifications: a reminder before adhan, one at adhan, and a
 * "Have you prayed?" check-in some minutes after (skipped for prayers already marked today).
 * Re-run on every app open and whenever today's log changes.
 */
export async function schedulePrayerNotifications(place: Place, s: PrayerSettings, lang: Lang, beforeMin: number, checkinMin = 0, today: DayLog = {}) {
  if (!(await notificationPermission())) return
  await setupNotifications()
  try {
    const pending = await LocalNotifications.getPending()
    // Keep a pending snooze (ids 900+); replace everything else.
    const old = pending.notifications.filter((n) => n.id < 900)
    if (old.length) await LocalNotifications.cancel({ notifications: old.map((n) => ({ id: n.id })) })
    const list: Parameters<typeof LocalNotifications.schedule>[0]['notifications'] = []
    const now = Date.now()
    const channelId = platform === 'android' ? CHANNEL : undefined
    for (let d = 0; d < 3; d++) {
      const date = new Date(); date.setDate(date.getDate() + d)
      const day = dayKey(date)
      const t = getTimes(place, s, date)
      PRAYERS.forEach((p, i) => {
        const at = t.times[p]
        const name = translate(lang, p)
        if (beforeMin > 0) {
          const pre = new Date(at.getTime() - beforeMin * 60000)
          if (pre.getTime() > now) list.push({ id: d * 100 + i * 2 + 1, title: `${name} in ${beforeMin} min`, body: 'Prepare for salah. Make wudu 🤲', schedule: { at: pre, allowWhileIdle: true }, channelId })
        }
        if (at.getTime() > now) list.push({ id: d * 100 + i * 2 + 2, title: `It's time for ${name}`, body: 'Hayya ‘ala-s-salah. Come to prayer 🕌', schedule: { at, allowWhileIdle: true }, channelId })
        if (checkinMin > 0 && !(d === 0 && today[p])) {
          const ask = new Date(at.getTime() + checkinMin * 60000)
          if (ask.getTime() > now) list.push({
            id: d * 100 + 50 + i,
            title: `${translate(lang, 'didYouPray')} ${name}? 🤲`,
            body: nudgeFor(d * 5 + i),
            schedule: { at: ask, allowWhileIdle: true },
            actionTypeId: CHECKIN_TYPE, extra: { prayer: p, day }, channelId,
          })
        }
      })
    }
    await LocalNotifications.schedule({ notifications: list })
  } catch (e) {
    console.warn('notifications', e)
  }
}

/** Cancels today's pending check-in for a prayer once it has been marked. */
export async function cancelCheckin(prayer: Prayer) {
  if (platform === 'web') return
  try { await LocalNotifications.cancel({ notifications: [{ id: 50 + PRAYERS.indexOf(prayer) }, { id: 900 + PRAYERS.indexOf(prayer) }] }) } catch { /* ignore */ }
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
