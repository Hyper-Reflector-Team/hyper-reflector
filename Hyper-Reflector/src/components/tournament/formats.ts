import { MAX_PLAYERS, getPoolCount } from '../../tournaments/bracketEngine'
import type { TFunction } from 'i18next'
import type { Tournament, TournamentFormat } from '../../types'

/** Translation keys. */
export const FORMAT_LABELS: Record<TournamentFormat, string> = {
  'single-elim': 'tournamentPage.formatSingleElim',
  'double-elim': 'tournamentPage.formatDoubleElim',
  'round-robin': 'tournamentPage.formatRoundRobin',
}

export const bestOfLabel = (t: TFunction, bestOf: number) =>
  bestOf === 1 ? t('tournamentPage.singleGame') : t('tournamentPage.bestOf', { count: bestOf })

export function matchLength(t: TFunction, { format, bestOf = 1, finalsBestOf }: Tournament) {
  const usual = bestOfLabel(t, bestOf)
  return format !== 'round-robin' && finalsBestOf && finalsBestOf !== bestOf
    ? t('tournamentPage.withFinals', { usual, finals: bestOfLabel(t, finalsBestOf).toLowerCase() })
    : usual
}

/** Such as "100 players: 8 pools of 12–13, 16 advance". */
export function describePools(t: TFunction, format: TournamentFormat, poolSize: number | null, players: number) {
  if (!poolSize) return null
  const pools = getPoolCount(players, format, poolSize)
  if (!pools) return t('tournamentPage.poolsFrom', { count: poolSize + 1 })
  const [least, most] = [Math.floor(players / pools), Math.ceil(players / pools)]
  return t('tournamentPage.poolsPlanned', {
    players, pools, size: least === most ? least : `${least}–${most}`, advance: pools * (format === 'double-elim' ? 2 : 1),
  })
}

export const FORMATS = Object.keys(MAX_PLAYERS) as TournamentFormat[]
