import type { TournamentMatch } from '../types'

const FROM_THE_END = ['finals', 'semifinals', 'quarterfinals']
/** Losers rounds often repeat with the same number of matches, so earlier ones only get a number. */
const LOSERS_FROM_THE_END = FROM_THE_END.slice(0, 2)

/** The text key for the heading of a round. `round` counts from 1. */
export function roundNameKey(bracket: TournamentMatch['bracketType'], round: number, rounds: number, hasLosers = false, isPool = false) {
  if (bracket === 'grand-finals') return `tournamentPage.${round === 1 ? 'firstSet' : 'decidingSet'}`
  const names = bracket === 'winners' ? FROM_THE_END : bracket === 'losers' ? LOSERS_FROM_THE_END : []
  const name = names[rounds - round]
  if (isPool && name !== 'finals') return 'tournamentPage.round'
  if (isPool && !hasLosers) return 'tournamentPage.poolFinal'
  if (!name) return 'tournamentPage.round'
  if (bracket === 'winners' && !hasLosers) return `tournamentPage.${name === 'finals' ? 'grandFinals' : name}`
  return `tournamentPage.${bracket}.${name}`
}
