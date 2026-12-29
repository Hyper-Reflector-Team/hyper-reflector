import type { V2User } from '../../types'

export type PingResult = {
  ping: number | null
  isUnstable?: boolean
  networkType?: string
  source?: 'measured' | 'estimated'
}

function toPing({ ping, isUnstable, networkType, source }: V2User['lastKnownPings'][number]): PingResult {
  const value = Number(ping)
  return { ping: Number.isFinite(value) ? value : null, isUnstable, networkType, source }
}

export function resolvePing(user: V2User, viewer: V2User | null | undefined): PingResult {
  if (!viewer || viewer.uid === user.uid) return { ping: null }
  const known =
    viewer.lastKnownPings?.find((p) => p?.id === user.uid) ?? user.lastKnownPings?.find((p) => p?.id === viewer.uid)
  return known ? toPing(known) : { ping: null }
}

export function pingBarCount(ping: number | null): 0 | 1 | 2 | 3 {
  if (ping === null) return 0
  if (ping <= 60) return 3
  if (ping <= 120) return 2
  if (ping <= 200) return 1
  return 0
}
