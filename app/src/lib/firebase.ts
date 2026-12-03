import { initializeApp, type FirebaseApp } from 'firebase/app'
import { getAuth, type Auth } from 'firebase/auth'
import { getFirestore, type Firestore } from 'firebase/firestore'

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

let app: FirebaseApp | null = null
export let auth: Auth | null = null
export let fdb: Firestore | null = null

if (cloudEnabled) {
  app = initializeApp(config)
  auth = getAuth(app)
  fdb = getFirestore(app)
}
