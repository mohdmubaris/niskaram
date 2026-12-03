/**
 * Data layer. Uses Firebase (Auth + Firestore) when keys are configured, otherwise a
 * local "demo mode" backend so the whole app can be tried on one device with no setup.
 */
import { Capacitor } from '@capacitor/core'
import {
  browserLocalPersistence, browserSessionPersistence, createUserWithEmailAndPassword, GoogleAuthProvider,
  OAuthProvider, onAuthStateChanged, sendPasswordResetEmail, setPersistence, signInWithEmailAndPassword,
  signInWithPopup, signOut as fbSignOut, updateProfile as fbUpdateProfile,
} from 'firebase/auth'
import {
  addDoc, arrayRemove, arrayUnion, collection, deleteDoc, doc, documentId, getCountFromServer, getDoc, getDocs, limit, onSnapshot,
  orderBy, query, setDoc, updateDoc, where,
} from 'firebase/firestore'
import { auth, cloudEnabled, fdb } from './firebase'
import { dayKey, PRAYERS, type Prayer } from './prayer'
import type { AppContent, DayLog, Family, LockCommand, Nudge, NudgeReply, Profile, Role, Status } from './types'

type Unsub = () => void
const AVATARS = ['🌙', '🌿', '⭐', '🌸', '🕌', '🌼', '🍃', '☀️']
const randomAvatar = () => AVATARS[Math.floor(Math.random() * AVATARS.length)]
const makeCode = () => Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('')

export const isNative = Capacitor.isNativePlatform() || navigator.userAgent.includes('Electron')

export function countDone(log?: DayLog) {
  return PRAYERS.filter((p) => log?.[p] && log[p] !== 'missed').length
}

/* ------------------------------------------------------------------ */
/* Demo (local) backend                                                */
/* ------------------------------------------------------------------ */
const L = {
  get<T>(k: string, d: T): T {
    try { const v = localStorage.getItem('nk.demo.' + k); return v ? (JSON.parse(v) as T) : d } catch { return d }
  },
  set(k: string, v: unknown) { try { localStorage.setItem('nk.demo.' + k, JSON.stringify(v)) } catch { /* ignore */ } },
}
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((f) => f())
const watchLocal = (fn: () => void): Unsub => { listeners.add(fn); fn(); return () => listeners.delete(fn) }

async function hash(s: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('niskaram:' + s))
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('')
}

function demoSession(): string | null {
  return sessionStorage.getItem('nk.demo.session') || localStorage.getItem('nk.demo.session')
}

function seedSampleFamily(fid: string, ownerUid: string) {
  const users = L.get<Record<string, Profile>>('users', {})
  const days = L.get<Record<string, DayLog>>('days', {})
  const samples: Profile[] = [
    { uid: 'sample-spouse', name: 'Aisha (sample)', email: '', role: 'adult', avatar: '🌸', familyId: fid, streak: 12, sample: true },
    { uid: 'sample-child', name: 'Yusuf (sample)', email: '', role: 'child', avatar: '⭐', familyId: fid, streak: 4, sample: true },
  ]
  const k = dayKey()
  days[`sample-spouse/${k}`] = { fajr: 'prayed', dhuhr: 'jamaah' }
  days[`sample-child/${k}`] = { fajr: 'late' }
  samples.forEach((s) => (users[s.uid] = s))
  L.set('users', users)
  L.set('days', days)
  return [ownerUid, ...samples.map((s) => s.uid)]
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */
export const store = {
  cloud: cloudEnabled,

  /* ---------------- auth ---------------- */
  onUser(cb: (p: Profile | null) => void): Unsub {
    if (cloudEnabled && auth && fdb) {
      let unsubProfile: Unsub | null = null
      const unsub = onAuthStateChanged(auth, async (u) => {
        unsubProfile?.()
        if (!u) return cb(null)
        const ref = doc(fdb!, 'users', u.uid)
        const snap = await getDoc(ref)
        if (!snap.exists()) {
          const p: Profile = { uid: u.uid, name: u.displayName || u.email?.split('@')[0] || 'Friend', email: u.email || '', role: 'adult', avatar: randomAvatar(), familyId: null, streak: 0, qada: 0, createdAt: Date.now() }
          await setDoc(ref, p)
        }
        unsubProfile = onSnapshot(ref, (s) => cb(s.exists() ? (s.data() as Profile) : null))
      })
      return () => { unsub(); unsubProfile?.() }
    }
    return watchLocal(() => {
      const uid = demoSession()
      cb(uid ? L.get<Record<string, Profile>>('users', {})[uid] ?? null : null)
    })
  },

  async signUp(name: string, email: string, password: string, remember: boolean) {
    if (cloudEnabled && auth && fdb) {
      await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence)
      const cred = await createUserWithEmailAndPassword(auth, email, password)
      await fbUpdateProfile(cred.user, { displayName: name })
      await setDoc(doc(fdb, 'users', cred.user.uid), { uid: cred.user.uid, name, email, role: 'adult', avatar: randomAvatar(), familyId: null, streak: 0, qada: 0, createdAt: Date.now() } satisfies Profile)
      return
    }
    const accounts = L.get<Record<string, { uid: string; pw: string }>>('accounts', {})
    const key = email.trim().toLowerCase()
    if (accounts[key]) throw new Error('auth/email-already-in-use')
    const uid = 'local-' + crypto.randomUUID()
    accounts[key] = { uid, pw: await hash(password) }
    const users = L.get<Record<string, Profile>>('users', {})
    users[uid] = { uid, name, email: key, role: 'adult', avatar: randomAvatar(), familyId: null, streak: 0, qada: 0, createdAt: Date.now() }
    L.set('accounts', accounts); L.set('users', users)
    ;(remember ? localStorage : sessionStorage).setItem('nk.demo.session', uid)
    emit()
  },

  async signIn(email: string, password: string, remember: boolean) {
    if (cloudEnabled && auth) {
      await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence)
      await signInWithEmailAndPassword(auth, email, password)
      return
    }
    const acc = L.get<Record<string, { uid: string; pw: string }>>('accounts', {})[email.trim().toLowerCase()]
    if (!acc || acc.pw !== (await hash(password))) throw new Error('auth/invalid-credential')
    ;(remember ? localStorage : sessionStorage).setItem('nk.demo.session', acc.uid)
    emit()
  },

  async social(provider: 'google' | 'apple') {
    if (!cloudEnabled || !auth) throw new Error('needs-cloud')
    if (isNative) throw new Error('native-social-pending')
    const p = provider === 'google' ? new GoogleAuthProvider() : new OAuthProvider('apple.com')
    if (provider === 'apple') { (p as OAuthProvider).addScope('email'); (p as OAuthProvider).addScope('name') }
    await setPersistence(auth, browserLocalPersistence)
    await signInWithPopup(auth, p)
  },

  async resetPassword(email: string) {
    if (cloudEnabled && auth) return sendPasswordResetEmail(auth, email)
    throw new Error('needs-cloud')
  },

  async signOut() {
    if (cloudEnabled && auth) {
      // Stop family reminders arriving on this device once signed out.
      if (auth.currentUser) await (await import('./push')).forgetPushDevice(auth.currentUser.uid)
      return fbSignOut(auth)
    }
    localStorage.removeItem('nk.demo.session'); sessionStorage.removeItem('nk.demo.session'); emit()
  },

  async updateProfile(uid: string, patch: Partial<Profile>) {
    if (cloudEnabled && fdb) return updateDoc(doc(fdb, 'users', uid), patch)
    const users = L.get<Record<string, Profile>>('users', {})
    users[uid] = { ...users[uid], ...patch }
    L.set('users', users); emit()
  },

  /* ---------------- prayer logs ---------------- */
  watchDay(uid: string, key: string, cb: (d: DayLog) => void): Unsub {
    if (cloudEnabled && fdb) return onSnapshot(doc(fdb, 'users', uid, 'days', key), (s) => cb((s.data() as DayLog) || {}))
    return watchLocal(() => cb(L.get<Record<string, DayLog>>('days', {})[`${uid}/${key}`] || {}))
  },

  async setStatus(uid: string, key: string, prayer: Prayer | 'fast', status: Status | boolean | null) {
    if (cloudEnabled && fdb) {
      const ref = doc(fdb, 'users', uid, 'days', key)
      const snap = await getDoc(ref)
      const cur = { ...((snap.data() as DayLog) || {}) } as Record<string, unknown>
      if (status === null) delete cur[prayer]; else cur[prayer] = status
      await setDoc(ref, cur)
    } else {
      const days = L.get<Record<string, DayLog>>('days', {})
      const cur = { ...(days[`${uid}/${key}`] || {}) } as Record<string, unknown>
      if (status === null) delete cur[prayer]; else cur[prayer] = status
      days[`${uid}/${key}`] = cur as DayLog
      L.set('days', days); emit()
    }
    const streak = await store.computeStreak(uid)
    await store.updateProfile(uid, { streak })
  },

  async history(uid: string, days = 35): Promise<Record<string, DayLog>> {
    const keys: string[] = []
    for (let i = 0; i < days; i++) { const d = new Date(); d.setDate(d.getDate() - i); keys.push(dayKey(d)) }
    if (cloudEnabled && fdb) {
      const snap = await getDocs(query(collection(fdb, 'users', uid, 'days'), where(documentId(), '>=', keys[keys.length - 1])))
      const out: Record<string, DayLog> = {}
      snap.forEach((d) => (out[d.id] = d.data() as DayLog))
      return out
    }
    const all = L.get<Record<string, DayLog>>('days', {})
    return Object.fromEntries(keys.filter((k) => all[`${uid}/${k}`]).map((k) => [k, all[`${uid}/${k}`]]))
  },

  /** Consecutive days with all five prayers logged (today counts once it is complete). */
  async computeStreak(uid: string) {
    const h = await store.history(uid, 120)
    let streak = 0
    for (let i = 0; i < 120; i++) {
      const d = new Date(); d.setDate(d.getDate() - i)
      const done = countDone(h[dayKey(d)]) === 5
      if (done) streak++
      else if (i > 0) break
    }
    return streak
  },

  /* ---------------- family ---------------- */
  async createFamily(me: Profile, name: string): Promise<Family> {
    const code = makeCode()
    if (cloudEnabled && fdb) {
      const ref = doc(collection(fdb, 'families'))
      const fam: Family = { id: ref.id, name, code, ownerUid: me.uid, members: [me.uid] }
      await setDoc(ref, fam)
      await setDoc(doc(fdb, 'familyCodes', code), { familyId: ref.id })
      await updateDoc(doc(fdb, 'users', me.uid), { familyId: ref.id, role: me.role === 'child' ? 'adult' : me.role })
      return fam
    }
    const id = 'fam-' + crypto.randomUUID().slice(0, 8)
    const fams = L.get<Record<string, Family>>('families', {})
    const fam: Family = { id, name, code, ownerUid: me.uid, members: seedSampleFamily(id, me.uid) }
    fams[id] = fam; L.set('families', fams)
    await store.updateProfile(me.uid, { familyId: id })
    return fam
  },

  async joinFamily(me: Profile, code: string, role: Role) {
    code = code.trim().toUpperCase()
    if (cloudEnabled && fdb) {
      const c = await getDoc(doc(fdb, 'familyCodes', code))
      if (!c.exists()) throw new Error('family/not-found')
      const fid = (c.data() as { familyId: string }).familyId
      await updateDoc(doc(fdb, 'families', fid), { members: arrayUnion(me.uid) })
      await updateDoc(doc(fdb, 'users', me.uid), { familyId: fid, role })
      return
    }
    const fam = Object.values(L.get<Record<string, Family>>('families', {})).find((f) => f.code === code)
    if (!fam) throw new Error('family/not-found')
    const fams = L.get<Record<string, Family>>('families', {})
    fams[fam.id].members = Array.from(new Set([...fam.members, me.uid])); L.set('families', fams)
    await store.updateProfile(me.uid, { familyId: fam.id, role })
  },

  async leaveFamily(me: Profile) {
    if (!me.familyId) return
    if (cloudEnabled && fdb) {
      await updateDoc(doc(fdb, 'families', me.familyId), { members: arrayRemove(me.uid) })
    } else {
      const fams = L.get<Record<string, Family>>('families', {})
      if (fams[me.familyId]) fams[me.familyId].members = fams[me.familyId].members.filter((m) => m !== me.uid)
      L.set('families', fams)
    }
    await store.updateProfile(me.uid, { familyId: null })
  },

  watchFamily(fid: string, cb: (f: Family | null, members: Profile[]) => void): Unsub {
    if (cloudEnabled && fdb) {
      let unsubs: Unsub[] = []
      const un = onSnapshot(doc(fdb, 'families', fid), (s) => {
        unsubs.forEach((u) => u()); unsubs = []
        const fam = s.exists() ? (s.data() as Family) : null
        if (!fam) return cb(null, [])
        const map = new Map<string, Profile>()
        fam.members.forEach((uid) => unsubs.push(onSnapshot(doc(fdb!, 'users', uid), (ps) => {
          if (ps.exists()) map.set(uid, ps.data() as Profile)
          cb(fam, fam.members.map((m) => map.get(m)).filter(Boolean) as Profile[])
        })))
      })
      return () => { un(); unsubs.forEach((u) => u()) }
    }
    return watchLocal(() => {
      const fam = L.get<Record<string, Family>>('families', {})[fid] || null
      const users = L.get<Record<string, Profile>>('users', {})
      cb(fam, fam ? fam.members.map((m) => users[m]).filter(Boolean) : [])
    })
  },

  async sendNudge(fid: string, n: Omit<Nudge, 'id' | 'at'>) {
    if (cloudEnabled && fdb) { await addDoc(collection(fdb, 'families', fid, 'nudges'), { ...n, at: Date.now() }); return }
    const all = L.get<Nudge[]>('nudges.' + fid, [])
    all.unshift({ ...n, id: crypto.randomUUID(), at: Date.now() }); L.set('nudges.' + fid, all.slice(0, 50)); emit()
  },

  watchNudges(fid: string, cb: (n: Nudge[]) => void): Unsub {
    if (cloudEnabled && fdb) {
      return onSnapshot(query(collection(fdb, 'families', fid, 'nudges'), orderBy('at', 'desc'), limit(30)), (s) =>
        cb(s.docs.map((d) => ({ ...(d.data() as Nudge), id: d.id }))))
    }
    return watchLocal(() => cb(L.get<Nudge[]>('nudges.' + fid, [])))
  },

  /** The receiver answers a reminder; the sender sees it live. */
  async replyNudge(fid: string, id: string, reply: NudgeReply) {
    const patch = { reply, repliedAt: Date.now() }
    if (cloudEnabled && fdb) { await updateDoc(doc(fdb, 'families', fid, 'nudges', id), patch); return }
    const all = L.get<Nudge[]>('nudges.' + fid, []).map((n) => (n.id === id ? { ...n, ...patch } : n))
    L.set('nudges.' + fid, all); emit()
  },

  /* ---------------- parental lock ---------------- */
  async setLock(fid: string, cmd: LockCommand | { childUid: string; clear: true }) {
    if (cloudEnabled && fdb) {
      const ref = doc(fdb, 'families', fid, 'locks', cmd.childUid)
      if ('clear' in cmd) await deleteDoc(ref); else await setDoc(ref, cmd)
      return
    }
    const locks = L.get<Record<string, LockCommand>>('locks.' + fid, {})
    if ('clear' in cmd) delete locks[cmd.childUid]; else locks[cmd.childUid] = cmd
    L.set('locks.' + fid, locks); emit()
  },

  watchLocks(fid: string, cb: (l: Record<string, LockCommand>) => void): Unsub {
    if (cloudEnabled && fdb) {
      return onSnapshot(collection(fdb, 'families', fid, 'locks'), (s) => {
        const out: Record<string, LockCommand> = {}
        s.forEach((d) => (out[d.id] = d.data() as LockCommand)); cb(out)
      })
    }
    return watchLocal(() => cb(L.get<Record<string, LockCommand>>('locks.' + fid, {})))
  },

  /* ---------------- content & admin ---------------- */
  watchContent(cb: (c: AppContent) => void): Unsub {
    if (cloudEnabled && fdb) return onSnapshot(doc(fdb, 'content', 'main'), (s) => cb((s.data() as AppContent) || {}), () => cb({}))
    return watchLocal(() => cb(L.get<AppContent>('content', {})))
  },

  async saveContent(c: AppContent) {
    if (cloudEnabled && fdb) return setDoc(doc(fdb, 'content', 'main'), c, { merge: true })
    L.set('content', { ...L.get<AppContent>('content', {}), ...c }); emit()
  },

  async isAdmin(uid: string): Promise<boolean> {
    if (cloudEnabled && fdb) {
      try { return (await getDoc(doc(fdb, 'admins', uid))).exists() } catch { return false }
    }
    return true // demo mode: the person testing on this device is the owner
  },

  async listUsers(): Promise<Profile[]> {
    if (cloudEnabled && fdb) {
      const s = await getDocs(query(collection(fdb, 'users'), orderBy('createdAt', 'desc'), limit(500)))
      return s.docs.map((d) => d.data() as Profile)
    }
    return Object.values(L.get<Record<string, Profile>>('users', {}))
  },

  async stats() {
    if (cloudEnabled && fdb) {
      const [u, f] = await Promise.all([getCountFromServer(collection(fdb, 'users')), getCountFromServer(collection(fdb, 'families'))])
      return { users: u.data().count, families: f.data().count }
    }
    return { users: Object.keys(L.get('users', {})).length, families: Object.keys(L.get('families', {})).length }
  },
}
