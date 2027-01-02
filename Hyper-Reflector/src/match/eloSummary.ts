export type EloChange = { game: number; before: number; after: number; won: boolean }

/** What one match did to our Elo. Changes are in the order the server confirmed them. */
export type EloMatch = { matchId: string; opponentName: string | null; changes: EloChange[] }

export const newEloMatch = (matchId: string): EloMatch => ({ matchId, opponentName: null, changes: [] })

export function addEloChange(match: EloMatch | null, message: Record<string, unknown>): EloMatch | null {
  const { matchId, game, before, after, won, opponentName } = message
  if (!match || match.matchId !== matchId) return match
  if (typeof game !== 'number' || typeof before !== 'number' || typeof after !== 'number') return match
  if (match.changes.some((change) => change.game === game)) return match
  return {
    ...match,
    opponentName: typeof opponentName === 'string' ? opponentName : match.opponentName,
    changes: [...match.changes, { game, before, after, won: won === true }],
  }
}

export function summarizeElo({ changes }: EloMatch) {
  if (!changes.length) return null
  const wins = changes.filter(({ won }) => won).length
  return { before: changes[0].before, after: changes[changes.length - 1].after, wins, losses: changes.length - wins }
}
