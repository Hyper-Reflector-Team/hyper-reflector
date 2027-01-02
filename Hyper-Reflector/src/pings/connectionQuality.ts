export type ConnectionIssue = 'loss' | 'spikes' | 'jitter'

/** What everyone can see about a player's own connection. */
export type ConnectionQuality = {
  adapter: 'wifi' | 'wired' | 'unknown'
  /** Null while the connection is steady. */
  issue: ConnectionIssue | null
  lossPercent: number
  jitterMs: number
}

export function parseConnectionQuality(value: unknown): ConnectionQuality | undefined {
  if (!value || typeof value !== 'object') return undefined
  const { adapter, issue, lossPercent, jitterMs } = value as Record<string, unknown>
  return {
    adapter: adapter === 'wifi' || adapter === 'wired' ? adapter : 'unknown',
    issue: issue === 'loss' || issue === 'spikes' || issue === 'jitter' ? issue : null,
    lossPercent: Number(lossPercent) || 0,
    jitterMs: Number(jitterMs) || 0,
  }
}

/** `ms` is the time to Cloudflare and back, which only the server gets to see. */
export type ConnectionReport = ConnectionQuality & { ms: number }

const MIN_CHANGE_MS = 5
const MIN_LOSS_CHANGE = 1

/** Whether the server should hear about it. */
export function isWorthReporting(next: ConnectionReport, last: ConnectionReport | null): boolean {
  if (!last) return true
  return next.adapter !== last.adapter
    || next.issue !== last.issue
    || Math.abs(next.ms - last.ms) >= MIN_CHANGE_MS
    || (!!next.issue && Math.abs(next.lossPercent - last.lossPercent) >= MIN_LOSS_CHANGE)
}
