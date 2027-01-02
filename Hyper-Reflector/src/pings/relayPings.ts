import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import type { RelayLogin } from '../external-api/relay'

// Pings travel through Cloudflare, like matches, so players never see each other's address.

/** Resolves to the address where other players can measure us. */
export const openPingRelay = (login: RelayLogin) => invoke<string>('open_ping_relay', { login })
/** Logins only last minutes. Fails when the relay isn't open any more. */
export const renewPingLogin = (login: RelayLogin) => invoke('renew_ping_login', { login })
export const closePingRelay = () => invoke('close_ping_relay').catch(() => {})
export const allowPingPeers = (addresses: string[]) => invoke('allow_ping_peers', { addresses })
/** Resolves to null when the player didn't answer. */
export const measureRelayPing = (address: string) => invoke<number | null>('measure_relay_ping', { address })

type SharedPing = { address: string; ms: number }

/** Returns a function that stops listening. */
export function onRelayPings(onShared: (ping: SharedPing) => void, onClosed: (address: string, isFlooded: boolean) => void): () => void {
  const listeners = [
    listen<SharedPing>('relay-ping-shared', (event) => onShared(event.payload)),
    listen<{ address: string; isFlooded: boolean }>('ping-relay-closed', ({ payload }) => onClosed(payload.address, payload.isFlooded)),
  ]
  return () => listeners.forEach((listener) => listener.then((stop) => stop()).catch(() => {}))
}
