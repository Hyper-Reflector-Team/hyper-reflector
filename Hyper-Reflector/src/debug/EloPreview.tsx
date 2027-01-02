import type { EloMatch } from '../match/eloSummary'
import { Button, Grid } from '../ui'

const play = (...elos: number[]): EloMatch => ({
  matchId: 'mock-elo',
  opponentName: 'Mock Opponent',
  changes: elos.slice(1).map((after, i) => ({ game: i + 1, before: elos[i], after, won: after > elos[i] })),
})

const PREVIEWS = {
  Win: play(1404, 1421, 1405, 1422, 1438),
  Loss: play(1438, 1421, 1405),
  'Rank up': play(1274, 1291, 1307),
  'Rank down': play(1512, 1495),
  'Tier up': play(1426, 1442),
  'Tier down': play(1375, 1359),
}

/** Debug lobby buttons that show the Elo pop-up. Nothing is saved. */
export function EloPreview({ onPreview }: { onPreview: (match: EloMatch) => void }) {
  return (
    <Grid columns="1fr 1fr" gap="xs">
      {Object.entries(PREVIEWS).map(([name, match]) => (
        <Button key={name} type="button" size="sm" title={`Debug: shows the Elo pop-up (${name.toLowerCase()})`} onClick={() => onPreview(match)}>
          {name}
        </Button>
      ))}
    </Grid>
  )
}
