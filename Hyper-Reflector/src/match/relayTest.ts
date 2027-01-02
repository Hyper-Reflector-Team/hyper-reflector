import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { getRelayTestLogin } from '../external-api/relay'
import { isTauriEnv } from '../utils/pathSettings'

/** Where the emulators on port 7000 and 7001 have to send to. */
export type RelayPorts = [number, number]

type RelayTestStart = { remotePorts: RelayPorts; serverPort: number; ms: number }
type RelayTestEnd = { matchId: string; reason: string; seconds: number; sent: number; received: number; left: number }

const MIN_SECONDS_FOR_HOURLY_USE = 30

const inMegabytes = (bytes: number) => `${(bytes / 1e6).toFixed(1)} MB`

const END_REASONS: Record<string, string> = {
  stopped: 'The relayed match ended',
  idle: 'The relay closed because the emulators sent nothing for a while',
  limit: 'The relay closed because the data limit for tests is used up',
}

export function describeRelayTestEnd({ reason, seconds, sent, received, left }: RelayTestEnd): string {
  const length = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
  const perHour = seconds >= MIN_SECONDS_FOR_HOURLY_USE
    ? ` Cloudflare would count about ${inMegabytes((received / seconds) * 3600)} per hour.`
    : ''
  return `${END_REASONS[reason] ?? `The relay closed: ${reason}`}. Length ${length}, ${inMegabytes(received)} from Cloudflare and ${inMegabytes(sent)} to it.${perHour} ${inMegabytes(left)} left for tests.`
}

export async function startRelayTest(matchId: string): Promise<RelayTestStart> {
  const login = await getRelayTestLogin()
  return invoke<RelayTestStart>('start_relay_test', { login, matchId })
}

export const stopRelayTest = () => invoke('stop_relay_test').catch((err) => console.error('Could not stop the relay', err))

/** Returns a function that stops listening. */
export function onRelayTestEnd(handler: (end: RelayTestEnd) => void): () => void {
  if (!isTauriEnv()) return () => {}
  const listener = listen<RelayTestEnd>('relay-test-ended', (event) => handler(event.payload))
  return () => { listener.then((stop) => stop()).catch(() => {}) }
}
