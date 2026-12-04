// SalahMate server: sends family push notifications (reminders, answers, unlock requests).
// Deploy with: npx firebase-tools deploy --only functions   (needs the Blaze plan)
const { onDocumentCreated, onDocumentUpdated } = require('firebase-functions/v2/firestore')
const { setGlobalOptions } = require('firebase-functions/v2')
const { initializeApp } = require('firebase-admin/app')
const { getFirestore } = require('firebase-admin/firestore')
const { getMessaging } = require('firebase-admin/messaging')

initializeApp()
const db = getFirestore()
setGlobalOptions({ region: 'asia-south1', maxInstances: 5 })

const REPLY = { prayed: '✅ Already prayed', going: '🕌 Going to pray now', dua: '🤲 JazakAllah, make dua for me' }

const SITE = 'https://niskaram-78425.web.app/'

/**
 * Send to every device of the given users. Removes dead tokens.
 * Android gets a data message (our PushService shows it with answer buttons);
 * iPhone and web get a normal visible notification with the same data attached.
 */
async function push(uids, data) {
  const unique = [...new Set(uids.filter(Boolean))]
  const strData = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v ?? '')]))
  for (const uid of unique) {
    // Keep a copy in the person's in-app notification centre (the bell), even with no devices.
    await db.collection('users').doc(uid).collection('inbox').add({
      kind: String(strData.kind || 'info').slice(0, 20),
      title: String(strData.title || 'SalahMate').slice(0, 120),
      body: String(strData.body || '').slice(0, 400),
      link: '/family',
      at: Date.now(),
      read: false,
    }).catch((err) => console.warn('inbox write failed', err.message))
    const snap = await db.collection('users').doc(uid).collection('tokens').get()
    if (snap.empty) continue
    const messages = snap.docs.map((d) => {
      const platform = (d.data() || {}).platform || 'android'
      if (platform === 'android') {
        return { token: d.id, data: strData, android: { priority: 'high', ttl: 6 * 3600 * 1000 } }
      }
      const notification = { title: strData.title || 'SalahMate', body: strData.body || '' }
      if (platform === 'ios') {
        return { token: d.id, data: strData, notification, apns: { headers: { 'apns-priority': '10' }, payload: { aps: { sound: 'default', 'thread-id': strData.kind || 'family' } } } }
      }
      return {
        token: d.id, data: strData,
        webpush: {
          headers: { Urgency: 'high', TTL: String(6 * 3600) },
          notification: { ...notification, icon: `${SITE}icon-512.png`, badge: `${SITE}icon-512.png`, tag: `${strData.kind}-${strData.id}` },
          fcmOptions: { link: SITE },
        },
      }
    })
    const res = await getMessaging().sendEach(messages)
    await Promise.all(res.responses.map((r, i) => {
      const code = r.error && r.error.code
      if (code === 'messaging/registration-token-not-registered' || code === 'messaging/invalid-argument') {
        return snap.docs[i].ref.delete()
      }
      return null
    }))
  }
}

async function family(fid) {
  const f = await db.collection('families').doc(fid).get()
  if (!f.exists) return { members: [], people: [] }
  const members = f.data().members || []
  const people = await Promise.all(members.map(async (uid) => {
    const u = await db.collection('users').doc(uid).get()
    return { uid, ...(u.data() || {}) }
  }))
  return { members, people }
}

// A family member sent a kind reminder → the person reminded gets it with answer buttons.
exports.onNudge = onDocumentCreated('families/{fid}/nudges/{id}', async (e) => {
  const n = e.data.data()
  // Voice notes stay in Firestore (too big for a push); the notification just says one is waiting.
  const body = n.text ? (n.audio ? `${n.text} · 🎤 voice note` : n.text) : '🎤 Sent you a voice note. Tap to listen.'
  await push([n.to], { kind: 'nudge', fid: e.params.fid, id: e.params.id, title: `💌 ${n.fromName}`, body })
})

// They answered → the sender hears back.
exports.onNudgeReply = onDocumentUpdated('families/{fid}/nudges/{id}', async (e) => {
  const before = e.data.before.data(), n = e.data.after.data()
  if (before.reply || !n.reply) return
  const u = await db.collection('users').doc(n.to).get()
  const name = (u.data() && u.data().name) || 'Your family'
  await push([n.from], { kind: 'info', fid: e.params.fid, id: e.params.id, title: `${name} answered`, body: REPLY[n.reply] || n.reply })
})

// A child asks for a few minutes → parents get Allow / Not now buttons.
exports.onUnlockRequest = onDocumentCreated('families/{fid}/requests/{id}', async (e) => {
  const r = e.data.data()
  const { people } = await family(e.params.fid)
  const parents = people.filter((p) => p.uid !== r.childUid && p.role !== 'child').map((p) => p.uid)
  // Lock-screen situation updates and emergencies are just information (no Allow buttons).
  if (r.type === 'status' || r.type === 'emergency') {
    const STATUS = { going: '🕌 is on the way to pray', emergency: '🆘 used the emergency unlock (5 min)' }
    await push(parents, {
      kind: 'info', fid: e.params.fid, id: e.params.id,
      title: `${r.childName} ${STATUS[r.situation] || 'sent an update'}`,
      body: r.type === 'emergency' ? 'Their apps are open for 5 minutes. You may want to check in.' : 'Their apps stay locked until the prayer is marked.',
    })
    return
  }
  await push(parents, {
    kind: 'request', fid: e.params.fid, id: e.params.id,
    title: r.type === 'leave' ? `🔐 ${r.childName} asks to leave the family` : `🙏 ${r.childName} asks for ${r.minutes} minutes`,
    body: r.note || (r.type === 'leave' ? 'Tap Allow only if you agree.' : 'Tap Allow to unlock their apps for a while.'),
  })
})

// A parent decided → the child is told.
exports.onUnlockDecision = onDocumentUpdated('families/{fid}/requests/{id}', async (e) => {
  const before = e.data.before.data(), r = e.data.after.data()
  if (before.status !== 'pending' || r.status === 'pending') return
  // A parent tapping "OK" on a status update or emergency needs no message back.
  if (r.type === 'status' || r.type === 'emergency') return
  await push([r.childUid], {
    kind: 'info', fid: e.params.fid, id: e.params.id,
    title: r.type === 'leave' ? (r.status === 'approved' ? '✅ You may leave the family' : '✋ Your parent said not now')
      : r.status === 'approved' ? `✅ ${r.minutes} minutes allowed` : '✋ Not right now',
    body: r.type === 'leave' ? 'Open SalahMate to continue.' : r.status === 'approved' ? 'Enjoy, and don’t forget your next salah 🤍' : 'Pray first, then ask again 🤲',
  })
})

// A child logged a prayer → parents see it straight away.
exports.onActivity = onDocumentCreated('families/{fid}/activity/{id}', async (e) => {
  const a = e.data.data()
  const { people } = await family(e.params.fid)
  const me = people.find((p) => p.uid === a.uid)
  if (!me || me.role !== 'child') return
  const parents = people.filter((p) => p.uid !== a.uid && p.role !== 'child').map((p) => p.uid)
  const name = a.prayer ? a.prayer[0].toUpperCase() + a.prayer.slice(1) : 'salah'
  const verb = a.status === 'missed' ? 'missed' : a.status === 'jamaah' ? 'prayed in jamaah:' : 'prayed'
  await push(parents, { kind: 'info', fid: e.params.fid, id: e.params.id, title: `${a.status === 'missed' ? '💭' : '✅'} ${a.name}`, body: `${verb} ${name}` })
})
