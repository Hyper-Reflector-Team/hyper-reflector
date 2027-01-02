import type { MatchScore, TournamentMatch } from '../types'
import { getStandings } from './bracketEngine'
import type { Pool } from './pools'

export type StandingResult = {
  matchId: string
  opponent: string
  won: boolean
  /** Own games first. */
  score: MatchScore | null
  forfeit: boolean
}

export type Whereabouts =
  | 'champion' | 'advanced' | 'grandFinals' | 'winnersSide' | 'losersSide' | 'stillIn' | 'out' | 'disqualified'

export type StandingRow = {
  uid: string
  userName: string
  /** Shared by level players. Null for players who were disqualified. */
  rank: number | null
  wins: number
  losses: number
  gamesWon: number
  gamesLost: number
  /** Null in a round robin that is still going, where nobody is ever out. */
  where: Whereabouts | null
  /** The pool they are playing in. */
  pool: number | null
  /** In the order they were played. */
  results: StandingResult[]
}

/** Higher for losing later. Pools are played before the first round of the finals. */
const knockoutStage = (m: TournamentMatch) => m.round + (m.pool == null ? 100 : 0)

const SIDES = { winners: 0, losers: 1, 'grand-finals': 2, 'round-robin': 0 }

/** A player only ever moves from the pools to the finals, and from the winners side to the losers side. */
const byPlayOrder = (a: TournamentMatch, b: TournamentMatch) =>
  Number(a.pool == null) - Number(b.pool == null) || SIDES[a.bracketType] - SIDES[b.bracketType] || a.round - b.round

function getResults(matches: TournamentMatch[]) {
  const results = new Map<string, StandingResult[]>()
  for (const match of matches.filter((m) => m.status === 'reported').sort(byPlayOrder)) {
    const [slot1, slot2] = [match.slot1!, match.slot2!]
    for (const [own, other, isFirst] of [[slot1, slot2, true], [slot2, slot1, false]] as const) {
      const score: MatchScore | null = match.score ? (isFirst ? match.score : [match.score[1], match.score[0]]) : null
      const list = results.get(own.uid!) ?? []
      results.set(own.uid!, list)
      list.push({
        matchId: match.id,
        opponent: other.userName ?? '',
        won: match.winnerUid === own.uid,
        score,
        forfeit: !!match.forfeit,
      })
    }
  }
  return results
}

/** Best first, and level players by seed. Players still in come before everyone who is out. Give a pool to rank only its own players and matches. */
export function getStandingRows(
  allMatches: TournamentMatch[],
  out: string[],
  pool?: Pool,
  seeds: Map<string, number> = new Map(),
): StandingRow[] {
  const matches = pool?.matches ?? allMatches
  const results = getResults(matches)
  const totals = getStandings(matches, out)
  if (matches[0]?.bracketType === 'round-robin') {
    const isOver = matches.every((m) => m.status === 'reported')
    return totals.map((row) => {
      const isOut = out.includes(row.uid)
      return {
        ...row,
        rank: isOut ? null : row.rank,
        where: isOut ? 'disqualified' : isOver && row.rank === 1 ? 'champion' : null,
        pool: null,
        results: results.get(row.uid) ?? [],
      }
    })
  }

  const hasLosers = matches.some((m) => m.bracketType === 'losers')
  const final = pool ? undefined : matches.find((m) => m.id === 'gf2') ?? matches.find((m) => !m.nextMatchId)
  const knockedOutAt = new Map<string, number>()
  for (const match of matches) {
    const isDecider = !match.nextLoserMatchId && !(match.id === 'gf1' && final?.id === 'gf2')
    if (match.status === 'reported' && isDecider) {
      knockedOutAt.set(match.loserUid!, match === final ? Infinity : knockoutStage(match))
    }
  }

  const locate = (uid: string): Pick<StandingRow, 'where' | 'pool'> => {
    const current = matches.find((m) =>
      (m.status === 'ready' || m.status === 'pending') && (m.slot1?.uid === uid || m.slot2?.uid === uid))
    const where = (): Whereabouts => {
      if (out.includes(uid)) return 'disqualified'
      if (final?.status === 'reported' && final.winnerUid === uid) return 'champion'
      if (pool?.advanced.some((player) => player?.uid === uid)) return 'advanced'
      if (knockedOutAt.has(uid)) return 'out'
      if (current?.bracketType === 'grand-finals') return 'grandFinals'
      if (!hasLosers || !current) return 'stillIn'
      return current.bracketType === 'losers' ? 'losersSide' : 'winnersSide'
    }
    return { where: where(), pool: current?.pool ?? null }
  }

  const rows = totals.map((row) => ({ ...row, ...locate(row.uid), results: results.get(row.uid) ?? [] }))
  const groupOf = ({ where }: { where: Whereabouts }) =>
    where === 'champion' || where === 'advanced' ? 0 : where === 'out' ? 2 : where === 'disqualified' ? 3 : 1
  type Row = (typeof rows)[number] & { where: Whereabouts }
  const gameLead = (row: Row) => row.gamesWon - row.gamesLost
  const compareRank = (a: Row, b: Row) =>
    groupOf(a) - groupOf(b) ||
    (a.where === 'out'
      // Infinity minus itself is not a number, which counts as level.
      ? knockedOutAt.get(b.uid)! - knockedOutAt.get(a.uid)! || 0
      : a.losses - b.losses || b.wins - a.wins || gameLead(b) - gameLead(a))
  const sorted = (rows as Row[]).sort((a, b) => compareRank(a, b) || b.wins - a.wins || gameLead(b) - gameLead(a) || (seeds.get(a.uid) ?? 0) - (seeds.get(b.uid) ?? 0))

  let rank = 1
  return sorted.map((row, i) => {
    if (i > 0 && compareRank(sorted[i - 1], row) !== 0) rank = i + 1
    return { ...row, rank: row.where === 'disqualified' ? null : rank }
  })
}
