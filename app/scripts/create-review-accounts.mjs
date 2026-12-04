// Creates the two App Review demo accounts (a parent and a child in one sample family, with a
// few prayers already marked) on the live SalahMate project.
//
//   cd app
//   node scripts/create-review-accounts.mjs
//
// You type each password yourself (hidden); it is sent only to Firebase sign-up and is never
// saved or printed. Running it again for an email that already exists signs in and fixes it up.
import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { initializeApp, deleteApp } from 'firebase/app'
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile, signOut } from 'firebase/auth'
import { getFirestore, doc, setDoc, getDoc, updateDoc, collection, arrayUnion } from 'firebase/firestore'

const PARENT = { email: 'review@101dxb.com', name: 'Review Parent', relation: 'father', gender: 'male' }
const CHILD = { email: 'review.child@101dxb.com', name: 'Review Child', relation: 'son', gender: 'male' }

// Public web config (the same values the website ships with).
const env = Object.fromEntries(readFileSync(new URL('../.env.production', import.meta.url), 'utf8')
  .split(/\r?\n/).filter((l) => /^VITE_FB_/.test(l)).map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).trim()] }))
const config = {
  apiKey: env.VITE_FB_API_KEY, authDomain: env.VITE_FB_AUTH_DOMAIN, projectId: env.VITE_FB_PROJECT_ID,
  storageBucket: env.VITE_FB_STORAGE_BUCKET, messagingSenderId: env.VITE_FB_MESSAGING_SENDER_ID, appId: env.VITE_FB_APP_ID,
}

function askHidden(q) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true })
    rl._writeToOutput = (s) => { if (s.includes(q)) process.stdout.write(s); else if (!s.includes('\n')) process.stdout.write('*') }
    rl.question(q, (a) => { rl.close(); process.stdout.write('\n'); resolve(a) })
  })
}

const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const code = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('')

async function account(app, who, password) {
  const auth = getAuth(app), db = getFirestore(app)
  let cred
  try { cred = await createUserWithEmailAndPassword(auth, who.email, password); console.log(`  created ${who.email}`) }
  catch (e) {
    if (e.code !== 'auth/email-already-in-use') throw e
    cred = await signInWithEmailAndPassword(auth, who.email, password); console.log(`  ${who.email} already exists, signed in`)
  }
  const uid = cred.user.uid
  await updateProfile(cred.user, { displayName: who.name })
  const ref = doc(db, 'users', uid)
  if (!(await getDoc(ref)).exists()) {
    await setDoc(ref, { uid, name: who.name, email: who.email, role: 'adult', avatar: '🌿', familyId: null, streak: 3, qada: 0, createdAt: Date.now(), gender: who.gender })
  } else {
    await updateDoc(ref, { gender: who.gender })
  }
  // a few days of prayers so the calendar and progress aren't empty
  for (let i = 1; i <= 3; i++) {
    const d = new Date(); d.setDate(d.getDate() - i)
    const at = Date.now() - i * 86400000
    await setDoc(doc(db, 'users', uid, 'days', dayKey(d)), {
      fajr: i === 2 ? 'late' : 'prayed', dhuhr: 'jamaah', asr: 'prayed', maghrib: 'jamaah', isha: 'prayed',
      at: { fajr: at, dhuhr: at, asr: at, maghrib: at, isha: at },
    })
  }
  await setDoc(doc(db, 'users', uid, 'days', dayKey(new Date())), { fajr: 'prayed', at: { fajr: Date.now() } }, { merge: true })
  return { auth, db, uid }
}

async function main() {
  console.log('SalahMate: App Review demo accounts\n')
  const p1 = await askHidden(`Password for ${PARENT.email}: `)
  const p2 = await askHidden(`Password for ${CHILD.email}: `)
  if (p1.length < 8 || p2.length < 8) { console.log('Please use passwords of at least 8 characters.'); process.exit(1) }

  // 1. parent + family
  const appA = initializeApp(config, 'parent')
  const P = await account(appA, PARENT, p1)
  let fam = (await getDoc(doc(P.db, 'users', P.uid))).data()
  let fid = fam.familyId, famCode
  if (!fid) {
    const ref = doc(collection(P.db, 'families'))
    famCode = code()
    await setDoc(ref, { id: ref.id, name: 'Review Family', code: famCode, ownerUid: P.uid, members: [P.uid], roles: { [P.uid]: PARENT.relation } })
    await setDoc(doc(P.db, 'familyCodes', famCode), { familyId: ref.id })
    await updateDoc(doc(P.db, 'users', P.uid), { familyId: ref.id, role: 'parent', relation: PARENT.relation })
    fid = ref.id
    console.log('  created the family "Review Family"')
  } else {
    famCode = (await getDoc(doc(P.db, 'families', fid))).data().code
  }

  // 2. child joins with the invite code
  const appB = initializeApp(config, 'child')
  const C = await account(appB, CHILD, p2)
  const child = (await getDoc(doc(C.db, 'users', C.uid))).data()
  if (child.familyId !== fid) {
    await updateDoc(doc(C.db, 'users', C.uid), { joinCode: famCode })
    await updateDoc(doc(C.db, 'families', fid), { members: arrayUnion(C.uid) })
    await updateDoc(doc(C.db, 'users', C.uid), { familyId: fid, role: 'child', relation: CHILD.relation })
    console.log('  the child joined the family')
  }
  // 3. the parent names them as Son
  await updateDoc(doc(P.db, 'families', fid), { [`roles.${C.uid}`]: CHILD.relation })

  await signOut(P.auth); await signOut(C.auth)
  await deleteApp(appA); await deleteApp(appB)
  console.log(`\nDone. In App Store Connect → App Review Information use:\n  User name: ${PARENT.email}\n  Password:  (the parent password you just typed)\nand mention the child account (${CHILD.email}) in the Notes.`)
  process.exit(0)
}

main().catch((e) => { console.error('\nStopped:', e.code || e.message); process.exit(1) })
