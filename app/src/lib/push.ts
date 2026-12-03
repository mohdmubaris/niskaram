/**
 * Remote push (Firebase Cloud Messaging) so family reminders arrive while the app is closed.
 * The Cloud Function in /functions sends them; this file registers the device and handles taps.
 *
 * Android: works once app/android/app/google-services.json is added.
 * iPhone: needs an Apple Developer account (push key + Push Notifications capability) and the
 * Firebase Messaging SDK in Xcode, so it is switched off here until that is set up.
 */
import { PushNotifications } from '@capacitor/push-notifications'
import { deleteDoc, doc, setDoc } from 'firebase/firestore'
import { fdb } from './firebase'
import { platform } from './native'
import { store } from './store'
import type { NudgeReply } from './types'

const PUSH_PLATFORMS = ['android']
let started = false
let currentToken: string | null = null

export const pushSupported = () => PUSH_PLATFORMS.includes(platform) && !!fdb

export async function initPush(uid: string) {
  if (started || !pushSupported()) return
  started = true
  try {
    await PushNotifications.addListener('registration', async ({ value }) => {
      currentToken = value
      try { await setDoc(doc(fdb!, 'users', uid, 'devices', value), { platform, at: Date.now() }) } catch (e) { console.warn('save push token', e) }
    })
    await PushNotifications.addListener('registrationError', (e) => console.warn('push registration', e))
    // Buttons on a reminder notification (iPhone shows them; on Android a tap opens the app,
    // where the reminder pops up with the same answers).
    await PushNotifications.addListener('pushNotificationActionPerformed', async ({ actionId, notification }) => {
      const d = notification.data as { kind?: string; fid?: string; id?: string }
      if (d?.kind === 'nudge' && d.fid && d.id && ['going', 'done', 'later'].includes(actionId)) {
        try { await store.replyNudge(d.fid, d.id, actionId as NudgeReply) } catch (e) { console.warn('reply from push', e) }
      }
    })
    let perm = await PushNotifications.checkPermissions()
    if (perm.receive === 'prompt' || perm.receive === 'prompt-with-rationale') perm = await PushNotifications.requestPermissions()
    if (perm.receive !== 'granted') return
    await PushNotifications.register()
  } catch (e) {
    console.warn('push init', e)
  }
}

/** Forget this device on sign-out so reminders stop arriving here. */
export async function forgetPushDevice(uid: string) {
  if (!currentToken || !fdb) return
  try { await deleteDoc(doc(fdb, 'users', uid, 'devices', currentToken)) } catch { /* ignore */ }
  currentToken = null
  started = false
  try { await PushNotifications.removeAllListeners() } catch { /* ignore */ }
}
