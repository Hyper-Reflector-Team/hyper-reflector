import { useTranslation } from 'react-i18next'
import { ROUND_GAP } from '../../tournaments/bracketLayout'
import { Heading, Text } from '../../ui'

/** The name of a round, or of a whole side when there is no round. */
export function RoundLabel({ textKey, round }: { textKey: string; round?: number }) {
  const { t } = useTranslation()
  const text = t(textKey, { number: round })
  return round === undefined
    ? <Heading as="h3" style={{ whiteSpace: 'nowrap' }}>{text}</Heading>
    : <Text size="sm" tone="muted" style={{ whiteSpace: 'nowrap' }}>{text}</Text>
}

/** From the right side of a match to the left side of the next. Turns right before the next round, so a line never crosses a match. */
export function linePath(sourceX: number, sourceY: number, targetX: number, targetY: number) {
  // Whole pixels, so that two lines meeting at a match lie exactly on top of each other.
  const [y1, y2] = [Math.round(sourceY), Math.round(targetY)]
  // Starts and ends just inside the border of the match, so there is no gap.
  const [x1, x2] = [Math.floor(sourceX), Math.ceil(targetX)]
  const turn = x2 - ROUND_GAP / 2
  const corner = Math.min(6, Math.abs(y2 - y1) / 2)
  const down = y2 > y1 ? corner : -corner
  return y1 === y2
    ? `M${x1},${y1} H${x2}`
    : `M${x1},${y1} H${turn - corner} Q${turn},${y1} ${turn},${y1 + down} V${y2 - down} Q${turn},${y2} ${turn + corner},${y2} H${x2}`
}
