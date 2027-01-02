import { fetch } from '@tauri-apps/plugin-http'
import { auth } from '../utils/firebase'
import { API_URL } from './serverUrls'

const TIMEOUT_MS = 8_000

export type RelayLogin = { username: string; credential: string }

/** Fails with the server's reason. The server only allows this for its test accounts. */
export async function getRelayTestLogin(): Promise<RelayLogin> {
  if (!auth.currentUser) throw new Error('you are not signed in')
  const idToken = await auth.currentUser.getIdToken()
  const response = await fetch(`${API_URL}/start-relay-test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (response.status === 404) throw new Error('the server needs an update first')
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : `the server answered with status ${response.status}`)
  return { username: String(data.username), credential: String(data.credential) }
}
