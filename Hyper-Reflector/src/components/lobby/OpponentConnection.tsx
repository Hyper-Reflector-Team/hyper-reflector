import type { V2User } from '../../types'
import { Row } from '../../ui'
import { resolvePing } from './ping'
import { PingBars } from './PingBars'
import { PingText } from './PingText'

type OpponentConnectionProps = { opponent?: V2User; viewer: V2User | null }

/** What to know about someone's connection before playing them. */
export function OpponentConnection({ opponent, viewer }: OpponentConnectionProps) {
  if (!opponent) return null
  const result = resolvePing(opponent, viewer)
  if (result.ping === null && !opponent.connectionQuality) return null
  return (
    <Row gap="xs">
      <PingBars {...result} quality={opponent.connectionQuality} />
      <PingText {...result} />
    </Row>
  )
}
