import { initializeApp } from 'firebase/app'
import { browserLocalPersistence, getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth'

const app = initializeApp({
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
})

export const auth = getAuth(app)
void auth.setPersistence(browserLocalPersistence)

export const signIn = (email: string, password: string) => signInWithEmailAndPassword(auth, email, password)
export const leave = () => signOut(auth)
