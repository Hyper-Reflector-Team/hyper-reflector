import type { V2User } from '../types'

export type PingRecord = V2User['lastKnownPings'][number]

/** Adds newer pings. An estimate never replaces a measured ping. */
export function mergePings(current: PingRecord[], incoming: PingRecord[]): PingRecord[] {
  const merged = new Map(current.map((entry) => [entry.id, entry]))
  for (const entry of incoming) {
    if (entry.source !== 'measured' && merged.get(entry.id)?.source === 'measured') continue
    merged.set(entry.id, entry)
  }
  return [...merged.values()]
}
