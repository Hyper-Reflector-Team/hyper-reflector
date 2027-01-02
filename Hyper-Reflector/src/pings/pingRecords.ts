import type { V2User } from '../types'

export type PingRecord = V2User['lastKnownPings'][number]

/** Adds newer pings. A measured ping is kept over an estimate, which is only remembered next to it. */
export function mergePings(current: PingRecord[], incoming: PingRecord[]): PingRecord[] {
  const merged = new Map(current.map((entry) => [entry.id, entry]))
  for (const entry of incoming) {
    const known = merged.get(entry.id)
    if (entry.source === 'measured') {
      const estimate = known?.source === 'measured' ? known.estimate : known?.ping
      merged.set(entry.id, { ...entry, estimate })
    } else if (known?.source === 'measured') {
      merged.set(entry.id, { ...known, estimate: entry.ping })
    } else {
      merged.set(entry.id, entry)
    }
  }
  return [...merged.values()]
}
