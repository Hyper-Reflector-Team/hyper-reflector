import { MAX_PLAYERS } from '../../tournaments/bracketEngine'
import type { TournamentFormat } from '../../types'

/** Translation keys. */
export const FORMAT_LABELS: Record<TournamentFormat, string> = {
  'single-elim': 'tournamentPage.formatSingleElim',
  'double-elim': 'tournamentPage.formatDoubleElim',
  'round-robin': 'tournamentPage.formatRoundRobin',
}

export const FORMATS = Object.keys(MAX_PLAYERS) as TournamentFormat[]
