import type { TournamentMatch } from '../types'
import { roundNameKey } from './roundNames'

export const CARD = { width: 220, height: 72 }
/** Space between two rounds. Lines turn in the middle of it. */
export const ROUND_GAP = 28

const COLUMN = CARD.width + ROUND_GAP
const ROW = CARD.height + 12
const TITLE_HEIGHT = 32
const LABEL_HEIGHT = 26
const SECTION_GAP = 24

type Point = { x: number; y: number }
type PlacedMatch = Point & { match: TournamentMatch }
type PlacedLabel = Point & { id: string; textKey: string; round?: number }

export type BracketLayout = {
  matches: PlacedMatch[]
  labels: PlacedLabel[]
  /** From a match to the one its winner goes to. */
  links: { from: TournamentMatch; to: string }[]
  width: number
  height: number
}

function groupByRound(matches: TournamentMatch[], type: TournamentMatch['bracketType']) {
  const rounds: TournamentMatch[][] = []
  for (const match of matches) {
    if (match.bracketType === type) (rounds[match.round - 1] ??= []).push(match)
  }
  return rounds.filter(Boolean).map((round) => round.sort((a, b) => a.matchIndex - b.matchIndex))
}

/** Where everything goes for one bracket: a pool, the finals or the whole tournament. In pixels at 100%. The top left corner is 0, 0. */
export function layoutBracket(matches: TournamentMatch[]): BracketLayout {
  const placed: PlacedMatch[] = []
  const labels: PlacedLabel[] = []
  const winners = groupByRound(matches, 'winners')
  const losers = groupByRound(matches, 'losers')
  const roundRobin = groupByRound(matches, 'round-robin')
  const finals = groupByRound(matches, 'grand-finals').flat()

  /** Returns where the section ends. */
  const addSection = (rounds: TournamentMatch[][], top: number, titleKey?: string) => {
    if (rounds.length === 0) return top
    const type = rounds[0][0].bracketType
    if (titleKey) labels.push({ id: type, textKey: titleKey, x: 0, y: top })
    const labelTop = top + (titleKey ? TITLE_HEIGHT : 0)
    const matchTop = labelTop + LABEL_HEIGHT
    const height = ROW * Math.max(...rounds.map((round) => round.length))
    rounds.forEach((round, column) => {
      const x = column * COLUMN
      // Rounds of a bracket share the full height, so a match is halfway between the two that lead to it.
      const row = type === 'round-robin' ? ROW : height / round.length
      labels.push({
        id: `${type}-${column}`,
        textKey: roundNameKey(type, round[0].round, rounds[rounds.length - 1][0].round, losers.length > 0, round[0].pool != null),
        round: round[0].round,
        x,
        y: labelTop,
      })
      round.forEach((match, i) => placed.push({ match, x, y: matchTop + row * (i + 0.5) - CARD.height / 2 }))
    })
    return matchTop + height
  }

  addSection(roundRobin, 0)
  const winnersEnd = addSection(winners, 0, losers.length ? 'tournamentPage.winnersBracket' : undefined)
  addSection(losers, winnersEnd + SECTION_GAP, 'tournamentPage.losersBracket')

  if (finals.length > 0) {
    const yOf = (round: TournamentMatch[] | undefined) => placed.find((p) => p.match === round?.[0])?.y ?? 0
    const x = Math.max(winners.length, losers.length) * COLUMN
    // A whole pixel keeps the lines sharp.
    const y = Math.round((yOf(winners[winners.length - 1]) + yOf(losers[losers.length - 1])) / 2)
    const labelled = finals.length > 1
    labels.push({
      id: 'grand-finals',
      textKey: 'tournamentPage.grandFinals',
      x,
      y: y - TITLE_HEIGHT - (labelled ? LABEL_HEIGHT : 0),
    })
    finals.forEach((match, i) => {
      placed.push({ match, x: x + i * COLUMN, y })
      if (labelled) {
        labels.push({
          id: `grand-finals-${i}`,
          textKey: roundNameKey('grand-finals', match.round, finals.length),
          x: x + i * COLUMN,
          y: y - LABEL_HEIGHT,
        })
      }
    })
  }

  const shown = new Set(matches.map((m) => m.id))
  const links = matches.flatMap((from) => (from.nextMatchId && shown.has(from.nextMatchId) ? [{ from, to: from.nextMatchId }] : []))
  if (finals.length > 1) links.push({ from: finals[0], to: finals[1].id })

  return {
    matches: placed,
    labels,
    links,
    width: Math.max(0, ...placed.map((p) => p.x + CARD.width)),
    height: Math.max(0, ...placed.map((p) => p.y + CARD.height)),
  }
}
