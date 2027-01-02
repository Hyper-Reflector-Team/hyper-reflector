import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import type { RelayLogin } from '../external-api/relay'
import { isTauriEnv } from '../utils/pathSettings'

/** Resolves to the address where the opponent reaches us at Cloudflare. */
export const openMatchRelay = (matchId: string, login: RelayLogin) => invoke<string>('open_match_relay', { matchId, login })
export const closeMatchRelay = (matchId: string) => invoke('close_match_relay', { matchId }).catch(() => {})

/** Logins only last minutes, so a running match needs new ones. */
export const renewMatchLogin = (matchId: string, login: RelayLogin) => invoke('renew_match_login', { matchId, login })

/** Returns a function that stops listening. */
export function onMatchRelayLost(handler: (matchId: string) => void): () => void {
  if (!isTauriEnv()) return () => {}
  const listener = listen<{ matchId: string; reason: string }>('match-relay-lost', ({ payload }) => {
    console.warn('[relay] Lost the connection of a match:', payload.reason)
    handler(payload.matchId)
  })
  return () => { listener.then((stop) => stop()).catch(() => {}) }
}
