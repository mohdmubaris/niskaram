/**
 * Niskaram push notifications.
 *
 * - A family member sends a reminder  -> the person reminded gets a push (lock screen,
 *   banner over other apps, works while the app is closed). On iPhone it carries the
 *   "Going now / Already prayed / In a little while" buttons.
 * - The person answers                -> the sender gets a push with the answer.
 *
 * Device tokens live in users/{uid}/devices/{token} (written by the app, readable only by its owner).
 */
import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { getMessaging } from 'firebase-admin/messaging'
import { setGlobalOptions } from 'firebase-functions/v2'
import { onDocumentCreated, onDocumentUpdated } from 'firebase-functions/v2/firestore'

initializeApp()
setGlobalOptions({ region: 'us-central1', maxInstances: 5 })
const db = getFirestore()

const REPLY_TEXT = {
  going: '🕌 Going to pray now',
  done: '✅ Already prayed',
  later: '⏰ Will pray in a little while',
}

/** Sends one notification to every registered device of a user and prunes dead tokens. */
async function pushTo(uid, { title, body, data = {}, category }) {
  const snap = await db.collection('users').doc(uid).collection('devices').get()
  const tokens = snap.docs.map((d) => d.id)
  if (!tokens.length) return
  const res = await getMessaging().sendEachForMulticast({
    tokens,
    notification: { title, body },
    data,
    android: {
      priority: 'high',
      notification: { channelId: 'prayer-alerts', sound: 'default', icon: 'ic_stat_niskaram', color: '#22a56c', defaultVibrateTimings: true },
    },
    apns: {
      headers: { 'apns-priority': '10', 'apns-push-type': 'alert' },
      payload: { aps: { sound: 'default', category, 'interruption-level': 'time-sensitive' } },
    },
  })
  const dead = []
  res.responses.forEach((r, i) => {
    const code = r.error?.code || ''
    if (code.includes('registration-token-not-registered') || code.includes('invalid-registration-token') || code.includes('invalid-argument')) dead.push(tokens[i])
  })
  await Promise.all(dead.map((t) => db.collection('users').doc(uid).collection('devices').doc(t).delete()))
}

export const onNudgeCreated = onDocumentCreated('families/{fid}/nudges/{id}', async (event) => {
  const n = event.data?.data()
  if (!n?.to || !n.from || n.to === n.from) return
  await pushTo(n.to, {
    title: `💌 ${n.fromName || 'Your family'} reminds you`,
    body: n.text || 'Time for salah 🤲',
    category: 'NUDGE',
    data: { kind: 'nudge', fid: event.params.fid, id: event.params.id },
  })
})

export const onNudgeReplied = onDocumentUpdated('families/{fid}/nudges/{id}', async (event) => {
  const before = event.data?.before.data()
  const after = event.data?.after.data()
  if (!after?.reply || before?.reply === after.reply) return
  await pushTo(after.from, {
    title: `${after.toName || 'Your family member'} answered`,
    body: `${REPLY_TEXT[after.reply] || after.reply} · “${after.text}”`,
    data: { kind: 'reply', fid: event.params.fid, id: event.params.id },
  })
})
