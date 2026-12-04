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

// ─── Dynamic Island (iPhone Live Activity) ──────────────────────────────────────────────
// iOS can only start a Live Activity from the server while the app is closed (push-to-start,
// iOS 17.2+). Each iPhone keeps one liveActivities/{id} doc with its upcoming prayer times,
// how many minutes before each prayer to start, and its tokens. Every minute we start the
// island for prayers that are due and end it 45 minutes after the adhan.

const { onSchedule } = require('firebase-functions/v2/scheduler')
const { onRequest } = require('firebase-functions/v2/https')
const crypto = require('crypto')

const NEVER = 9e15
const NOW_WINDOW = 45 * 60000
const REF = 978307200 // Swift's Date encodes seconds since 2001-01-01

const ref = (ms) => ms / 1000 - REF
const isHex = (s) => typeof s === 'string' && /^[0-9a-f]{16,400}$/i.test(s)

/** When the island should start for slot i (lead −1 = always: right after the previous prayer's window). */
function startOf(slots, i, lead) {
  if (lead >= 0) return slots[i].at - lead * 60000
  return i > 0 ? slots[i - 1].at + NOW_WINDOW : slots[i].at - 6 * 3600000
}

function nextStartAfter(slots, lead, now, sentAt) {
  let best = NEVER
  slots.forEach((s, i) => { const st = startOf(slots, i, lead); if (s.on && !s.done && s.at > sentAt && st > now && st < best) best = st })
  return best
}

function stateFor(d, slots, i) {
  const s = slots[i]
  const after = slots[i + 1] || s
  const today = slots.filter((x) => x.day === s.day)
  return {
    mode: 'next', key: s.key, name: s.name, at: ref(s.at), prevAt: ref(Math.max(startOf(slots, i, d.lead), s.at - 6 * 3600000)),
    nextName: after.name, nextAt: ref(after.at), day: s.day,
    names: today.map((x) => x.name), dots: today.map((x) => !!x.done), city: d.city || '',
  }
}

async function liveSend(fcm, token, aps) {
  await getMessaging().send({ token: fcm, apns: { liveActivityToken: token, headers: { 'apns-priority': '10' }, payload: { aps: { timestamp: Math.floor(Date.now() / 1000), ...aps } } } })
}

const deadToken = (e) => ['messaging/registration-token-not-registered', 'messaging/invalid-argument', 'messaging/invalid-registration-token'].includes(e?.errorInfo?.code || e?.code)

async function liveStart(doc, now) {
  const d = doc.data()
  const slots = (Array.isArray(d.slots) ? d.slots : []).filter((s) => s && typeof s.at === 'number').sort((a, b) => a.at - b.at)
  const lead = typeof d.lead === 'number' ? d.lead : 10
  const sentAt = d.sentAt || 0
  const i = slots.findIndex((s, j) => s.on && !s.done && s.at > sentAt && startOf(slots, j, lead) <= now && now < s.at)
  const patch = {}
  if (i >= 0 && d.start && d.fcm && now - (d.updated || 0) < 3 * 86400000) {
    const s = slots[i]
    const state = stateFor(d, slots, i)
    const mins = Math.max(1, Math.round((s.at - now) / 60000))
    try {
      await liveSend(d.fcm, d.start, {
        event: 'start', 'attributes-type': 'PrayerActivityAttributes', attributes: { startedAt: ref(now) },
        'content-state': state, 'stale-date': Math.floor(s.at / 1000), 'relevance-score': 50,
        alert: { title: `${s.name} in ${mins} min`, body: 'Get ready for salah 🤲' },
      })
      Object.assign(patch, { sentAt: s.at, endAt: s.at + NOW_WINDOW, state })
    } catch (e) {
      console.warn('live start', doc.id, e?.errorInfo?.code || e?.message)
      if (deadToken(e)) patch.start = ''
      patch.sentAt = s.at // don't retry this prayer every minute
    }
  }
  patch.nextStart = nextStartAfter(slots, lead, now, patch.sentAt || sentAt)
  await doc.ref.update(patch)
}

async function liveEnd(doc, now) {
  const d = doc.data()
  if (d.update && d.fcm) {
    try {
      await liveSend(d.fcm, d.update, { event: 'end', 'dismissal-date': Math.floor(now / 1000), 'content-state': d.state || {} })
    } catch (e) { console.warn('live end', doc.id, e?.errorInfo?.code || e?.message) }
  }
  await doc.ref.update({ endAt: NEVER, update: '' })
}

exports.liveTick = onSchedule({ schedule: 'every 1 minutes', timeoutSeconds: 120, memory: '256MiB' }, async () => {
  const now = Date.now()
  const col = db.collection('liveActivities')
  const [starts, ends] = await Promise.all([
    col.where('nextStart', '<=', now).limit(300).get(),
    col.where('endAt', '<=', now).limit(300).get(),
  ])
  await Promise.all(ends.docs.map((doc) => liveEnd(doc, now).catch((e) => console.warn('live end', doc.id, e?.message))))
  await Promise.all(starts.docs.map((doc) => liveStart(doc, now).catch((e) => console.warn('live start', doc.id, e?.message))))
})

// The iPhone reports its Live Activity tokens here (it may be in the background, so it can't use
// the Firestore SDK). Authenticated by the random secret the app stored in the doc.
exports.liveToken = onRequest({ cors: false, maxInstances: 5 }, async (req, res) => {
  if (req.method !== 'POST') { res.status(405).end(); return }
  const b = req.body || {}
  if (typeof b.id !== 'string' || !/^[A-Za-z0-9_-]{16,64}$/.test(b.id) || typeof b.key !== 'string' || b.key.length < 16 || b.key.length > 128) { res.status(400).end(); return }
  const ref_ = db.collection('liveActivities').doc(b.id)
  const snap = await ref_.get()
  const secret = snap.exists ? String(snap.data().key || '') : ''
  const ok = secret.length === b.key.length && crypto.timingSafeEqual(Buffer.from(secret), Buffer.from(b.key))
  if (!ok) { res.status(403).end(); return }
  const patch = {}
  const now = Date.now()
  if (isHex(b.start)) patch.start = b.start
  if (isHex(b.update)) {
    patch.update = b.update
    const endAt = Number(b.endAt)
    if (endAt > now - 3600000 && endAt < now + 24 * 3600000) patch.endAt = endAt
    const slotAt = Number(b.slotAt)
    if (slotAt > now - 24 * 3600000 && slotAt < now + 24 * 3600000) patch.sentAt = Math.max(slotAt, snap.data().sentAt || 0)
  }
  if (Object.keys(patch).length) await ref_.update(patch)
  res.status(204).end()
})
