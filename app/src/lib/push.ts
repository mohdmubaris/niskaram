import { App as CapApp } from '@capacitor/app'
import { PushNotifications } from '@capacitor/push-notifications'
import { app as fbApp } from './firebase'
import { Native, platform, type PushAction } from './native'
import { store } from './store'
import type { NudgeReply, Profile } from './types'

const isElectron = navigator.userAgent.includes('Electron')

/**
 * Family push (reminders, answers, unlock requests) on every device:
 * - Android: data messages; our PushService shows them with answer buttons.
 * - iPhone app: Firebase Messaging (APNs), shown as normal notifications.
 * - Web / installed web app (incl. the iPhone home-screen app): web push through a service worker.
 */
export async function registerPush(user: Profile) {
  if (!store.cloud) return
  try {
    if (platform === 'android') return await registerAndroid(user)
    if (platform === 'ios') return await registerIos(user)
    if (platform === 'web' && !isElectron) return await registerWeb(user, false)
  } catch (e) { console.warn('push', e) }
}

async function registerAndroid(user: Profile) {
  const perm = await PushNotifications.checkPermissions()
  if (perm.receive !== 'granted' && (await PushNotifications.requestPermissions()).receive !== 'granted') return
  await PushNotifications.removeAllListeners()
  await PushNotifications.addListener('registration', (t) => { store.saveToken(user.uid, t.value, 'android').catch(() => {}) })
  await PushNotifications.register()
}

async function registerIos(user: Profile) {
  const { FirebaseMessaging } = await import('@capacitor-firebase/messaging')
  const perm = await FirebaseMessaging.checkPermissions()
  if (perm.receive !== 'granted' && (await FirebaseMessaging.requestPermissions()).receive !== 'granted') return
  await FirebaseMessaging.removeAllListeners()
  await FirebaseMessaging.addListener('tokenReceived', ({ token }) => { localStorage.setItem('nk.fcm', token); store.saveToken(user.uid, token, 'ios').catch(() => {}) })
  const { token } = await FirebaseMessaging.getToken()
  if (token) { localStorage.setItem('nk.fcm', token); await store.saveToken(user.uid, token, 'ios') }
}

/** Web push. `ask` = may show the browser permission prompt (only after a tap). */
async function registerWeb(user: Profile, ask: boolean) {
  if (!fbApp || !('serviceWorker' in navigator) || !('Notification' in window) || !('PushManager' in window)) return false
  if (Notification.permission === 'denied') return false
  if (Notification.permission !== 'granted') {
    if (!ask || (await Notification.requestPermission()) !== 'granted') return false
  }
  const { getMessaging, getToken, isSupported } = await import('firebase/messaging')
  if (!(await isSupported())) return false
  const reg = await navigator.serviceWorker.register('./firebase-messaging-sw.js', { scope: './' })
  await navigator.serviceWorker.ready
  const token = await getToken(getMessaging(fbApp), { serviceWorkerRegistration: reg })
  if (token) await store.saveToken(user.uid, token, 'web')
  return !!token
}

/** Called from an "Allow notifications" tap: asks for permission where needed, then registers. */
export async function enablePush(user: Profile | null): Promise<boolean> {
  if (!user || !store.cloud) return false
  try {
    if (platform === 'web' && !isElectron) return await registerWeb(user, true)
    await registerPush(user)
    return true
  } catch (e) { console.warn('push', e); return false }
}

export function watchPushActions(user: Profile, onAction: (a: PushAction, result: string) => void, onOpen: (a: PushAction) => void) {
  if (platform === 'ios') {
    // Tapping a family notification on iPhone opens the family screen.
    let sub: { remove: () => void } | null = null
    import('@capacitor-firebase/messaging').then(({ FirebaseMessaging }) =>
      FirebaseMessaging.addListener('notificationActionPerformed', (e) => {
        const d = (e.notification.data || {}) as Record<string, string>
        onOpen({ kind: d.kind || 'info', fid: d.fid || '', id: d.id || '', action: 'open', at: Date.now() } as unknown as PushAction)
      }).then((h) => { sub = h })).catch(() => {})
    return () => sub?.remove()
  }
  if (platform !== 'android') return () => {}
  const run = async () => {
    try {
      const { action } = await Native.takePushAction()
      if (!action || Date.now() - action.at > 10 * 60000) return
      if (action.action === 'open') { onOpen(action); return }
      if (action.kind === 'nudge') {
        await store.replyNudge(action.fid, action.id, action.action as NudgeReply)
        onAction(action, action.action === 'prayed' ? 'Alhamdulillah 💚 Answer sent' : 'Answer sent 🤍')
      } else if (action.kind === 'request') {
        const req = await store.getRequest(action.fid, action.id)
        if (req && req.status === 'pending') {
          await store.decideRequest(action.fid, req, action.action === 'approve', user.uid)
          onAction(action, action.action === 'approve' ? `Allowed ${req.minutes} min for ${req.childName}` : 'Answered')
        }
      }
    } catch (e) { console.warn('push action', e) }
  }
  run()
  const subs: { remove: () => void }[] = []
  Native.addListener('pushAction', run).then((h) => subs.push(h)).catch(() => {})
  CapApp.addListener('resume', run).then((h) => subs.push(h)).catch(() => {})
  return () => subs.forEach((s) => s.remove())
}
