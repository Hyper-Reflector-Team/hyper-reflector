import type { Tournament, TournamentMatch } from '../types'
import { layoutBracket, type BracketLayout } from './bracketLayout'
import { getPools } from './pools'

/** Below this size names are hard to read on a stream. */
const READABLE_ZOOM = 0.75
const MAX_ZOOM = 1.5
/** Finished rounds that always stay, so that viewers see who came from where. */
const ROUNDS_KEPT = 2

export type StreamPart = { key: string; poolName?: string; matches: TournamentMatch[] }

/** The parts of the bracket worth showing now: where there is something to play, or else what comes next. */
export function getStreamParts(tournament: Tournament, matches: TournamentMatch[]): StreamPart[] {
  const pools = getPools(matches).map((pool) => ({ key: `pool-${pool.index}`, poolName: pool.name, matches: pool.matches }))
  const finals: StreamPart = { key: 'finals', matches: matches.filter((m) => m.pool == null) }
  if (pools.length === 0 || tournament.status === 'completed') return [finals]
  const busy = [...pools, finals].filter((part) => part.matches.some((m) => m.status === 'ready'))
  return busy.length > 0 ? busy : [finals]
}

export const getZoom = ({ width, height }: BracketLayout, space: { width: number; height: number }) =>
  Math.min(MAX_ZOOM, space.width / width, space.height / height)

const isDone = (match: TournamentMatch) => match.status === 'reported' || match.status === 'bye'

/** Leaves out the earliest finished rounds until the rest is large enough to read. */
export function layoutForStream(matches: TournamentMatch[], space: { width: number; height: number }) {
  let shown = matches
  let layout = layoutBracket(shown)
  while (getZoom(layout, space) < READABLE_ZOOM) {
    const [oldest] = (['winners', 'losers', 'round-robin'] as const).flatMap((type) => {
      const side = shown.filter((m) => m.bracketType === type)
      const rounds = [...new Set(side.map((m) => m.round))].sort((a, b) => a - b)
      const first = side.filter((m) => m.round === rounds[0])
      return rounds.length > ROUNDS_KEPT && first.every(isDone) ? [first] : []
    }).sort((a, b) => b.length - a.length)
    if (!oldest) break
    shown = shown.filter((m) => !oldest.includes(m))
    layout = layoutBracket(shown)
  }
  return layout
}
