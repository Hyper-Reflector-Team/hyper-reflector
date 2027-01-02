import type { TournamentMatch } from '../types'
import { getStandings } from './bracketEngine'

export type PlacementRow = {
  /** Shared by everyone who went out in the same round. */
  place: number
  /** Null while it is still open. */
  player: { uid: string; userName: string } | null
}

/** Every place in the tournament, best first, filled in as players go out. */
export function getPlacementRows(matches: TournamentMatch[]): PlacementRow[] {
  if (matches.length === 0) return []
  if (matches[0].bracketType === 'round-robin') {
    return getStandings(matches).map(({ rank, uid, userName }) => ({ place: rank, player: { uid, userName } }))
  }

  const final = matches.find((m) => m.id === 'gf2') ?? matches.find((m) => !m.nextMatchId)!
  const playerOf = (match: TournamentMatch, uid: string | null) => {
    const slot = [match.slot1, match.slot2].find((s) => s?.uid && s.uid === uid)
    return slot ? { uid: slot.uid!, userName: slot.userName! } : null
  }
  // When the first set decides nothing, its winner is only known after the second one.
  const isDecided = final.status === 'reported' && !(final.id === 'gf1' && final.winnerUid === final.slot2?.uid)
  const rows: PlacementRow[] = [
    { place: 1, player: isDecided ? playerOf(final, final.winnerUid) : null },
    { place: 2, player: isDecided ? playerOf(final, final.loserUid) : null },
  ]

  // Losing one of these puts a player out. A bye puts nobody out.
  const knockouts = matches.filter((m) =>
    m.bracketType !== 'grand-finals' && m !== final && !m.nextLoserMatchId && !m.slot1?.isBye && !m.slot2?.isBye)
  // Pools are played before the first round of the finals.
  const stageOf = (m: TournamentMatch) => m.round + (m.pool == null ? 100 : 0)
  for (const stage of [...new Set(knockouts.map(stageOf))].sort((a, b) => b - a)) {
    const place = rows.length + 1
    const players = knockouts.filter((m) => stageOf(m) === stage).map((m) => (m.status === 'reported' ? playerOf(m, m.loserUid) : null))
    players.sort((a, b) => Number(!a) - Number(!b))
    rows.push(...players.map((player) => ({ place, player })))
  }
  return rows
}
