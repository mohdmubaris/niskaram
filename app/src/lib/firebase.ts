import { initializeApp, type FirebaseApp } from 'firebase/app'
import { Capacitor } from '@capacitor/core'
import { browserLocalPersistence, getAuth, indexedDBLocalPersistence, initializeAuth, type Auth } from 'firebase/auth'
import { getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, persistentSingleTabManager, type Firestore } from 'firebase/firestore'

const env = import.meta.env
const config = {
  apiKey: env.VITE_FB_API_KEY,
  authDomain: env.VITE_FB_AUTH_DOMAIN,
  projectId: env.VITE_FB_PROJECT_ID,
  storageBucket: env.VITE_FB_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FB_MESSAGING_SENDER_ID,
  appId: env.VITE_FB_APP_ID,
}

/** True when Firebase keys are present. Otherwise the app runs in on-device demo mode. */
export const cloudEnabled = Boolean(config.apiKey && config.projectId)

export let app: FirebaseApp | null = null
export let auth: Auth | null = null
export let fdb: Firestore | null = null

if (cloudEnabled) {
  app = initializeApp(config)
  // In the iPhone/Android app, getAuth() can hang forever inside the app's web view
  // (it waits for a web sign-in helper that never loads), so set Auth up directly there.
  auth = Capacitor.isNativePlatform()
    ? initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] })
    : getAuth(app)
  // Keep a copy of the account's data on the phone, so the app opens and works offline
  // (prayer log, family, settings) and saves made offline are sent once it's back online.
  try {
    fdb = initializeFirestore(app, {
      localCache: persistentLocalCache({ tabManager: Capacitor.isNativePlatform() ? persistentSingleTabManager(undefined) : persistentMultipleTabManager() }),
      // The iPhone app's web view can stall Firestore's streaming connection for 10+ seconds
      // before it falls back, which slowed sign-in. Use long polling there from the start.
      ...(Capacitor.getPlatform() === 'ios' ? { experimentalForceLongPolling: true } : {}),
    })
  } catch {
    fdb = getFirestore(app)
  }
}
