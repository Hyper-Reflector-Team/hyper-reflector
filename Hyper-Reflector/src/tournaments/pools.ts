import type { TournamentMatch } from '../types'
import { poolName } from './bracketEngine'

export type PoolPlayer = { uid: string; userName: string }

export type Pool = {
  index: number
  name: string
  matches: TournamentMatch[]
  players: PoolPlayer[]
  /** One place for each player who goes on, null until it is decided. */
  advanced: (PoolPlayer | null)[]
  played: number
  total: number
}

/** Matches against an empty place are not played. */
const isGame = (match: TournamentMatch) => !match.slot1?.isBye && !match.slot2?.isBye

export const countGames = (matches: TournamentMatch[]) => ({
  played: matches.filter((m) => m.status === 'reported').length,
  total: matches.filter(isGame).length,
})

const playersOf = (matches: TournamentMatch[]) => {
  const players = new Map<string, PoolPlayer>()
  for (const slot of matches.flatMap((m) => [m.slot1, m.slot2])) {
    if (slot?.uid) players.set(slot.uid, { uid: slot.uid, userName: slot.userName ?? '' })
  }
  return [...players.values()]
}

/** Empty when the tournament is a single bracket. */
export function getPools(matches: TournamentMatch[]): Pool[] {
  const groups = new Map<number, TournamentMatch[]>()
  for (const match of matches) {
    if (match.pool != null) groups.set(match.pool, [...(groups.get(match.pool) ?? []), match])
  }
  return [...groups].sort(([a], [b]) => a - b).map(([index, own]) => {
    const ids = new Set(own.map((m) => m.id))
    const players = playersOf(own)
    const last = own.filter((m) => !ids.has(m.nextMatchId!))
      .sort((a, b) => Number(b.bracketType === 'winners') - Number(a.bracketType === 'winners'))
    return {
      index,
      name: poolName(index),
      matches: own,
      players,
      advanced: last.map((m) => players.find((p) => p.uid === m.winnerUid) ?? null),
      ...countGames(own),
    }
  })
}

/** The match a player has to play next, or else the last one they played. */
export function findCurrentMatch(matches: TournamentMatch[], uid: string | null) {
  const theirs = matches.filter((m) => uid && (m.slot1?.uid === uid || m.slot2?.uid === uid))
  const inFinals = theirs.filter((m) => m.pool == null)
  return theirs.find((m) => m.status === 'ready' || m.status === 'pending') ?? (inFinals.length ? inFinals : theirs).pop()
}
