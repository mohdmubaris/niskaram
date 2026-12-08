import { Capacitor, registerPlugin } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { Preferences } from '@capacitor/preferences'
import { dayKey, getTimes, hijriDate, PRAYERS, qiblaDirection, type Place, type Prayer, type PrayerSettings } from './prayer'
import { translate, type Lang } from './i18n'
import { ayahForToday } from '../data/duas'
import { CHECK_QUOTES, MORNING_MESSAGES, pickForDay, SHUKR_MESSAGES } from '../data/shukr'
import type { AppInfo, DayLog } from './types'
import type { Weather } from './weather'
import { APP_NAME } from './brand'
import type { WidgetTheme } from './widgetTheme'
import { ADHAN_VOICES, adhanFile } from './adhan'

export interface LockRules {
  enabled: boolean
  blocked: string[]
  manualUntil: number
  unlockUntil: number
  windows: { start: number; end: number; key: string }[]
  done: string[]
  reason: string
}

/** Our own Android plugin (android/app/src/main/java/app/niskaram/NiskaramNativePlugin.java). */
interface NativeApi {
  updateWidget(): Promise<void>
  permissions(): Promise<{ usage: boolean; overlay: boolean }>
  openUsageAccessSettings(): Promise<void>
  openOverlaySettings(): Promise<void>
  installedApps(): Promise<{ apps: AppInfo[] }>
  setRules(r: LockRules): Promise<void>
  /** the person's own Salah Lock: same shape, kept apart from the parent's rules */
  setSelfRules(r: LockRules & { body?: string; windows: { start: number; end: number; key: string; title?: string }[] }): Promise<void>
  takePushAction(): Promise<{ action?: PushAction }>
  addListener(ev: 'pushAction', cb: () => void): Promise<{ remove: () => void }>
}
export interface PushAction { action: string; kind: string; fid: string; id: string; at: number }
export const Native = registerPlugin<NativeApi>('NiskaramNative')
export const platform = Capacitor.getPlatform() // 'web' | 'android' | 'ios'
/**
 * iPhone only: Apple Screen Time (FamilyControls). Apps are chosen with Apple's own picker on
 * this phone; locking applies Apple's shield screen during prayer windows, even when SalahMate is closed.
 * Needs Apple's Family Controls permission (works in App Store / TestFlight builds, not sideloaded ones).
 */
export interface ScreenTimeStatus { available: boolean; status: 'approved' | 'denied' | 'notDetermined' | 'unavailable'; apps: number; categories: number; sites: number; error?: string; buttons?: boolean }
/** scope 'self' = the person's own Salah Lock apps; otherwise the apps a parent locks */
type Scope = { scope?: 'self' }
export interface SelfLockConfig {
  on: boolean
  /** start / end in minutes after midnight, repeated daily */
  windows: { key: string; name: string; start: number; end: number }[]
  done: string[]
  excusedDay: string
  emergencyMin: number
  emergencyPerDay: number
}
/** locked = the prayer key whose lock is on now ('' = apps open) */
export interface SelfLockState { locked: string; emergencyUntil: number; emergencyLeft: number; buttons?: boolean }
export const ScreenTime = registerPlugin<{
  status(o?: Scope): Promise<ScreenTimeStatus>
  authorize(o: { child: boolean } & Scope): Promise<ScreenTimeStatus>
  pickApps(o?: Scope): Promise<ScreenTimeStatus & { saved: boolean }>
  setRules(r: LockRules): Promise<void>
  /** native sheet listing the chosen apps with their icons; change = the person tapped Change */
  showApps(o?: Scope & { canChange?: boolean }): Promise<{ change: boolean }>
  setSelfLock(c: SelfLockConfig): Promise<SelfLockState>
  selfEmergency(o: { minutes: number }): Promise<SelfLockState & { ok: boolean }>
  selfState(): Promise<SelfLockState>
}>('ScreenTime')

/** iPhone only: hands widget data to the home-screen / lock-screen widgets (App Group). */
const WidgetBridge = registerPlugin<{
  setData(o: { json: string }): Promise<void>
  takeMarks(): Promise<{ marks: { day: string; key: string }[] }>
  liveTokens(): Promise<{ start?: string; supported?: boolean }>
}>('WidgetBridge')

/** Dynamic Island settings (More → Notifications). lead: minutes before the prayer, −1 = always. */
export interface LiveOpts { on: boolean; lead: number; prayers: string[] }
const LIVE_URL = 'https://asia-south1-niskaram-78425.cloudfunctions.net/liveToken'

function randomId(bytes: number) {
  const a = crypto.getRandomValues(new Uint8Array(bytes))
  return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
/** This iPhone's id and secret for the island schedule (the native side uses them to report its tokens). */
function liveDevice() {
  let id = localStorage.getItem('nk.live.id'), key = localStorage.getItem('nk.live.key')
  if (!id || !key) { id = randomId(18); key = randomId(24); localStorage.setItem('nk.live.id', id); localStorage.setItem('nk.live.key', key) }
  return { id, key }
}

/**
 * iPhone: tells the server when to start the Dynamic Island while the app is closed
 * (iOS 17.2+ "push to start"). Turning the island off removes the schedule.
 */
export async function syncLiveSchedule(uid: string, place: Place, s: PrayerSettings, lang: Lang, log: DayLog, opts: LiveOpts,
  save: (id: string, data: Record<string, unknown> | null) => Promise<void>) {
  if (platform !== 'ios') return
  const { id, key } = liveDevice()
  if (!opts.on) { await save(id, null).catch(() => {}); return }
  let start = ''
  try {
    let t = await WidgetBridge.liveTokens()
    if (t.supported === false) return // iOS 16: the island only starts while the app is open
    // iOS hands out the token a moment after launch
    if (!t.start) { await new Promise((r) => setTimeout(r, 4000)); t = await WidgetBridge.liveTokens() }
    start = t.start || ''
  } catch { return }
  const fcm = localStorage.getItem('nk.fcm') || ''
  const now = Date.now()
  const slots = [0, 1, 2].flatMap((i) => {
    const d = new Date(); d.setDate(d.getDate() + i); d.setHours(12, 0, 0, 0)
    const t = getTimes(place, s, d)
    const day = dayKey(d)
    return PRAYERS.map((p) => ({
      key: p, name: translate(lang, p), at: t.times[p].getTime(), day,
      done: i === 0 && !!log[p as Prayer] && log[p as Prayer] !== 'missed',
      on: opts.prayers.includes(p),
    }))
  })
  const lead = opts.lead
  const startOf = (i: number) => lead >= 0 ? slots[i].at - lead * 60000 : i > 0 ? slots[i - 1].at + 45 * 60000 : slots[i].at - 6 * 3600000
  const nextStart = Math.min(9e15, ...slots.map((x, i) => (x.on && !x.done && startOf(i) > now ? startOf(i) : 9e15)))
  await save(id, { uid, fcm, start, key, lead, slots, nextStart, city: (place.city || '').slice(0, 80), updated: now }).catch(() => {})
}

/** iPhone: prayers marked with "✓ Prayed" on the Dynamic Island while the app was closed. */
export async function takeLiveMarks(): Promise<{ day: string; key: Prayer }[]> {
  if (platform !== 'ios') return []
  try {
    const { marks } = await WidgetBridge.takeMarks()
    return (marks || []).filter((m) => (PRAYERS as readonly string[]).includes(m.key)) as { day: string; key: Prayer }[]
  } catch { return [] }
}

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

let actionsReady = false
async function ensureActions() {
  if (actionsReady || platform === 'web') return
  actionsReady = true
  await LocalNotifications.registerActionTypes({ types: [{ id: 'PRAYER_CHECK', actions: [
    { id: 'prayed', title: '✅ Yes, I prayed', foreground: false },
    { id: 'later', title: '🕌 Going to pray now', foreground: false },
    { id: 'missed', title: 'I missed it', foreground: false },
  ] }] })
}

/** One id per calendar day and prayer, so a check-in can be cancelled once the prayer is logged. */
const checkId = (date: Date, i: number) => 9000 + date.getDate() * 10 + i

/*
 * "Have you prayed?" rules (kept in one place):
 *  1. At each prayer time: the adhan notification.
 *  2. checkAfterMin later: "Have you prayed X?", only if X isn't marked yet and X's time hasn't
 *     ended (the next prayer hasn't started; Fajr ends at sunrise).
 *  3. As soon as X is marked (prayed, jamaah, late, missed, qada), from anywhere (the app, the
 *     notification buttons, the widget / Dynamic Island, the Salah Lock screen, another phone),
 *     X's check-in and its "Going to pray now" follow-up are cancelled. Nothing more about X.
 *  4. "Going to pray now": one follow-up 15 minutes later, only while X's time is still open.
 *  The next notification is the next prayer's own reminder.
 */
const followUpId = (i: number) => 8900 + i

/** Cancels X's check-in and follow-up (pending and already shown). */
export async function cancelPrayerCheck(p: Prayer, date = new Date()) {
  if (platform === 'web') return
  const i = PRAYERS.indexOf(p)
  const ids = [{ id: checkId(date, i) }, { id: followUpId(i) }]
  try { await LocalNotifications.cancel({ notifications: ids }) } catch { /* ignore */ }
  try { await LocalNotifications.removeDeliveredNotifications({ notifications: ids.map((n) => ({ ...n, title: '', body: '' })) }) } catch { /* ignore */ }
}

/** Every prayer marked in today's log: no check-in for it any more. */
export async function cancelChecksFor(log: DayLog, date = new Date()) {
  for (const p of PRAYERS) if (log[p]) await cancelPrayerCheck(p, date)
}

/** "Going to pray now": a follow-up nudge in a few minutes (skipped once the prayer's time is over). */
export async function snoozePrayer(p: Prayer, name: string, min: number, until?: Date) {
  if (platform === 'web') return
  if (until && Date.now() + min * 60000 >= until.getTime()) return
  try {
    await ensureActions()
    await LocalNotifications.schedule({ notifications: [{
      id: followUpId(PRAYERS.indexOf(p)), channelId: 'check', actionTypeId: 'PRAYER_CHECK',
      title: `Did you pray ${name}? 🤲`, body: pickForDay(CHECK_QUOTES, 3),
      extra: { kind: 'check', prayer: p, day: dayKey(new Date()) },
      schedule: { at: new Date(Date.now() + min * 60000), allowWhileIdle: true },
    }] })
  } catch { /* ignore */ }
}

let channelsReady = false
/** Android channels: high importance + public visibility so reminders show on the lock screen. */
async function ensureChannels() {
  if (channelsReady || platform !== 'android') return
  channelsReady = true
  const base = { visibility: 1 as const, vibration: true, lights: true, lightColor: '#22A56C' }
  await LocalNotifications.createChannel({ id: 'adhan', name: 'Prayer times (quiet)', description: 'At the start of each prayer, normal sound', importance: 5, ...base })
  // Android fixes a channel's sound when it is created, so each adhan voice has its own channel.
  for (const v of ADHAN_VOICES) {
    await LocalNotifications.createChannel({ id: adhanChannel(v.file), name: `Prayer times (adhan: ${v.label})`, description: 'Plays the adhan at the start of each prayer', importance: 5, sound: v.file, ...base })
  }
  await LocalNotifications.createChannel({ id: 'before', name: 'Before prayer', description: 'A few minutes before each prayer', importance: 4, ...base })
  await LocalNotifications.createChannel({ id: 'check', name: 'Have you prayed?', description: 'A gentle check-in after each prayer time', importance: 5, ...base })
  await LocalNotifications.createChannel({ id: 'shukr', name: 'Shukr & daily reminders', description: 'Gratitude and morning reminders', importance: 3, ...base })
}

/** the first voice keeps the original channel id, so existing installs don't get a duplicate */
const adhanChannel = (file: string) => (file === 'adhan.wav' ? 'adhan_voice' : `adhan_voice_${file.replace(/^adhan_|\.wav$/g, '')}`)

export interface ReminderPrefs { beforeMin: number; checkAfterMin: number; logged?: DayLog; shukrOn: boolean; shukrTime: string; morningOn: boolean; adhanOn?: boolean; adhanVoice?: string }

/** Schedules the next 3 days: before-prayer + adhan reminders, evening shukr, and a morning reminder. Re-run on every app open. */
export async function scheduleNotifications(place: Place, s: PrayerSettings, lang: Lang, r: ReminderPrefs) {
  if (!(await notificationPermission())) return
  try {
    await ensureChannels()
    await ensureActions()
    const pending = await LocalNotifications.getPending()
    if (pending.notifications.length) await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) })
    type N = { id: number; title: string; body: string; channelId?: string; sound?: string; actionTypeId?: string; extra?: Record<string, string>; schedule: { at: Date; allowWhileIdle: boolean } }
    const list: N[] = []
    const now = Date.now()
    const add = (n: N) => { if (n.schedule.at.getTime() > now) list.push(n) }
    for (let d = 0; d < 3; d++) {
      const date = new Date(); date.setDate(date.getDate() + d)
      const t = getTimes(place, s, date)
      PRAYERS.forEach((p, i) => {
        const at = t.times[p]
        const name = translate(lang, p)
        if (r.beforeMin > 0) add({ id: d * 100 + i * 2 + 1, channelId: 'before', title: `${name} in ${r.beforeMin} min`, body: 'Time to make wudu and get ready 🤲', schedule: { at: new Date(at.getTime() - r.beforeMin * 60000), allowWhileIdle: true } })
        // the prayer's own time ends when the next one starts (Fajr at sunrise, Isha after 4 hours)
        const ends = p === 'fajr' ? t.sunrise.getTime() : i < 4 ? t.times[PRAYERS[i + 1]].getTime() : at.getTime() + 4 * 3600000
        const checkAt = at.getTime() + r.checkAfterMin * 60000
        if (r.checkAfterMin > 0 && checkAt < ends && !(d === 0 && r.logged?.[p])) add({
          id: checkId(date, i), channelId: 'check', actionTypeId: 'PRAYER_CHECK',
          title: `Have you prayed ${name}? 🤲`, body: pickForDay(CHECK_QUOTES, d * 5 + i),
          extra: { kind: 'check', prayer: p, day: dayKey(date) },
          schedule: { at: new Date(checkAt), allowWhileIdle: true },
        })
        // The 30-second adhan plays as the notification sound, even when the app is closed or the phone is locked.
        const adhan = r.adhanOn !== false
        const file = adhanFile(r.adhanVoice)
        add({ id: d * 100 + i * 2 + 2, channelId: adhan ? adhanChannel(file) : 'adhan', ...(adhan ? { sound: file } : {}), title: `It’s time for ${name} 🕌`, body: 'Hayya ‘ala-s-salah. Come to prayer.', schedule: { at, allowWhileIdle: true } })
      })
      if (r.shukrOn) {
        const [hh, mm] = r.shukrTime.split(':').map(Number)
        const at = new Date(date); at.setHours(hh, mm, 0, 0)
        add({ id: d * 100 + 50, channelId: 'shukr', title: 'A moment of shukr 💚', body: pickForDay(SHUKR_MESSAGES, d), schedule: { at, allowWhileIdle: true } })
      }
      if (r.morningOn) {
        const at = new Date(t.sunrise.getTime() + 20 * 60000)
        add({ id: d * 100 + 51, channelId: 'shukr', title: 'Good morning ☀️', body: pickForDay(MORNING_MESSAGES, d), schedule: { at, allowWhileIdle: true } })
      }
    }
    await LocalNotifications.schedule({ notifications: list })
  } catch (e) {
    console.warn('notifications', e)
  }
}

/** Data for all home-screen widgets (Android reads it from SharedPreferences "CapacitorStorage"). */
export async function pushWidgetData(place: Place, s: PrayerSettings, lang: Lang, log: DayLog, weather: Weather | null, live: LiveOpts = { on: true, lead: 10, prayers: [...PRAYERS] }, theme?: WidgetTheme) {
  if (platform === 'web') return
  const t = getTimes(place, s)
  const ayah = ayahForToday()
  const data = {
    app: APP_NAME,
    city: place.city || '',
    country: place.country || '',
    hijri: hijriDate(new Date(), lang),
    times: PRAYERS.map((p) => ({ key: p, name: translate(lang, p), at: t.times[p].getTime(), done: !!log[p as Prayer] && log[p as Prayer] !== 'missed' })),
    sunrise: t.sunrise.getTime(),
    done: PRAYERS.filter((p) => log[p] && log[p] !== 'missed').length,
    qibla: Math.round(qiblaDirection(place)),
    weather: weather ? { temp: weather.temp, icon: weather.icon, label: weather.label } : null,
    ayah: ayah.meaning,
    ayahRef: ayah.ref,
    shukr: pickForDay(SHUKR_MESSAGES),
    updated: Date.now(),
    lat: place.lat,
    lng: place.lng,
    /** iPhone: the prayer Live Activity (Dynamic Island + lock screen) and when it shows */
    live: live.on,
    /** the app's look, so the widgets match it */
    theme: theme || null,
    liveLead: live.lead,
    livePrayers: live.prayers,
    ...(platform === 'ios' ? { lid: liveDevice().id, lkey: liveDevice().key, lurl: LIVE_URL } : {}),
    // The next 7 days of prayer times, so iPhone widgets keep counting down without opening the app.
    days: Array.from({ length: 7 }, (_, i) => {
      const d = new Date(); d.setDate(d.getDate() + i); d.setHours(12, 0, 0, 0)
      const dt = getTimes(place, s, d)
      return { sunrise: dt.sunrise.getTime(), times: PRAYERS.map((p) => ({ key: p, name: translate(lang, p), at: dt.times[p].getTime() })) }
    }),
  }
  await Preferences.set({ key: 'widget', value: JSON.stringify(data) })
  if (platform === 'android') { try { await Native.updateWidget() } catch { /* older build */ } }
  if (platform === 'ios') { try { await WidgetBridge.setData({ json: JSON.stringify(data) }) } catch { /* older build */ } }
}
