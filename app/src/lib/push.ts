import { App as CapApp } from '@capacitor/app'
import { PushNotifications } from '@capacitor/push-notifications'
import { Native, platform, type PushAction } from './native'
import { store } from './store'
import type { NudgeReply, Profile } from './types'

/**
 * Family push (reminders, answers, unlock requests). The server sends data messages;
 * our Android service shows them with answer buttons. A pressed button opens the app,
 * and handlePushActions() carries the answer out.
 */
export async function registerPush(user: Profile) {
  if (platform !== 'android' || !store.cloud) return
  try {
    const perm = await PushNotifications.checkPermissions()
    if (perm.receive !== 'granted' && (await PushNotifications.requestPermissions()).receive !== 'granted') return
    await PushNotifications.removeAllListeners()
    await PushNotifications.addListener('registration', (t) => { store.saveToken(user.uid, t.value, platform).catch(() => {}) })
    await PushNotifications.register()
  } catch (e) { console.warn('push', e) }
}

export function watchPushActions(user: Profile, onAction: (a: PushAction, result: string) => void, onOpen: (a: PushAction) => void) {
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
