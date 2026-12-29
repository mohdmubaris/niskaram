/**
 * Data layer. Uses Firebase (Auth + Firestore) when keys are configured, otherwise a
 * local "demo mode" backend so the whole app can be tried on one device with no setup.
 */
import { Capacitor } from '@capacitor/core'
import {
  browserLocalPersistence, browserSessionPersistence, createUserWithEmailAndPassword, deleteUser, EmailAuthProvider, GoogleAuthProvider,
  OAuthProvider, onAuthStateChanged, reauthenticateWithCredential, reauthenticateWithPopup, sendPasswordResetEmail, setPersistence, signInWithEmailAndPassword,
  signInWithCredential, signInWithPopup, signOut as fbSignOut, updateProfile as fbUpdateProfile,
} from 'firebase/auth'
import {
  arrayRemove, arrayUnion, collection, deleteDoc as fsDeleteDoc, doc, documentId, getCountFromServer,
  getDoc as fsGetDoc, getDocFromCache, getDocs as fsGetDocs, getDocsFromCache, limit, onSnapshot, orderBy, query,
  deleteField, setDoc as fsSetDoc, updateDoc as fsUpdateDoc, where, writeBatch,
  type CollectionReference, type DocumentData, type DocumentReference, type DocumentSnapshot, type Query, type QuerySnapshot,
  type SetOptions, type UpdateData, type WithFieldValue, type PartialWithFieldValue,
} from 'firebase/firestore'
import { auth, cloudEnabled, fdb } from './firebase'
import { dayKey, PRAYERS, type Prayer } from './prayer'
import { dayPoints, dayStats, mergeStats, newBadges, weekKeyOf, weekPointsFrom, type RewardsConfig, type Stats } from './rewards'
import { uid as newId } from './uid'
import { roleForRelation, type Relation } from './relations'
import type { Presence, Activity, AppContent, Controls, DayLog, Family, InboxItem, Nudge, NudgeReply, Profile, Status, UnlockRequest } from './types'

type Unsub = () => void
const AVATARS = ['🌙', '🌿', '⭐', '🌸', '🕌', '🌼', '🍃', '☀️']
const randomAvatar = () => AVATARS[Math.floor(Math.random() * AVATARS.length)]
// Invite codes come from the secure random generator (32 symbols, so no modulo bias).
const makeCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('')

export const isNative = Capacitor.isNativePlatform() || navigator.userAgent.includes('Electron')

export function countDone(log?: DayLog) {
  return PRAYERS.filter((p) => log?.[p] && log[p] !== 'missed').length
}

/** Consecutive days with all five prayers logged (today counts once it is complete). */
function streakFrom(h: Record<string, DayLog>) {
  let streak = 0
  for (let i = 0; i < 120; i++) {
    const d = new Date(); d.setDate(d.getDate() - i)
    const log = h[dayKey(d)]
    if (countDone(log) === 5) streak++
    else if (log?.excused) continue // excused days (period, illness, travel) keep the streak without adding to it
    else if (i > 0) break
  }
  return streak
}

/* ------------------------------------------------------------------ */
/* Demo (local) backend                                                */
/* ------------------------------------------------------------------ */
/*
 * Offline-first Firestore. The phone keeps a copy of the account's data (see firebase.ts), so:
 *  - reads use the server when it answers quickly, otherwise the copy on the phone (never "client is offline" errors);
 *  - saves land in the phone's copy at once and are sent to the account by Firestore when the phone is back online.
 *    We don't wait for the server to confirm them, so nothing hangs while offline.
 */
const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false
const later = <T>(ms: number, v: T) => new Promise<T>((r) => setTimeout(() => r(v), ms))
const TIMED_OUT = Symbol('timeout')

function missingSnap<T>(ref: DocumentReference<T>): DocumentSnapshot<T> {
  return { id: ref.id, ref, exists: () => false, data: () => undefined, get: () => undefined, metadata: { fromCache: true, hasPendingWrites: false, isEqual: () => false } } as unknown as DocumentSnapshot<T>
}
async function getDoc<T>(ref: DocumentReference<T>): Promise<DocumentSnapshot<T>> {
  if (!isOffline()) {
    try {
      const r = await Promise.race([fsGetDoc(ref), later(5000, TIMED_OUT)])
      if (r !== TIMED_OUT) return r
    } catch { /* fall back to the phone's copy */ }
  }
  try { return await getDocFromCache(ref) } catch { return missingSnap(ref) }
}
async function getDocs<T>(q: Query<T>): Promise<QuerySnapshot<T>> {
  if (!isOffline()) {
    try {
      const r = await Promise.race([fsGetDocs(q), later(5000, TIMED_OUT)])
      if (r !== TIMED_OUT) return r
    } catch { /* fall back to the phone's copy */ }
  }
  return getDocsFromCache(q)
}
/** Wait for the server briefly (to surface real errors such as "no permission"); offline, don't wait at all. */
function saved(p: Promise<unknown>): Promise<void> {
  p.catch((e) => console.warn('save', e))
  return isOffline() ? Promise.resolve() : Promise.race([p.then(() => undefined), later(3000, undefined)])
}
function setDoc<T>(ref: DocumentReference<T>, data: WithFieldValue<T> | PartialWithFieldValue<T>, opts?: SetOptions): Promise<void> {
  return saved(opts ? fsSetDoc(ref, data as PartialWithFieldValue<T>, opts) : fsSetDoc(ref, data as WithFieldValue<T>))
}
function updateDoc<T>(ref: DocumentReference<T>, data: UpdateData<DocumentData>): Promise<void> {
  return saved(fsUpdateDoc(ref as DocumentReference<DocumentData>, data))
}
function deleteDoc<T>(ref: DocumentReference<T>): Promise<void> { return saved(fsDeleteDoc(ref)) }
function addDoc<T>(col: CollectionReference<T>, data: WithFieldValue<T>): Promise<DocumentReference<T>> {
  const ref = doc(col)
  return saved(fsSetDoc(ref, data)).then(() => ref)
}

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
  const data = new TextEncoder().encode('niskaram:' + s)
  if (globalThis.crypto?.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', data)
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('')
  }
  // Fallback for non-https pages (demo mode only): simple FNV-1a, never used for cloud accounts.
  let h = 0x811c9dc5
  for (const b of data) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0 }
  return 'fnv' + h.toString(16)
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
const SIGNED_IN = 'nk.signedIn'
/** The last profile seen on this phone: the app opens straight into it (also offline). */
const PROFILE_CACHE = 'nk.profile'
/** True when this phone was signed in last time (so the app keeps its splash instead of the sign-in page). */
export function wasSignedIn() {
  try { return !!localStorage.getItem(SIGNED_IN) || !!demoSession() } catch { return false }
}
function cachedProfile(): Profile | null {
  try {
    const p = JSON.parse(localStorage.getItem(PROFILE_CACHE) || 'null') as Profile | null
    return p && typeof p.uid === 'string' && localStorage.getItem(SIGNED_IN) ? p : null
  } catch { return null }
}
function forgetSession() {
  try { localStorage.removeItem(SIGNED_IN); localStorage.removeItem(PROFILE_CACHE) } catch { /* ignore */ }
}

export const store = {
  cloud: cloudEnabled,

  /* ---------------- auth ---------------- */
  onUser(cb: (p: Profile | null) => void): Unsub {
    if (cloudEnabled && auth && fdb) {
      let unsubProfile: Unsub | null = null
      let signOutTimer: ReturnType<typeof setTimeout> | undefined
      // Signed in last time: open straight into the app with the saved profile (no sign-in
      // page, no waiting, works offline). Firebase confirms the session in the background.
      const cached = cachedProfile()
      if (cached) cb(cached)
      // Not signed in before: wait a little for Firebase, then show the sign-in page.
      const failsafe = cached ? undefined : setTimeout(() => cb(null), 6000)
      const unsub = onAuthStateChanged(auth, async (u) => {
        clearTimeout(failsafe)
        clearTimeout(signOutTimer)
        unsubProfile?.()
        unsubProfile = null
        if (!u) {
          // The phone's web view sometimes reports "no user" for a moment while it restores the
          // session. Only an explicit sign-out (which clears the flag first) counts at once;
          // otherwise give it a few seconds before showing the sign-in page.
          if (!localStorage.getItem(SIGNED_IN)) return cb(null)
          signOutTimer = setTimeout(() => { if (!auth?.currentUser) { forgetSession(); cb(null) } }, 8000)
          return
        }
        localStorage.setItem(SIGNED_IN, '1')
        const ref = doc(fdb!, 'users', u.uid)
        // Listen straight away (no separate read and no waiting for the server to confirm a new profile),
        // so a brand-new account (e.g. Sign in with Apple) opens the app in a moment, not 10-15 seconds.
        let creating = false
        unsubProfile = onSnapshot(ref, (s) => {
          if (!s.exists()) {
            // An empty answer from the offline cache isn't "no profile": wait for the server.
            if (s.metadata.fromCache || creating) return
            creating = true
            const p: Profile = { uid: u.uid, name: u.displayName || u.email?.split('@')[0] || 'Friend', email: u.email || '', role: 'adult', avatar: randomAvatar(), familyId: null, streak: 0, qada: 0, createdAt: Date.now() }
            // Saved on the phone first, so this listener fires again at once with the new profile.
            setDoc(ref, p).catch(() => { creating = false })
            return
          }
          const p = s.data() as Profile
          try { localStorage.setItem(PROFILE_CACHE, JSON.stringify(p)) } catch { /* ignore */ }
          cb(p)
        }, () => { /* offline or no access: keep what's on screen */ })
      })
      return () => { clearTimeout(failsafe); clearTimeout(signOutTimer); unsub(); unsubProfile?.() }
    }
    return watchLocal(() => {
      const uid = demoSession()
      cb(uid ? L.get<Record<string, Profile>>('users', {})[uid] ?? null : null)
    })
  },

  async signUp(name: string, email: string, password: string, remember: boolean) {
    if (cloudEnabled && auth && fdb) {
      if (!Capacitor.isNativePlatform()) await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence)
      const cred = await createUserWithEmailAndPassword(auth, email, password)
      await fbUpdateProfile(cred.user, { displayName: name })
      await setDoc(doc(fdb, 'users', cred.user.uid), { uid: cred.user.uid, name, email, role: 'adult', avatar: randomAvatar(), familyId: null, streak: 0, qada: 0, createdAt: Date.now() } satisfies Profile)
      return
    }
    const accounts = L.get<Record<string, { uid: string; pw: string }>>('accounts', {})
    const key = email.trim().toLowerCase()
    if (accounts[key]) throw new Error('auth/email-already-in-use')
    const uid = 'local-' + newId()
    accounts[key] = { uid, pw: await hash(password) }
    const users = L.get<Record<string, Profile>>('users', {})
    users[uid] = { uid, name, email: key, role: 'adult', avatar: randomAvatar(), familyId: null, streak: 0, qada: 0, createdAt: Date.now() }
    L.set('accounts', accounts); L.set('users', users)
    ;(remember ? localStorage : sessionStorage).setItem('nk.demo.session', uid)
    emit()
  },

  async signIn(email: string, password: string, remember: boolean) {
    if (cloudEnabled && auth) {
      if (!Capacitor.isNativePlatform()) await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence)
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
    if (Capacitor.isNativePlatform()) {
      // Phones: the system Google / Apple sheet, then hand the token to Firebase.
      const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication')
      if (provider === 'google') {
        const r = await FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true })
        if (!r.credential?.idToken) throw Object.assign(new Error('cancelled'), { code: 'auth/popup-closed-by-user' })
        await signInWithCredential(auth, GoogleAuthProvider.credential(r.credential.idToken, r.credential.accessToken))
      } else {
        if (Capacitor.getPlatform() !== 'ios') throw Object.assign(new Error('apple-ios-only'), { code: 'apple-ios-only' })
        const r = await FirebaseAuthentication.signInWithApple({ skipNativeAuth: true })
        if (!r.credential?.idToken) throw Object.assign(new Error('cancelled'), { code: 'auth/popup-closed-by-user' })
        await signInWithCredential(auth, new OAuthProvider('apple.com').credential({ idToken: r.credential.idToken, rawNonce: r.credential.nonce }))
      }
      return
    }
    if (isNative) throw Object.assign(new Error('desktop-social'), { code: 'desktop-social' })
    const p = provider === 'google' ? new GoogleAuthProvider() : new OAuthProvider('apple.com')
    if (provider === 'apple') { (p as OAuthProvider).addScope('email'); (p as OAuthProvider).addScope('name') }
    await setPersistence(auth, browserLocalPersistence)
    await signInWithPopup(auth, p)
  },

  /** How this account signs in, so account deletion can ask the right confirmation. */
  signInMethod(): 'password' | 'google' | 'apple' | 'demo' {
    if (!cloudEnabled || !auth?.currentUser) return 'demo'
    const ids = auth.currentUser.providerData.map((p) => p.providerId)
    return ids.includes('apple.com') ? 'apple' : ids.includes('google.com') ? 'google' : 'password'
  },

  /** Confirm it's really you (fresh sign-in) right before deleting, so the delete never stops half way. */
  async confirmIdentity(password?: string) {
    const u = auth?.currentUser
    if (!cloudEnabled || !auth || !u) return
    const how = store.signInMethod()
    if (how === 'password') {
      if (!u.email || !password) throw Object.assign(new Error('needs-password'), { code: 'auth/missing-password' })
      await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, password))
      return
    }
    if (Capacitor.isNativePlatform()) {
      const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication')
      if (how === 'google') {
        const r = await FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true })
        if (!r.credential?.idToken) throw Object.assign(new Error('cancelled'), { code: 'auth/popup-closed-by-user' })
        await reauthenticateWithCredential(u, GoogleAuthProvider.credential(r.credential.idToken, r.credential.accessToken))
      } else {
        const r = await FirebaseAuthentication.signInWithApple({ skipNativeAuth: true })
        if (!r.credential?.idToken) throw Object.assign(new Error('cancelled'), { code: 'auth/popup-closed-by-user' })
        await reauthenticateWithCredential(u, new OAuthProvider('apple.com').credential({ idToken: r.credential.idToken, rawNonce: r.credential.nonce }))
      }
      return
    }
    await reauthenticateWithPopup(u, how === 'google' ? new GoogleAuthProvider() : new OAuthProvider('apple.com'))
  },

  /**
   * Delete my account: salah history, device tokens, usage record, profile and the sign-in itself.
   * Confirms the user's identity first (password, Apple or Google), then leaves the family and removes everything.
   */
  async deleteAccount(me: Profile, password?: string) {
    if (!cloudEnabled) {
      // Demo mode: everything lives on this device, so remove it here.
      const accounts = L.get<Record<string, { uid: string; pw: string }>>('accounts', {})
      for (const k of Object.keys(accounts)) if (accounts[k].uid === me.uid) delete accounts[k]
      const users = L.get<Record<string, Profile>>('users', {})
      delete users[me.uid]
      L.set('accounts', accounts); L.set('users', users)
      return store.signOut()
    }
    if (!(fdb && auth?.currentUser)) throw new Error('needs-cloud')
    if (isOffline()) throw Object.assign(new Error('offline'), { code: 'auth/network-request-failed' })
    const u = auth.currentUser
    if (u.uid !== me.uid) throw new Error('auth/invalid-user-token')
    const db = fdb
    // Start reading what to remove right away, while the person confirms with Apple, Google or
    // their password, so no time is lost after they confirm.
    const sub = (name: string) => fsGetDocs(collection(db, 'users', me.uid, name)).catch(() => null)
    const reads = Promise.all([
      sub('days'), sub('tokens'), sub('inbox'),
      fsGetDocs(query(collection(db, 'liveActivities'), where('uid', '==', me.uid))).catch(() => null),
    ])
    // Apple and Google only need to be asked again if the last sign-in is more than a few minutes old
    // (Firebase needs a recent sign-in to remove the account). A password is always checked.
    const last = Date.parse(u.metadata.lastSignInTime || '') || 0
    const recent = Date.now() - last < 4 * 60 * 1000
    if (store.signInMethod() === 'password' || !recent) await store.confirmIdentity(password)
    const [days, tokens, inbox, live] = await reads
    // One batched write removes the profile and all its data (instead of one round trip per document).
    // These wait for the server: the sign-in is removed right after, so a queued delete could never be sent.
    const mine: DocumentReference[] = [...(days?.docs || []), ...(tokens?.docs || []), ...(inbox?.docs || [])].map((d) => d.ref)
    mine.push(doc(db, 'users', me.uid))
    const commits: Promise<unknown>[] = []
    for (let k = 0; k < mine.length; k += 450) {
      const b = writeBatch(db)
      mine.slice(k, k + 450).forEach((r) => b.delete(r))
      commits.push(b.commit())
    }
    // Best effort, at the same time: these may be absent or owned by rules that differ.
    const extra = [
      me.familyId ? fsUpdateDoc(doc(db, 'families', me.familyId), { members: arrayRemove(me.uid) }) : null,
      fsDeleteDoc(doc(db, 'presence', me.uid)),
      ...(live?.docs || []).map((d) => fsDeleteDoc(d.ref)),
    ].filter(Boolean).map((x) => (x as Promise<unknown>).catch(() => {}))
    await Promise.all([...commits, ...extra])
    forgetSession()
    try {
      await deleteUser(u).catch(async (e) => {
        // Sign-in turned out too old: ask Apple/Google once, then finish.
        if ((e as { code?: string }).code !== 'auth/requires-recent-login') throw e
        await store.confirmIdentity(password)
        await deleteUser(u)
      })
    } catch (e) { localStorage.setItem(SIGNED_IN, '1'); throw e }
  },

  async resetPassword(email: string) {
    if (cloudEnabled && auth) return sendPasswordResetEmail(auth, email)
    throw new Error('needs-cloud')
  },

  async signOut() {
    forgetSession()
    if (cloudEnabled && auth) return fbSignOut(auth)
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
    if (cloudEnabled && fdb) {
      // Show the day at once from the phone (works offline, even before Firestore has answered),
      // then follow Firestore, which also sends anything saved offline once the phone is online again.
      const mk = `nk.day.${uid}.${key}`
      let saved: DayLog | null = null
      try { saved = JSON.parse(localStorage.getItem(mk) || 'null') as DayLog | null } catch { /* ignore */ }
      let shown = false
      const show = (d: DayLog) => { shown = true; cb(d) }
      if (saved) show(saved)
      const fallback = setTimeout(() => { if (!shown) show({}) }, isOffline() ? 0 : 1500)
      const un = onSnapshot(doc(fdb, 'users', uid, 'days', key), (s) => {
        if (!s.exists() && s.metadata.fromCache && shown) return // nothing cached yet: keep what's on screen
        clearTimeout(fallback)
        const d = (s.data() as DayLog) || {}
        try { localStorage.setItem(mk, JSON.stringify(d)) } catch { /* ignore */ }
        show(d)
      }, () => { clearTimeout(fallback); if (!shown) show(saved || {}) })
      return () => { clearTimeout(fallback); un() }
    }
    return watchLocal(() => cb(L.get<Record<string, DayLog>>('days', {})[`${uid}/${key}`] || {}))
  },

  async setStatus(uid: string, key: string, prayer: Prayer | 'fast', status: Status | boolean | null, me?: Profile) {
    const apply = (cur: DayLog) => {
      const next = { ...cur, at: { ...(cur.at || {}) } } as DayLog & Record<string, unknown>
      if (status === null) { delete next[prayer]; if (prayer !== 'fast') delete next.at![prayer] }
      else { (next as Record<string, unknown>)[prayer] = status; if (prayer !== 'fast') next.at![prayer] = Date.now() }
      return next as DayLog
    }
    let before: DayLog = {}, after: DayLog
    if (cloudEnabled && fdb) {
      const ref = doc(fdb, 'users', uid, 'days', key)
      const snap = await getDoc(ref)
      before = (snap.data() as DayLog) || {}
      after = apply(before)
      // Merge only this prayer, so a save made offline never wipes prayers marked on another device.
      const on = status !== null
      await setDoc(ref, (prayer === 'fast'
        ? { fast: on ? status : deleteField() }
        : { [prayer]: on ? status : deleteField(), at: { [prayer]: on ? Date.now() : deleteField() } }) as PartialWithFieldValue<DayLog>, { merge: true })
    } else {
      const days = L.get<Record<string, DayLog>>('days', {})
      before = days[`${uid}/${key}`] || {}
      after = apply(before)
      days[`${uid}/${key}`] = after
      L.set('days', days); emit()
    }
    if (me?.familyId && me.share !== false && prayer !== 'fast' && typeof status === 'string') {
      store.addActivity(me.familyId, { uid, name: me.name, avatar: me.avatar, prayer, status, at: Date.now() }).catch(() => {})
    }
    return store.refreshRewards(uid, before, after)
  },

  async getProfile(uid: string): Promise<Profile | null> {
    if (cloudEnabled && fdb) { const s = await getDoc(doc(fdb, 'users', uid)); return s.exists() ? (s.data() as Profile) : null }
    return L.get<Record<string, Profile>>('users', {})[uid] || null
  },

  /**
   * Recomputes streak, points, this week's points and badges after a change.
   * Returns the points just gained (or lost) and any badges newly earned, for a little celebration.
   */
  async refreshRewards(uid: string, before?: DayLog, after?: DayLog, bump: { nudgesSent?: number; tasbih?: number } = {}): Promise<{ delta: number; badges: string[] }> {
    const [h, prof] = await Promise.all([store.history(uid, 120), store.getProfile(uid)])
    const streak = streakFrom(h)
    // Points and badges are always counted for everyone; the family setting only controls sharing.
    const delta = before || after ? dayPoints(after) - dayPoints(before) : 0
    // First time: count what's already in the log (last 120 days) instead of starting from zero.
    const fromHistory = () => Object.values(h).reduce<Stats>((a, d) => mergeStats(a, dayStats(d)), {})
    const points = prof?.points === undefined ? Object.values(h).reduce((a, d) => a + dayPoints(d), 0) : Math.max(0, (prof.points || 0) + delta)
    const stats = prof?.stats === undefined ? fromHistory() : mergeStats(mergeStats(prof.stats, dayStats(before), -1), dayStats(after))
    const bestStreak = Math.max(prof?.bestStreak || 0, streak)
    const nudgesSent = (prof?.nudgesSent || 0) + (bump.nudgesSent || 0)
    const tasbihTotal = (prof?.tasbihTotal || 0) + (bump.tasbih || 0)
    const owned = prof?.badges || []
    const earned = newBadges({ stats, streak, bestStreak, points, nudgesSent, tasbih: tasbihTotal }, owned)
    await store.updateProfile(uid, {
      streak, bestStreak, points, stats, nudgesSent, tasbihTotal, weekPoints: weekPointsFrom(h), weekKey: weekKeyOf(),
      ...(earned.length ? { badges: [...owned, ...earned] } : {}),
    })
    // Let the UI celebrate (+points toast, badge pop-up) wherever the change came from.
    if (delta > 0 || earned.length) window.dispatchEvent(new CustomEvent('nk-rewards', { detail: { delta, badges: earned } }))
    return { delta, badges: earned }
  },

  /** Merge a few fields into a day (habits, excused, qada ticks, salawat…). */
  async patchDay(uid: string, key: string, patch: Partial<DayLog>) {
    if (cloudEnabled && fdb) { await setDoc(doc(fdb, 'users', uid, 'days', key), patch, { merge: true }) }
    else {
      const days = L.get<Record<string, DayLog>>('days', {})
      const cur = days[`${uid}/${key}`] || {}
      days[`${uid}/${key}`] = { ...cur, ...patch, habits: { ...(cur.habits || {}), ...(patch.habits || {}) }, qadaDone: { ...(cur.qadaDone || {}), ...(patch.qadaDone || {}) } }
      L.set('days', days); emit()
    }
    if ('excused' in patch) await store.refreshRewards(uid)
  },

  async addShukr(uid: string, key: string, text: string) {
    let before: DayLog = {}
    if (cloudEnabled && fdb) {
      const ref = doc(fdb, 'users', uid, 'days', key)
      before = ((await getDoc(ref)).data() as DayLog) || {}
      await setDoc(ref, { shukr: arrayUnion(text) }, { merge: true })
    } else {
      const days = L.get<Record<string, DayLog>>('days', {})
      before = days[`${uid}/${key}`] || {}
      days[`${uid}/${key}`] = { ...before, shukr: [...(before.shukr || []), text] }
      L.set('days', days); emit()
    }
    await store.refreshRewards(uid, before, { ...before, shukr: [...(before.shukr || []), text] })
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

  /** Day logs between two day keys (inclusive), e.g. one calendar month. */
  async range(uid: string, from: string, to: string): Promise<Record<string, DayLog>> {
    if (cloudEnabled && fdb) {
      const snap = await getDocs(query(collection(fdb, 'users', uid, 'days'), where(documentId(), '>=', from), where(documentId(), '<=', to)))
      const out: Record<string, DayLog> = {}
      snap.forEach((d) => (out[d.id] = d.data() as DayLog))
      return out
    }
    const all = L.get<Record<string, DayLog>>('days', {})
    const pre = `${uid}/`
    return Object.fromEntries(Object.entries(all).filter(([k]) => k.startsWith(pre) && k.slice(pre.length) >= from && k.slice(pre.length) <= to).map(([k, v]) => [k.slice(pre.length), v]))
  },

  /** Consecutive days with all five prayers logged (today counts once it is complete). */
  async computeStreak(uid: string) {
    return streakFrom(await store.history(uid, 120))
  },

  /* ---------------- family ---------------- */
  async createFamily(me: Profile, name: string, relation: Relation = 'father'): Promise<Family> {
    const code = makeCode()
    const role = roleForRelation(relation) === 'child' ? 'parent' : roleForRelation(relation) || 'parent'
    if (cloudEnabled && fdb) {
      const ref = doc(collection(fdb, 'families'))
      const fam: Family = { id: ref.id, name, code, ownerUid: me.uid, members: [me.uid], roles: { [me.uid]: relation } }
      await setDoc(ref, fam)
      await setDoc(doc(fdb, 'familyCodes', code), { familyId: ref.id })
      await updateDoc(doc(fdb, 'users', me.uid), { familyId: ref.id, role, relation })
      return fam
    }
    const id = 'fam-' + newId().slice(0, 8)
    const fams = L.get<Record<string, Family>>('families', {})
    const fam: Family = { id, name, code, ownerUid: me.uid, members: seedSampleFamily(id, me.uid), roles: { [me.uid]: relation } }
    fams[id] = fam; L.set('families', fams)
    await store.updateProfile(me.uid, { familyId: id, role, relation })
    return fam
  },

  /** Join with the invite code, saying who you are (Mother, Son…). The family's creator can change it later. */
  async joinFamily(me: Profile, code: string, relation: Relation) {
    code = code.trim().toUpperCase()
    const role = roleForRelation(relation) || 'adult'
    if (cloudEnabled && fdb) {
      const c = await getDoc(doc(fdb, 'familyCodes', code))
      if (!c.exists()) throw new Error('family/not-found')
      const fid = (c.data() as { familyId: string }).familyId
      // The rules let you add yourself to a family only after saving the invite code you were given.
      await updateDoc(doc(fdb, 'users', me.uid), { joinCode: code })
      await updateDoc(doc(fdb, 'families', fid), { members: arrayUnion(me.uid) })
      await updateDoc(doc(fdb, 'users', me.uid), { familyId: fid, role, relation })
      return
    }
    const fam = Object.values(L.get<Record<string, Family>>('families', {})).find((f) => f.code === code)
    if (!fam) throw new Error('family/not-found')
    const fams = L.get<Record<string, Family>>('families', {})
    fams[fam.id].members = Array.from(new Set([...fam.members, me.uid])); L.set('families', fams)
    await store.updateProfile(me.uid, { familyId: fam.id, role, relation })
  },

  /** The family's creator sets who is who. Each member's own app then applies it to their profile. */
  async setMemberRelation(fid: string, uid: string, relation: Relation) {
    if (cloudEnabled && fdb) {
      await updateDoc(doc(fdb, 'families', fid), { [`roles.${uid}`]: relation })
      // apply it to their profile too, so the permissions change now (their phone also catches up)
      await this.applyMemberRole(uid, relation).catch(() => {})
      return
    }
    const fams = L.get<Record<string, Family>>('families', {})
    if (!fams[fid]) return
    fams[fid].roles = { ...(fams[fid].roles || {}), [uid]: relation }
    L.set('families', fams)
    // demo mode: sample members have no app of their own, so apply it directly
    const users = L.get<Record<string, Profile>>('users', {})
    if (users[uid]) { users[uid] = { ...users[uid], relation, role: roleForRelation(relation) || users[uid].role }; L.set('users', users) }
    emit()
  },

  /** A parent sets another member's relation and permission role on their profile. */
  async applyMemberRole(uid: string, relation: Relation) {
    const role = roleForRelation(relation)
    if (!role) return
    if (cloudEnabled && fdb) {
      if (uid === auth?.currentUser?.uid) return
      await updateDoc(doc(fdb, 'users', uid), { role, relation, ...(role === 'child' ? { share: true } : {}) })
      return
    }
    const users = L.get<Record<string, Profile>>('users', {})
    if (users[uid]) { users[uid] = { ...users[uid], relation, role }; L.set('users', users); emit() }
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
    const clean = Object.fromEntries(Object.entries(n).filter(([, v]) => v !== undefined))
    if (cloudEnabled && fdb) await addDoc(collection(fdb, 'families', fid, 'nudges'), { ...clean, at: Date.now() })
    else {
      const all = L.get<Nudge[]>('nudges.' + fid, [])
      all.unshift({ ...n, id: newId(), at: Date.now() }); L.set('nudges.' + fid, all.slice(0, 50)); emit()
    }
    // Count it for the Cheerleader badges.
    await store.refreshRewards(n.from, undefined, undefined, { nudgesSent: 1 })
  },

  /** Adds finished tasbih counts to the all-time total (for the Dhikr badges). */
  async addTasbih(uid: string, n: number) {
    if (n > 0) await store.refreshRewards(uid, undefined, undefined, { tasbih: n })
  },

  /* ---------------- rewards config (owner) ---------------- */
  watchRewardsConfig(cb: (c: RewardsConfig | null) => void): Unsub {
    if (cloudEnabled && fdb) return onSnapshot(doc(fdb, 'content', 'rewards'), (s) => cb((s.data() as RewardsConfig) || null), () => cb(null))
    return watchLocal(() => cb(L.get<RewardsConfig | null>('rewards', null)))
  },
  async saveRewardsConfig(c: RewardsConfig) {
    if (cloudEnabled && fdb) { await setDoc(doc(fdb, 'content', 'rewards'), c); return }
    L.set('rewards', c); emit()
  },

  async saveToken(uid: string, token: string, platform: string) {
    if (!(cloudEnabled && fdb)) return
    await setDoc(doc(fdb, 'users', uid, 'tokens', token), { platform, at: Date.now() })
  },

  /** iPhone Dynamic Island schedule for this device (the server starts the island at the right time). */
  async saveLive(id: string, data: Record<string, unknown>) {
    if (!(cloudEnabled && fdb)) return
    await setDoc(doc(fdb, 'liveActivities', id), data, { merge: true })
  },
  async deleteLive(id: string) {
    if (!(cloudEnabled && fdb)) return
    await deleteDoc(doc(fdb, 'liveActivities', id)).catch(() => {})
  },

  async getRequest(fid: string, id: string): Promise<UnlockRequest | null> {
    if (cloudEnabled && fdb) { const s = await getDoc(doc(fdb, 'families', fid, 'requests', id)); return s.exists() ? { ...(s.data() as UnlockRequest), id } : null }
    return L.get<UnlockRequest[]>('requests.' + fid, []).find((r) => r.id === id) || null
  },

  async replyNudge(fid: string, id: string, reply: NudgeReply) {
    if (cloudEnabled && fdb) { await updateDoc(doc(fdb, 'families', fid, 'nudges', id), { reply, repliedAt: Date.now() }); return }
    const all = L.get<Nudge[]>('nudges.' + fid, [])
    L.set('nudges.' + fid, all.map((n) => (n.id === id ? { ...n, reply, repliedAt: Date.now() } : n))); emit()
  },

  watchNudges(fid: string, cb: (n: Nudge[]) => void): Unsub {
    if (cloudEnabled && fdb) {
      return onSnapshot(query(collection(fdb, 'families', fid, 'nudges'), orderBy('at', 'desc'), limit(30)), (s) =>
        cb(s.docs.map((d) => ({ ...(d.data() as Nudge), id: d.id }))))
    }
    return watchLocal(() => cb(L.get<Nudge[]>('nudges.' + fid, [])))
  },

  /* ---------------- notification centre (users/{uid}/inbox) ---------------- */
  watchInbox(uid: string, cb: (items: InboxItem[]) => void): Unsub {
    if (cloudEnabled && fdb) {
      return onSnapshot(query(collection(fdb, 'users', uid, 'inbox'), orderBy('at', 'desc'), limit(60)), (s) =>
        cb(s.docs.map((d) => {
          const v = d.data() as Omit<InboxItem, 'id' | 'at'> & { at?: unknown }
          const at = typeof v.at === 'number' ? v.at : (v.at as { toMillis?: () => number } | undefined)?.toMillis?.() || Date.now()
          return { ...v, id: d.id, at } as InboxItem
        })), () => cb([]))
    }
    return watchLocal(() => cb(L.get<InboxItem[]>('inbox.' + uid, [])))
  },

  async addInbox(uid: string, item: Omit<InboxItem, 'id' | 'at' | 'read'>) {
    const clean = { kind: item.kind.slice(0, 20), title: item.title.slice(0, 120), body: (item.body || '').slice(0, 400), link: (item.link || '').slice(0, 80), at: Date.now(), read: false }
    if (cloudEnabled && fdb) { await addDoc(collection(fdb, 'users', uid, 'inbox'), clean); return }
    L.set('inbox.' + uid, [{ ...clean, id: newId() }, ...L.get<InboxItem[]>('inbox.' + uid, [])].slice(0, 60)); emit()
  },

  async markInboxRead(uid: string, ids: string[]) {
    if (!ids.length) return
    if (cloudEnabled && fdb) { const db = fdb; await Promise.all(ids.map((id) => updateDoc(doc(db, 'users', uid, 'inbox', id), { read: true }).catch(() => {}))); return }
    L.set('inbox.' + uid, L.get<InboxItem[]>('inbox.' + uid, []).map((n) => (ids.includes(n.id) ? { ...n, read: true } : n))); emit()
  },

  async removeInbox(uid: string, ids: string[]) {
    if (!ids.length) return
    if (cloudEnabled && fdb) { const db = fdb; await Promise.all(ids.map((id) => deleteDoc(doc(db, 'users', uid, 'inbox', id)).catch(() => {}))); return }
    L.set('inbox.' + uid, L.get<InboxItem[]>('inbox.' + uid, []).filter((n) => !ids.includes(n.id))); emit()
  },

  /* ---------------- family activity ---------------- */
  async addActivity(fid: string, a: Omit<Activity, 'id'>) {
    if (cloudEnabled && fdb) { await addDoc(collection(fdb, 'families', fid, 'activity'), a); return }
    const all = L.get<Activity[]>('activity.' + fid, [])
    all.unshift({ ...a, id: newId() }); L.set('activity.' + fid, all.slice(0, 60)); emit()
  },

  watchActivity(fid: string, cb: (a: Activity[]) => void): Unsub {
    if (cloudEnabled && fdb) {
      return onSnapshot(query(collection(fdb, 'families', fid, 'activity'), orderBy('at', 'desc'), limit(25)), (s) =>
        cb(s.docs.map((d) => ({ ...(d.data() as Activity), id: d.id }))), () => cb([]))
    }
    return watchLocal(() => cb(L.get<Activity[]>('activity.' + fid, [])))
  },

  /* ---------------- parental controls ---------------- */
  async setControls(fid: string, childUid: string, patch: Partial<Controls>) {
    const data = { ...patch, childUid, updatedAt: Date.now() }
    if (cloudEnabled && fdb) { await setDoc(doc(fdb, 'families', fid, 'controls', childUid), data, { merge: true }); return }
    const all = L.get<Record<string, Controls>>('controls.' + fid, {})
    all[childUid] = { ...(all[childUid] || { childUid }), ...data }
    L.set('controls.' + fid, all); emit()
  },

  watchControls(fid: string, cb: (c: Record<string, Controls>) => void): Unsub {
    if (cloudEnabled && fdb) {
      return onSnapshot(collection(fdb, 'families', fid, 'controls'), (s) => {
        const out: Record<string, Controls> = {}
        s.forEach((d) => (out[d.id] = d.data() as Controls)); cb(out)
      }, () => cb({}))
    }
    return watchLocal(() => cb(L.get<Record<string, Controls>>('controls.' + fid, {})))
  },

  async requestUnlock(fid: string, r: Omit<UnlockRequest, 'id' | 'status' | 'at'>) {
    const data = { ...r, status: 'pending' as const, at: Date.now() }
    if (cloudEnabled && fdb) { await addDoc(collection(fdb, 'families', fid, 'requests'), data); return }
    const all = L.get<UnlockRequest[]>('requests.' + fid, [])
    all.unshift({ ...data, id: newId() }); L.set('requests.' + fid, all.slice(0, 40)); emit()
  },

  /** A child asks the parents for permission to leave the family. */
  async requestLeave(fid: string, me: Profile, note: string) {
    const id = 'leave_' + me.uid
    const data: UnlockRequest = { id, childUid: me.uid, childName: me.name, minutes: 0, note, status: 'pending', type: 'leave', at: Date.now() }
    if (cloudEnabled && fdb) { const { id: _id, ...rest } = data; void _id; await setDoc(doc(fdb, 'families', fid, 'requests', id), rest); return }
    const all = L.get<UnlockRequest[]>('requests.' + fid, []).filter((r) => r.id !== id)
    all.unshift(data); L.set('requests.' + fid, all); emit()
  },

  watchRequests(fid: string, cb: (r: UnlockRequest[]) => void): Unsub {
    if (cloudEnabled && fdb) {
      return onSnapshot(query(collection(fdb, 'families', fid, 'requests'), orderBy('at', 'desc'), limit(20)), (s) =>
        cb(s.docs.map((d) => ({ ...(d.data() as UnlockRequest), id: d.id }))), () => cb([]))
    }
    return watchLocal(() => cb(L.get<UnlockRequest[]>('requests.' + fid, [])))
  },

  async decideRequest(fid: string, req: UnlockRequest, approve: boolean, by: string) {
    const patch = { status: approve ? 'approved' : 'denied', decidedBy: by, decidedAt: Date.now() } as const
    if (cloudEnabled && fdb) await updateDoc(doc(fdb, 'families', fid, 'requests', req.id), patch)
    else {
      const all = L.get<UnlockRequest[]>('requests.' + fid, []).map((r) => (r.id === req.id ? { ...r, ...patch } : r))
      L.set('requests.' + fid, all); emit()
    }
    if (approve && req.type !== 'leave' && req.minutes > 0) await store.setControls(fid, req.childUid, { unlockUntil: Date.now() + req.minutes * 60000, updatedBy: by })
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
    // Demo mode (no cloud keys): only a local development/demo build treats the tester as owner.
    // A real build that somehow lost its keys must never show the admin dashboard to everyone.
    return import.meta.env.DEV || import.meta.env.MODE === 'demo'
  },

  async listUsers(): Promise<Profile[]> {
    if (cloudEnabled && fdb) {
      const s = await getDocs(query(collection(fdb, 'users'), orderBy('createdAt', 'desc'), limit(5000)))
      return s.docs.map((d) => d.data() as Profile)
    }
    return Object.values(L.get<Record<string, Profile>>('users', {}))
  },

  /** Heartbeat for admin analytics (country, device, last seen). Private to the admin by rules. */
  async touchPresence(p: Omit<Presence, 'months' | 'firstSeen'>) {
    const month = new Date().toISOString().slice(0, 7)
    if (cloudEnabled && fdb) {
      await setDoc(doc(fdb, 'presence', p.uid), { ...p, months: arrayUnion(month) }, { merge: true })
      return
    }
    const all = L.get<Record<string, Presence>>('presence', {})
    const cur = all[p.uid]
    all[p.uid] = { ...cur, ...p, firstSeen: cur?.firstSeen || p.lastSeen, months: [...new Set([...(cur?.months || []), month])] }
    L.set('presence', all)
  },

  watchPresence(cb: (p: Presence[]) => void): Unsub {
    if (cloudEnabled && fdb) {
      return onSnapshot(query(collection(fdb, 'presence'), limit(5000)), (s) => cb(s.docs.map((d) => d.data() as Presence)), () => cb([]))
    }
    return watchLocal(() => cb(Object.values(L.get<Record<string, Presence>>('presence', {}))))
  },

  /** Admin: every family (rules allow admins to read them all). */
  async listFamilies(): Promise<Family[]> {
    if (cloudEnabled && fdb) {
      const s = await getDocs(query(collection(fdb, 'families'), limit(5000)))
      return s.docs.map((d) => ({ ...(d.data() as Family), id: d.id }))
    }
    return Object.values(L.get<Record<string, Family>>('families', {}))
  },

  async stats() {
    if (cloudEnabled && fdb) {
      const [u, f] = await Promise.all([getCountFromServer(collection(fdb, 'users')), getCountFromServer(collection(fdb, 'families'))])
      return { users: u.data().count, families: f.data().count }
    }
    return { users: Object.keys(L.get('users', {})).length, families: Object.keys(L.get('families', {})).length }
  },
}
